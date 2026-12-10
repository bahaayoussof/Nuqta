// Per-account local store (004 Offline-First). Contract: specs/004-offline-first/contracts/
// sync-protocol.md §Local store API; shapes and invariants: data-model.md §2–§3.
//
// `createAccountStore(db, userId)` binds the store API to an open `Db`; `openAccountStore` opens
// the account's file `nuqta-<userId>.db`. Device state (current / inactive accounts, removal
// marker) lives in AsyncStorage, outside any account database. Nothing here deletes a file except
// the removal sequence, which only runs on the user's explicit, confirmed choice.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { Directory, Paths } from 'expo-file-system';

import { type BalanceInput, type BalanceStatus, deriveBalance, type Direction } from '@/lib/balance';
import { supabase } from '@/services/auth/supabaseClient';

import { MAX_RETRY_DELAY_MS } from '@/services/sync/backoff';

import { type Db, LocalStoreError, openDb, type OpenDb } from './db';
import { deleteDbFiles, readSchemaVersion } from './dbFiles';
import { runMigrations, SCHEMA_VERSION } from './schema';

export type Entity = 'person' | 'occasion' | 'transaction';
export type OpKind = 'create' | 'update' | 'archive';
export type SyncState = 'synced' | 'pending' | 'blocked';
export type SyncPausedReason = 'auth_required' | 'deletion_pending' | 'account_deleted';
export type SyncErrorCategory =
  | 'network'
  | 'timeout'
  | 'server_error'
  | 'rate_limited'
  | 'validation'
  | 'forbidden'
  | 'conflict'
  | 'archived_remotely'
  | 'not_found'
  | 'auth_required'
  | 'unknown_error'
  /** 006: `23503` — a referenced person/occasion does not exist on the server for this account. */
  | 'dependency_missing'
  /** 006 (U9): a transaction create's id is taken by a row this account cannot see. */
  | 'id_collision';

type Value = string | number | null;

export type LocalRecord = {
  id: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  server_version: number | null;
  sync_state: SyncState;
  server_snapshot: string | null;
  [field: string]: Value;
};

/** A server row as selected by sync: record columns + `version`, `last_op_id`. */
export type ServerRow = { id: string; version: number; [column: string]: Value };

export type OutboxOp = {
  seq: number;
  op_id: string;
  entity: Entity;
  entity_id: string;
  kind: OpKind;
  payload: string;
  state: 'pending' | 'in_flight' | 'blocked';
  attempts: number;
  next_attempt_at: number;
  last_error: SyncErrorCategory | null;
  created_at: number;
};

export type SyncLogEntry = {
  at: number;
  op_id: string | null;
  entity: Entity | null;
  kind: OpKind | 'pull' | null;
  outcome: string;
  http_status: number | null;
};

export type DeletionRequest = { requestId: string; secret: string };

export type StoreStatus = {
  pending: number;
  inFlight: number;
  blocked: number;
  unsynchronized: number;
  paused: SyncPausedReason | null;
  /** Failure of the pending op tried last (offline vs waiting on the server), or null. */
  lastError: SyncErrorCategory | null;
};

const ENTITIES = {
  person: { table: 'persons', fields: ['name', 'phone', 'relationship', 'notes'] },
  occasion: { table: 'occasions', fields: ['title', 'type', 'occasion_date', 'notes'] },
  transaction: {
    table: 'transactions',
    fields: ['person_id', 'occasion_id', 'direction', 'amount_minor', 'transaction_date', 'note'],
  },
} as const satisfies Record<Entity, { table: string; fields: readonly string[] }>;

const SNAPSHOT_EXTRA = ['archived_at', 'created_at', 'updated_at'] as const;

/** Pull / lookup order: referenced entities before the transactions that reference them. */
const ENTITY_ORDER = ['person', 'occasion', 'transaction'] as const satisfies readonly Entity[];

/**
 * 006 waiting predicate (research R4, sync-protocol §Effective references) over outbox row `o`: a
 * transaction op whose effective reference — its payload key, else the record's
 * `server_snapshot`, else the current local value — names a local person/occasion that the server
 * has never confirmed. A reference with no local row is not waiting (the server decides, 23503).
 */
const effRef = (key: 'person_id' | 'occasion_id') =>
  `CASE WHEN json_type(o.payload, '$.${key}') IS NOT NULL THEN json_extract(o.payload, '$.${key}')
        WHEN t.server_snapshot IS NOT NULL THEN json_extract(t.server_snapshot, '$.${key}')
        ELSE t.${key} END`;
const WAITING = `(o.entity = 'transaction' AND EXISTS (
  SELECT 1 FROM transactions t WHERE t.id = o.entity_id AND (
    EXISTS (SELECT 1 FROM persons p WHERE p.id = ${effRef('person_id')} AND p.server_version IS NULL)
    OR EXISTS (SELECT 1 FROM occasions c WHERE c.id = ${effRef('occasion_id')} AND c.server_version IS NULL))))`;

/** SQL rank of a pause reason (`meta.sync_paused_reason`); NULL = not paused. */
const pauseRank = (expr: string) =>
  `CASE ${expr} WHEN 'account_deleted' THEN 3 WHEN 'deletion_pending' THEN 2 WHEN 'auth_required' THEN 1 ELSE 0 END`;

const iso = (ms: number) => new Date(ms).toISOString();
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const k of keys) out[k] = (source[k] as Value | undefined) ?? null;
  return out;
}

type ProfileTime = { seconds: number; fraction: string };

/**
 * A profile's `updatedAt` at full precision, or null when missing or unreadable. The server sends
 * microseconds, which `Date.parse` (and SQLite's date functions) cut to milliseconds, so the
 * fraction is kept apart as fixed-width digits and compared after the whole seconds.
 */
function profileTime(profile: unknown): ProfileTime | null {
  const at = (profile as { updatedAt?: unknown } | null)?.updatedAt;
  if (typeof at !== 'string') return null;
  const frac = /\.(\d+)/.exec(at);
  const seconds = Date.parse(frac ? at.replace(frac[0], '') : at);
  if (Number.isNaN(seconds)) return null;
  return { seconds, fraction: (frac?.[1] ?? '').padEnd(9, '0').slice(0, 9) };
}

const laterThan = (a: ProfileTime | null, b: ProfileTime | null) =>
  a !== null &&
  b !== null &&
  (a.seconds > b.seconds || (a.seconds === b.seconds && a.fraction > b.fraction));

const LOCK_RETRY_MS = [50, 100, 200, 400, 800, 1600, 2000]; // ≈ 5 s in total

/**
 * expo-sqlite runs an exclusive transaction on its own connection, which has no busy timeout: a
 * write on the main connection (sync engine) makes it fail at once with "database is locked". The
 * transaction rolled back completely, so it is retried a few times before the error surfaces.
 *
 * Two exclusive transactions of one store never race: they run one after another. Otherwise a long
 * one (the engine's full pull, ~2,000 rows) outlasts the retries of a user action started meanwhile,
 * which then failed as "database is locked" (followup-006-discard-confirm-noop).
 */
const txQueues = new WeakMap<Db, Promise<unknown>>();

function inTx<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  const next = (txQueues.get(db) ?? Promise.resolve()).then(() => inTxNow(db, fn));
  txQueues.set(db, next.catch(() => undefined));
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
      const locked = /database is locked|SQLITE_BUSY/i.test(`${String(e)} ${String((e as { cause?: unknown })?.cause)}`);
      if (!locked || attempt >= LOCK_RETRY_MS.length) throw e;
      await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS[attempt]));
    }
  }
}

async function getRecord(db: Db, entity: Entity, id: string): Promise<LocalRecord | null> {
  const rows = await db.getAllAsync<LocalRecord>(
    `SELECT * FROM ${ENTITIES[entity].table} WHERE id = ?`,
    [id],
  );
  return rows[0] ?? null;
}

async function locate(db: Db, id: string): Promise<{ entity: Entity; rec: LocalRecord } | null> {
  for (const entity of ENTITY_ORDER) {
    const rec = await getRecord(db, entity, id);
    if (rec) return { entity, rec };
  }
  return null;
}

const opsOf = (db: Db, entityId: string) =>
  db.getAllAsync<OutboxOp>('SELECT * FROM outbox WHERE entity_id = ? ORDER BY seq', [entityId]);

async function insertOp(db: Db, entity: Entity, entityId: string, kind: OpKind, payload: object) {
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [randomUUID(), entity, entityId, kind, JSON.stringify(payload), now, now],
  );
}

/** Removes `keys` from every update op; update ops left empty are deleted. */
async function stripFields(db: Db, ops: OutboxOp[], keys: string[]) {
  if (keys.length === 0) return;
  for (const op of ops) {
    if (op.kind !== 'update') continue;
    const payload = JSON.parse(op.payload) as Record<string, Value>;
    if (!keys.some((k) => k in payload)) continue;
    for (const k of keys) delete payload[k];
    if (Object.keys(payload).length === 0) {
      await db.runAsync('DELETE FROM outbox WHERE seq = ?', [op.seq]);
    } else {
      await db.runAsync('UPDATE outbox SET payload = ? WHERE seq = ?', [
        JSON.stringify(payload),
        op.seq,
      ]);
    }
  }
}

async function setSnapshot(db: Db, entity: Entity, row: ServerRow) {
  const snapshot = pick(row, [...ENTITIES[entity].fields, ...SNAPSHOT_EXTRA]);
  await db.runAsync(
    `UPDATE ${ENTITIES[entity].table} SET server_snapshot = ?, server_version = ? WHERE id = ?`,
    [JSON.stringify(snapshot), row.version, row.id],
  );
}

/**
 * Projection invariant (data-model §2): editable fields + `archived_at` := `server_snapshot` (or
 * nothing for a never-confirmed create) overlaid with every op of the record in `seq` order;
 * `sync_state` recomputed. A record with neither snapshot nor ops is deleted. Runs inside the
 * caller's transaction.
 */
async function rebase(db: Db, entity: Entity, id: string): Promise<LocalRecord | null> {
  const { table, fields } = ENTITIES[entity];
  const rec = await getRecord(db, entity, id);
  if (!rec) return null;
  const ops = await opsOf(db, id);
  const snap = rec.server_snapshot
    ? (JSON.parse(rec.server_snapshot) as Record<string, Value>)
    : null;
  if (!snap && ops.length === 0) {
    await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, [id]);
    return null;
  }

  const next = pick(snap ?? rec, [...fields, ...SNAPSHOT_EXTRA]);
  if (!snap) for (const f of [...fields, 'archived_at']) next[f] = null; // keeps local timestamps
  for (const op of ops) {
    if (op.kind === 'archive') {
      next.archived_at = iso(op.created_at);
    } else {
      const payload = JSON.parse(op.payload) as Record<string, Value>;
      for (const f of fields) if (f in payload) next[f] = payload[f];
    }
    next.updated_at = iso(op.created_at);
  }
  const syncState: SyncState =
    ops.length === 0 ? 'synced' : ops[0].state === 'blocked' ? 'blocked' : 'pending';

  const columns = [...fields, ...SNAPSHOT_EXTRA];
  await db.runAsync(
    `UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')}, sync_state = ? WHERE id = ?`,
    [...columns.map((c) => next[c] ?? null), syncState, id],
  );
  return getRecord(db, entity, id);
}

/** Applies pulled rows; returns how many local rows it wrote (0 = the table is unchanged). */
async function applyPullTx(db: Db, entity: Entity, rows: ServerRow[]): Promise<number> {
  const { table, fields } = ENTITIES[entity];
  const columns = ['id', ...fields, ...SNAPSHOT_EXTRA];
  if (rows.length === 0) return 0; // nothing to apply: the table is not even read
  // Two reads per table instead of one per row, and no write for a row the device already holds:
  // the server bumps `version` on every update, so the same version means the same row. A full
  // pull of ~2,000 unchanged rows then holds the write lock for two reads, not ~4,000 statements.
  const held = new Map(
    (
      await db.getAllAsync<{ id: string; server_version: number | null }>(
        `SELECT id, server_version FROM ${table}`,
      )
    ).map((r) => [r.id, r.server_version]),
  );
  const queued = new Set(
    (await db.getAllAsync<{ entity_id: string }>('SELECT DISTINCT entity_id FROM outbox')).map(
      (r) => r.entity_id,
    ),
  );
  let written = 0;
  for (const row of rows) {
    if (queued.has(row.id)) continue; // unsynchronized local changes win until confirmed
    if (held.get(row.id) === row.version) continue; // unchanged since the last pull
    const values = columns.map((c) => row[c] ?? null);
    await db.runAsync(
      `INSERT INTO ${table} (${columns.join(', ')}, server_version, server_snapshot, sync_state)
       VALUES (${columns.map(() => '?').join(', ')}, ?, ?, 'synced')
       ON CONFLICT (id) DO UPDATE SET
         ${[...columns.slice(1), 'server_version', 'server_snapshot'].map((c) => `${c} = excluded.${c}`).join(', ')},
         sync_state = 'synced'`,
      [...values, row.version, JSON.stringify(pick(row, [...fields, ...SNAPSHOT_EXTRA]))],
    );
    written += 1;
  }
  return written;
}

/** 006 cascade discard plan of a never-confirmed person/occasion X (data-model §5, FR-022b). */
export type DiscardPlan =
  | { kind: 'n/a' }
  | { kind: 'simple' }
  | { kind: 'cascade'; ids: string[]; n: number }
  | { kind: 'refused'; n: number }
  | { kind: 'changed' };

/** Eligibility changed between the dialog and the confirmation: nothing was changed (FR-022b). */
export class DiscardChangedError extends Error {
  constructor(readonly reason: 'in_flight' | 'plan') {
    super(`discard changed: ${reason}`);
    this.name = 'DiscardChangedError';
  }
}

/**
 * FR-022a: transactions whose current value references X, or whose queued ops carry X in a
 * reference field, active or archived; sorted by id.
 */
const dependentsOf = (db: Db, id: string) =>
  db.getAllAsync<{ id: string; server_version: number | null }>(
    `SELECT t.id, t.server_version FROM transactions t
     WHERE t.person_id = ? OR t.occasion_id = ? OR EXISTS (
       SELECT 1 FROM outbox o WHERE o.entity_id = t.id
         AND (json_extract(o.payload, '$.person_id') = ? OR json_extract(o.payload, '$.occasion_id') = ?))
     ORDER BY t.id`,
    [id, id, id, id],
  );

async function anyInFlight(db: Db, ids: string[]): Promise<boolean> {
  const rows = await db.getAllAsync<{ n: number }>(
    `SELECT count(*) AS n FROM outbox WHERE state = 'in_flight'
     AND entity_id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
  return rows[0].n > 0;
}

async function discardPlanTx(db: Db, id: string): Promise<DiscardPlan> {
  const found = await locate(db, id);
  if (!found || found.entity === 'transaction' || found.rec.server_version !== null) {
    return { kind: 'n/a' };
  }
  if ((await opsOf(db, id))[0]?.state !== 'blocked') return { kind: 'n/a' };
  const deps = await dependentsOf(db, id);
  if (deps.length === 0) return { kind: 'simple' };
  const confirmed = deps.filter((d) => d.server_version !== null).length;
  if (confirmed > 0) return { kind: 'refused', n: confirmed };
  if (await anyInFlight(db, deps.map((d) => d.id))) return { kind: 'changed' };
  return { kind: 'cascade', ids: deps.map((d) => d.id), n: deps.length };
}

const samePlan = (a: DiscardPlan, b: DiscardPlan) =>
  a.kind === b.kind &&
  (a.kind !== 'cascade' || (b.kind === 'cascade' && a.ids.join() === [...b.ids].sort().join()));

export type AccountStore = Awaited<ReturnType<typeof createAccountStore>>;

/**
 * Store methods that can change `status()` (outbox states, the pause). Each one tells the
 * listeners of its account once it settles, so the sync indicator follows writes instead of
 * polling. Keyed by account, not by instance: a second instance of the same account (opened at
 * start-up) counts too.
 */
const STATUS_WRITES = [
  'writeChange',
  'markInFlight',
  'markWaiting',
  'markRetry',
  'markBlocked',
  'confirm',
  'resolveKeepMine',
  'resolveUseSaved',
  'retry',
  'discard',
  'resetInFlight',
  'pauseSync',
  'resumeSync',
  'beginAccountDeletion',
  'resolveDeletionFailed',
  'markAccountDeleted',
] as const;

const statusListeners = new Map<string, Set<() => void>>();

/** Calls `listener` after any write that may change `userId`'s sync status. Returns the unsubscribe. */
export function onStoreStatusChange(userId: string, listener: () => void): () => void {
  const set = statusListeners.get(userId) ?? new Set();
  set.add(listener);
  statusListeners.set(userId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0 && statusListeners.get(userId) === set) statusListeners.delete(userId);
  };
}

function notifyStatusChange(userId: string) {
  for (const listener of [...(statusListeners.get(userId) ?? [])]) listener();
}

/** Binds the store API to an open database of `userId` (migrations, owner check, in-flight reset). */
export async function createAccountStore(db: Db, userId: string) {
  await runMigrations(db);
  const [meta] = await db.getAllAsync<{ owner_user_id: string }>(
    'SELECT owner_user_id FROM meta WHERE id = 1',
  );
  if (!meta) {
    await db.runAsync('INSERT INTO meta (id, owner_user_id) VALUES (1, ?)', [userId]);
  } else if (meta.owner_user_id !== userId) {
    throw new LocalStoreError('owner_mismatch');
  }

  const store = {
    userId,

    list: (entity: Entity) =>
      db.getAllAsync<LocalRecord>(
        `SELECT * FROM ${ENTITIES[entity].table} WHERE archived_at IS NULL`,
      ),

    get: (entity: Entity, id: string) => getRecord(db, entity, id),

    /**
     * 005 Transactions list: active transactions, newest date first then newest created first
     * (FR-015), each with its person's name and occasion's title. Archived persons/occasions still
     * resolve (FR-012): the joins do not filter on `archived_at`. One query instead of three full
     * table reads (all columns, `server_snapshot` included), a JS sort and a lookup per archived
     * reference.
     */
    listTransactionsWithNames: () =>
      db.getAllAsync<LocalRecord & { person_name: string | null; occasion_title: string | null }>(
        `SELECT t.id, t.person_id, t.occasion_id, t.direction, t.amount_minor, t.transaction_date,
                t.note, t.archived_at, t.created_at, t.updated_at, t.server_version, t.sync_state,
                NULL AS server_snapshot, p.name AS person_name, o.title AS occasion_title
         FROM transactions t
         LEFT JOIN persons p ON p.id = t.person_id
         LEFT JOIN occasions o ON o.id = t.occasion_id
         WHERE t.archived_at IS NULL
         ORDER BY t.transaction_date DESC, t.created_at DESC`,
      ),

    /**
     * 005 (research R9): each person's balance over its active transactions (archived persons
     * included — no join). Rows are read, never summed in SQL; `deriveBalance` accumulates in
     * `BigInt`, so the result is exact and never JSON-serializable.
     */
    balances: async (): Promise<Map<string, { balanceMinor: bigint; status: BalanceStatus }>> => {
      const rows = await db.getAllAsync<{
        person_id: string;
        direction: Direction;
        amount_minor: number;
      }>('SELECT person_id, direction, amount_minor FROM transactions WHERE archived_at IS NULL');
      const byPerson = new Map<string, BalanceInput[]>();
      for (const row of rows) {
        const items = byPerson.get(row.person_id) ?? [];
        items.push({ direction: row.direction, amountMinor: row.amount_minor });
        byPerson.set(row.person_id, items);
      }
      return new Map([...byPerson].map(([id, items]) => [id, deriveBalance(items)]));
    },

    /** 005: active transactions per occasion (a count, not money). */
    occasionCounts: async (): Promise<Map<string, number>> => {
      const rows = await db.getAllAsync<{ occasion_id: string; n: number }>(
        `SELECT occasion_id, count(*) AS n FROM transactions
         WHERE archived_at IS NULL AND occasion_id IS NOT NULL GROUP BY occasion_id`,
      );
      return new Map(rows.map((r) => [r.occasion_id, r.n]));
    },

    writeChange: (entity: Entity, kind: OpKind, id: string, values: Record<string, Value>) =>
      inTx(db, async (tx) => {
        const { table, fields } = ENTITIES[entity];
        if (kind === 'create') {
          const now = iso(Date.now());
          const payload = pick(values, fields);
          await tx.runAsync(
            `INSERT INTO ${table} (id, ${fields.join(', ')}, created_at, updated_at, sync_state)
             VALUES (?, ${fields.map(() => '?').join(', ')}, ?, ?, 'pending')`,
            [id, ...fields.map((f) => payload[f]), now, now],
          );
          await insertOp(tx, entity, id, 'create', payload);
          return rebase(tx, entity, id);
        }

        const rec = await getRecord(tx, entity, id);
        if (!rec) return null;
        if (kind === 'archive') {
          if (rec.archived_at === null) await insertOp(tx, entity, id, 'archive', {});
          return rebase(tx, entity, id);
        }

        const diff: Record<string, Value> = {};
        for (const f of fields) {
          if (values[f] !== undefined && !same(values[f], rec[f])) diff[f] = values[f];
        }
        if (Object.keys(diff).length === 0) return rec;

        const ops = await opsOf(tx, id);
        const head = ops[0];
        if (head?.state === 'blocked' && head.last_error === 'validation') {
          // Spec edge case (T038): the edit replaces the blocked payload; later ops lose the
          // same fields so the newest values win in the projection.
          await stripFields(tx, ops.slice(1), Object.keys(diff));
          await tx.runAsync(
            `UPDATE outbox SET payload = ?, state = 'pending', last_error = NULL, next_attempt_at = ?
             WHERE seq = ?`,
            [JSON.stringify({ ...JSON.parse(head.payload), ...diff }), Date.now(), head.seq],
          );
        } else {
          await insertOp(tx, entity, id, 'update', diff);
        }
        return rebase(tx, entity, id);
      }),

    /**
     * Head op per record that is pending and due, in `seq` order. A retry time further ahead than
     * the longest backoff can only come from a clock that moved back → due now (never parked).
     * 006: a head op waiting on an unconfirmed person/occasion (`WAITING`) is not returned.
     */
    nextOps: (now = Date.now()) =>
      db.getAllAsync<OutboxOp>(
        `SELECT o.* FROM outbox o
         WHERE o.seq = (SELECT min(seq) FROM outbox WHERE entity_id = o.entity_id)
           AND o.state = 'pending' AND (o.next_attempt_at <= ? OR o.next_attempt_at > ?)
           AND NOT ${WAITING}
         ORDER BY o.seq`,
        [now, now + MAX_RETRY_DELAY_MS],
      ),

    /** 006: the waiting predicate for one op (sync-protocol §Effective references). */
    waitingOn: async (op: OutboxOp) =>
      (
        await db.getAllAsync<{ w: number }>(
          `SELECT ${WAITING} AS w FROM outbox o WHERE o.seq = ?`,
          [op.seq],
        )
      )[0]?.w === 1,

    /**
     * Earliest retry time of a sendable op — a record's head op, the same ones `nextOps` returns
     * (ops queued behind a blocked or in-flight head never count: they would arm a 0 ms timer
     * forever) — or null. Clock-skewed times → `now`.
     */
    nextAttemptAt: async (now = Date.now()) =>
      (
        await db.getAllAsync<{ t: number | null }>(
          `SELECT min(CASE WHEN o.next_attempt_at > ? THEN ? ELSE o.next_attempt_at END) AS t
           FROM outbox o
           WHERE o.state = 'pending'
             AND o.seq = (SELECT min(seq) FROM outbox WHERE entity_id = o.entity_id)
             AND NOT ${WAITING}`,
          [now + MAX_RETRY_DELAY_MS, now],
        )
      )[0].t,

    /** FR-036: one row per send outcome — never payload or record fields. */
    appendLog: async (entry: SyncLogEntry) => {
      await db.runAsync(
        'INSERT INTO sync_log (at, op_id, entity, kind, outcome, http_status) VALUES (?, ?, ?, ?, ?, ?)',
        [entry.at, entry.op_id, entry.entity, entry.kind, entry.outcome, entry.http_status],
      );
    },

    /** 006 (U6): only a still-pending op goes in flight; `false` → send nothing for it. */
    markInFlight: async (op: OutboxOp) =>
      (
        await db.runAsync(
          "UPDATE outbox SET state = 'in_flight', attempts = attempts + 1 WHERE seq = ? AND state = 'pending'",
          [op.seq],
        )
      ).changes === 1,

    /**
     * 006 (FR-021b): `23503` while still waiting → back to pending, the send's attempt returned
     * (net 0). Conditional on `in_flight`, so it pairs with exactly one `markInFlight`.
     */
    markWaiting: async (op: OutboxOp) =>
      (
        await db.runAsync(
          `UPDATE outbox SET state = 'pending', attempts = attempts - 1, last_error = NULL
           WHERE seq = ? AND state = 'in_flight'`,
          [op.seq],
        )
      ).changes === 1,

    markRetry: async (op: OutboxOp, category: SyncErrorCategory, delayMs: number) => {
      await db.runAsync(
        "UPDATE outbox SET state = 'pending', last_error = ?, next_attempt_at = ? WHERE seq = ?",
        [category, Date.now() + delayMs, op.seq],
      );
    },

    markBlocked: (op: OutboxOp, category: SyncErrorCategory) =>
      inTx(db, async (tx) => {
        await tx.runAsync("UPDATE outbox SET state = 'blocked', last_error = ? WHERE seq = ?", [
          category,
          op.seq,
        ]);
        await rebase(tx, op.entity, op.entity_id);
      }),

    /** Op applied on the server: adopt its row, re-overlay the remaining ops (FR-019). */
    confirm: (op: OutboxOp, row: ServerRow) =>
      inTx(db, async (tx) => {
        await tx.runAsync('DELETE FROM outbox WHERE seq = ?', [op.seq]);
        await setSnapshot(tx, op.entity, row);
        await rebase(tx, op.entity, op.entity_id);
      }),

    applyPull: (entity: Entity, rows: ServerRow[]) =>
      inTx(db, (tx) => applyPullTx(tx, entity, rows)),

    initialize: (rows: Partial<Record<Entity, ServerRow[]>>, profile: unknown) =>
      inTx(db, async (tx) => {
        for (const entity of ENTITY_ORDER) await applyPullTx(tx, entity, rows[entity] ?? []);
        await tx.runAsync('UPDATE meta SET initialized_at = ?, profile_json = ? WHERE id = 1', [
          Date.now(),
          JSON.stringify(profile),
        ]);
      }),

    /**
     * Newest server `updated_at` (ms) an applied pull saw, or null: the next pull reads every row.
     * Kept in `meta.last_pull_at`, so the store's schema is unchanged.
     */
    pullCursor: async () =>
      (
        await db.getAllAsync<{ last_pull_at: number | null }>(
          'SELECT last_pull_at FROM meta WHERE id = 1',
        )
      )[0].last_pull_at,

    /** Only after the pulled rows are written: a cursor never runs ahead of the data. */
    setPullCursor: async (at: number) => {
      await db.runAsync('UPDATE meta SET last_pull_at = ? WHERE id = 1', [at]);
    },

    isInitialized: async () =>
      (
        await db.getAllAsync<{ initialized_at: number | null }>(
          'SELECT initialized_at FROM meta WHERE id = 1',
        )
      )[0].initialized_at !== null,

    profile: async (): Promise<unknown> => {
      const [{ profile_json }] = await db.getAllAsync<{ profile_json: string | null }>(
        'SELECT profile_json FROM meta WHERE id = 1',
      );
      return profile_json === null ? null : JSON.parse(profile_json);
    },

    /** FR-037: refreshed after each successful online session check. */
    setProfile: async (profile: unknown) => {
      await db.runAsync('UPDATE meta SET profile_json = ? WHERE id = 1', [JSON.stringify(profile)]);
    },

    /**
     * Writes `profile` unless the saved one has a later `updatedAt`. The write only lands on the
     * exact profile that was compared (compare-and-set): if a newer one was saved meanwhile (the
     * online session check), the comparison runs again, so an older profile never overwrites it.
     * A missing or unreadable time on either side writes, as `setProfile` would.
     */
    setProfileUnlessNewer: async (profile: unknown) => {
      const incoming = profileTime(profile);
      const json = JSON.stringify(profile);
      for (;;) {
        const [{ profile_json: saved }] = await db.getAllAsync<{ profile_json: string | null }>(
          'SELECT profile_json FROM meta WHERE id = 1',
        );
        if (laterThan(saved === null ? null : profileTime(JSON.parse(saved)), incoming)) return;
        const { changes } = await db.runAsync(
          'UPDATE meta SET profile_json = ? WHERE id = 1 AND profile_json IS ?',
          [json, saved],
        );
        if (changes === 1) return;
      }
    },

    /** Conflict, with a freshly re-read server row (data-model §3, Clarification Q4). */
    resolveKeepMine: (entityId: string, row: ServerRow) =>
      inTx(db, async (tx) => {
        const found = await locate(tx, entityId);
        if (!found) return;
        const { entity, rec } = found;
        const oldSnap = rec.server_snapshot
          ? (JSON.parse(rec.server_snapshot) as Record<string, Value>)
          : {};
        const ops = await opsOf(tx, entityId);
        const touched = new Set(
          ops.filter((o) => o.kind === 'update').flatMap((o) => Object.keys(JSON.parse(o.payload))),
        );
        // Net-unchanged exclusion: a field changed and changed back keeps the server value.
        await stripFields(
          tx,
          ops,
          [...touched].filter((f) => same(rec[f], oldSnap[f])),
        );
        await setSnapshot(tx, entity, row);
        await tx.runAsync(
          `UPDATE outbox SET state = 'pending', last_error = NULL, next_attempt_at = ?
           WHERE entity_id = ? AND state = 'blocked'`,
          [Date.now(), entityId],
        );
        await rebase(tx, entity, entityId);
      }),

    /** Conflict, with a freshly re-read server row; caller has the user's confirmation. */
    resolveUseSaved: (entityId: string, row: ServerRow) =>
      inTx(db, async (tx) => {
        const found = await locate(tx, entityId);
        if (!found) return;
        await tx.runAsync('DELETE FROM outbox WHERE entity_id = ?', [entityId]);
        await setSnapshot(tx, found.entity, row);
        await rebase(tx, found.entity, entityId);
      }),

    /** Needs Attention list: blocked ops (one head op per record), in `seq` order. */
    blockedOps: () =>
      db.getAllAsync<OutboxOp>("SELECT * FROM outbox WHERE state = 'blocked' ORDER BY seq"),

    /** Every queued op of one record, in `seq` order. */
    ops: (entityId: string) => opsOf(db, entityId),

    /** Needs Attention "Retry": the record's blocked op is sent again, with a fresh backoff. */
    retry: (entityId: string) =>
      inTx(db, async (tx) => {
        const found = await locate(tx, entityId);
        if (!found) return;
        await tx.runAsync(
          `UPDATE outbox SET state = 'pending', last_error = NULL, attempts = 0, next_attempt_at = ?
           WHERE entity_id = ? AND state = 'blocked'`,
          [Date.now(), entityId],
        );
        await rebase(tx, found.entity, entityId);
      }),

    /** 006: what discarding `entityId` would do now (dialog choice, FR-022b). */
    discardPlan: (entityId: string) => discardPlanTx(db, entityId),

    /**
     * Non-conflict blocked reasons; caller has the user's confirmation. With `expected` (006, a
     * never-confirmed person/occasion): under the write lock, refuse if any op of X or a dependent
     * is in flight or the plan changed (`DiscardChangedError`, nothing written); else remove X and
     * its dependents (records + ops) atomically, one `discarded` log row each (ids only, U7).
     */
    discard: (entityId: string, expected?: DiscardPlan) =>
      inTx(db, async (tx) => {
        const found = await locate(tx, entityId);
        // A pull skips rows with queued changes, and a discarded record falls back to its last
        // confirmed value: the next pull reads every row again, so it picks up any newer one.
        const forgetPullCursor = () =>
          tx.runAsync('UPDATE meta SET last_pull_at = NULL WHERE id = 1');
        if (!expected) {
          if (!found) return;
          await tx.runAsync('DELETE FROM outbox WHERE entity_id = ?', [entityId]);
          await rebase(tx, found.entity, entityId);
          await forgetPullCursor();
          return;
        }
        if (!found) throw new DiscardChangedError('plan');
        const deps = (await dependentsOf(tx, entityId)).map((d) => d.id);
        if (await anyInFlight(tx, [entityId, ...deps])) throw new DiscardChangedError('in_flight');
        const plan = await discardPlanTx(tx, entityId);
        if ((plan.kind !== 'simple' && plan.kind !== 'cascade') || !samePlan(plan, expected)) {
          throw new DiscardChangedError('plan');
        }
        const removed: { entity: Entity; id: string }[] = [
          { entity: found.entity, id: entityId },
          ...(plan.kind === 'cascade' ? plan.ids.map((id) => ({ entity: 'transaction' as const, id })) : []),
        ];
        for (const { entity, id } of removed) {
          const [head] = await opsOf(tx, id);
          await tx.runAsync(
            "INSERT INTO sync_log (at, op_id, entity, kind, outcome) VALUES (?, ?, ?, ?, 'discarded')",
            [Date.now(), head?.op_id ?? null, entity, head?.kind ?? null],
          );
          await tx.runAsync('DELETE FROM outbox WHERE entity_id = ?', [id]);
          await tx.runAsync(`DELETE FROM ${ENTITIES[entity].table} WHERE id = ?`, [id]);
        }
        await forgetPullCursor();
      }),

    status: async (): Promise<StoreStatus> => {
      const counts = await db.getAllAsync<{ state: OutboxOp['state']; n: number }>(
        'SELECT state, count(*) AS n FROM outbox GROUP BY state',
      );
      const by = (s: OutboxOp['state']) => counts.find((c) => c.state === s)?.n ?? 0;
      const [{ sync_paused_reason }] = await db.getAllAsync<{
        sync_paused_reason: SyncPausedReason | null;
      }>('SELECT sync_paused_reason FROM meta WHERE id = 1');
      const [last] = await db.getAllAsync<{ last_error: SyncErrorCategory }>(
        `SELECT last_error FROM outbox WHERE state = 'pending' AND last_error IS NOT NULL
         ORDER BY next_attempt_at DESC LIMIT 1`,
      );
      const pending = by('pending');
      const inFlight = by('in_flight');
      const blocked = by('blocked');
      return {
        pending,
        inFlight,
        blocked,
        unsynchronized: pending + inFlight + blocked,
        paused: sync_paused_reason,
        lastError: last?.last_error ?? null,
      };
    },

    /** The pause alone, for the sync gate: one row instead of the three reads of `status()`. */
    pausedReason: async () =>
      (
        await db.getAllAsync<{ sync_paused_reason: SyncPausedReason | null }>(
          'SELECT sync_paused_reason FROM meta WHERE id = 1',
        )
      )[0].sync_paused_reason,

    /** At open: an op cut off mid-send is resent (idempotent). */
    resetInFlight: async () => {
      await db.runAsync("UPDATE outbox SET state = 'pending' WHERE state = 'in_flight'");
    },

    /**
     * Sync gate only — never touches records or ops. A pause only escalates (`auth_required` <
     * `deletion_pending` < `account_deleted`): an auth failure never hides an uncertain deletion.
     */
    pauseSync: async (reason: SyncPausedReason) => {
      await db.runAsync(
        `UPDATE meta SET sync_paused_reason = ?
         WHERE id = 1 AND ${pauseRank('sync_paused_reason')} < ${pauseRank('?')}`,
        [reason, reason],
      );
    },

    /** Re-authentication only (T037): clears `auth_required`; a deletion pause never resumes here. */
    resumeSync: async () => {
      const { paused } = await store.status();
      if (paused === 'deletion_pending' || paused === 'account_deleted') {
        throw new Error(`sync paused for ${paused} does not resume on sign-in`);
      }
      await db.runAsync(
        "UPDATE meta SET sync_paused_reason = NULL WHERE id = 1 AND sync_paused_reason = 'auth_required'",
      );
    },

    /** Before the delete request (data-model §3 rule 1): one statement, durable before it leaves. */
    beginAccountDeletion: async ({ requestId, secret }: DeletionRequest) => {
      await db.runAsync(
        `UPDATE meta SET deletion_request_id = ?, deletion_secret = ?, deletion_requested_at = ?,
           sync_paused_reason = 'deletion_pending'
         WHERE id = 1 AND sync_paused_reason IS NOT 'account_deleted'`,
        [requestId, secret, Date.now()],
      );
    },

    /** The deletion started on this device, if any. Read only by its own status check. */
    deletionRequest: async (): Promise<DeletionRequest | null> => {
      const [row] = await db.getAllAsync<{ requestId: string | null; secret: string | null }>(
        'SELECT deletion_request_id AS requestId, deletion_secret AS secret FROM meta WHERE id = 1',
      );
      return row?.requestId && row.secret ? { requestId: row.requestId, secret: row.secret } : null;
    },

    /** Status `not_completed`: the account exists, so the deletion pause ends. */
    resolveDeletionFailed: async (sessionGone: boolean) => {
      await db.runAsync(
        `UPDATE meta SET deletion_request_id = NULL, deletion_secret = NULL,
           deletion_requested_at = NULL, sync_paused_reason = ?
         WHERE id = 1 AND sync_paused_reason = 'deletion_pending'`,
        [sessionGone ? 'auth_required' : null],
      );
    },

    /** Deletion confirmed: permanent pause; records and ops kept, never sent (ADR-026). */
    markAccountDeleted: async () => {
      await db.runAsync(
        "UPDATE meta SET sync_paused_reason = 'account_deleted', account_deleted_at = ? WHERE id = 1",
        [Date.now()],
      );
    },
  };

  for (const name of STATUS_WRITES) {
    const write = store[name] as (...args: never[]) => Promise<unknown>;
    (store as Record<string, unknown>)[name] = (...args: never[]) =>
      write(...args).finally(() => notifyStatusChange(userId));
  }

  await store.resetInFlight();
  return store;
}

// --- Device state (AsyncStorage), data-model §3 -------------------------------------------------

const LOCKED_KEY = 'nuqta.lockedStores';
const ACTIVE_KEY = 'nuqta.activeLocalAccount';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type InactiveStore = { userId: string; inactiveSince: number | null };

/** Missing / corrupt → empty; older id-only entries keep `inactiveSince` unknown. */
async function readLocked(): Promise<InactiveStore[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(LOCKED_KEY)) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((e: unknown): InactiveStore[] => {
      if (typeof e === 'string') return UUID_RE.test(e) ? [{ userId: e, inactiveSince: null }] : [];
      const entry = e as Partial<InactiveStore> | null;
      if (typeof entry?.userId !== 'string' || !UUID_RE.test(entry.userId)) return [];
      const since = typeof entry.inactiveSince === 'number' ? entry.inactiveSince : null;
      return [{ userId: entry.userId, inactiveSince: since }];
    });
  } catch {
    return [];
  }
}

const writeLocked = (list: InactiveStore[]) =>
  AsyncStorage.setItem(LOCKED_KEY, JSON.stringify(list));

export async function markLocked(userId: string): Promise<void> {
  const list = await readLocked();
  if (list.some((e) => e.userId === userId)) return;
  await writeLocked([...list, { userId, inactiveSince: Date.now() }]);
}

export async function clearLocked(userId: string): Promise<void> {
  const list = await readLocked();
  if (!list.some((e) => e.userId === userId)) return;
  await writeLocked(list.filter((e) => e.userId !== userId));
}

/** Boolean only, for the Welcome notice (FR-017b): inactive stores or IR-1 candidates. */
export async function hasLockedStores(): Promise<boolean> {
  return (await readLocked()).length > 0 || (await discoverUnindexedStores()).length > 0;
}

const STORE_FILE_RE = /^nuqta-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.db$/;

/**
 * IR-1 (T068, data-model §3): read-only listing of the SQLite directory → file names of stores no
 * device-state key knows about. Held in memory only and recomputed on every call (nothing written,
 * so an interrupted scan repeats identically). A file name never proves ownership: a candidate is
 * never opened, read, synced, reassigned, listed for removal or deleted.
 */
export async function discoverUnindexedStores(): Promise<string[]> {
  let names: string[];
  try {
    const dir = new Directory(Paths.document, 'SQLite');
    names = dir.exists ? dir.list().map((entry) => entry.name) : [];
  } catch {
    return []; // no listing → no candidates; never a reason to touch a file
  }
  const known = new Set([...(await readMarker()), ...(await readLocked()).map((e) => e.userId)]);
  const active = await getActiveLocalAccount();
  if (active) known.add(active);
  return names.filter((name) => {
    const id = STORE_FILE_RE.exec(name)?.[1];
    return id !== undefined && !known.has(id);
  });
}

/** T059: shown only while no current local account is open (re-sign-in hides it). */
export async function showLockedDataNotice(): Promise<boolean> {
  return current === null && (await hasLockedStores());
}

export async function listInactiveStores(): Promise<InactiveStore[]> {
  const active = await getActiveLocalAccount();
  return (await readLocked()).filter((e) => e.userId !== active);
}

/** Missing / corrupt → no current store (Welcome); nothing is opened or deleted. */
export async function getActiveLocalAccount(): Promise<string | null> {
  try {
    const id = await AsyncStorage.getItem(ACTIVE_KEY);
    return id !== null && UUID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** A different previous account becomes inactive; no data ever moves between stores. */
export async function setActiveLocalAccount(userId: string): Promise<void> {
  const previous = await getActiveLocalAccount();
  if (previous !== null && previous !== userId) await markLocked(previous);
  await AsyncStorage.setItem(ACTIVE_KEY, userId);
  await clearLocked(userId);
}

async function clearActiveIf(userId: string) {
  if ((await getActiveLocalAccount()) === userId) await AsyncStorage.removeItem(ACTIVE_KEY);
}

// --- Account files, data-model §3 "Removal marker" ----------------------------------------------

const MARKER_KEY = 'nuqta.pendingStoreRemoval';
const openHandles = new Map<string, OpenDb>();

/** Only a canonical user id ever becomes a file name. */
function fileOf(userId: string): string {
  if (!UUID_RE.test(userId)) throw new LocalStoreError('io', new Error('invalid account id'));
  return `nuqta-${userId}.db`;
}

/**
 * 007 (FR-025f, FR-025k): from the files only, before anything opens them. `newer_schema` /
 * `unreadable` → the store must not be opened, migrated, written or rebuilt.
 */
async function assertSupportedFiles(file: string): Promise<void> {
  const v = await readSchemaVersion(file);
  if (v === 'unreadable') throw new LocalStoreError('unreadable');
  if (v !== 'absent' && v.version > SCHEMA_VERSION) throw new LocalStoreError('newer_schema');
}

/** Guard state of a store that must stay unopened (research R11). */
export type BlockedStoreState = 'update_required' | 'unreadable';

export function blockedStoreState(e: unknown): BlockedStoreState | null {
  if (!(e instanceof LocalStoreError)) return null;
  if (e.category === 'newer_schema') return 'update_required';
  return e.category === 'unreadable' ? 'unreadable' : null;
}

/** True when the files prove nothing unknown would be lost: absent or a supported version. */
async function filesSupported(file: string): Promise<boolean> {
  return assertSupportedFiles(file).then(
    () => true,
    () => false,
  );
}

/**
 * Opens the account's store; needs no valid session (ADR-026). The caller opens only the current
 * local account. Throws `LocalStoreError` (`owner_mismatch`, `newer_schema` and `unreadable`
 * leave the files untouched).
 */
export async function openAccountStore(userId: string) {
  const file = fileOf(userId);
  let db = openHandles.get(userId);
  if (!db) {
    await assertSupportedFiles(file); // an open handle means it was proven this session
    try {
      db = await openDb(file);
    } catch (e) {
      throw new LocalStoreError('io', e);
    }
  }
  try {
    const store = await createAccountStore(db, userId);
    openHandles.set(userId, db);
    return {
      store,
      initialized: await store.isInitialized(),
      syncPausedReason: (await store.status()).paused,
    };
  } catch (e) {
    openHandles.delete(userId);
    await db.closeAsync().catch(() => undefined);
    throw e instanceof LocalStoreError ? e : new LocalStoreError('io', e);
  }
}

/**
 * Ops of a store that could not open (`upgrade_failed`), read without migrating; `null` when they
 * cannot be counted — always for a store whose files do not prove a supported version (FR-025k).
 * FR-032: rebuild is offered only at 0.
 */
export async function countQueuedOps(userId: string): Promise<number | null> {
  if (!openHandles.has(userId)) {
    const v = await readSchemaVersion(fileOf(userId));
    if (typeof v !== 'object' || v.version > SCHEMA_VERSION) return null; // absent: nothing to count
  }
  const db = await openDb(fileOf(userId)).catch(() => null);
  if (!db) return null;
  try {
    return (await db.getAllAsync<{ n: number }>('SELECT count(*) AS n FROM outbox'))[0].n;
  } catch {
    return null;
  } finally {
    await db.closeAsync().catch(() => undefined);
  }
}

/** FR-032 rebuild from server: user-chosen, and only with nothing queued (re-checked here). */
export async function rebuildAccountStore(userId: string): Promise<void> {
  if ((await countQueuedOps(userId)) !== 0) throw new Error('store has queued changes');
  await removeAccountStore(userId, { signOut: false });
}

// The store the repositories read and write: set once the current account's store is ready.
let current: AccountStore | null = null;

export function setCurrentStore(store: AccountStore | null): void {
  current = store;
}

export function currentStoreOrNull(): AccountStore | null {
  return current;
}

export function requireCurrentStore(): AccountStore {
  if (!current) throw new LocalStoreError('io', new Error('no account store open'));
  return current;
}

export async function closeAccountStore(userId: string): Promise<void> {
  if (current?.userId === userId) current = null;
  const db = openHandles.get(userId);
  openHandles.delete(userId);
  await db?.closeAsync();
}

async function readMarker(): Promise<string[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(MARKER_KEY)) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && UUID_RE.test(id))
      : [];
  } catch {
    return [];
  }
}

const writeMarker = (ids: string[]) => AsyncStorage.setItem(MARKER_KEY, JSON.stringify(ids));

/** Local sign-out, only when the stored session is this account's. */
async function signOutLocalIf(userId: string) {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id === userId) await supabase.auth.signOut({ scope: 'local' });
}

/** Steps 3, 4 and 6 for one marked id; repeatable after a crash at any point. */
async function finishRemoval(userId: string, signOut: boolean) {
  await closeAccountStore(userId);
  await deleteDbFiles(fileOf(userId));
  if (signOut) await signOutLocalIf(userId);
  await clearLocked(userId);
  await clearActiveIf(userId);
  await writeMarker((await readMarker()).filter((id) => id !== userId));
}

/**
 * The removal sequence. Only for the user's explicit, confirmed removal choice — never because
 * of sign-out alone, a sync pause, an auth failure or an uncertain deletion. The caller stops the
 * sync engine first and forgets the query cache afterwards (steps 1 and 5).
 */
export async function removeAccountStore(
  userId: string,
  { signOut }: { signOut: boolean },
): Promise<void> {
  fileOf(userId);
  const marked = await readMarker();
  if (!marked.includes(userId)) await writeMarker([...marked, userId]); // step 2: durable intent
  await finishRemoval(userId, signOut);
}

/**
 * App start, before the session check opens any store (FR-027a): finishes every marked removal.
 * The stored session is signed out locally only when it belongs to a marked id, so an interrupted
 * "remove and sign out" never comes back signed in.
 */
export async function completePendingRemovals(): Promise<void> {
  for (const id of await readMarker()) await finishRemoval(id, true);
}

export type DeletionStatus = 'completed' | 'not_completed' | 'unknown';
export type DeletionCheck = (request: DeletionRequest) => Promise<DeletionStatus | null>;
export type ReconcileOutcome = DeletionStatus | 'offline';

/**
 * T063: asks about every `deletion_pending` store with a request from this device (current account
 * and inactive ones). Only `completed` proves deletion and only `not_completed` proves the account
 * exists; `null` (no answer) and `unknown` change nothing. Records and ops are never touched.
 */
export async function reconcilePendingDeletions(
  check: DeletionCheck,
): Promise<{ userId: string; outcome: ReconcileOutcome }[]> {
  const results: { userId: string; outcome: ReconcileOutcome }[] = [];
  const reconcile = async (s: AccountStore) => {
    if ((await s.status()).paused !== 'deletion_pending') return;
    const request = await s.deletionRequest();
    if (!request) return;
    const answer = await check(request);
    if (answer === 'completed') await s.markAccountDeleted();
    if (answer === 'not_completed') {
      const { data } = await supabase.auth.getSession();
      await s.resolveDeletionFailed(data.session?.user.id !== s.userId);
    }
    results.push({ userId: s.userId, outcome: answer ?? 'offline' });
  };

  if (current) await reconcile(current);
  for (const { userId } of await listInactiveStores()) {
    if (userId === current?.userId) continue;
    if (!(await inactiveStoreReadable(userId))) continue; // newer / unreadable: never opened
    try {
      await reconcile((await openAccountStore(userId)).store);
    } catch {
      // Its file cannot open now: asked again next time.
    } finally {
      await closeAccountStore(userId).catch(() => undefined);
    }
  }
  return results;
}

/**
 * FR-025i.2: an inactive store can be counted / opened only when its files prove a supported
 * version (or no file exists). `false` → removal needs the unknown-count confirmations.
 */
export async function inactiveStoreReadable(userId: string): Promise<boolean> {
  return filesSupported(fileOf(userId));
}

/** FR-017e: never the current local account; its session and current-account key stay. */
export async function removeInactiveStore(userId: string): Promise<void> {
  if (userId === (await getActiveLocalAccount())) {
    throw new Error('the current local account cannot be removed here');
  }
  await removeAccountStore(userId, { signOut: false });
}

/**
 * Sign out and keep (D2): the store becomes inactive, files, records and ops untouched. The
 * caller stops the sync engine first and forgets the query cache afterwards.
 */
export async function deactivateCurrentStore(userId: string): Promise<void> {
  await deactivateStore(userId);
  await signOutLocalIf(userId);
}

/** The store part of "Sign out and keep", for callers that end the session themselves. */
export async function deactivateStore(userId: string): Promise<void> {
  await markLocked(userId);
  await clearActiveIf(userId);
  await closeAccountStore(userId);
}
