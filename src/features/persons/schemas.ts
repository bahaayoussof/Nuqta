import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { zodFormResolver } from '@/features/auth/schemas';
import type { PersonInput } from '@/types/persons';

/** research R4 — mirrored by the `persons.name` check constraint. */
export const PERSON_NAME_MAX_LENGTH = 100;

/** research R5 — mirrored by the `persons.phone` check constraint. */
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

/** Arabic-Indic (٠–٩) and Extended Arabic-Indic (۰–۹) digits → ASCII; Arabic keyboards emit them. */
export function toAsciiDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/**
 * Add/Edit Person (data-model.md §Validation). Messages are i18next keys in the `persons`
 * namespace. Output is the `PersonInput` the repository stores: trimmed name, normalized phone
 * or `null`.
 */
export const personSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'form.nameRequired')
    .max(PERSON_NAME_MAX_LENGTH, 'form.nameTooLong'),
  phone: z
    .string()
    .transform((value) => toAsciiDigits(value).replace(/[\s()-]/g, ''))
    .refine((value) => value === '' || PHONE_PATTERN.test(value), 'form.phoneInvalid')
    .transform((value) => (value === '' ? null : value)),
}) satisfies z.ZodType<PersonInput, z.ZodTypeDef, unknown>;

/** Raw form values (strings) before parsing. */
export interface PersonFormValues {
  name: string;
  phone: string;
}

/**
 * React Hook Form options of the Add/Edit Person form, shared with its tests. The form edits
 * strings; the resolver hands `onSubmit` the parsed `PersonInput` (`zodFormResolver` returns the
 * schema output at runtime — only its declared type assumes input = output).
 */
export const personFormOptions = {
  resolver: zodFormResolver(personSchema) as unknown as Resolver<
    PersonFormValues,
    unknown,
    PersonInput
  >,
  defaultValues: { name: '', phone: '' } satisfies PersonFormValues,
};
