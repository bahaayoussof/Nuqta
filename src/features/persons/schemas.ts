import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { zodFormResolver } from '@/features/auth/schemas';
import type { PersonInput } from '@/types/persons';

/** research R4 — mirrored by the `persons.name` check constraint. */
export const PERSON_NAME_MAX_LENGTH = 100;

/** research R17 — mirrored by the `persons.relationship` / `persons.notes` check constraints. */
export const PERSON_RELATIONSHIP_MAX_LENGTH = 50;
export const PERSON_NOTES_MAX_LENGTH = 500;

/** research R5 — mirrored by the `persons.phone` check constraint. */
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

/** Optional free text: trimmed (inner line breaks kept), empty → `null`, over `max` → `message`. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? null : value));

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
  relationship: optionalText(PERSON_RELATIONSHIP_MAX_LENGTH, 'form.relationshipTooLong'),
  notes: optionalText(PERSON_NOTES_MAX_LENGTH, 'form.notesTooLong'),
}) satisfies z.ZodType<PersonInput, z.ZodTypeDef, unknown>;

/** Raw form values (strings) before parsing. */
export interface PersonFormValues {
  name: string;
  phone: string;
  relationship: string;
  notes: string;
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
  defaultValues: { name: '', phone: '', relationship: '', notes: '' } satisfies PersonFormValues,
};
