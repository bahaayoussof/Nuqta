import { AuthApiError } from '@supabase/supabase-js';
import { createFormControl } from 'react-hook-form';

import { resetPasswordFormOptions, type ResetPasswordValues } from '@/features/auth/schemas';
import { resetPasswordErrorKey } from '@/features/auth/usePasswordReset';
import {
  AuthRepositoryError,
  completePasswordReset,
  signInWithPassword,
} from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T051 — completing the reset with a valid link sets the new password, and a later sign-in works
 * with it (spec.md US4 scenario 3, FR-004/FR-019). Jest mocks per ADR-020; the recovery session
 * the link establishes is simulated (its exchange belongs to the callback route, T059).
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = emailUser({ email: 'forgot@example.com' });

beforeEach(() => {
  fake.reset();
  fake.passwordAccounts.set('forgot@example.com', { password: 'old-secret', user });
  // The recovery link opened on this device established a session.
  fake.auth.getSession.mockResolvedValue({
    data: { session: { access_token: 'recovery', user } },
    error: null,
  });
  fake.auth.updateUser.mockImplementation(async ({ password }: { password: string }) => {
    fake.passwordAccounts.set('forgot@example.com', { password, user });
    return { data: { user }, error: null };
  });
});

async function submit(values: ResetPasswordValues) {
  const form = createFormControl<ResetPasswordValues>(resetPasswordFormOptions);
  for (const [name, value] of Object.entries(values)) {
    form.setValue(name as keyof ResetPasswordValues, value);
  }
  await form.handleSubmit(({ newPassword }) => completePasswordReset({ newPassword }))();
  return form;
}

describe('reset password (T051)', () => {
  it('sets the new password, ends the recovery session, and sign-in works with it', async () => {
    await submit({ newPassword: 'new-secret', passwordConfirmation: 'new-secret' });

    expect(fake.auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret' });
    // The user signs in with the new password rather than staying in the recovery session.
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });

    await expect(
      signInWithPassword({ email: 'forgot@example.com', password: 'old-secret' }),
    ).rejects.toMatchObject({ category: 'invalid_credentials' });
    const result = await signInWithPassword({ email: 'forgot@example.com', password: 'new-secret' });
    expect(result.session.user.id).toBe(user.id);
  });

  it.each([
    [{ newPassword: 'new-secret', passwordConfirmation: 'other' }, 'passwordConfirmation', 'resetPassword.errors.passwordMismatch'],
    [{ newPassword: 'abc', passwordConfirmation: 'abc' }, 'newPassword', 'resetPassword.errors.passwordTooShort'],
  ] as const)('invalid form → inline %s error, password unchanged (T053)', async (values, field, key) => {
    const form = await submit(values);

    expect(form.getFieldState(field).error?.message).toBe(key);
    expect(fake.auth.updateUser).not.toHaveBeenCalled();
  });

  it.each(['weak_password', 'same_password'])(
    'password rejected by the provider (%s) → weak_password, still in the reset flow',
    async (code) => {
      fake.auth.updateUser.mockResolvedValueOnce({
        data: { user: null },
        error: new AuthApiError('Password rejected', 422, code),
      });

      const error = await completePasswordReset({ newPassword: 'new-secret' }).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(AuthRepositoryError);
      expect((error as AuthRepositoryError).category).toBe('weak_password');
      expect(resetPasswordErrorKey(error)).toBe('resetPassword.errors.weakPassword');
      expect(fake.auth.signOut).not.toHaveBeenCalled();
    },
  );
});
