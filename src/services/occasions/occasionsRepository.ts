import { randomUUID } from 'expo-crypto';

import {
  type AccountStore,
  requireCurrentStore,
  type SyncState,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import type { Occasion, OccasionInput, OccasionType } from '@/types/occasions';

/**
 * Occasions data access (contracts/occasions-service.md, Constitution VIII). Since 004 every call
 * reads and writes the current account's local store (offline-first); the sync engine sends the
 * queued changes (`remote.ts` reuses `OCCASION_COLUMNS`). Ownership on the server still comes
 * from RLS. There is deliberately no delete and no restore function (spec Q1).
 */

/** The closed error-category set of contracts/occasions-service.md §Errors (+ 004 `storage_full`). */
export type OccasionsErrorCategory = 'network' | 'not_found' | 'server_error' | 'storage_full';

export class OccasionsRepositoryError extends Error {
  readonly category: OccasionsErrorCategory;

  constructor(category: OccasionsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'OccasionsRepositoryError';
    this.category = category;
  }
}

interface PostgrestFailure {
  error: { code?: string } | null;
  status: number;
}

/**
 * Same classification as the persons repository: `status: 0` = never reached the backend;
 * `PGRST116` = 0 rows from `.single()` (missing, archived, or another user's); anything else,
 * including a check-constraint or RLS rejection, is `server_error`.
 */
// ponytail: second copy of the persons mapper; extract a shared helper when Transactions adds a third
export function toRepositoryError({ error, status }: PostgrestFailure): OccasionsRepositoryError {
  if (status === 0) {
    return new OccasionsRepositoryError('network', error);
  }
  if (error?.code === 'PGRST116') {
    return new OccasionsRepositoryError('not_found', error);
  }
  return new OccasionsRepositoryError('server_error', error);
}

export const OCCASION_COLUMNS =
  'id, title, type, occasion_date, notes, archived_at, created_at, updated_at';

export interface OccasionRow {
  id: string;
  title: string;
  type: OccasionType;
  occasion_date: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  sync_state?: SyncState;
}

export function mapOccasionRow(row: OccasionRow): Occasion {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    date: row.occasion_date,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncState: row.sync_state,
  };
}

/** The editable columns of a create/update — never `user_id` or `archived_at`. */
const toColumns = ({ title, type, date, notes }: OccasionInput) => ({
  title,
  type,
  occasion_date: date,
  notes,
});

/** Runs `fn` on the current store; local failures map to this repository's categories. */
async function local<T>(fn: (store: AccountStore) => Promise<T>): Promise<T> {
  try {
    return await fn(requireCurrentStore());
  } catch (e) {
    if (e instanceof OccasionsRepositoryError) throw e;
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    throw new OccasionsRepositoryError(full ? 'storage_full' : 'server_error', e);
  }
}

const toOccasion = (row: unknown) => mapOccasionRow(row as OccasionRow);

/** An active occasion of this account, else `not_found` (archived, missing). */
async function activeRecord(store: AccountStore, id: string) {
  const rec = await store.get('occasion', id);
  if (!rec || rec.archived_at !== null) throw new OccasionsRepositoryError('not_found');
  return rec;
}

/** Newest date first, undated last, then newest created first — the former server order (FR-010). */
function byDateDesc(a: Occasion, b: Occasion): number {
  if (a.date !== b.date) {
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    return a.date < b.date ? 1 : -1;
  }
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

/** Active occasions of the current account, newest date first, undated last (FR-010). */
export function listActiveOccasions(): Promise<Occasion[]> {
  return local(async (store) => (await store.list('occasion')).map(toOccasion).sort(byDateDesc));
}

/** One own occasion by id, active or archived (FR-022: records keep resolving their occasion). */
export function getOccasion(id: string): Promise<Occasion> {
  return local(async (store) => {
    const rec = await store.get('occasion', id);
    if (!rec) throw new OccasionsRepositoryError('not_found');
    return toOccasion(rec);
  });
}

/** Creates an occasion locally with a client id (004: idempotent create on sync). */
export function createOccasion(input: OccasionInput): Promise<Occasion> {
  return local(async (store) =>
    toOccasion(await store.writeChange('occasion', 'create', randomUUID(), toColumns(input))),
  );
}

/** Edits an active own occasion. Archived or missing → `not_found`. */
export function updateOccasion(id: string, input: OccasionInput): Promise<Occasion> {
  return local(async (store) => {
    await activeRecord(store, id);
    return toOccasion(await store.writeChange('occasion', 'update', id, toColumns(input)));
  });
}

/** One-way archive (spec Q1). Already archived or missing → `not_found`. */
export function archiveOccasion(id: string): Promise<void> {
  return local(async (store) => {
    await activeRecord(store, id);
    await store.writeChange('occasion', 'archive', id, {});
  });
}
