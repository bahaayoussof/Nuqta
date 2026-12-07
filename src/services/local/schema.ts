// Local per-account schema (data-model §2) and its migrations (§5). `migrations[i]` upgrades
// `user_version` i → i+1 in one exclusive transaction. Record tables are never dropped; new
// columns get defaults. `outbox` is rebuilt only by migration 2 (005 research R3), which keeps
// every row, its order and the numbering high-water mark.
import { type Db, LocalStoreError } from './db';

const SYNC_COLUMNS = `
  server_version integer null,
  sync_state text not null default 'synced' check (sync_state in ('synced','pending','blocked')),
  server_snapshot text null`;

/** A migration step: SQL text, or a function for steps that verify as they go. */
export type MigrationStep = string | ((tx: Db) => Promise<void>);

const OUTBOX_COLUMNS =
  'seq, op_id, entity, entity_id, kind, payload, state, attempts, next_attempt_at, last_error, created_at';

const outboxSequence = async (tx: Db) =>
  (
    await tx.getAllAsync<{ seq: number }>(
      "SELECT seq FROM sqlite_sequence WHERE name = 'outbox'",
    )
  )[0]?.seq ?? 0;

/**
 * 2 — 005 Transactions (data-model §2, research R3): `transactions` table, then the outbox rebuilt
 * with `'transaction'` allowed in its entity CHECK (SQLite cannot alter a CHECK). Every row is
 * copied verbatim and verified both ways; the `sqlite_sequence` value is carried so new ops number
 * above every op ever issued. Any throw rolls the whole step back (`upgrade_failed`).
 */
async function migration2(tx: Db): Promise<void> {
  await tx.execAsync(`
    create table transactions (
      id text primary key,
      person_id text not null,
      occasion_id text null,
      direction text not null check (direction in ('RECEIVED','PAID')),
      amount_minor integer not null
        check (typeof(amount_minor) = 'integer' and amount_minor between 1 and 1000000000),
      transaction_date text not null,
      note text null,
      archived_at text null,
      created_at text not null,
      updated_at text not null,${SYNC_COLUMNS}
    );
    create index transactions_person_idx on transactions (person_id) where archived_at is null;
    create index transactions_occasion_idx on transactions (occasion_id) where archived_at is null;
    create index transactions_order_idx on transactions (transaction_date desc, created_at desc);

    create table outbox_v2 (
      seq integer primary key autoincrement,
      op_id text not null unique,
      entity text not null check (entity in ('person','occasion','transaction')),
      entity_id text not null,
      kind text not null check (kind in ('create','update','archive')),
      payload text not null,
      state text not null check (state in ('pending','in_flight','blocked')),
      attempts integer not null default 0,
      next_attempt_at integer not null,
      last_error text null,
      created_at integer not null
    );
    insert into outbox_v2 (${OUTBOX_COLUMNS}) select ${OUTBOX_COLUMNS} from outbox;
  `);
  const before = await outboxSequence(tx);
  const [check] = await tx.getAllAsync<{ a: number; b: number; d1: number; d2: number }>(
    `SELECT (SELECT count(*) FROM outbox) AS a, (SELECT count(*) FROM outbox_v2) AS b,
       (SELECT count(*) FROM (SELECT ${OUTBOX_COLUMNS} FROM outbox EXCEPT SELECT ${OUTBOX_COLUMNS} FROM outbox_v2)) AS d1,
       (SELECT count(*) FROM (SELECT ${OUTBOX_COLUMNS} FROM outbox_v2 EXCEPT SELECT ${OUTBOX_COLUMNS} FROM outbox)) AS d2`,
  );
  if (check.a !== check.b || check.d1 !== 0 || check.d2 !== 0) {
    throw new Error('outbox copy does not match');
  }
  await tx.execAsync(`
    delete from sqlite_sequence where name = 'outbox_v2';
    insert into sqlite_sequence (name, seq) select 'outbox_v2', seq from sqlite_sequence where name = 'outbox';
    drop table outbox;
    alter table outbox_v2 rename to outbox;
    create index outbox_entity_seq_idx on outbox (entity_id, seq);
  `);
  if ((await outboxSequence(tx)) < before) throw new Error('outbox numbering went back');
}

export const migrations: MigrationStep[] = [
  // 1 — data-model §2
  `
  create table persons (
    id text primary key,
    name text not null,
    phone text null,
    relationship text null,
    notes text null,
    archived_at text null,
    created_at text not null,
    updated_at text not null,${SYNC_COLUMNS}
  );
  create index persons_archived_at_idx on persons (archived_at);

  create table occasions (
    id text primary key,
    title text not null,
    type text not null,
    occasion_date text null,
    notes text null,
    archived_at text null,
    created_at text not null,
    updated_at text not null,${SYNC_COLUMNS}
  );
  create index occasions_archived_at_idx on occasions (archived_at);
  create index occasions_order_idx on occasions (occasion_date desc, created_at desc);

  create table outbox (
    seq integer primary key autoincrement,
    op_id text not null unique,
    entity text not null check (entity in ('person','occasion')),
    entity_id text not null,
    kind text not null check (kind in ('create','update','archive')),
    payload text not null,
    state text not null check (state in ('pending','in_flight','blocked')),
    attempts integer not null default 0,
    next_attempt_at integer not null,
    last_error text null,
    created_at integer not null
  );
  create index outbox_entity_seq_idx on outbox (entity_id, seq);

  create table meta (
    id integer primary key check (id = 1),
    owner_user_id text not null,
    initialized_at integer null,
    last_pull_at integer null,
    sync_paused_reason text null
      check (sync_paused_reason in ('auth_required','deletion_pending','account_deleted')),
    deletion_request_id text null,
    account_deleted_at integer null,
    deletion_secret text null,
    deletion_requested_at integer null,
    profile_json text null
  );

  create table sync_log (
    id integer primary key autoincrement,
    at integer not null,
    op_id text null,
    entity text null,
    kind text null,
    outcome text not null,
    http_status integer null
  );
  create trigger sync_log_ring after insert on sync_log
  begin
    delete from sync_log where id <= new.id - 200;
  end;
  `,
  migration2,
];

/** The newest schema this build can open; a store with a higher `user_version` is never opened. */
export const SCHEMA_VERSION = migrations.length;

export async function runMigrations(db: Db, steps: MigrationStep[] = migrations): Promise<void> {
  const [{ user_version: from }] = await db.getAllAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  for (let i = from; i < steps.length; i++) {
    try {
      await db.withExclusiveTransactionAsync(async (tx) => {
        const step = steps[i];
        await (typeof step === 'string' ? tx.execAsync(step) : step(tx));
        await tx.execAsync(`PRAGMA user_version = ${i + 1}`);
      });
    } catch (e) {
      throw new LocalStoreError('upgrade_failed', e);
    }
  }
}
