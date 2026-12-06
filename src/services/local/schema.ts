// Local per-account schema (data-model §2) and its migrations (§5). `migrations[i]` upgrades
// `user_version` i → i+1 in one exclusive transaction. Never drop/recreate `outbox` or record
// tables; new columns get defaults.
import { type Db, LocalStoreError } from './db';

const SYNC_COLUMNS = `
  server_version integer null,
  sync_state text not null default 'synced' check (sync_state in ('synced','pending','blocked')),
  server_snapshot text null`;

export const migrations: string[] = [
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
];

/** The newest schema this build can open; a store with a higher `user_version` is never opened. */
export const SCHEMA_VERSION = migrations.length;

export async function runMigrations(db: Db, steps: string[] = migrations): Promise<void> {
  const [{ user_version: from }] = await db.getAllAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  for (let i = from; i < steps.length; i++) {
    try {
      await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.execAsync(steps[i]);
        await tx.execAsync(`PRAGMA user_version = ${i + 1}`);
      });
    } catch (e) {
      throw new LocalStoreError('upgrade_failed', e);
    }
  }
}
