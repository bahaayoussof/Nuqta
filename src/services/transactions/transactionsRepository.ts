import { randomUUID } from 'expo-crypto';

import {
  type AccountStore,
  type LocalRecord,
  requireCurrentStore,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import type { Direction, Transaction, TransactionInput } from '@/types/transactions';

/**
 * Transactions data access (005 plan step 4). Local store only: transaction changes are queued and
 * held until 006 syncs them (FR-018h). "Delete" is a one-way archive (spec P1); there is no restore
 * and no physical delete.
 */

export type TransactionsErrorCategory =
  | 'not_found'
  | 'person_archived'
  | 'occasion_archived'
  | 'server_error'
  | 'storage_full';

export class TransactionsRepositoryError extends Error {
  readonly category: TransactionsErrorCategory;

  constructor(category: TransactionsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'TransactionsRepositoryError';
    this.category = category;
  }
}

/** A list row with the names it shows (archived persons/occasions still resolve, FR-012). */
export interface TransactionListItem extends Transaction {
  personName: string;
  occasionTitle: string | null;
}

/** Details / Edit: the names plus whether each reference is archived (kept until changed, US4 #3). */
export interface TransactionDetail extends TransactionListItem {
  personArchived: boolean;
  occasionArchived: boolean;
}

export function mapTransactionRow(row: LocalRecord): Transaction {
  return {
    id: row.id,
    personId: row.person_id as string,
    occasionId: row.occasion_id as string | null,
    direction: row.direction as Direction,
    amountMinor: row.amount_minor as number,
    date: row.transaction_date as string,
    note: row.note as string | null,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
  };
}

const toColumns = (input: TransactionInput) => ({
  person_id: input.personId,
  occasion_id: input.occasionId,
  direction: input.direction,
  amount_minor: input.amountMinor,
  transaction_date: input.date,
  note: input.note,
});

/** Runs `fn` on the current store; local failures map to this repository's categories. */
async function local<T>(fn: (store: AccountStore) => Promise<T>): Promise<T> {
  try {
    return await fn(requireCurrentStore());
  } catch (e) {
    if (e instanceof TransactionsRepositoryError) throw e;
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    throw new TransactionsRepositoryError(full ? 'storage_full' : 'server_error', e);
  }
}

async function activeTransaction(store: AccountStore, id: string): Promise<LocalRecord> {
  const rec = await store.get('transaction', id);
  if (!rec || rec.archived_at !== null) throw new TransactionsRepositoryError('not_found');
  return rec;
}

/** Save-time check of a newly selected reference: it must still be an active own record. */
async function assertActive(store: AccountStore, entity: 'person' | 'occasion', id: string) {
  const rec = await store.get(entity, id);
  if (!rec || rec.archived_at !== null) {
    throw new TransactionsRepositoryError(entity === 'person' ? 'person_archived' : 'occasion_archived');
  }
}

/** Newest transaction date first, then newest created first (FR-015). */
function byDateDesc(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

/** Active transactions with person names and occasion titles, newest first. */
export function listActiveTransactions(): Promise<TransactionListItem[]> {
  return local(async (store) => {
    const rows = (await store.list('transaction')).map(mapTransactionRow).sort(byDateDesc);
    const names = new Map((await store.list('person')).map((p) => [p.id, p.name as string]));
    const titles = new Map((await store.list('occasion')).map((o) => [o.id, o.title as string]));
    // Archived references are rare: resolved one by one.
    for (const t of rows) {
      if (!names.has(t.personId)) {
        names.set(t.personId, ((await store.get('person', t.personId))?.name as string) ?? '');
      }
      if (t.occasionId && !titles.has(t.occasionId)) {
        titles.set(t.occasionId, ((await store.get('occasion', t.occasionId))?.title as string) ?? '');
      }
    }
    return rows.map((t) => ({
      ...t,
      personName: names.get(t.personId) ?? '',
      occasionTitle: t.occasionId ? (titles.get(t.occasionId) ?? null) : null,
    }));
  });
}

/** One active transaction; missing or deleted (archived) → `not_found`. */
export function getTransaction(id: string): Promise<TransactionDetail> {
  return local(async (store) => {
    const t = mapTransactionRow(await activeTransaction(store, id));
    const person = await store.get('person', t.personId);
    const occasion = t.occasionId ? await store.get('occasion', t.occasionId) : null;
    return {
      ...t,
      personName: (person?.name as string) ?? '',
      occasionTitle: occasion ? (occasion.title as string) : null,
      personArchived: person?.archived_at != null,
      occasionArchived: occasion?.archived_at != null,
    };
  });
}

/** Records a transaction with a client id; the person (and occasion, if any) must be active. */
export function createTransaction(input: TransactionInput): Promise<Transaction> {
  return local(async (store) => {
    await assertActive(store, 'person', input.personId);
    if (input.occasionId !== null) await assertActive(store, 'occasion', input.occasionId);
    const rec = await store.writeChange('transaction', 'create', randomUUID(), toColumns(input));
    return mapTransactionRow(rec!);
  });
}

/**
 * Field-scoped edit (data-model §3): only a reference that changes is re-checked; an unchanged
 * archived person/occasion is kept and not part of the queued change.
 */
export function updateTransaction(id: string, input: TransactionInput): Promise<Transaction> {
  return local(async (store) => {
    const rec = await activeTransaction(store, id);
    if (input.personId !== rec.person_id) await assertActive(store, 'person', input.personId);
    if (input.occasionId !== null && input.occasionId !== rec.occasion_id) {
      await assertActive(store, 'occasion', input.occasionId);
    }
    return mapTransactionRow((await store.writeChange('transaction', 'update', id, toColumns(input)))!);
  });
}

/** One-way delete (archive). Already deleted or missing → `not_found`. */
export function archiveTransaction(id: string): Promise<void> {
  return local(async (store) => {
    await activeTransaction(store, id);
    await store.writeChange('transaction', 'archive', id, {});
  });
}

/** Each person's derived balance (`bigint`, research R9) — persons list, chips, details. */
export function personBalances() {
  return local((store) => store.balances());
}

/** Active transactions per occasion — Occasions rows and details. */
export function occasionTransactionCounts() {
  return local((store) => store.occasionCounts());
}
