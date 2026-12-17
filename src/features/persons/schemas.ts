import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { defaultCountry, isValidPhone, parsePhone, toE164, type CountryCode } from '@/lib/phone';
import { zodFormResolver } from '@/lib/zodFormResolver';
import type { PersonInput } from '@/types/persons';

/** research R4 — mirrored by the `persons.name` check constraint. */
export const PERSON_NAME_MAX_LENGTH = 100;

/** research R17 — mirrored by the `persons.relationship` / `persons.notes` check constraints. */
export const PERSON_RELATIONSHIP_MAX_LENGTH = 50;
export const PERSON_NOTES_MAX_LENGTH = 500;

/** Optional free text: trimmed (inner line breaks kept), empty → `null`, over `max` → `message`. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? null : value));

/**
 * Add/Edit Person (data-model.md §Validation). Messages are i18next keys in the `persons`
 * namespace. Output is the `PersonInput` the repository stores: trimmed name, phone in E.164
 * (read with the chosen country) or `null`. An invalid phone blocks the save.
 */
export const personSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'form.nameRequired')
      .max(PERSON_NAME_MAX_LENGTH, 'form.nameTooLong'),
    phone: z.string().trim(),
    phoneCountry: z.string(),
    relationship: optionalText(PERSON_RELATIONSHIP_MAX_LENGTH, 'form.relationshipTooLong'),
    notes: optionalText(PERSON_NOTES_MAX_LENGTH, 'form.notesTooLong'),
  })
  .superRefine(({ phone, phoneCountry }, ctx) => {
    if (phone !== '' && !isValidPhone(phone, phoneCountry as CountryCode)) {
      ctx.addIssue({ code: 'custom', path: ['phone'], message: 'form.phoneInvalid' });
    }
  })
  .transform(({ phone, phoneCountry, ...rest }) => ({
    ...rest,
    phone: phone === '' ? null : toE164(phone, phoneCountry as CountryCode),
  })) satisfies z.ZodType<PersonInput, z.ZodTypeDef, unknown>;

/** Raw form values (strings) before parsing. */
export interface PersonFormValues {
  name: string;
  phone: string;
  phoneCountry: CountryCode;
  relationship: string;
  notes: string;
}

/** Form values of a stored person: the phone as stored, its country from the `+` code if any. */
export function personFormValues(person: {
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
}): PersonFormValues {
  const phone = person.phone ?? '';
  return {
    name: person.name,
    phone,
    phoneCountry: (phone && parsePhone(phone)?.country) || defaultCountry(),
    relationship: person.relationship ?? '',
    notes: person.notes ?? '',
  };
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
  // `onTouched`: a field shows its error once left (blur), then updates as it is fixed.
  mode: 'onTouched' as const,
};

/** An empty Add Person form; the phone country is the device region. */
export const emptyPersonValues = (): PersonFormValues => ({
  name: '',
  phone: '',
  phoneCountry: defaultCountry(),
  relationship: '',
  notes: '',
});
