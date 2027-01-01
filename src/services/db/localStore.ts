// The device's local store (Drive backup trial, constitution 2.0.0). One SQLite file per device,
// `nuqta.db`, usable with no account. Repositories read and write it; the backup layer copies it
// to Google Drive and writes validated copies back (`services/backup`).
//
// `createLocalStore(db)` binds the store API to an open `Db`; `openLocalStore()` opens the
// device's file after proving from its bytes that this build supports it (007 store safety).
import { deriveBalanceFromTotals, type BalanceStatus } from '@/lib/balance';
import { parseIsoDate } from '@/lib/dates';
import { escapeLikePattern, normalizeForSearch } from '@/lib/search';

import { type Db, LocalStoreError, openDb, type OpenDb, type SqlParam } from './db';
import { finishPendingSwap, readSchemaVersion } from './dbFiles';
import { findLegacyStoreFile, importLegacyStore } from './legacyStore';
import {
  RECORD_TABLES,
  runMigrations,
  SCHEMA_VERSION,
  SEARCH_COLUMNS,
  type RecordTable,
} from './schema';

export type Entity = 'person' | 'occasion' | 'transaction';
export type OpKind = 'create' | 'update';

type Value = string | number | null;

export type LocalRecord = {
  id: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  [field: string]: Value;
};

/** The device owner's own settings; there is no account. */
export type LocalProfile = { displayName: string | null; currency: string };

export const DEFAULT_PROFILE: LocalProfile = { displayName: null, currency: 'EGP' };

/** An occasion with the count and the sum of its transactions; the sum as text, for `BigInt`. */
type OccasionSumsRecord = LocalRecord & { transaction_count: number; total_minor: string };
const OCCASION_SUMS = `o.*, COALESCE(c.n, 0) AS transaction_count,
                COALESCE(c.total_minor, '0') AS total_minor`;
const OCCASION_SUMS_FROM = `occasions o
           LEFT JOIN (SELECT occasion_id, count(*) AS n,
                             CAST(sum(amount_minor) AS TEXT) AS total_minor
                        FROM transactions
                       WHERE archived_at IS NULL AND occasion_id IS NOT NULL
                       GROUP BY occasion_id) c ON c.occasion_id = o.id`;
/**
 * The count and the sum of the transactions of the occasions in the CTE `chosen` only (audit
 * Jan 1, N1): a tab page or the occasion on top sums its own few occasions from the index
 * (`transactions_occasion_idx`), not every transaction of the notebook.
 */
const CHOSEN_OCCASION_SUMS = `c AS (
           SELECT occasion_id, count(*) AS n, CAST(sum(amount_minor) AS TEXT) AS total_minor
             FROM transactions
            WHERE archived_at IS NULL AND occasion_id IN (SELECT id FROM chosen)
            GROUP BY occasion_id
         )`;
const CHOSEN_SUMS = `chosen.*, COALESCE(c.n, 0) AS transaction_count,
                COALESCE(c.total_minor, '0') AS total_minor`;
const OCCASION_ORDER = (from: string) =>
  `(${from}.occasion_date IS NULL), ${from}.occasion_date DESC, ${from}.created_at DESC, ${from}.id ASC`;

/** A transactions history order; `oldest` is exactly `newest` read backwards. */
export type HistoryOrder = 'newest' | 'oldest';
const HISTORY_ORDER: Record<HistoryOrder, string> = {
  newest: 't.transaction_date DESC, t.created_at DESC, t.id ASC',
  oldest: 't.transaction_date ASC, t.created_at ASC, t.id DESC',
};

/** What a backup's description shows ("12 people, 80 transactions"). */
export type StoreCounts = { persons: number; occasions: number; transactions: number };

/** The device's store file in expo-sqlite's default directory. */
export const STORE_FILE = 'nuqta.db';

/**
 * Tab lists read one page at a time (L2): 50 rows is enough that a fast scroll rarely waits for
 * the next page, and small enough that a page is a few kilobytes in memory. The page size lives
 * here so the store, the repositories and the hooks agree on it.
 */
export const LIST_PAGE_SIZE = 50;

const ENTITIES = {
  person: { table: 'persons', fields: ['name', 'phone', 'relationship', 'notes'] },
  occasion: { table: 'occasions', fields: ['title', 'occasion_date', 'notes'] },
  transaction: {
    table: 'transactions',
    fields: ['person_id', 'occasion_id', 'direction', 'amount_minor', 'transaction_date', 'note'],
  },
} as const satisfies Record<Entity, { table: string; fields: readonly string[] }>;

const iso = (ms: number) => new Date(ms).toISOString();
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const k of keys) out[k] = (source[k] as Value | undefined) ?? null;
  return out;
}

/**
 * The time a change is stamped with. The merge of two devices' backups keeps the newer
 * `updated_at`, so a record's own stamp never goes back, even when the phone's clock did.
 */
function nextStamp(previous: string | null): string {
  const now = Date.now();
  const before = previous === null ? Number.NaN : Date.parse(previous);
  return iso(Number.isNaN(before) || now > before ? now : before + 1);
}

/**
 * Removes records for good: each row is deleted and only its id and time stay in
 * `deleted_records`, so a merge with an older backup can't bring it back.
 */
async function forget(tx: Db, table: string, where: string, params: SqlParam[] = []) {
  const now = iso(Date.now());
  await tx.runAsync(
    `INSERT OR IGNORE INTO deleted_records (id, record_table, deleted_at)
       SELECT id, '${table}', ? FROM ${table} WHERE ${where}`,
    [now, ...params],
  );
  await tx.runAsync(`DELETE FROM ${table} WHERE ${where}`, params);
}

/**
 * Keeps references whole after a delete or a merge: a transaction whose person is gone goes too,
 * a transaction whose occasion is gone loses the occasion, and a deleted person kept only for
 * their transactions (name only) goes once none is left. This is the merge's delete-wins
 * cascade (M5): when the other copy deleted a person, the transactions this device added for
 * them go too. A transaction whose person exists in NEITHER copy and was deleted in neither is a
 * true orphan: the merge skips it before this runs (storeFiles.mergeIncoming), so this never
 * deletes one.
 */
export async function tidyReferences(tx: Db): Promise<void> {
  await forget(tx, 'transactions', 'person_id NOT IN (SELECT id FROM persons)');
  await tx.runAsync(
    `UPDATE transactions SET occasion_id = NULL
      WHERE occasion_id IS NOT NULL AND occasion_id NOT IN (SELECT id FROM occasions)`,
  );
  await forget(
    tx,
    'persons',
    'archived_at IS NOT NULL AND id NOT IN (SELECT person_id FROM transactions)',
  );
}

/**
 * Folds the write-ahead log back into the file and empties it. After a delete `secure_delete` already
 * overwrote the freed space with zeros; this way the deleted text isn't left in the log either.
 * Best effort: a busy log is folded in later by SQLite itself.
 */
function scrubFile(db: Db): Promise<void> {
  return serial(db, () => db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)').catch(() => undefined));
}

const LOCK_RETRY_MS = [50, 100, 200, 400, 800, 1600, 2000]; // ≈ 5 s in total

/**
 * expo-sqlite runs an exclusive transaction on its own connection, which has no busy timeout, so a
 * "database is locked" failure (it rolled back completely) is retried a few times. Work of one
 * store runs one piece after another (`serial`): a backup snapshot or a merge never overlaps a
 * user's save.
 */
const queues = new WeakMap<Db, Promise<unknown>>();

function serial<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  const next = (queues.get(db) ?? Promise.resolve()).then(fn);
  queues.set(
    db,
    next.catch(() => undefined),
  );
  return next;
}

async function inTxNow<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    let out!: T;
    try {
      await db.withExclusiveTransactionAsync(async (tx) => {
        out = await fn(tx);
      });
      return out;
    } catch (e) {
      if (/SQLITE_FULL|database or disk is full/i.test(String(e))) {
        throw new LocalStoreError('storage_full', e);
      }
      const locked = /database is locked|SQLITE_BUSY/i.test(
        `${String(e)} ${String((e as { cause?: unknown })?.cause)}`,
      );
      if (!locked || attempt >= LOCK_RETRY_MS.length) throw e;
      await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS[attempt]));
    }
  }
}

const inTx = <T>(db: Db, fn: (tx: Db) => Promise<T>) => serial(db, () => inTxNow(db, fn));

async function getRecord(db: Db, entity: Entity, id: string): Promise<LocalRecord | null> {
  const rows = await db.getAllAsync<LocalRecord>(
    `SELECT * FROM ${ENTITIES[entity].table} WHERE id = ?`,
    [id],
  );
  return rows[0] ?? null;
}

/** One create or edit of a record (`writeChange`, `writeMany`). */
export type Change = { entity: Entity; kind: OpKind; id: string; values: Record<string, Value> };

/**
 * The normalized search columns for a row, folded from its text (`SEARCH_COLUMNS`). Derived
 * here — the one funnel every write goes through (repositories' `toColumns` and sheet import
 * need no change) — from the merged row, so a partial update that changes only the text still
 * folds the new value, and a stale folded value heals on any later edit of the row.
 */
function derivedSearchColumns(entity: Entity, row: Record<string, Value>): Record<string, Value> {
  const table = ENTITIES[entity].table as RecordTable;
  const out: Record<string, Value> = {};
  for (const { column, source, nullable } of SEARCH_COLUMNS[table]) {
    const value = row[source];
    out[column] =
      value === null || value === undefined
        ? nullable
          ? null
          : ''
        : normalizeForSearch(String(value));
  }
  return out;
}

const isText = (value: Value | undefined): value is string => typeof value === 'string';
const isDay = (value: Value | undefined) => isText(value) && parseIsoDate(value) !== null;

/**
 * What the table CHECKs can't hold, checked on the row about to be written (review Dec 24): a
 * name or title that is only spaces, and a date that isn't a real `YYYY-MM-DD` day. The forms and
 * the sheet import already produce only valid rows; this keeps any other caller from storing
 * one. Lengths, the amount range and the direction stay with the CHECKs.
 */
function assertWritable(entity: Entity, row: Record<string, Value>): void {
  const ok =
    entity === 'person'
      ? isText(row.name) && row.name.trim() !== ''
      : entity === 'occasion'
        ? isText(row.title) &&
          row.title.trim() !== '' &&
          (row.occasion_date === null || isDay(row.occasion_date))
        : isText(row.person_id) && row.person_id !== '' && isDay(row.transaction_date);
  if (!ok) throw new LocalStoreError('invalid_data');
}

/** Writes one change inside a running transaction; an edit that changes nothing writes nothing. */
async function applyChange(tx: Db, { entity, kind, id, values }: Change) {
  const { table, fields } = ENTITIES[entity];
  if (kind === 'create') {
    const now = nextStamp(null);
    const base = pick(values, fields);
    assertWritable(entity, base);
    const row = { ...base, ...derivedSearchColumns(entity, base) };
    const columns = Object.keys(row);
    await tx.runAsync(
      `INSERT INTO ${table} (id, ${columns.join(', ')}, created_at, updated_at)
       VALUES (?, ${columns.map(() => '?').join(', ')}, ?, ?)`,
      [id, ...columns.map((f) => row[f]), now, now],
    );
    return getRecord(tx, entity, id);
  }

  const rec = await getRecord(tx, entity, id);
  if (!rec) return null;
  const stamp = nextStamp(rec.updated_at);

  // The merged row: a partial update keeps the stored value for what it doesn't pass.
  const merged: Record<string, Value> = { ...rec };
  for (const f of fields) if (values[f] !== undefined) merged[f] = values[f] ?? null;
  assertWritable(entity, merged);
  const derived = derivedSearchColumns(entity, merged);
  const all = { ...merged, ...derived };
  const diff = [...fields, ...Object.keys(derived)].filter((f) => !same(all[f], rec[f]));
  if (diff.length === 0) return rec;
  await tx.runAsync(
    `UPDATE ${table} SET ${diff.map((f) => `${f} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    [...diff.map((f) => all[f] ?? null), stamp, id],
  );
  return getRecord(tx, entity, id);
}

export type LocalStore = Awaited<ReturnType<typeof createLocalStore>>;

export async function createLocalStore(db: Db) {
  await runMigrations(db);
  await db.runAsync('INSERT OR IGNORE INTO meta (id, created_at) VALUES (1, ?)', [Date.now()]);

  return {
    /** The open database, for the backup layer only (snapshot, merge). */
    db,

    /**
     * Folds the write-ahead log into the file and empties it. Called when the app leaves the screen:
     * the next start reads that whole log in JavaScript to learn the store's version
     * (`readSchemaVersion`), up to about 4 MB of it, and an empty one costs nothing.
     */
    foldLog: (): Promise<void> => scrubFile(db),

    /** Runs `fn` after every queued write of this store, and before any later one. */
    serial: <T>(fn: () => Promise<T>) => serial(db, fn),

    /** Whether any person, occasion or transaction is there, without reading them. */
    hasRecords: async (): Promise<boolean> => {
      const [row] = await db.getAllAsync<{ found: number }>(
        `SELECT EXISTS(SELECT 1 FROM persons WHERE archived_at IS NULL)
             OR EXISTS(SELECT 1 FROM transactions WHERE archived_at IS NULL)
             OR EXISTS(SELECT 1 FROM occasions WHERE archived_at IS NULL) AS found`,
      );
      return row.found === 1;
    },

    // Pagination is opt-in (L2): the screens need full lists, so a hard cap would break them.
    // Callers that only need a page pass { limit, offset }.
    list: (entity: Entity, page: { limit?: number; offset?: number } = {}) => {
      const params: SqlParam[] = [];
      let sql = `SELECT * FROM ${ENTITIES[entity].table} WHERE archived_at IS NULL`;
      if (page.limit !== undefined) {
        sql += ' LIMIT ?';
        params.push(Math.max(0, Math.floor(page.limit)));
      }
      if (page.offset !== undefined) {
        sql += ' OFFSET ?';
        params.push(Math.max(0, Math.floor(page.offset)));
      }
      return db.getAllAsync<LocalRecord>(sql, params);
    },

    get: (entity: Entity, id: string) => getRecord(db, entity, id),

    /**
     * 005 Transactions list: active transactions, newest date first then newest created first
     * (FR-015), each with its person's name and occasion's title. Archived persons/occasions still
     * resolve (FR-012): the joins do not filter on `archived_at`.
     */
    listTransactionsWithNames: (
      page: {
        limit?: number;
        offset?: number;
        personId?: string;
        occasionId?: string;
        /** An occasion's history search: the person's name or the note, folded (audit Jan 1, M3). */
        query?: string;
        order?: HistoryOrder;
      } = {},
    ) => {
      const params: SqlParam[] = [];
      // One person's or one occasion's history (their details screens) reads only its own rows.
      let where = 't.archived_at IS NULL';
      if (page.personId !== undefined) {
        where += ' AND t.person_id = ?';
        params.push(page.personId);
      }
      if (page.occasionId !== undefined) {
        where += ' AND t.occasion_id = ?';
        params.push(page.occasionId);
      }
      const search = normalizeForSearch(page.query ?? '');
      if (search !== '') {
        where += ` AND (p.name_norm LIKE ? ESCAPE '\\' OR t.note_norm LIKE ? ESCAPE '\\')`;
        const pattern = `%${escapeLikePattern(search)}%`;
        params.push(pattern, pattern);
      }
      // Without an order the rows come newest first as they always did; a paged history passes
      // one, with the id as the last tie-break so no row moves between two pages.
      const order =
        page.order === undefined
          ? 't.transaction_date DESC, t.created_at DESC'
          : HISTORY_ORDER[page.order];
      let sql = `SELECT t.*, p.name AS person_name, o.title AS occasion_title
         FROM transactions t
         LEFT JOIN persons p ON p.id = t.person_id
         LEFT JOIN occasions o ON o.id = t.occasion_id
         WHERE ${where}
         ORDER BY ${order}`;
      if (page.limit !== undefined) {
        sql += ' LIMIT ?';
        params.push(Math.max(0, Math.floor(page.limit)));
      }
      if (page.offset !== undefined) {
        sql += ' OFFSET ?';
        params.push(Math.max(0, Math.floor(page.offset)));
      }
      return db.getAllAsync<
        LocalRecord & { person_name: string | null; occasion_title: string | null }
      >(sql, params);
    },

    /**
     * One person's or one occasion's history at a glance (audit Jan 1, M3): how many active
     * transactions, and the sums of what was received and paid, as text for `BigInt`. Read from
     * the indexes, so the details screens show their totals without reading every row.
     */
    historySummary: async (filter: {
      personId?: string;
      occasionId?: string;
    }): Promise<{ count: number; received: string; paid: string }> => {
      const params: SqlParam[] = [];
      let where = 'archived_at IS NULL';
      if (filter.personId !== undefined) {
        where += ' AND person_id = ?';
        params.push(filter.personId);
      }
      if (filter.occasionId !== undefined) {
        where += ' AND occasion_id = ?';
        params.push(filter.occasionId);
      }
      const [row] = await db.getAllAsync<{ count: number; received: string; paid: string }>(
        `SELECT count(*) AS count,
                CAST(COALESCE(sum(CASE WHEN direction = 'RECEIVED' THEN amount_minor END), 0) AS TEXT) AS received,
                CAST(COALESCE(sum(CASE WHEN direction = 'PAID' THEN amount_minor END), 0) AS TEXT) AS paid
           FROM transactions WHERE ${where}`,
        params,
      );
      return row;
    },

    /**
     * 005 (research R9): each person's balance over its active transactions, from a SQL
     * aggregate (L2). The sums are cast to text, so the result is exact for any number of
     * transactions — `deriveBalanceFromTotals` accumulates in `BigInt`, never in a float.
     */
    balances: async (): Promise<Map<string, { balanceMinor: bigint; status: BalanceStatus }>> => {
      const rows = await db.getAllAsync<{
        person_id: string;
        received: string;
        paid: string;
      }>(
        `SELECT person_id,
                CAST(sum(CASE WHEN direction = 'RECEIVED' THEN amount_minor ELSE 0 END) AS TEXT) AS received,
                CAST(sum(CASE WHEN direction = 'PAID' THEN amount_minor ELSE 0 END) AS TEXT) AS paid
           FROM transactions WHERE archived_at IS NULL GROUP BY person_id`,
      );
      return new Map(
        rows.map((r) => [r.person_id, deriveBalanceFromTotals(BigInt(r.received), BigInt(r.paid))]),
      );
    },

    /** 005: active transactions per occasion (a count, not money). */
    occasionCounts: async (): Promise<Map<string, number>> => {
      const rows = await db.getAllAsync<{ occasion_id: string; n: number }>(
        `SELECT occasion_id, count(*) AS n FROM transactions
         WHERE archived_at IS NULL AND occasion_id IS NOT NULL GROUP BY occasion_id`,
      );
      return new Map(rows.map((r) => [r.occasion_id, r.n]));
    },

    /** Occasions tab: how many active occasions exist at all (the empty state, not narrowed by search). */
    countOccasions: async (): Promise<number> => {
      const [row] = await db.getAllAsync<{ n: number }>(
        'SELECT count(*) AS n FROM occasions WHERE archived_at IS NULL',
      );
      return row.n;
    },

    /**
     * Persons tab page (SQL-backed search/filter/count): active persons with their derived
     * balance totals, in normalized-name order, matching the client `filterPersons` exactly —
     * the search folds the same way (the stored `*_norm` columns, `LIKE` with its wildcards
     * escaped) and the status filter compares the same balance sign. `total` counts every
     * match, not just this page.
     *
     * The order is alphabetical by the folded name, not the `Intl.Collator` order the
     * full-list hook uses: the two agree except for names that differ only by hamza form, case
     * or accent, where the collator has its own tie-breaks. The forms' person picker keeps the
     * collator order (`toPersonListItems`, untouched).
     */
    listPersonsPage: async (
      params: {
        query?: string;
        status?: 'all' | BalanceStatus;
        limit?: number;
        offset?: number;
      } = {},
    ): Promise<{
      items: (LocalRecord & { received: string; paid: string; total: number })[];
      total: number;
    }> => {
      const search = normalizeForSearch(params.query ?? '');
      const limit = Math.max(0, Math.floor(params.limit ?? LIST_PAGE_SIZE));
      const offset = Math.max(0, Math.floor(params.offset ?? 0));
      const where: string[] = ['p.archived_at IS NULL'];
      const args: SqlParam[] = [];
      const searched = `(p.name_norm LIKE ? ESCAPE '\\' OR p.relationship_norm LIKE ? ESCAPE '\\')`;
      const pattern = `%${escapeLikePattern(search)}%`;
      if (search !== '') {
        where.push(searched);
        args.push(pattern, pattern);
      }
      // A status filter compares the balances of every person the search matches, so it sums
      // their whole history (from the index alone, audit Jan 1 M1); with a search, only the
      // matching people's. Without a filter, the page is picked first and only its people's
      // transactions are summed.
      const byStatus = params.status !== undefined && params.status !== 'all';
      const statusSums =
        search === ''
          ? ''
          : `AND person_id IN (SELECT p.id FROM persons p
                                WHERE p.archived_at IS NULL AND ${searched})`;
      const statusArgs: SqlParam[] = search === '' ? [] : [pattern, pattern];
      if (byStatus) {
        const op = params.status === 'positive' ? '>' : params.status === 'negative' ? '<' : '=';
        where.push(
          `(CAST(COALESCE(bal.received, '0') AS INTEGER) - CAST(COALESCE(bal.paid, '0') AS INTEGER)) ${op} 0`,
        );
      }
      const balances = (only = '') =>
        `bal AS (
           SELECT person_id,
                  CAST(sum(CASE WHEN direction = 'RECEIVED' THEN amount_minor ELSE 0 END) AS TEXT) AS received,
                  CAST(sum(CASE WHEN direction = 'PAID' THEN amount_minor ELSE 0 END) AS TEXT) AS paid
             FROM transactions WHERE archived_at IS NULL ${only} GROUP BY person_id
         )`;
      const sums = `COALESCE(bal.received, '0') AS received, COALESCE(bal.paid, '0') AS paid`;
      const order = (from: string) => `${from}.name_norm ASC, ${from}.name ASC, ${from}.id ASC`;
      const matched = `FROM persons p ${byStatus ? 'LEFT JOIN bal ON bal.person_id = p.id' : ''}
          WHERE ${where.join(' AND ')}`;
      const rows = await db.getAllAsync<
        LocalRecord & { received: string; paid: string; total: number }
      >(
        byStatus
          ? `WITH ${balances(statusSums)}
             SELECT p.*, ${sums}, COUNT(*) OVER() AS total ${matched}
              ORDER BY ${order('p')}
              LIMIT ? OFFSET ?`
          : `WITH page AS (
               SELECT p.*, COUNT(*) OVER() AS total ${matched}
                ORDER BY ${order('p')}
                LIMIT ? OFFSET ?
             ), ${balances('AND person_id IN (SELECT id FROM page)')}
             SELECT page.*, ${sums}
               FROM page LEFT JOIN bal ON bal.person_id = page.id
              ORDER BY ${order('page')}`,
        byStatus ? [...statusArgs, ...args, limit, offset] : [...args, limit, offset],
      );
      if (rows.length > 0) return { items: rows, total: rows[0].total };
      // COUNT(*) OVER() rides on a returned row, so a page past the end has no row to carry
      // the total — count the matches directly instead of reporting 0 (a 0 total would make
      // the tab think the search matches nothing and corrupt its paging state).
      const [countRow] = await db.getAllAsync<{ n: number }>(
        `${byStatus ? `WITH ${balances(statusSums)}` : ''} SELECT count(*) AS n ${matched}`,
        byStatus ? [...statusArgs, ...args] : args,
      );
      return { items: rows, total: countRow.n };
    },

    /**
     * Persons chip counts over every active person (not narrowed by search — the client
     * `countByStatus` precedent): all, and one per derived balance status.
     */
    countPersonsByStatus: async (): Promise<{
      all: number;
      positive: number;
      negative: number;
      settled: number;
    }> => {
      const [row] = await db.getAllAsync<{
        all: number;
        positive: number;
        negative: number;
        settled: number;
      }>(
        `WITH bal AS (
           SELECT person_id,
                  CAST(sum(CASE WHEN direction = 'RECEIVED' THEN amount_minor ELSE 0 END) AS TEXT) AS received,
                  CAST(sum(CASE WHEN direction = 'PAID' THEN amount_minor ELSE 0 END) AS TEXT) AS paid
             FROM transactions WHERE archived_at IS NULL GROUP BY person_id
         )
         SELECT count(*) AS "all",
                COALESCE(sum(CASE WHEN diff > 0 THEN 1 ELSE 0 END), 0) AS positive,
                COALESCE(sum(CASE WHEN diff < 0 THEN 1 ELSE 0 END), 0) AS negative,
                COALESCE(sum(CASE WHEN diff = 0 THEN 1 ELSE 0 END), 0) AS settled
           FROM (SELECT CAST(COALESCE(bal.received, '0') AS INTEGER)
                        - CAST(COALESCE(bal.paid, '0') AS INTEGER) AS diff
                   FROM persons p LEFT JOIN bal ON bal.person_id = p.id
                  WHERE p.archived_at IS NULL)`,
      );
      return row;
    },

    /**
     * Occasions tab page: active occasions with their transaction count and total (every amount,
     * received and paid: "إجمالي المناسبة" on the occasion's own page), newest date first,
     * undated last, then newest created first — the SQL equivalent of the client `byDateDesc`
     * (plus `id`, so the order is stable across pages). `total` counts every match.
     */
    listOccasionsPage: async (
      params: { query?: string; limit?: number; offset?: number } = {},
    ): Promise<{
      items: (OccasionSumsRecord & { total: number })[];
      total: number;
    }> => {
      const search = normalizeForSearch(params.query ?? '');
      const limit = Math.max(0, Math.floor(params.limit ?? LIST_PAGE_SIZE));
      const offset = Math.max(0, Math.floor(params.offset ?? 0));
      const args: SqlParam[] = [];
      let where = 'o.archived_at IS NULL';
      if (search !== '') {
        where += ` AND o.title_norm LIKE ? ESCAPE '\\'`;
        args.push(`%${escapeLikePattern(search)}%`);
      }
      // The page is picked first, then only its occasions' transactions are summed (audit Jan 1,
      // N1), as the Persons tab does: a scroll or a keystroke no longer sums the whole notebook.
      const rows = await db.getAllAsync<OccasionSumsRecord & { total: number }>(
        `WITH chosen AS (
           SELECT o.*, COUNT(*) OVER() AS total
             FROM occasions o
            WHERE ${where}
            ORDER BY ${OCCASION_ORDER('o')}
            LIMIT ? OFFSET ?
         ), ${CHOSEN_OCCASION_SUMS}
         SELECT ${CHOSEN_SUMS}
           FROM chosen LEFT JOIN c ON c.occasion_id = chosen.id
          ORDER BY ${OCCASION_ORDER('chosen')}`,
        [...args, limit, offset],
      );
      if (rows.length > 0) return { items: rows, total: rows[0].total };
      // COUNT(*) OVER() rides on a returned row, so a page past the end has no row to carry
      // the total — count the matches directly instead of reporting 0 (a 0 total would make
      // the tab think the search matches nothing and corrupt its paging state).
      const [countRow] = await db.getAllAsync<{ n: number }>(
        `SELECT count(*) AS n FROM occasions o WHERE ${where}`,
        args,
      );
      return { items: rows, total: countRow.n };
    },

    /** Every active occasion with its transaction count and total, for the sheet import. */
    listOccasionsWithSums: () =>
      db.getAllAsync<OccasionSumsRecord>(
        `SELECT ${OCCASION_SUMS} FROM ${OCCASION_SUMS_FROM} WHERE o.archived_at IS NULL`,
      ),

    /**
     * The occasion at the top of the Occasions tab: the nearest one from `today` on, else the
     * latest one before it; with no date on any, the last one added (Zaki, Dec 31). Null when
     * there is no active occasion.
     */
    featuredOccasion: async (today: string): Promise<OccasionSumsRecord | null> => {
      // Chosen first, then only its own transactions summed (audit Jan 1, N1).
      const [row] = await db.getAllAsync<OccasionSumsRecord>(
        `WITH chosen AS (
           SELECT o.*
             FROM occasions o
            WHERE o.archived_at IS NULL
            ORDER BY (o.occasion_date IS NULL),
                     (o.occasion_date < ?),
                     CASE WHEN o.occasion_date >= ? THEN o.occasion_date END ASC,
                     o.occasion_date DESC, o.created_at DESC, o.id ASC
            LIMIT 1
         ), ${CHOSEN_OCCASION_SUMS}
         SELECT ${CHOSEN_SUMS} FROM chosen LEFT JOIN c ON c.occasion_id = chosen.id`,
        [today, today],
      );
      return row ?? null;
    },

    /**
     * Transactions tab page: active transactions with their person's name and occasion's title,
     * newest date first then newest created first. Search folds the same way as the client
     * (person name, occasion title, note — the stored `*_norm` columns over the joins; a NULL
     * name/title/note simply doesn't match, like the client's `?? ''` fields), and the
     * direction/person/occasion filters are the same equalities. `total` counts every match.
     */
    listTransactionsPage: async (
      params: {
        query?: string;
        direction?: 'all' | 'RECEIVED' | 'PAID';
        personId?: string | null;
        occasionId?: string | null;
        limit?: number;
        offset?: number;
      } = {},
    ): Promise<{
      items: (LocalRecord & {
        person_name: string | null;
        occasion_title: string | null;
        total: number;
      })[];
      total: number;
    }> => {
      const search = normalizeForSearch(params.query ?? '');
      const limit = Math.max(0, Math.floor(params.limit ?? LIST_PAGE_SIZE));
      const offset = Math.max(0, Math.floor(params.offset ?? 0));
      const where: string[] = ['t.archived_at IS NULL'];
      const args: SqlParam[] = [];
      if (params.direction && params.direction !== 'all') {
        where.push('t.direction = ?');
        args.push(params.direction);
      }
      if (params.personId) {
        where.push('t.person_id = ?');
        args.push(params.personId);
      }
      if (params.occasionId) {
        where.push('t.occasion_id = ?');
        args.push(params.occasionId);
      }
      if (search !== '') {
        // The same match as the person's name, the occasion's title or the note over the joins,
        // written as lookups, so the count below reads no join per transaction.
        where.push(
          `(t.person_id IN (SELECT id FROM persons WHERE name_norm LIKE ? ESCAPE '\\')
            OR t.occasion_id IN (SELECT id FROM occasions WHERE title_norm LIKE ? ESCAPE '\\')
            OR t.note_norm LIKE ? ESCAPE '\\')`,
        );
        const pattern = `%${escapeLikePattern(search)}%`;
        args.push(pattern, pattern, pattern);
      }
      // The page walks the date index and stops after its rows; the total is counted on its own
      // (audit Jan 1, M2). A COUNT(*) OVER() on the page made SQLite read and sort every
      // matching transaction on every page, with the names joined to each.
      const rows = await db.getAllAsync<
        LocalRecord & { person_name: string | null; occasion_title: string | null }
      >(
        `SELECT t.*, p.name AS person_name, o.title AS occasion_title
           FROM transactions t
           LEFT JOIN persons p ON p.id = t.person_id
           LEFT JOIN occasions o ON o.id = t.occasion_id
          WHERE ${where.join(' AND ')}
          ORDER BY t.transaction_date DESC, t.created_at DESC, t.id ASC
          LIMIT ? OFFSET ?`,
        [...args, limit, offset],
      );
      const [countRow] = await db.getAllAsync<{ n: number }>(
        `SELECT count(*) AS n FROM transactions t WHERE ${where.join(' AND ')}`,
        args,
      );
      return { items: rows.map((row) => ({ ...row, total: countRow.n })), total: countRow.n };
    },

    /** What tells one active transaction from another, for the sheet import's review. */
    recordedTransactions: () =>
      db.getAllAsync<{
        person_id: string;
        direction: 'RECEIVED' | 'PAID';
        amount_minor: number;
        transaction_date: string;
      }>(
        `SELECT DISTINCT person_id, direction, amount_minor, transaction_date
           FROM transactions WHERE archived_at IS NULL`,
      ),

    /** Transactions chip counts over every active transaction (not narrowed by search). */
    countTransactionsByDirection: async (): Promise<{
      all: number;
      RECEIVED: number;
      PAID: number;
    }> => {
      const [row] = await db.getAllAsync<{ all: number; RECEIVED: number; PAID: number }>(
        `SELECT count(*) AS "all",
                COALESCE(sum(CASE WHEN direction = 'RECEIVED' THEN 1 ELSE 0 END), 0) AS "RECEIVED",
                COALESCE(sum(CASE WHEN direction = 'PAID' THEN 1 ELSE 0 END), 0) AS "PAID"
           FROM transactions WHERE archived_at IS NULL`,
      );
      return row;
    },

    /**
     * Create or edit one record. Every change stamps `updated_at` (never going back), which the
     * merge of two devices' backups relies on. An edit that changes nothing writes nothing.
     */
    writeChange: (entity: Entity, kind: OpKind, id: string, values: Record<string, Value>) =>
      inTx(db, (tx) => applyChange(tx, { entity, kind, id, values })),

    /**
     * Several creates/edits in one transaction: all of them are saved, or none (sheet import).
     * Each is stamped as `writeChange` stamps it.
     */
    writeMany: (changes: readonly Change[]) =>
      inTx(db, async (tx) => {
        for (const change of changes) await applyChange(tx, change);
      }),

    /**
     * Deletes one record for good (its row is removed; see `forget`). An occasion's transactions
     * stay without it. A person's transactions go with them when `keepTransactions` is false (or
     * there are none); otherwise the person stays hidden with the name only, so those transactions
     * still show who they were with. Returns false when the record is missing or already deleted.
     */
    remove: async (
      entity: Entity,
      id: string,
      { keepTransactions = false }: { keepTransactions?: boolean } = {},
    ): Promise<boolean> => {
      const { table } = ENTITIES[entity];
      const done = await inTx(db, async (tx) => {
        await tx.execAsync('PRAGMA secure_delete = ON');
        const rec = await getRecord(tx, entity, id);
        if (!rec || rec.archived_at !== null) return false;
        if (entity === 'occasion') {
          // One statement for all of them, each stamped as `nextStamp` would: now, or 1 ms after
          // its own stamp when that isn't earlier than now.
          const now = nextStamp(null);
          await tx.runAsync(
            `UPDATE transactions SET occasion_id = NULL, updated_at =
               max(?, coalesce(strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0.001 seconds'), ?))
             WHERE occasion_id = ?`,
            [now, now, id],
          );
        }
        if (entity === 'person' && keepTransactions) {
          const [{ n }] = await tx.getAllAsync<{ n: number }>(
            'SELECT count(*) AS n FROM transactions WHERE person_id = ?',
            [id],
          );
          if (n > 0) {
            const stamp = nextStamp(rec.updated_at);
            await tx.runAsync(
              `UPDATE persons SET phone = NULL, relationship = NULL, relationship_norm = NULL,
                 notes = NULL, archived_at = ?, updated_at = ? WHERE id = ?`,
              [stamp, stamp, id],
            );
            return true;
          }
        }
        if (entity === 'person') await forget(tx, 'transactions', 'person_id = ?', [id]);
        await forget(tx, table, 'id = ?', [id]);
        if (entity === 'transaction') await tidyReferences(tx);
        return true;
      });
      if (done) await scrubFile(db);
      return done;
    },

    profile: async (): Promise<LocalProfile> => {
      const [row] = await db.getAllAsync<{ profile_json: string | null }>(
        'SELECT profile_json FROM meta WHERE id = 1',
      );
      try {
        const saved = row?.profile_json
          ? (JSON.parse(row.profile_json) as Partial<LocalProfile>)
          : {};
        return { ...DEFAULT_PROFILE, ...saved };
      } catch {
        return DEFAULT_PROFILE;
      }
    },

    setProfile: (profile: LocalProfile) =>
      serial(db, async () => {
        await db.runAsync('UPDATE meta SET profile_json = ? WHERE id = 1', [
          JSON.stringify(profile),
        ]);
      }),

    /** Records per table (a deleted person kept by name for their transactions included). */
    counts: async (): Promise<StoreCounts> => {
      const [row] = await db.getAllAsync<StoreCounts>(
        `SELECT (SELECT count(*) FROM persons) AS persons,
                (SELECT count(*) FROM occasions) AS occasions,
                (SELECT count(*) FROM transactions) AS transactions`,
      );
      return row;
    },

    /** How many records were deleted for good (`deleted_records`): a notebook with any is not new. */
    deletedCount: async (): Promise<number> => {
      const [row] = await db.getAllAsync<{ n: number }>(
        'SELECT count(*) AS n FROM deleted_records',
      );
      return row.n;
    },

    /**
     * Changes whenever any record is added, changed or deleted, or the profile (name, currency) is:
     * the backup compares it with the stamp of the last backup to know whether there is anything new
     * to upload. The sum moves with every edit, because an edit always raises its row's own
     * `updated_at`; the newest one alone missed an edit below a stamp from the future, left by a
     * clock that was ahead (audit Dec 24, #9).
     */
    changeStamp: async (): Promise<string> => {
      const parts = [
        ...RECORD_TABLES.map(
          (t) =>
            `(SELECT count(*) || '/' || ifnull(max(updated_at), '') || '/' ||
                ifnull(sum(CAST(round(unixepoch(updated_at, 'subsec') * 1000) AS INTEGER)), 0)
              FROM ${t})`,
        ),
        `(SELECT count(*) FROM deleted_records)`,
        `(SELECT ifnull(profile_json, '') FROM meta WHERE id = 1)`,
      ];
      const [row] = await db.getAllAsync<{ stamp: string }>(
        `SELECT ${parts.join(` || '|' || `)} AS stamp`,
      );
      return row.stamp;
    },
  };
}

// --- The device's store -------------------------------------------------------------------------

/** Throws `newer_schema` / `unreadable` unless the files are absent or a supported version. */
async function assertSupportedFiles(file: string): Promise<void> {
  const v = await readSchemaVersion(file);
  if (v === 'unreadable') throw new LocalStoreError('unreadable');
  if (v !== 'absent' && v.version > SCHEMA_VERSION) throw new LocalStoreError('newer_schema');
}

let handle: OpenDb | null = null;
let current: LocalStore | null = null;
/** The open under way: a second caller joins it instead of opening the file again. */
let opening: Promise<LocalStore> | null = null;
/** The close under way: an open waits for it, so it never works on files still in use. */
let closing: Promise<void> | null = null;

/**
 * Opens the device's store (once per run) and makes it the repositories' store. A newer or
 * unreadable file stays untouched (`LocalStoreError`). Callers that arrive together share one
 * open: during a restore the store gate can ask while the restore reopens, and two opens each
 * finishing the swap once deleted the restored file (the store then opened empty).
 *
 * Every read and save goes through here too, not only the start: the store can be gone while its
 * screens are up (a restore that failed after closing it, or Fast Refresh running this module
 * again). Then the next read, or "try again", opens it.
 */
export async function openLocalStore(): Promise<LocalStore> {
  if (current) return current;
  opening ??= openStore().finally(() => {
    opening = null;
  });
  return opening;
}

async function openStore(): Promise<LocalStore> {
  await closing;
  if (current) return current;
  await finishPendingSwap(STORE_FILE);
  await assertSupportedFiles(STORE_FILE);
  let db: OpenDb;
  try {
    db = await openDb(STORE_FILE);
  } catch (e) {
    throw new LocalStoreError('io', e);
  }
  try {
    const store = await createLocalStore(db);
    // A notebook from the account-based build moves over once. A failed copy is a user-visible,
    // retryable error (M4): the old file stays untouched and the next start tries again, instead
    // of silently opening an empty ledger.
    const legacy = await findLegacyStoreFile();
    if (legacy !== null) {
      try {
        await importLegacyStore(store, legacy);
      } catch (e) {
        throw new LocalStoreError('legacy_import_failed', e);
      }
    }
    handle = db;
    current = store;
    return store;
  } catch (e) {
    await db.closeAsync().catch(() => undefined);
    throw e instanceof LocalStoreError ? e : new LocalStoreError('io', e);
  }
}

/**
 * Closes the device's store; the next `openLocalStore` opens the file again (restore). `whileClosed`
 * is work on its files: an open waits for that too.
 */
export async function closeLocalStore(whileClosed?: () => Promise<void>): Promise<void> {
  const db = handle;
  current = null;
  handle = null;
  const run = (async () => {
    await db?.closeAsync();
    await whileClosed?.();
  })();
  closing = run;
  try {
    await run;
  } finally {
    if (closing === run) closing = null;
  }
}

export function setCurrentStore(store: LocalStore | null): void {
  current = store;
}

export function currentStoreOrNull(): LocalStore | null {
  return current;
}

export function requireCurrentStore(): LocalStore {
  if (!current) throw new LocalStoreError('io', new Error('no local store open'));
  return current;
}
