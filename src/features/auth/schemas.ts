import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import { z } from 'zod';

/**
 * Zod schemas for the auth forms (plan.md §Forms). They hold format-level checks only; Supabase
 * Auth stays authoritative for password acceptance (FR-018) and its rejection is shown as the
 * form's error. Every message is an i18next key in the `auth` namespace, never display text.
 */

/**
 * Supabase Auth's default minimum password length. Mirrors the provider setting so an obviously
 * short password is caught before submitting; it adds no complexity rule of its own (FR-018).
 */
export const PASSWORD_MIN_LENGTH = 6;

export const DISPLAY_NAME_MAX_LENGTH = 100;

export const signUpSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'signUp.errors.displayNameRequired')
      .max(DISPLAY_NAME_MAX_LENGTH, 'signUp.errors.displayNameTooLong'),
    email: z
      .string()
      .trim()
      .min(1, 'signUp.errors.emailRequired')
      .email('signUp.errors.emailInvalid'),
    password: z.string().min(PASSWORD_MIN_LENGTH, 'signUp.errors.passwordTooShort'),
    passwordConfirmation: z.string(),
  })
  .refine((values) => values.passwordConfirmation === values.password, {
    path: ['passwordConfirmation'],
    message: 'signUp.errors.passwordMismatch',
  });

export type SignUpValues = z.infer<typeof signUpSchema>;

/**
 * React Hook Form resolver for a Zod schema: the first issue per field becomes that field's error
 * (`message` is the i18next key). A few lines instead of adding `@hookform/resolvers`.
 */
export function zodFormResolver<T extends FieldValues>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): Resolver<T> {
  return async (values) => {
    const result = schema.safeParse(values);
    if (result.success) {
      return { values: result.data, errors: {} };
    }

    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      errors[issue.path.join('.')] ??= { type: issue.code, message: issue.message };
    }
    return { values: {}, errors: errors as FieldErrors<T> };
  };
}

/** React Hook Form options of the sign-up screen, shared with its tests. */
export const signUpFormOptions = {
  resolver: zodFormResolver(signUpSchema),
  defaultValues: { displayName: '', email: '', password: '', passwordConfirmation: '' },
};

/** Sign-in (plan.md §Forms): the password is only required here; Supabase checks it. */
export const signInSchema = z.object({
  email: z.string().trim().min(1, 'signIn.errors.emailRequired').email('signIn.errors.emailInvalid'),
  password: z.string().min(1, 'signIn.errors.passwordRequired'),
});

export type SignInValues = z.infer<typeof signInSchema>;

export const signInFormOptions = {
  resolver: zodFormResolver(signInSchema),
  defaultValues: { email: '', password: '' },
};

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'forgotPassword.errors.emailRequired')
    .email('forgotPassword.errors.emailInvalid'),
});

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const forgotPasswordFormOptions = {
  resolver: zodFormResolver(forgotPasswordSchema),
  defaultValues: { email: '' },
};

/** Reset-password completion: the same password/confirmation rules as sign-up (FR-018, FR-019). */
export const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(PASSWORD_MIN_LENGTH, 'resetPassword.errors.passwordTooShort'),
    passwordConfirmation: z.string(),
  })
  .refine((values) => values.passwordConfirmation === values.newPassword, {
    path: ['passwordConfirmation'],
    message: 'resetPassword.errors.passwordMismatch',
  });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const resetPasswordFormOptions = {
  resolver: zodFormResolver(resetPasswordSchema),
  defaultValues: { newPassword: '', passwordConfirmation: '' },
};
