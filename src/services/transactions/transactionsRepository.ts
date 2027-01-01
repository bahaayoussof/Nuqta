import { randomUUID } from 'expo-crypto';

import {
  type HistoryOrder,
  LIST_PAGE_SIZE as HISTORY_PAGE_SIZE,
  type LocalStore,
  type LocalRecord,
  openLocalStore,
} from '@/services/db/localStore';
import { LocalStoreError } from '@/services/db/db';
import { reportError } from '@/services/diagnostics/sentry';
import type { Direction, Transaction, TransactionInput } from '@/types/transactions';

/**
 * Transactions data access (005 plan step 4). Local store only. Delete is for good; there is no
 * restore.
 */

export type TransactionsErrorCategory =
  'not_found' | 'person_archived' | 'occasion_archived' | 'server_error' | 'storage_full';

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

function mapTransactionRow(row: LocalRecord): Transaction {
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
async function local<T>(fn: (store: LocalStore) => Promise<T>): Promise<T> {
  try {
    return await fn(await openLocalStore());
  } catch (e) {
    if (e instanceof TransactionsRepositoryError) throw e;
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    // The screens only say that it failed; what failed goes to the console or to Sentry.
    if (!full) reportError('store', e);
    throw new TransactionsRepositoryError(full ? 'storage_full' : 'server_error', e);
  }
}

async function activeTransaction(store: LocalStore, id: string): Promise<LocalRecord> {
  const rec = await store.get('transaction', id);
  if (!rec || rec.archived_at !== null) throw new TransactionsRepositoryError('not_found');
  return rec;
}

/** Save-time check of a newly selected reference: it must still be an active own record. */
async function assertActive(store: LocalStore, entity: 'person' | 'occasion', id: string) {
  const rec = await store.get(entity, id);
  if (!rec || rec.archived_at !== null) {
    throw new TransactionsRepositoryError(
      entity === 'person' ? 'person_archived' : 'occasion_archived',
    );
  }
}

/** One joined row as a list item: the transaction with its person's name and occasion's title. */
function toListItem(
  row: LocalRecord & { person_name: string | null; occasion_title: string | null },
): TransactionListItem {
  const t = mapTransactionRow(row);
  return {
    ...t,
    personName: row.person_name ?? '',
    occasionTitle: t.occasionId ? (row.occasion_title ?? '') : null,
  };
}

/**
 * Active transactions with person names and occasion titles (archived ones included), newest
 * transaction date first, then newest created first (FR-015). One local query: the store joins
 * the names and sorts.
 */
export function listActiveTransactions(): Promise<TransactionListItem[]> {
  return local(async (store) => (await store.listTransactionsWithNames()).map(toListItem));
}

/**
 * One page of a person's or an occasion's history (their details screens, audit Jan 1 M3), in the
 * order picked there, optionally narrowed by the occasion page's search (the person's name or the
 * note). It reads one row past the page to know whether another page follows, so no count runs.
 */
export function listHistoryPage(params: {
  personId?: string;
  occasionId?: string;
  order: HistoryOrder;
  query?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: TransactionListItem[]; hasMore: boolean }> {
  const limit = Math.max(1, Math.floor(params.limit ?? HISTORY_PAGE_SIZE));
  return local(async (store) => {
    const rows = await store.listTransactionsWithNames({
      personId: params.personId,
      occasionId: params.occasionId,
      order: params.order,
      query: params.query,
      limit: limit + 1,
      offset: params.offset ?? 0,
    });
    return { items: rows.slice(0, limit).map(toListItem), hasMore: rows.length > limit };
  });
}

/** A person's or an occasion's history at a glance: the count and the sums, as `bigint`. */
export function historySummary(filter: { personId?: string; occasionId?: string }): Promise<{
  count: number;
  receivedMinor: bigint;
  paidMinor: bigint;
}> {
  return local(async (store) => {
    const row = await store.historySummary(filter);
    return {
      count: row.count,
      receivedMinor: BigInt(row.received),
      paidMinor: BigInt(row.paid),
    };
  });
}

/**
 * Home's recent transactions: the newest few only. Home shows five and never needs the whole
 * list, so it reads its own page instead of loading every transaction on every launch.
 */
export function listRecentTransactions(limit = 5): Promise<TransactionListItem[]> {
  return local(async (store) => (await store.listTransactionsWithNames({ limit })).map(toListItem));
}

/** One page of the Transactions tab: newest first, with the matching total. */
export function listTransactionsPage(params: {
  query?: string;
  direction?: 'all' | Direction;
  personId?: string | null;
  occasionId?: string | null;
  limit?: number;
  offset?: number;
}): Promise<{ items: TransactionListItem[]; total: number }> {
  return local(async (store) => {
    const { items, total } = await store.listTransactionsPage(params);
    return { items: items.map(toListItem), total };
  });
}

/** Transactions chip counts over every active transaction (not narrowed by search). */
export function countTransactionsByDirection(): Promise<{
  all: number;
  RECEIVED: number;
  PAID: number;
}> {
  return local((store) => store.countTransactionsByDirection());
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
    return mapTransactionRow(
      (await store.writeChange('transaction', 'update', id, toColumns(input)))!,
    );
  });
}

/** Deletes a transaction for good. Already deleted or missing → `not_found`. */
export function archiveTransaction(id: string): Promise<void> {
  return local(async (store) => {
    await activeTransaction(store, id);
    if (!(await store.remove('transaction', id))) {
      throw new TransactionsRepositoryError('not_found');
    }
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
