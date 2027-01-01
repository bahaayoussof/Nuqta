import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { zodFormResolver } from '@/lib/zodFormResolver';
import { parseIsoDate } from '@/lib/dates';
import {
  OCCASION_NOTES_MAX_LENGTH,
  OCCASION_TITLE_MAX_LENGTH,
  OCCASION_TYPES,
  type OccasionInput,
} from '@/types/occasions';

/** The form limits, one source: the types own them, the schema re-exports them. */
export { OCCASION_NOTES_MAX_LENGTH, OCCASION_TITLE_MAX_LENGTH };

/**
 * Add/Edit Occasion (data-model.md §Validation). Messages are i18next keys in the `occasions`
 * namespace. The date is optional and only ever produced by the picker as `YYYY-MM-DD`.
 *
 * The type is no longer asked for or shown (Zaki, Jan 1; replaces FR-005a). The column stays, for
 * backups, sheets and older versions: a new occasion is `other`, an edit keeps what it had.
 */
export const occasionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'form.titleRequired')
    .max(OCCASION_TITLE_MAX_LENGTH, 'form.titleTooLong'),
  type: z.enum(OCCASION_TYPES),
  date: z
    .string()
    .refine((value) => value === '' || parseIsoDate(value) !== null)
    .transform((value) => (value === '' ? null : value)),
  notes: z
    .string()
    .trim()
    .max(OCCASION_NOTES_MAX_LENGTH, 'form.notesTooLong')
    .transform((value) => (value === '' ? null : value)),
}) satisfies z.ZodType<OccasionInput, unknown>;

/** Raw form values (strings) before parsing; `type` has no field. */
export interface OccasionFormValues {
  title: string;
  type: string;
  date: string;
  notes: string;
}

/** React Hook Form options of the Add/Edit Occasion form (same pattern as `personFormOptions`). */
export const occasionFormOptions = {
  resolver: zodFormResolver(occasionSchema) as unknown as Resolver<
    OccasionFormValues,
    unknown,
    OccasionInput
  >,
  defaultValues: { title: '', type: 'other', date: '', notes: '' } satisfies OccasionFormValues,
};
