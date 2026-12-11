import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { AuthRepositoryError, changePassword } from '@/services/auth/authRepository';

/**
 * 012 T030 — changePassword (research R8, contracts/auth-repository.md): each provider error maps to
 * its category; success keeps the session (`signOut` is never called). An unknown 4xx is
 * `server_error`, never `invalid_session`, so it cannot pause sync by mistake.
 */

const mockAuth = { updateUser: jest.fn(), signOut: jest.fn() };
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
  },
}));

const input = { currentPassword: 'old-secret', newPassword: 'new-secret' };

const failsWith = (error: Error) => mockAuth.updateUser.mockResolvedValue({ data: {}, error });

const categoryOf = async () => {
  try {
    await changePassword(input);
  } catch (error) {
    return error instanceof AuthRepositoryError ? error.category : 'not-a-repository-error';
  }
  return 'no-error';
};

beforeEach(() => jest.clearAllMocks());

it('sends the new and the current password, and keeps the session on success', async () => {
  mockAuth.updateUser.mockResolvedValue({ data: { user: {} }, error: null });
  await expect(changePassword(input)).resolves.toBeUndefined();
  expect(mockAuth.updateUser).toHaveBeenCalledWith({
    password: 'new-secret',
    current_password: 'old-secret',
  });
  expect(mockAuth.signOut).not.toHaveBeenCalled();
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
