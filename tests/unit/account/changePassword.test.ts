import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { AuthRepositoryError, changePassword } from '@/services/auth/authRepository';

/**
 * 012 T030 — changePassword (research R8, contracts/auth-repository.md): the app checks the current
 * password itself on a throwaway client before anything changes (PR #33, Codex P1), so a wrong one
 * is refused whatever the provider's "Require current password" setting; only accounts with an
 * email identity may change it (FR-021); each provider error maps to its category; success keeps
 * the session (`signOut` is never called on the app's client). An unknown 4xx is `server_error`,
 * never `invalid_session`, so it cannot pause sync by mistake.
 */

const mockAuth = {
  getSession: jest.fn(),
  getUser: jest.fn(),
  updateUser: jest.fn(),
  signOut: jest.fn(),
};
const mockChecker = { signInWithPassword: jest.fn(), signOut: jest.fn() };
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
  },
  createPasswordCheckClient: () => ({ auth: mockChecker }),
}));

const input = { currentPassword: 'old-secret', newPassword: 'new-secret' };
const emailUser = {
  id: 'user-1',
  email: 'me@example.com',
  identities: [{ provider: 'email' }],
  app_metadata: {},
};

const signedInAs = (user: object, fresh: object = user) => {
  mockAuth.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
  mockAuth.getUser.mockResolvedValue({ data: { user: fresh }, error: null });
};
const checkPasses = (userId = 'user-1') =>
  mockChecker.signInWithPassword.mockResolvedValue({
    data: { session: { access_token: 'throwaway' }, user: { id: userId } },
    error: null,
  });
const checkFails = (error: Error) =>
  mockChecker.signInWithPassword.mockResolvedValue({
    data: { session: null, user: null },
    error,
  });
const failsWith = (error: Error) => mockAuth.updateUser.mockResolvedValue({ data: {}, error });

const categoryOf = async () => {
  try {
    await changePassword(input);
  } catch (error) {
    return error instanceof AuthRepositoryError ? error.category : 'not-a-repository-error';
  }
  return 'no-error';
};

beforeEach(() => {
  jest.clearAllMocks();
  signedInAs(emailUser);
  checkPasses();
  mockChecker.signOut.mockResolvedValue({ error: null });
});

it('checks the current password, sends both passwords, revokes the check and keeps the session', async () => {
  mockAuth.updateUser.mockResolvedValue({ data: { user: {} }, error: null });
  await expect(changePassword(input)).resolves.toBeUndefined();
  expect(mockChecker.signInWithPassword).toHaveBeenCalledWith({
    email: 'me@example.com',
    password: 'old-secret',
  });
  expect(mockChecker.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(mockAuth.updateUser).toHaveBeenCalledWith({
    password: 'new-secret',
    current_password: 'old-secret',
  });
  expect(mockAuth.signOut).not.toHaveBeenCalled();
});

it('a wrong current password is refused by the app before anything changes', async () => {
  checkFails(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'));
  expect(await categoryOf()).toBe('wrong_current_password');
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
  expect(mockChecker.signOut).not.toHaveBeenCalled();
});

it.each([
  ['no answer', new AuthRetryableFetchError('Failed to fetch', 0), 'network'],
  ['rate limited', new AuthApiError('Too many', 429, 'over_request_rate_limit'), 'server_error'],
  ['any other refusal', new AuthApiError('Nope', 400, 'email_not_confirmed'), 'server_error'],
])('the check fails (%s) → %s, nothing changes', async (_label, error, expected) => {
  checkFails(error);
  expect(await categoryOf()).toBe(expected);
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
});

it('the check signing in as another user is refused and still revoked', async () => {
  checkPasses('someone-else');
  expect(await categoryOf()).toBe('server_error');
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
  expect(mockChecker.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('checks against the current address from the provider, not a stale stored one (email changed elsewhere)', async () => {
  signedInAs(emailUser, { ...emailUser, email: 'new@example.com' });
  mockAuth.updateUser.mockResolvedValue({ data: { user: {} }, error: null });
  await expect(changePassword(input)).resolves.toBeUndefined();
  expect(mockChecker.signInWithPassword).toHaveBeenCalledWith({
    email: 'new@example.com',
    password: 'old-secret',
  });
});

it.each([
  ['no answer', new AuthRetryableFetchError('Failed to fetch', 0), 'network'],
  ['a rejected session', new AuthApiError('gone', 403, 'session_not_found'), 'invalid_session'],
])(
  'the provider lookup fails (%s) → %s, nothing is checked or sent',
  async (_l, error, expected) => {
    mockAuth.getUser.mockResolvedValue({ data: { user: null }, error });
    expect(await categoryOf()).toBe(expected);
    expect(mockChecker.signInWithPassword).not.toHaveBeenCalled();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  },
);

it('a Google-only account may not change a password (FR-021): nothing is checked or sent', async () => {
  signedInAs({ ...emailUser, identities: [{ provider: 'google' }] });
  expect(await categoryOf()).toBe('not_allowed');
  expect(mockChecker.signInWithPassword).not.toHaveBeenCalled();
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
});

it('no session at all → invalid_session, nothing is checked or sent', async () => {
  mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  expect(await categoryOf()).toBe('invalid_session');
  expect(mockChecker.signInWithPassword).not.toHaveBeenCalled();
});

it.each([
  ['current_password_mismatch', 400, 'wrong_current_password'],
  ['current_password_required', 400, 'wrong_current_password'],
  ['invalid_credentials', 400, 'wrong_current_password'],
  ['same_password', 422, 'same_password'],
  ['weak_password', 422, 'weak_password'],
  ['session_not_found', 403, 'invalid_session'],
  ['bad_jwt', 401, 'invalid_session'],
  ['over_request_rate_limit', 429, 'server_error'],
  ['unexpected_failure', 500, 'server_error'],
  ['validation_failed', 422, 'server_error'],
])('provider %s (%i) → %s', async (code, status, expected) => {
  failsWith(new AuthApiError(code, status, code));
  expect(await categoryOf()).toBe(expected);
});

it('no answer at all → network', async () => {
  failsWith(new AuthRetryableFetchError('Failed to fetch', 0));
  expect(await categoryOf()).toBe('network');
});
