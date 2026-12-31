import { randomUUID } from 'expo-crypto';

import { type LocalStore, openLocalStore } from '@/services/db/localStore';
import { LocalStoreError } from '@/services/db/db';
import { reportError } from '@/services/diagnostics/sentry';
import type { Occasion, OccasionInput, OccasionType } from '@/types/occasions';

/**
 * Occasions data access (contracts/occasions-service.md, Constitution VIII). Every call reads and
 * writes the device's local store. Delete is for good and has no restore (`archiveOccasion`).
 */

/** The closed error-category set of contracts/occasions-service.md §Errors (+ 004 `storage_full`). */
export type OccasionsErrorCategory = 'not_found' | 'server_error' | 'storage_full';

export class OccasionsRepositoryError extends Error {
  readonly category: OccasionsErrorCategory;

  constructor(category: OccasionsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'OccasionsRepositoryError';
    this.category = category;
  }
}

interface OccasionRow {
  id: string;
  title: string;
  type: OccasionType;
  occasion_date: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapOccasionRow(row: OccasionRow): Occasion {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    date: row.occasion_date,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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
async function local<T>(fn: (store: LocalStore) => Promise<T>): Promise<T> {
  try {
    return await fn(await openLocalStore());
  } catch (e) {
    if (e instanceof OccasionsRepositoryError) throw e;
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    // The screens only say that it failed; what failed goes to the console or to Sentry.
    if (!full) reportError('store', e);
    throw new OccasionsRepositoryError(full ? 'storage_full' : 'server_error', e);
  }
}

const toOccasion = (row: unknown) => mapOccasionRow(row as OccasionRow);

/** An active occasion of this account, else `not_found` (archived, missing). */
async function activeRecord(store: LocalStore, id: string) {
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

/** An Occasions tab page row: the occasion with its transaction count and their total. */
export interface OccasionPageItem extends Occasion {
  transactionCount: number;
  /** "إجمالي المناسبة": every amount, received and paid (exact `bigint`). */
  totalMinor: bigint;
}

const toPageItem = (row: { transaction_count: number; total_minor: string }) => ({
  ...toOccasion(row),
  transactionCount: row.transaction_count,
  totalMinor: BigInt(row.total_minor),
});

/** One page of the Occasions tab: newest date first, undated last, with the matching total. */
export function listOccasionsPage(params: {
  query?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: OccasionPageItem[]; total: number }> {
  return local(async (store) => {
    const { items, total } = await store.listOccasionsPage(params);
    return {
      items: items.map(toPageItem),
      total,
    };
  });
}

/**
 * The occasion the tab puts on top: the nearest one to come, `today` included, else the latest;
 * with no date on any, the last one added. Null when there is none.
 */
export function featuredOccasion(
  today: string,
): Promise<(OccasionPageItem & { upcoming: boolean }) | null> {
  return local(async (store) => {
    const row = await store.featuredOccasion(today);
    if (!row) return null;
    const item = toPageItem(row);
    return { ...item, upcoming: item.date !== null && item.date >= today };
  });
}

/** How many active occasions exist at all — the Occasions tab empty state. */
export function countActiveOccasions(): Promise<number> {
  return local((store) => store.countOccasions());
}

/** One own occasion by id, active or archived (FR-022: records keep resolving their occasion). */
export function getOccasion(id: string): Promise<Occasion> {
  return local(async (store) => {
    const rec = await store.get('occasion', id);
    if (!rec) throw new OccasionsRepositoryError('not_found');
    return toOccasion(rec);
  });
}

/** Creates an occasion locally with a client id . */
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

/**
 * Deletes an occasion for good; its transactions stay, without the occasion. Already deleted or
 * missing → `not_found`.
 */
export function archiveOccasion(id: string): Promise<void> {
  return local(async (store) => {
    await activeRecord(store, id);
    if (!(await store.remove('occasion', id))) throw new OccasionsRepositoryError('not_found');
  });
}
