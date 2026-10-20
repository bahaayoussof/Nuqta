import { createFormControl } from 'react-hook-form';

import { signUpFormOptions, type SignUpValues } from '@/features/auth/schemas';
import { signUpWithPassword } from '@/services/auth/authRepository';

import { fake } from '../../helpers/fakeAuthBackend';

/**
 * T032 — mismatched password/confirmation blocks submission (spec.md US2 scenario 5, FR-019).
 * Drives React Hook Form's real submit pipeline with the sign-up screen's own form options and
 * the repository call the screen submits to, against Jest mocks (ADR-020: no renderer installed,
 * so the screen itself is not rendered).
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

async function submit(values: SignUpValues) {
  const form = createFormControl<SignUpValues>(signUpFormOptions);
  for (const [name, value] of Object.entries(values)) {
    form.setValue(name as keyof SignUpValues, value);
  }
  await form.handleSubmit((parsed) => signUpWithPassword(parsed))();
  return form;
}

const valid = {
  displayName: 'Form Name',
  email: 'new@example.com',
  password: 'secret1',
  passwordConfirmation: 'secret1',
};

beforeEach(() => {
  fake.reset();
});

describe('sign-up validation (T032)', () => {
  it('mismatched confirmation: inline error on the confirmation field, no account created', async () => {
    const form = await submit({ ...valid, passwordConfirmation: 'secret2' });

    expect(form.getFieldState('passwordConfirmation').error?.message).toBe(
      'signUp.errors.passwordMismatch',
    );
    expect(fake.auth.signUp).not.toHaveBeenCalled();
  });

  it('password below the provider minimum: inline error, no account created (scenario 6)', async () => {
    const form = await submit({ ...valid, password: 'abc', passwordConfirmation: 'abc' });

    expect(form.getFieldState('password').error?.message).toBe('signUp.errors.passwordTooShort');
    expect(fake.auth.signUp).not.toHaveBeenCalled();
  });

  it('matching valid input reaches sign-up exactly once', async () => {
    const form = await submit(valid);

    expect(form.getFieldState('passwordConfirmation').error).toBeUndefined();
    expect(fake.auth.signUp).toHaveBeenCalledTimes(1);
  });
});
