import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { cleanName, nameProblem, type NameProblem } from '@/lib/names';
import { defaultCountry, isValidPhone, parsePhone, toE164, type CountryCode } from '@/lib/phone';
import { zodFormResolver } from '@/lib/zodFormResolver';
import {
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_RELATIONSHIP_MAX_LENGTH,
  type PersonInput,
} from '@/types/persons';

/** The form limits, one source: the types own them, the schema re-exports them. */
export { PERSON_NAME_MAX_LENGTH, PERSON_NOTES_MAX_LENGTH, PERSON_RELATIONSHIP_MAX_LENGTH };

/** Optional free text: trimmed (inner line breaks kept), empty → `null`, over `max` → `message`. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? null : value));

const NAME_MESSAGE: Record<NameProblem, string> = {
  required: 'form.nameRequired',
  symbols: 'form.nameSymbols',
  tooShort: 'form.nameTooShort',
};

/**
 * The name field: cleaned (`cleanName`), required, at most 100 characters, and held to the name
 * rule (`lib/names`: 2 letters at least, no symbols but `/ ( ) &`). `keptName` is the stored name of the person
 * being edited: saving it unchanged skips the rule, so an older name that breaks it still saves.
 */
function nameField(keptName?: string) {
  const kept = keptName === undefined ? undefined : cleanName(keptName);
  return z
    .string()
    .transform((value) => cleanName(value))
    .superRefine((name, ctx) => {
      if (name.length > PERSON_NAME_MAX_LENGTH) {
        ctx.addIssue({ code: 'custom', message: 'form.nameTooLong' });
        return;
      }
      const problem = nameProblem(name, 'person');
      if (problem === null || (problem !== 'required' && name === kept)) return;
      ctx.addIssue({ code: 'custom', message: NAME_MESSAGE[problem] });
    });
}

/**
 * Add/Edit Person (data-model.md §Validation). Messages are i18next keys in the `persons`
 * namespace. Output is the `PersonInput` the repository stores: cleaned name, phone in E.164
 * (read with the chosen country) or `null`. An invalid phone blocks the save. `keptName`: see
 * `nameField`.
 */
export const makePersonSchema = (keptName?: string) =>
  z
    .object({
      name: nameField(keptName),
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
    })) satisfies z.ZodType<PersonInput, unknown>;

/** The Add Person schema: every name is held to the rule. */
export const personSchema = makePersonSchema();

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

/** React Hook Form options of a form that parses with `schema`. */
const formOptions = (schema: ReturnType<typeof makePersonSchema>) => ({
  resolver: zodFormResolver(schema) as unknown as Resolver<PersonFormValues, unknown, PersonInput>,
  // `onTouched`: a field shows its error once left (blur), then updates as it is fixed.
  mode: 'onTouched' as const,
});

/**
 * React Hook Form options of the Add Person form, shared with its tests. The form edits
 * strings; the resolver hands `onSubmit` the parsed `PersonInput` (`zodFormResolver` returns the
 * schema output at runtime — only its declared type assumes input = output).
 */
export const personFormOptions = formOptions(personSchema);

/** The Edit Person form's options: the person's stored name saves unchanged (`nameField`). */
export const personEditFormOptions = (storedName: string) =>
  formOptions(makePersonSchema(storedName));

/** An empty Add Person form (or with a name already typed); the phone country is the device region. */
export const emptyPersonValues = (name = ''): PersonFormValues => ({
  name,
  phone: '',
  phoneCountry: defaultCountry(),
  relationship: '',
  notes: '',
});
