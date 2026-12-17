import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { z } from 'zod';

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
