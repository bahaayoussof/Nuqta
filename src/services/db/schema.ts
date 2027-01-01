import { LocalStoreError, type Db } from './db';

import { normalizeForSearch } from '@/lib/search';
import { OCCASION_NOTES_MAX_LENGTH, OCCASION_TITLE_MAX_LENGTH } from '@/types/occasions';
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
 * with it and `stageIncomingFile` refuses a backup from a newer one, so an old build can never read a
 * backup it doesn't understand.
 *
 * 1 — the offline-first ledger (people, occasions, transactions) and the `meta` table.
 * 2 — the offline backup protocol: `deleted_records` for the exchange of deletions, and
 *   `purgeHidden` (used when the user clears a device — only what was explicitly deleted goes
 *   away, not the whole ledger).
 * 3 — foreign keys and the limits the forms already enforce (audit M5, L1, L9). The old store
 *   had no foreign keys and no length/type checks, so two pre-checks run first: a store that
 *   breaks them refuses the upgrade (the store is left at schema 2 and the error surfaces)
 *   instead of losing data. A staged backup is the exception: `stageIncomingFile` drops the rows
 *   migration 3 refuses (and reports them) instead of refusing the backup.
 * 4 — normalized search text for the tab lists (SQL-backed search/filter/count): the
 *   Arabic-aware folding the client search does (`lib/search` `normalizeForSearch`), stored per
 *   row so a `LIKE` can match it. SQLite has no Arabic folding, so the columns are maintained
 *   in JS by every write through `applyChange` and backfilled here once for existing rows (and
 *   by the legacy import for rows copied from the old build).
 * 5 — occasions have no type any more (Zaki, Jan 1): the column goes, every row stays.
 * 6 — indexes for big notebooks (audit Jan 1, M1 M2 N1 N2): a person's or an occasion's sums are
 *   read from an index alone, without touching the rows, and the Persons tab's order has its own
 *   index. Only indexes change: every row, id and stamp stays as it was.
 */

/**
 * The occasion types schemas 1–4 stored. Only migration 3 and its blockers read them, for a store or
 * a backup that old; migration 5 drops the column.
 */
const SCHEMA_3_OCCASION_TYPES = [
  'wedding',
  'engagement',
  'marriage_contract',
  'newborn',
  'birthday',
  'other',
]
  .map((t) => `'${t}'`)
  .join(', ');

/**
 * Rows migration 3 refuses, as SELECTs returning their ids: rows that break the limits the
 * forms enforce, and transactions pointing at a person or occasion that is not there. The
 * migration itself throws on them (a live store must not lose data silently); the staged-backup
 * cleanup (`stageIncomingFile` in `services/backup/storeFiles`) drops exactly these rows instead
 * and reports them, then retries the migration. Kept next to the migration so the two can
 * never drift apart — the migration counts them, the cleanup selects them.
 */
export type MigrationBlocker = {
  table: RecordTable;
  reason: 'invalid_data' | 'orphaned_references';
  /** SELECT of the ids to refuse (or, for the cleanup, to drop). */
  idsSql: string;
};

export const MIGRATION_3_BLOCKERS: readonly MigrationBlocker[] = [
  {
    table: 'transactions',
    reason: 'orphaned_references',
    idsSql: `SELECT id FROM transactions t
      WHERE t.person_id NOT IN (SELECT id FROM persons)
         OR (t.occasion_id IS NOT NULL AND t.occasion_id NOT IN (SELECT id FROM occasions))`,
  },
  {
    table: 'persons',
    reason: 'invalid_data',
    idsSql: `SELECT id FROM persons
      WHERE length(name) NOT BETWEEN 1 AND ${PERSON_NAME_MAX_LENGTH}
         OR (relationship IS NOT NULL AND length(relationship) > ${PERSON_RELATIONSHIP_MAX_LENGTH})
         OR (notes IS NOT NULL AND length(notes) > ${PERSON_NOTES_MAX_LENGTH})`,
  },
  {
    table: 'occasions',
    reason: 'invalid_data',
    idsSql: `SELECT id FROM occasions
      WHERE length(title) NOT BETWEEN 1 AND ${OCCASION_TITLE_MAX_LENGTH}
         OR type NOT IN (${SCHEMA_3_OCCASION_TYPES})
         OR (notes IS NOT NULL AND length(notes) > ${OCCASION_NOTES_MAX_LENGTH})`,
  },
  {
    table: 'transactions',
    reason: 'invalid_data',
    idsSql: `SELECT id FROM transactions
      WHERE direction NOT IN ('RECEIVED', 'PAID')
         OR typeof(amount_minor) <> 'integer'
         OR amount_minor NOT BETWEEN ${TRANSACTION_AMOUNT_MIN_MINOR} AND ${TRANSACTION_AMOUNT_MAX_MINOR}
         OR (note IS NOT NULL AND length(note) > ${TRANSACTION_NOTE_MAX_LENGTH})`,
  },
];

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

  // 2 — real deletion. A deleted record's row is removed; `deleted_records` keeps only its id and
  // when it went, so a merge with an older backup can't bring it back. Records hidden by the old
  // "delete" (archived) are removed here, except a person whose transactions are still kept: that
  // person keeps only the name, so those transactions keep showing who they were with and no
  // balance changes. Backups are migrated before a restore or merge, so they are cleaned the same.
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
    // The old store had no foreign keys and no length/type checks, so the rows that break
    // them refuse the upgrade (the store is left at schema 2 and the error surfaces) instead
    // of losing data. The checks live in `MIGRATION_3_BLOCKERS` above; the staged-backup
    // cleanup drops exactly these rows instead of refusing.
    for (const blocker of MIGRATION_3_BLOCKERS) {
      const [{ n }] = await tx.getAllAsync<{ n: number }>(
        `SELECT count(*) AS n FROM (${blocker.idsSql})`,
      );
      if (n > 0) throw new LocalStoreError(blocker.reason);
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
        type text not null check (type in (${SCHEMA_3_OCCASION_TYPES})),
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
  // 4 — normalized search text for the tab lists. The columns are added with defaults (an empty
  // string for the NOT NULL ones, NULL for the nullable ones), then backfilled from the text
  // they fold — one UPDATE per row, because the folding is JS and SQL can't do it.
  async (tx) => {
    await tx.execAsync(`
      ALTER TABLE persons ADD COLUMN name_norm TEXT NOT NULL DEFAULT '';
      ALTER TABLE persons ADD COLUMN relationship_norm TEXT NULL;
      ALTER TABLE occasions ADD COLUMN title_norm TEXT NOT NULL DEFAULT '';
      ALTER TABLE transactions ADD COLUMN note_norm TEXT NULL;
    `);
    await backfillSearchText(tx);
  },
  // 5 — no occasion type. The column has no index and only its own CHECK, so SQLite drops it in
  // place: the rows, their ids and the transactions that point at them are not touched.
  `ALTER TABLE occasions DROP COLUMN type;`,
  // 6 — indexes for big notebooks. The two transaction indexes keep their names and their
  // `archived_at IS NULL` condition, and now also hold what the sums read (direction and amount,
  // and `archived_at` itself, which SQLite needs in the index to answer from it alone): a balance,
  // a status filter or an occasion's total is summed from the index, without reading the rows.
  // The occasion's index also holds its history's order, so the occasion's page reads its first
  // rows without sorting all of them. The Persons tab's order (folded name, then name, then id)
  // gets its own index. A contains-search (`LIKE '%…%'`) can't use any index; it scans the
  // persons or occasions, which are few.
  `
  DROP INDEX transactions_person_idx;
  CREATE INDEX transactions_person_idx
    ON transactions(person_id, direction, amount_minor, archived_at)
    WHERE archived_at IS NULL;
  DROP INDEX transactions_occasion_idx;
  CREATE INDEX transactions_occasion_idx
    ON transactions(occasion_id, transaction_date DESC, created_at DESC, id, amount_minor, archived_at)
    WHERE archived_at IS NULL;
  CREATE INDEX persons_name_idx ON persons(name_norm, name, id) WHERE archived_at IS NULL;
  `,
];

export const SCHEMA_VERSION = migrations.length;

export const RECORD_TABLES = ['persons', 'occasions', 'transactions'] as const;

export type RecordTable = (typeof RECORD_TABLES)[number];

export const TABLE_COLUMNS: Record<RecordTable, readonly string[]> = {
  persons: [
    'id',
    'name',
    'name_norm',
    'phone',
    'relationship',
    'relationship_norm',
    'notes',
    'archived_at',
    'created_at',
    'updated_at',
  ],
  occasions: [
    'id',
    'title',
    'title_norm',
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
    'note_norm',
    'archived_at',
    'created_at',
    'updated_at',
  ],
};

/**
 * The normalized search columns per record table, and the text column each folds. They are part
 * of `TABLE_COLUMNS` (merge/restore copy them) but NOT of the columns a legacy notebook is
 * copied from — the old build has no such columns, so the import copies the text and backfills
 * them instead.
 */
export const SEARCH_COLUMNS: Record<
  RecordTable,
  readonly { column: string; source: string; nullable: boolean }[]
> = {
  persons: [
    { column: 'name_norm', source: 'name', nullable: false },
    { column: 'relationship_norm', source: 'relationship', nullable: true },
  ],
  occasions: [{ column: 'title_norm', source: 'title', nullable: false }],
  transactions: [{ column: 'note_norm', source: 'note', nullable: true }],
};

/**
 * Fills the normalized search columns from the text they fold (`name`, `relationship`, `title`,
 * `note`), in the caller's transaction. Run by migration 4 for existing rows and by the legacy
 * import for copied rows. One UPDATE per row: the folding is JS, so SQL can't do it.
 */
export async function backfillSearchText(tx: Db): Promise<void> {
  // Only rows whose stored value differs are written: one awaited UPDATE per row is slow on a
  // big notebook (migration 4 runs before the app opens), and most transactions have no note,
  // so their note_norm is already right (NULL).
  const persons = await tx.getAllAsync<{
    id: string;
    name: string;
    relationship: string | null;
    name_norm: string | null;
    relationship_norm: string | null;
  }>('SELECT id, name, relationship, name_norm, relationship_norm FROM persons');
  for (const person of persons) {
    const name = normalizeForSearch(person.name);
    const relationship =
      person.relationship === null ? null : normalizeForSearch(person.relationship);
    if (name === person.name_norm && relationship === person.relationship_norm) continue;
    await tx.runAsync('UPDATE persons SET name_norm = ?, relationship_norm = ? WHERE id = ?', [
      name,
      relationship,
      person.id,
    ]);
  }
  const occasions = await tx.getAllAsync<{ id: string; title: string; title_norm: string | null }>(
    'SELECT id, title, title_norm FROM occasions',
  );
  for (const occasion of occasions) {
    const title = normalizeForSearch(occasion.title);
    if (title === occasion.title_norm) continue;
    await tx.runAsync('UPDATE occasions SET title_norm = ? WHERE id = ?', [title, occasion.id]);
  }
  const transactions = await tx.getAllAsync<{
    id: string;
    note: string | null;
    note_norm: string | null;
  }>(
    'SELECT id, note, note_norm FROM transactions WHERE note IS NOT NULL OR note_norm IS NOT NULL',
  );
  for (const transaction of transactions) {
    const note = transaction.note === null ? null : normalizeForSearch(transaction.note);
    if (note === transaction.note_norm) continue;
    await tx.runAsync('UPDATE transactions SET note_norm = ? WHERE id = ?', [note, transaction.id]);
  }
}

/**
 * Removes records the old "delete" only hid (`archived_at` set before schema 2): they go for good,
 * leaving a `deleted_records` marker, and a deleted occasion leaves its transactions. A hidden
 * person with transactions keeps the name only, so no balance changes. Run by migration 2 and
 * after the one-time import of the account-based notebook. The search column is cleared only
 * when it exists (migration 4): a schema-1 store has none yet, so naming it would refuse the
 * upgrade ("no such column") instead of cleaning the store.
 */
export async function purgeHidden(tx: Db): Promise<void> {
  const now = new Date().toISOString();
  const gone = (table: string, where: string) =>
    tx.execAsync(`
      INSERT OR IGNORE INTO deleted_records (id, record_table, deleted_at)
        SELECT id, '${table}', '${now}' FROM ${table} WHERE ${where};
      DELETE FROM ${table} WHERE ${where};
    `);
  await gone('transactions', 'archived_at IS NOT NULL');
  await tx.execAsync(`
    UPDATE transactions
       SET occasion_id = NULL, updated_at = max(updated_at, '${now}')
     WHERE occasion_id IN (SELECT id FROM occasions WHERE archived_at IS NOT NULL);
  `);
  await gone('occasions', 'archived_at IS NOT NULL');
  const kept = 'archived_at IS NOT NULL AND id IN (SELECT person_id FROM transactions)';
  const hasNorm = (
    await tx.getAllAsync<{ name: string }>('SELECT name FROM pragma_table_info(?, ?)', [
      'persons',
      'main',
    ])
  ).some((c) => c.name === 'relationship_norm');
  const normSet = hasNorm ? ', relationship_norm = NULL' : '';
  const normWhere = hasNorm ? ' OR relationship_norm IS NOT NULL' : '';
  await tx.execAsync(`
    UPDATE persons
       SET phone = NULL, relationship = NULL${normSet}, notes = NULL,
           updated_at = max(updated_at, '${now}')
     WHERE ${kept}
       AND (phone IS NOT NULL OR relationship IS NOT NULL${normWhere}
            OR notes IS NOT NULL);
  `);
  await gone(
    'persons',
    'archived_at IS NOT NULL AND id NOT IN (SELECT person_id FROM transactions)',
  );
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
