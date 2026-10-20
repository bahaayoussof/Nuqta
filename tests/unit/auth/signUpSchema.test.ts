import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  signUpSchema,
  zodFormResolver,
} from '@/features/auth/schemas';

/**
 * T035 — sign-up Zod schema (plan.md §Forms, FR-018–FR-020): email well-formed, password meets
 * the provider minimum, confirmation equals password, display name required.
 */

const valid = {
  displayName: 'Person',
  email: 'person@example.com',
  password: 'secret1',
  passwordConfirmation: 'secret1',
};

function errorFor(values: Record<string, string>, field: string) {
  const result = signUpSchema.safeParse(values);
  expect(result.success).toBe(false);
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path.join('.') === field)?.message;
}

describe('signUpSchema (T035)', () => {
  it('accepts valid input and trims display name and email', () => {
    const result = signUpSchema.parse({
      ...valid,
      displayName: '  Person ',
      email: ' person@example.com ',
    });

    expect(result).toEqual(valid);
  });

  it.each(['', 'not-an-email', 'person@', '@example.com'])('rejects email %j', (email) => {
    expect(errorFor({ ...valid, email }, 'email')).toMatch(
      /^signUp\.errors\.email(Required|Invalid)$/,
    );
  });

  it('rejects a password shorter than the provider minimum and accepts exactly the minimum', () => {
    const short = 'a'.repeat(PASSWORD_MIN_LENGTH - 1);
    const exact = 'a'.repeat(PASSWORD_MIN_LENGTH);

    expect(errorFor({ ...valid, password: short, passwordConfirmation: short }, 'password')).toBe(
      'signUp.errors.passwordTooShort',
    );
    expect(
      signUpSchema.safeParse({ ...valid, password: exact, passwordConfirmation: exact }).success,
    ).toBe(true);
  });

  it('adds no complexity rule beyond the minimum length (FR-018)', () => {
    expect(
      signUpSchema.safeParse({ ...valid, password: 'aaaaaa', passwordConfirmation: 'aaaaaa' })
        .success,
    ).toBe(true);
  });

  it('requires the confirmation to equal the password', () => {
    expect(errorFor({ ...valid, passwordConfirmation: 'secret2' }, 'passwordConfirmation')).toBe(
      'signUp.errors.passwordMismatch',
    );
  });

  it.each(['', '   '])('requires a non-empty display name (%j)', (displayName) => {
    expect(errorFor({ ...valid, displayName }, 'displayName')).toBe(
      'signUp.errors.displayNameRequired',
    );
  });

  it('caps the display name length', () => {
    expect(
      errorFor({ ...valid, displayName: 'a'.repeat(DISPLAY_NAME_MAX_LENGTH + 1) }, 'displayName'),
    ).toBe('signUp.errors.displayNameTooLong');
  });
});

describe('zodFormResolver', () => {
  const resolve = zodFormResolver(signUpSchema);

  it('returns parsed values and no errors for valid input', async () => {
    expect(await resolve(valid, undefined, {} as never)).toEqual({ values: valid, errors: {} });
  });

  it('returns one error per field, keyed by field name, with the i18n key as message', async () => {
    const result = await resolve({ ...valid, email: '', displayName: '' }, undefined, {} as never);

    expect(result.values).toEqual({});
    expect(result.errors).toEqual({
      email: { type: 'too_small', message: 'signUp.errors.emailRequired' },
      displayName: { type: 'too_small', message: 'signUp.errors.displayNameRequired' },
    });
  });
});
