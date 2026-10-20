import { AuthApiError } from '@supabase/supabase-js';

import { resetPasswordErrorKey } from '@/features/auth/usePasswordReset';
import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';
import { AuthRepositoryError, completePasswordReset } from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T052 — an expired or already-used reset link shows a clear error with a "request new link"
 * option (spec.md US4 scenario 4). Jest mocks per ADR-020: the repository outcome and its copy;
 * `reset-password.tsx` offers the "request new link" action for exactly this key.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

async function failure() {
  const error = await completePasswordReset({ newPassword: 'new-secret' }).catch(
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(AuthRepositoryError);
  return error as AuthRepositoryError;
}

beforeEach(() => {
  fake.reset();
});

describe('expired or used reset link (T052)', () => {
  it('no recovery session → link_expired_or_used, password untouched', async () => {
    fake.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    const error = await failure();

    expect(error.category).toBe('link_expired_or_used');
    expect(resetPasswordErrorKey(error)).toBe('resetPassword.errors.linkExpired');
    expect(fake.auth.updateUser).not.toHaveBeenCalled();
  });

  it('recovery session the server no longer accepts → link_expired_or_used', async () => {
    const user = emailUser();
    fake.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'recovery', user } },
      error: null,
    });
    fake.auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('Session not found', 403, 'session_not_found'),
    });

    expect((await failure()).category).toBe('link_expired_or_used');
  });

  it('the error and the "request new link" action have Arabic and English copy', () => {
    for (const locale of [authEn, authAr]) {
      expect(locale.resetPassword.errors.linkExpired.trim()).toBeTruthy();
      expect(locale.resetPassword.requestNewLink.trim()).toBeTruthy();
    }
    expect(authAr.resetPassword.errors.linkExpired).not.toBe(authEn.resetPassword.errors.linkExpired);
  });
});
