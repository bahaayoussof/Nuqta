import {
  emailChangeSchema,
  nameChangeSchema,
  passwordChangeSchema,
  signUpSchema,
} from '@/features/auth/schemas';

/** 012 T022 + T028 + T036 — the name, password-change and email-change rules (data-model.md). */

const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error!.issues[0]!.message;

describe('nameChangeSchema', () => {
  it.each([
    ['', 'signUp.errors.displayNameRequired'],
    ['    ', 'signUp.errors.displayNameRequired'],
    ['a'.repeat(101), 'signUp.errors.displayNameTooLong'],
  ])('%j is refused with %s', (displayName, key) => {
    expect(firstMessage(nameChangeSchema.safeParse({ displayName }))).toBe(key);
  });

  it('accepts 100 characters and trims', () => {
    expect(nameChangeSchema.safeParse({ displayName: 'a'.repeat(100) }).success).toBe(true);
    expect(nameChangeSchema.parse({ displayName: '  سارة  ' }).displayName).toBe('سارة');
  });

  it('sign-up keeps the same name rule', () => {
    const base = { email: 'a@b.co', password: 'secret1', passwordConfirmation: 'secret1' };
    expect(firstMessage(signUpSchema.safeParse({ ...base, displayName: ' ' }))).toBe(
      'signUp.errors.displayNameRequired',
    );
    expect(signUpSchema.safeParse({ ...base, displayName: 'Ali' }).success).toBe(true);
  });
});

describe('passwordChangeSchema', () => {
  const valid = { currentPassword: 'old', newPassword: 'secret1', passwordConfirmation: 'secret1' };

  it('accepts a valid change', () => {
    expect(passwordChangeSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    [{ currentPassword: '' }, 'account.passwordEdit.errors.currentRequired'],
    [{ newPassword: '12345', passwordConfirmation: '12345' }, 'signUp.errors.passwordTooShort'],
    [{ passwordConfirmation: 'secret2' }, 'signUp.errors.passwordMismatch'],
  ])('%j → %s', (change, key) => {
    expect(firstMessage(passwordChangeSchema.safeParse({ ...valid, ...change }))).toBe(key);
  });
});

describe('emailChangeSchema', () => {
  const schema = emailChangeSchema('Old@Example.com');

  it.each([
    ['', 'signUp.errors.emailRequired'],
    ['not-an-email', 'signUp.errors.emailInvalid'],
    ['old@example.com', 'account.emailEdit.errors.same'],
    ['  OLD@EXAMPLE.COM ', 'account.emailEdit.errors.same'],
  ])('%j → %s', (email, key) => {
    expect(firstMessage(schema.safeParse({ email }))).toBe(key);
  });

  it('accepts a different, well-formed address and trims it', () => {
    expect(schema.parse({ email: '  new@example.com ' }).email).toBe('new@example.com');
  });
});
