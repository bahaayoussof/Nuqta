import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { AuthRepositoryError, requestEmailChange } from '@/services/auth/authRepository';

/**
 * 012 T038 — requestEmailChange (research R7, contracts/auth-repository.md): each provider error maps
 * to its category; success returns the pending address and writes nothing to `profiles` (R6).
 */

const mockAuth = { getSession: jest.fn(), updateUser: jest.fn() };
const mockFrom = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

const failsWith = (error: Error) => mockAuth.updateUser.mockResolvedValue({ data: {}, error });

const categoryOf = async () => {
  try {
    await requestEmailChange('new@example.com');
  } catch (error) {
    return error instanceof AuthRepositoryError ? error.category : 'not-a-repository-error';
  }
  return 'no-error';
};

const signedInWith = (...providers: string[]) =>
  mockAuth.getSession.mockResolvedValue({
    data: {
      session: { user: { id: 'user-1', identities: providers.map((p) => ({ provider: p })) } },
    },
    error: null,
  });

beforeEach(() => {
  jest.clearAllMocks();
  signedInWith('email');
});

it.each([[['google']], [['google', 'email']], [[]]])(
  'an account signed in with %j may not change its email (FR-014): nothing is sent',
  async (providers) => {
    signedInWith(...providers);
    expect(await categoryOf()).toBe('not_allowed');
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  },
);

it('asks for the change with the app redirect, returns the pending address, writes no profile', async () => {
  mockAuth.updateUser.mockResolvedValue({
    data: { user: { email: 'old@example.com', new_email: 'new@example.com' } },
    error: null,
  });
  await expect(requestEmailChange('new@example.com')).resolves.toEqual({
    pendingEmail: 'new@example.com',
  });
  expect(mockAuth.updateUser).toHaveBeenCalledWith(
    { email: 'new@example.com' },
    { emailRedirectTo: 'nuqta://callback' },
  );
  expect(mockFrom).not.toHaveBeenCalled();
});

it.each([
  ['email_exists', 422, 'email_in_use'],
  ['email_address_invalid', 400, 'email_invalid'],
  ['validation_failed', 422, 'email_invalid'],
  ['over_email_send_rate_limit', 429, 'rate_limited'],
  ['over_request_rate_limit', 429, 'rate_limited'],
  ['session_not_found', 403, 'invalid_session'],
  ['bad_jwt', 401, 'invalid_session'],
  ['unexpected_failure', 500, 'server_error'],
  ['email_address_not_authorized', 400, 'server_error'],
])('provider %s (%i) → %s', async (code, status, expected) => {
  failsWith(new AuthApiError(code, status, code));
  expect(await categoryOf()).toBe(expected);
});

it('no answer at all → network', async () => {
  failsWith(new AuthRetryableFetchError('Failed to fetch', 0));
  expect(await categoryOf()).toBe('network');
});
