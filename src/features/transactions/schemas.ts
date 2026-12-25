import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import { zodFormResolver } from '@/lib/zodFormResolver';
import { parseIsoDate, todayIso } from '@/lib/dates';
import { type AmountError, formatAmountInput, parseAmount } from '@/lib/money';
import type { Occasion } from '@/types/occasions';
import type { Person } from '@/types/persons';
import {
  TRANSACTION_AMOUNT_MAX_MINOR,
  TRANSACTION_AMOUNT_MIN_MINOR,
  TRANSACTION_NOTE_MAX_LENGTH,
  type TransactionInput,
} from '@/types/transactions';

/** The form limits, one source: the types own them, the schema re-exports them. */
export { TRANSACTION_AMOUNT_MAX_MINOR, TRANSACTION_AMOUNT_MIN_MINOR, TRANSACTION_NOTE_MAX_LENGTH };

const AMOUNT_MESSAGE: Record<AmountError, string> = {
  required: 'validation.amountRequired',
  invalid: 'validation.amountInvalid',
  tooSmall: 'validation.amountTooSmall',
  tooLarge: 'validation.amountTooLarge',
  decimals: 'validation.amountDecimals',
};

/**
 * The fields of `ReceiptForm`, shared with an import row. Messages are i18next keys in the
 * `transactions` namespace. The amount is typed text, parsed to minor units by `parseAmount` (no
 * floats).
 */
export const receiptFields = {
  direction: z.enum(['RECEIVED', 'PAID']),
  amount: z.string().transform((value, ctx) => {
    const parsed = parseAmount(value);
    if (!parsed.ok) {
      ctx.addIssue({ code: 'custom', message: AMOUNT_MESSAGE[parsed.error] });
      return z.NEVER;
    }
    return parsed.minor;
  }),
  date: z.string().refine((value) => parseIsoDate(value) !== null),
  note: z
    .string()
    .trim()
    .max(TRANSACTION_NOTE_MAX_LENGTH, 'validation.noteTooLong')
    .transform((value) => (value === '' ? null : value)),
};

/** Record/Edit Transaction (005 data-model §3). */
export const transactionSchema = z
  .object({
    ...receiptFields,
    personId: z.string().min(1, 'validation.personRequired'),
    occasionId: z.string().transform((value) => (value === '' ? null : value)),
  })
  .transform(({ amount, ...rest }) => ({ ...rest, amountMinor: amount })) satisfies z.ZodType<
  TransactionInput,
  unknown
>;

/** Raw form values (strings) before parsing; `occasionId: ''` = no occasion. */
export interface TransactionFormValues {
  direction: 'RECEIVED' | 'PAID';
  amount: string;
  personId: string;
  occasionId: string;
  date: string;
  note: string;
}

export const transactionDefaultValues = (
  personId = '',
  occasionId = '',
): TransactionFormValues => ({
  direction: 'RECEIVED',
  amount: '',
  personId,
  occasionId,
  date: todayIso(),
  note: '',
});

/** Edit pre-fill (US4): every stored field back as raw form text; `12550` → `"125.50"`. */
export function transactionFormValues(tx: TransactionInput): TransactionFormValues {
  const major = Math.floor(tx.amountMinor / 100);
  const cents = tx.amountMinor % 100;
  const raw = cents === 0 ? String(major) : `${major}.${String(cents).padStart(2, '0')}`;
  return {
    direction: tx.direction,
    amount: formatAmountInput(raw),
    personId: tx.personId,
    occasionId: tx.occasionId ?? '',
    date: tx.date,
    note: tx.note ?? '',
  };
}

export const transactionResolver = zodFormResolver(transactionSchema) as unknown as Resolver<
  TransactionFormValues,
  unknown,
  TransactionInput
>;

/** `?personId=` pre-selects only an active person of this account; anything else is ignored. */
export function initialPersonId(persons: readonly Person[], personId?: string): string {
  return persons.some((p) => p.id === personId && p.archivedAt === null) ? personId! : '';
}

/** `?occasionId=` pre-selects only an active occasion of this account; anything else is ignored. */
export function initialOccasionId(occasions: readonly Occasion[], occasionId?: string): string {
  return occasions.some((o) => o.id === occasionId && o.archivedAt === null) ? occasionId! : '';
}
