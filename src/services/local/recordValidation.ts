// Row validation for a backup about to be merged (audit M5/L9): every incoming row must pass the
// same limits the forms enforce (lengths, the occasion type, the direction, the amount range, real
// dates) before the merge writes anything. A row that breaks them stops the merge with
// `invalid_data` — nothing is written, nothing is deleted. The phone is not validated: it is a
// display value, and an old build's format must not block a merge.
import { z } from 'zod';

import { parseIsoDate } from '@/lib/dates';
import { OCCASION_TYPES } from '@/types/occasions';
import {
  OCCASION_NOTES_MAX_LENGTH,
  OCCASION_TITLE_MAX_LENGTH,
} from '@/types/occasions';
import {
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_RELATIONSHIP_MAX_LENGTH,
} from '@/types/persons';
import {
  TRANSACTION_AMOUNT_MAX_MINOR,
  TRANSACTION_AMOUNT_MIN_MINOR,
  TRANSACTION_NOTE_MAX_LENGTH,
} from '@/types/transactions';

import { LocalStoreError } from './db';
import type { RecordTable } from './schema';

const isoDate = z.string().refine((value) => parseIsoDate(value) !== null);
const stamp = z.string().min(1);

const personRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(PERSON_NAME_MAX_LENGTH),
  phone: z.string().nullable(),
  relationship: z.string().max(PERSON_RELATIONSHIP_MAX_LENGTH).nullable(),
  notes: z.string().max(PERSON_NOTES_MAX_LENGTH).nullable(),
  archived_at: z.string().nullable(),
  created_at: stamp,
  updated_at: stamp,
});

const occasionRowSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(OCCASION_TITLE_MAX_LENGTH),
  type: z.enum(OCCASION_TYPES),
  occasion_date: isoDate.nullable(),
  notes: z.string().max(OCCASION_NOTES_MAX_LENGTH).nullable(),
  archived_at: z.string().nullable(),
  created_at: stamp,
  updated_at: stamp,
});

const transactionRowSchema = z.object({
  id: z.string().min(1),
  person_id: z.string().min(1),
  occasion_id: z.string().min(1).nullable(),
  direction: z.enum(['RECEIVED', 'PAID']),
  amount_minor: z
    .number()
    .int()
    .min(TRANSACTION_AMOUNT_MIN_MINOR)
    .max(TRANSACTION_AMOUNT_MAX_MINOR),
  transaction_date: isoDate,
  note: z.string().max(TRANSACTION_NOTE_MAX_LENGTH).nullable(),
  archived_at: z.string().nullable(),
  created_at: stamp,
  updated_at: stamp,
});

const ROW_SCHEMAS = {
  persons: personRowSchema,
  occasions: occasionRowSchema,
  transactions: transactionRowSchema,
} as const satisfies Record<RecordTable, z.ZodType>;

/** Throws `LocalStoreError('invalid_data')` when a row breaks the app's limits. */
export function validateIncomingRow(table: RecordTable, row: unknown): void {
  if (!ROW_SCHEMAS[table].safeParse(row).success) {
    throw new LocalStoreError('invalid_data');
  }
}
