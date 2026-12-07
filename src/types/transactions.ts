import type { Direction } from '@/lib/balance';
import type { SyncState } from '@/services/local/accountStore';

export type { Direction };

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
  syncState?: SyncState;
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
