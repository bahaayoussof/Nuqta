import type { Direction } from '@/lib/balance';
export type { Direction };

/** One transaction is 1 … 1 000 000 000 minor units (10,000,000 EGP — spec FR-002). */
export const TRANSACTION_AMOUNT_MIN_MINOR = 1;
export const TRANSACTION_AMOUNT_MAX_MINOR = 1_000_000_000;

/** Mirrored by the `transactions.note` check constraint. */
export const TRANSACTION_NOTE_MAX_LENGTH = 500;

/** Mirrors the local `transactions` table (005 data-model §2). "Deleted" = archived (one-way). */
export interface Transaction {
  id: string;
  personId: string;
  occasionId: string | null;
  direction: Direction;
  /** Integer minor units (piastres), 1 … 1 000 000 000. */
  amountMinor: number;
  /** Calendar day `YYYY-MM-DD`. */
  date: string;
  note: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Create/update payload after schema parsing — never `user_id` or `archived_at`. */
export interface TransactionInput {
  direction: Direction;
  amountMinor: number;
  personId: string;
  occasionId: string | null;
  date: string;
  note: string | null;
}
