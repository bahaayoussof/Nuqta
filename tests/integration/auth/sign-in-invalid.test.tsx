import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { signInErrorKey } from '@/features/auth/useAuth';
import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';
import { AuthRepositoryError, signInWithPassword } from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T045 — a non-matching email/password combination shows one generic error that does not reveal
 * whether the email is registered (spec.md US3 scenario 2, FR-003). Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

async function failure(email: string, password: string) {
  const error = await signInWithPassword({ email, password }).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthRepositoryError);
  return error as AuthRepositoryError;
}

beforeEach(() => {
  fake.reset();
  fake.passwordAccounts.set('known@example.com', {
    password: 'secret1',
    user: emailUser({ email: 'known@example.com' }),
  });
});

describe('invalid sign-in (T045)', () => {
  it('unknown email and wrong password are indistinguishable', async () => {
    const unknown = await failure('nobody@example.com', 'secret1');
    const wrong = await failure('known@example.com', 'wrong-password');

    expect(unknown.category).toBe('invalid_credentials');
    expect(wrong.category).toBe('invalid_credentials');
    expect(signInErrorKey(unknown)).toBe(signInErrorKey(wrong));
    expect(signInErrorKey(unknown)).toBe('signIn.errors.invalidCredentials');
    // Nothing signed in, no profile created.
    expect(fake.rows.size).toBe(0);
  });

  it('an unconfirmed email reads the same as wrong credentials (no existence signal)', async () => {
    fake.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: new AuthApiError('Email not confirmed', 400, 'email_not_confirmed'),
    });

    expect((await failure('pending@example.com', 'secret1')).category).toBe('invalid_credentials');
  });

  it('the generic message names neither the email nor the password as the wrong part', () => {
    for (const copy of [authEn.signIn.errors.invalidCredentials, authAr.signIn.errors.invalidCredentials]) {
      expect(copy.trim()).toBeTruthy();
    }
    expect(authEn.signIn.errors.invalidCredentials).toBe('The email or password is incorrect.');
  });

  it.each([
    [new AuthRetryableFetchError('Network request failed', 0), 'network', 'signIn.errors.network'],
    [new AuthApiError('Internal error', 500, 'unexpected_failure'), 'server_error', 'signIn.errors.generic'],
    [new AuthApiError('Too many requests', 429, 'over_request_rate_limit'), 'server_error', 'signIn.errors.generic'],
  ] as const)('%s → %s, not invalid_credentials', async (backendError, category, key) => {
    fake.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: backendError,
    });

    const error = await failure('known@example.com', 'secret1');

    expect(error.category).toBe(category);
    expect(signInErrorKey(error)).toBe(key);
  });
});
