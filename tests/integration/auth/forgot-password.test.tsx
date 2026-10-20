import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { createFormControl } from 'react-hook-form';

import { forgotPasswordFormOptions, type ForgotPasswordValues } from '@/features/auth/schemas';
import { forgotPasswordErrorKey } from '@/features/auth/usePasswordReset';
import { AuthRepositoryError, requestPasswordReset } from '@/services/auth/authRepository';

import { fake } from '../../helpers/fakeAuthBackend';

/**
 * T050 — the forgot-password request answers identically for a known and an unknown email
 * (spec.md US4 scenarios 1–2, FR-004/FR-025). Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

async function outcome(email: string) {
  return requestPasswordReset({ email }).then(
    (value) => ({ ok: true, value }),
    (error: unknown) => ({ ok: false, value: error }),
  );
}

beforeEach(() => {
  fake.reset();
});

describe('forgot-password request (T050)', () => {
  it('known and unknown email get the same outcome, with the app redirect', async () => {
    // Supabase itself answers 200 for an unknown email; an answer about the email must not leak either.
    const known = await outcome('known@example.com');
    fake.auth.resetPasswordForEmail.mockResolvedValueOnce({
      data: null,
      error: new AuthApiError('User not found', 400, 'user_not_found'),
    });
    const unknown = await outcome('nobody@example.com');

    expect(known).toEqual({ ok: true, value: undefined });
    expect(unknown).toEqual(known);
    expect(fake.auth.resetPasswordForEmail).toHaveBeenCalledWith('known@example.com', {
      redirectTo: 'nuqta://callback',
    });
  });

  it.each([
    [new AuthRetryableFetchError('Network request failed', 0), 'network', 'forgotPassword.errors.network'],
    [new AuthApiError('Internal error', 500, 'unexpected_failure'), 'server_error', 'forgotPassword.errors.generic'],
    [new AuthApiError('Rate limit', 429, 'over_email_send_rate_limit'), 'server_error', 'forgotPassword.errors.generic'],
  ] as const)('request not answered (%s) → %s', async (backendError, category, key) => {
    fake.auth.resetPasswordForEmail.mockResolvedValueOnce({ data: null, error: backendError });

    const { ok, value } = await outcome('known@example.com');

    expect(ok).toBe(false);
    expect((value as AuthRepositoryError).category).toBe(category);
    expect(forgotPasswordErrorKey(value)).toBe(key);
  });

  it('a malformed email is stopped by the form (T053), no request', async () => {
    const form = createFormControl<ForgotPasswordValues>(forgotPasswordFormOptions);
    form.setValue('email', 'not-an-email');

    await form.handleSubmit((values) => requestPasswordReset(values))();

    expect(form.getFieldState('email').error?.message).toBe('forgotPassword.errors.emailInvalid');
    expect(fake.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});
