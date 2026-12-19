import { LocalStoreError, type Db } from './db';

import {
  OCCASION_NOTES_MAX_LENGTH,
  OCCASION_TITLE_MAX_LENGTH,
  OCCASION_TYPES,
} from '@/types/occasions';
import {
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_RELATIONSHIP_MAX_LENGTH,
} from '@/types/persons';
import {
  TRANSACTION_AMOUNT_MAX_MINOR,
  TRANSACTION_AMOUNT_MIN_MINOR,
  TRANSACTION_NOTE_MAX_LENGTH,
} from '@/types/transactions';

/**
 * Migrations are the contract between what is on disk and what the app understands. Every step
 * runs inside its own exclusive transaction: a step that throws leaves the database exactly as it
 * was, and `runMigrations` only advances `user_version` once the step has committed.
 *
 * Tables added by a migration are never dropped, and `syncMetadata` may only move forward. Record
 * tables are never dropped; new columns get defaults. Migration 3 is the one exception: it
 * rebuilds the record tables to add foreign keys and CHECKs, which SQLite cannot add to an
 * existing table — the data is copied into the new tables, not lost.
 *
 * `SCHEMA_VERSION` doubles as the backup format version: `backupService` stamps every backup
 * with it and `stageIncoming` refuses a backup from a newer one, so an old build can never read a
 * backup it doesn't understand.
 *
 * 1 — the offline-first ledger (people, occasions, transactions) and the `meta` table.
 * 2 — the offline backup protocol: `deleted_records` for the exchange of deletions, and
 *   `purgeHidden` (used when the user clears a device — only what was explicitly deleted goes
 *   away, not the whole ledger).
 * 3 — foreign keys and the limits the forms already enforce (audit M5, L1, L9). The old store
 *   had no foreign keys and no length/type checks, so two pre-checks run first: a store that
 *   breaks them refuses the upgrade (the store is left at schema 2 and the error surfaces)
 *   instead of losing data.
 */
export const migrations: MigrationStep[] = [
  `
  create table meta (
    id integer primary key check (id = 1),
    account_id text null,
    profile_name text not null default '',
    profile_language text not null default 'ar',
    profile_appearance text not null default 'auto',
    created_at text not null
  );
  insert into meta (id, account_id, profile_name, profile_language, profile_appearance, created_at)
  values (1, null, '', 'ar', 'auto', datetime('now'));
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
  create table transactions (
    id text primary key,
    person_id text not null,
    occasion_id text null,
    direction text not null check (direction in ('RECEIVED', 'PAID')),
    amount_minor integer not null check (typeof(amount_minor) = 'integer' and amount_minor between 1 and 1000000000),
    transaction_date text not null,
    note text null,
    archived_at text null,
    created_at text not null,
    updated_at text not null
  );
  create index persons_archived_at_idx on persons(archived_at) where archived_at is not null;
  create index occasions_archived_at_idx on occasions(archived_at) where archived_at is not null;
  create index occasions_order_idx on occasions(occasion_date desc, created_at desc, id asc);
  create index transactions_person_idx on transactions(person_id) where archived_at is null;
  create index transactions_occasion_idx on transactions(occasion_id) where archived_at is null;
  create index transactions_order_idx on transactions(transaction_date desc, created_at desc, id asc);
  `,
  // 2 — the offline backup protocol: `deleted_records` for the exchange of deletions, and
  // `purgeHidden` (used when the user clears a device — only what was explicitly deleted goes
  // away, not the whole ledger).
  async (tx) => {
    await tx.execAsync(`
      create table deleted_records (
        id text primary key,
        record_table text not null,
        deleted_at text not null
      );
    `);
    await purgeHidden(tx);
  },
  // 3 — foreign keys and the limits the forms already enforce (audit M5, L1, L9).
  async (tx) => {
    const bad = async (sql: string) => {
      const [{ n }] = await tx.getAllAsync<{ n: number }>(sql);
      return n > 0;
    };
    if (
      await bad(
        `SELECT count(*) AS n FROM transactions t
          WHERE t.person_id NOT IN (SELECT id FROM persons)
             OR (t.occasion_id IS NOT NULL AND t.occasion_id NOT IN (SELECT id FROM occasions))`,
      )
    ) {
      throw new LocalStoreError('orphaned_references');
    }
    if (
      await bad(
        `SELECT count(*) AS n FROM persons
          WHERE length(name) NOT BETWEEN 1 AND ${PERSON_NAME_MAX_LENGTH}
             OR (relationship IS NOT NULL AND length(relationship) > ${PERSON_RELATIONSHIP_MAX_LENGTH})
             OR (notes IS NOT NULL AND length(notes) > ${PERSON_NOTES_MAX_LENGTH})`,
      )
    ) {
      throw new LocalStoreError('invalid_data');
    }
    if (
      await bad(
        `SELECT count(*) AS n FROM occasions
          WHERE length(title) NOT BETWEEN 1 AND ${OCCASION_TITLE_MAX_LENGTH}
             OR type NOT IN (${OCCASION_TYPES.map((t) => `'${t}'`).join(', ')})
             OR (notes IS NOT NULL AND length(notes) > ${OCCASION_NOTES_MAX_LENGTH})`,
      )
    ) {
      throw new LocalStoreError('invalid_data');
    }
    if (
      await bad(
        `SELECT count(*) AS n FROM transactions
          WHERE direction NOT IN ('RECEIVED', 'PAID')
             OR typeof(amount_minor) <> 'integer'
             OR amount_minor NOT BETWEEN ${TRANSACTION_AMOUNT_MIN_MINOR} AND ${TRANSACTION_AMOUNT_MAX_MINOR}
             OR (note IS NOT NULL AND length(note) > ${TRANSACTION_NOTE_MAX_LENGTH})`,
      )
    ) {
      throw new LocalStoreError('invalid_data');
    }
    // The keys are DEFERRABLE INITIALLY DEFERRED: the merge deletes a person before the
    // transactions that point at it (they are deleted right after, in the same transaction), so
    // the keys are checked at commit, not at each statement — a real orphan still fails the
    // commit. The same applies to an occasion whose transactions are nulled after it.
    await tx.execAsync(`
      create table persons_new (
        id text primary key,
        name text not null check (length(name) between 1 and ${PERSON_NAME_MAX_LENGTH}),
        phone text null,
        relationship text null check (relationship is null or length(relationship) <= ${PERSON_RELATIONSHIP_MAX_LENGTH}),
        notes text null check (notes is null or length(notes) <= ${PERSON_NOTES_MAX_LENGTH}),
        archived_at text null,
        created_at text not null,
        updated_at text not null
      );
      insert into persons_new select id, name, phone, relationship, notes, archived_at, created_at, updated_at from persons;
      drop table persons;
      alter table persons_new rename to persons;
      create table occasions_new (
        id text primary key,
        title text not null check (length(title) between 1 and ${OCCASION_TITLE_MAX_LENGTH}),
        type text not null check (type in (${OCCASION_TYPES.map((t) => `'${t}'`).join(', ')})),
        occasion_date text null,
        notes text null check (notes is null or length(notes) <= ${OCCASION_NOTES_MAX_LENGTH}),
        archived_at text null,
        created_at text not null,
        updated_at text not null
      );
      insert into occasions_new select id, title, type, occasion_date, notes, archived_at, created_at, updated_at from occasions;
      drop table occasions;
      alter table occasions_new rename to occasions;
      create table transactions_new (
        id text primary key,
        person_id text not null references persons(id) deferrable initially deferred,
        occasion_id text null references occasions(id) deferrable initially deferred,
        direction text not null check (direction in ('RECEIVED', 'PAID')),
        amount_minor integer not null check (typeof(amount_minor) = 'integer' and amount_minor between ${TRANSACTION_AMOUNT_MIN_MINOR} and ${TRANSACTION_AMOUNT_MAX_MINOR}),
        transaction_date text not null,
        note text null check (note is null or length(note) <= ${TRANSACTION_NOTE_MAX_LENGTH}),
        archived_at text null,
        created_at text not null,
        updated_at text not null
      );
      insert into transactions_new select id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at from transactions;
      drop table transactions;
      alter table transactions_new rename to transactions;
      create index persons_archived_at_idx on persons(archived_at) where archived_at is not null;
      create index occasions_archived_at_idx on occasions(archived_at) where archived_at is not null;
      create index occasions_order_idx on occasions(occasion_date desc, created_at desc, id asc);
      create index transactions_person_idx on transactions(person_id) where archived_at is null;
      create index transactions_occasion_idx on transactions(occasion_id) where archived_at is null;
      create index transactions_order_idx on transactions(transaction_date desc, created_at desc, id asc);
    `);
    const violations = await tx.getAllAsync(`PRAGMA foreign_key_check`);
    if (violations.length > 0) throw new LocalStoreError('orphaned_references');
  },
];

export const SCHEMA_VERSION = migrations.length;

export const RECORD_TABLES = ['persons', 'occasions', 'transactions'] as const;

export type RecordTable = (typeof RECORD_TABLES)[number];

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

/**
 * Deletes, permanently, the rows of every record table that are hidden (`archived_at` is set).
 * `deleted_records` is untouched. Used when the user clears a device (eraseDevice) and by the
 * migration that introduced it.
 */
export async function purgeHidden(db: Db): Promise<void> {
  for (const table of RECORD_TABLES) {
    await db.runAsync(`DELETE FROM ${table} WHERE archived_at IS NOT NULL`);
  }
}

export type MigrationStep = string | ((tx: Db) => Promise<void>);

/** Runs every step after the database's `user_version`, one exclusive transaction each. */
export async function runMigrations(db: Db, steps: readonly MigrationStep[] = migrations) {
  for (let i = 0; i < steps.length; i++) {
    const [{ user_version: version }] = await db.getAllAsync<{ user_version: number }>(
      'PRAGMA user_version',
    );
    if (version >= i + 1) continue;
    const step = steps[i];
    try {
      await db.withExclusiveTransactionAsync(async (tx) => {
        if (typeof step === 'string') {
          await tx.execAsync(step);
        } else {
          await step(tx);
        }
        await tx.execAsync(`PRAGMA user_version = ${i + 1}`);
      });
    } catch (e) {
      // A step that already throws a LocalStoreError keeps its own category (an orphan or a bad
      // row refusing an upgrade, M5/L9); anything else is an upgrade failure.
      throw e instanceof LocalStoreError ? e : new LocalStoreError('upgrade_failed', e);
    }
  }
}
