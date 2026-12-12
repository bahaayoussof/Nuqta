// On-device schema (Drive backup trial, constitution 2.0.0) and its migrations. `migrations[i]`
// upgrades `user_version` i → i+1 in one exclusive transaction. Record tables are never dropped;
// new columns get defaults. One store per device (`nuqta.db`): no sync columns, no outbox.
//
// The schema version doubles as the backup format version: a backup's `user_version` is read
// from its bytes (`dbFiles.schemaVersionFromBytes`) before it is restored or merged, and a backup
// newer than `SCHEMA_VERSION` is refused.
import { type Db, LocalStoreError } from './db';

/** A migration step: SQL text, or a function for steps that verify as they go. */
export type MigrationStep = string | ((tx: Db) => Promise<void>);

export const migrations: MigrationStep[] = [
  // 1 — persons, occasions, transactions and the device's own settings row.
  `
  create table persons (
    id text primary key,
    name text not null,
    phone text null,
    relationship text null,
    notes text null,
    archived_at text null,
    created_at text not null,
    updated_at text not null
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
    updated_at text not null
  );
  create index occasions_archived_at_idx on occasions (archived_at);
  create index occasions_order_idx on occasions (occasion_date desc, created_at desc);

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
    updated_at text not null
  );
  create index transactions_person_idx on transactions (person_id) where archived_at is null;
  create index transactions_occasion_idx on transactions (occasion_id) where archived_at is null;
  create index transactions_order_idx on transactions (transaction_date desc, created_at desc);

  create table meta (
    id integer primary key check (id = 1),
    created_at integer not null,
    profile_json text null
  );
  `,
];

/** The newest schema this build can open; a store or backup with a higher version is refused. */
export const SCHEMA_VERSION = migrations.length;

/** Record tables in reference order: what a transaction points at comes first. */
export const RECORD_TABLES = ['persons', 'occasions', 'transactions'] as const;
export type RecordTable = (typeof RECORD_TABLES)[number];

/** Every column of each record table, in schema order (merge and import copy these). */
export const TABLE_COLUMNS: Record<RecordTable, readonly string[]> = {
  persons: [
    'id',
    'name',
    'phone',
    'relationship',
    'notes',
    'archived_at',
    'created_at',
    'updated_at',
  ],
  occasions: [
    'id',
    'title',
    'type',
    'occasion_date',
    'notes',
    'archived_at',
    'created_at',
    'updated_at',
  ],
  transactions: [
    'id',
    'person_id',
    'occasion_id',
    'direction',
    'amount_minor',
    'transaction_date',
    'note',
    'archived_at',
    'created_at',
    'updated_at',
  ],
};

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
