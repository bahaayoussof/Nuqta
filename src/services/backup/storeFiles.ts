// The store's files during backup, restore and merge. All in expo-sqlite's directory:
//   nuqta.snapshot.db  a consistent copy made for upload (VACUUM INTO), deleted after reading
//   nuqta.incoming.db  a downloaded backup, checked and brought to the current schema
//   nuqta.db.next      a checked backup about to replace the store (finishPendingSwap)
import { FileMode, type File } from 'expo-file-system';

import {
  deleteDbFiles,
  keepBrokenStore,
  NEXT_SUFFIX,
  readSchemaVersion,
  type SchemaVersion,
  schemaVersionFromBytes,
  sqlitePath,
  storeFile,
} from '@/services/db/dbFiles';
import { openDb, type Db, type SqlParam } from '@/services/db/db';
import {
  closeLocalStore,
  createLocalStore,
  currentStoreOrNull,
  type LocalStore,
  openLocalStore,
  STORE_FILE,
  tidyReferences,
} from '@/services/db/localStore';
import {
  backfillSearchText,
  MIGRATION_3_BLOCKERS,
  type MigrationBlocker,
  RECORD_TABLES,
  SCHEMA_VERSION,
  TABLE_COLUMNS,
  type RecordTable,
} from '@/services/db/schema';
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

import { DOWNLOAD_FILE, type UploadSource } from './driveClient';
import { BackupError, toBackupError } from './errors';

export const SNAPSHOT = 'nuqta.snapshot.db';
export const INCOMING = 'nuqta.incoming.db';

const quote = (path: string) => `'${path.replace(/'/g, "''")}'`;

/** A consistent copy of the store, taken between writes — kept as a file, not bytes. */
export type Snapshot = { file: File; size: number };

export async function takeSnapshot(store: LocalStore): Promise<Snapshot> {
  await deleteDbFiles(SNAPSHOT);
  const file = storeFile(SNAPSHOT);
  try {
    await store.serial(() => store.db.execAsync(`VACUUM INTO ${quote(sqlitePath(SNAPSHOT))}`));
    return { file, size: file.size };
  } catch (e) {
    await deleteDbFiles(SNAPSHOT).catch(() => undefined);
    throw toBackupError(e);
  }
}

/**
 * A sequential chunk reader over a store file, for a resumable Drive upload: one open handle,
 * `readBytes` in order, closed when the upload ends.
 */
export function fileChunkReader(file: File): UploadSource {
  const handle = file.open(FileMode.ReadOnly);
  let closed = false;
  return {
    size: file.size,
    async read(length: number): Promise<Uint8Array> {
      return handle.readBytes(length);
    },
    close(): void {
      if (!closed) {
        closed = true;
        handle.close();
      }
    },
  };
}

/**
 * A transaction whose occasion is gone keeps its person, amount and date, and only loses the
 * occasion, like after deleting an occasion in the app. Dropping it lost real money records: one
 * occasion with a damaged date took every gift of that wedding with it (audit Dec 24, #14).
 */
const UNLINK_MISSING_OCCASIONS = `UPDATE transactions SET occasion_id = NULL
  WHERE occasion_id IS NOT NULL AND occasion_id NOT IN (SELECT id FROM occasions)`;

/**
 * The rows migration 3 would refuse in the staged copy, dropped so the migration can run
 * instead of refusing the whole backup: rows that break the app's limits, and transactions
 * pointing at a person that is not there (one pointing at a missing occasion only loses the
 * occasion). The predicates are migration 3's own (`MIGRATION_3_BLOCKERS`), so nothing the
 * migration accepts is dropped. Invalid rows go first: a transaction for a person dropped as invalid is an
 * orphan, so the orphan pass runs after the invalid rows are gone. The dropped rows are
 * reported like a merge's skipped rows — never deleted from the backup file itself, only
 * from this staged copy, which is deleted after the merge or restore.
 */
async function dropMigrationBlockers(db: Db): Promise<SkippedRow[]> {
  const skipped: SkippedRow[] = [];
  const drop = async (tx: Db, blocker: MigrationBlocker) => {
    const rows = await tx.getAllAsync<{ id: string }>(blocker.idsSql);
    if (rows.length === 0) return;
    for (const row of rows) {
      skipped.push({ table: blocker.table, id: row.id, reason: blocker.reason });
    }
    await tx.execAsync(`DELETE FROM ${blocker.table} WHERE id IN (${blocker.idsSql})`);
  };
  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const blocker of MIGRATION_3_BLOCKERS) {
      if (blocker.reason === 'invalid_data') await drop(tx, blocker);
    }
    await tx.execAsync(UNLINK_MISSING_OCCASIONS);
    for (const blocker of MIGRATION_3_BLOCKERS) {
      if (blocker.reason === 'orphaned_references') await drop(tx, blocker);
    }
  });
  return skipped;
}

/**
 * Writes a downloaded backup to `INCOMING` and checks it before anything uses it: an SQLite file by
 * its bytes (backups are plain SQLite files, as every released version made them), a schema this
 * app knows, then `checkStagedIncoming`. Returns the rows dropped at stage time (empty when none).
 */
export async function stageIncoming(bytes: Uint8Array): Promise<SkippedRow[]> {
  assertKnownBackupVersion(
    schemaVersionFromBytes({ main: bytes, wal: null, journal: null, shm: null }),
  );
  await deleteDbFiles(INCOMING);
  try {
    storeFile(INCOMING).write(bytes);
  } catch (e) {
    throw toBackupError(e);
  }
  return checkStagedIncoming();
}

function assertKnownBackupVersion(version: SchemaVersion): void {
  if (version === 'absent' || version === 'unreadable' || version.version === 0) {
    throw new BackupError('corrupt');
  }
  if (version.version > SCHEMA_VERSION) throw new BackupError('newer_schema');
}

/**
 * Checks the file staged at `INCOMING`: no triggers or views (the app's schema has none, so a
 * backup with one was not made by it, and their SQL would run inside this app; review Dec 23,
 * item 8), SQLite's own integrity check, then any migrations to the current schema. An old backup
 * whose rows migration 3 would refuse is migrated anyway: the rows are dropped from the staged
 * copy and returned, so the caller can report them. Leaves the checked file closed in place.
 */
async function checkStagedIncoming(): Promise<SkippedRow[]> {
  let db;
  try {
    db = await openDb(INCOMING);
  } catch (e) {
    await deleteDbFiles(INCOMING).catch(() => undefined);
    throw new BackupError('corrupt', e);
  }
  let stagedSkipped: SkippedRow[] = [];
  try {
    const [{ n: schemaCode }] = await db.getAllAsync<{ n: number }>(
      "SELECT count(*) AS n FROM sqlite_master WHERE type IN ('trigger', 'view')",
    );
    if (schemaCode > 0) throw new BackupError('corrupt');
    const check = await db.getAllAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    if (check.length !== 1 || check[0].integrity_check !== 'ok') throw new BackupError('corrupt');
    try {
      await createLocalStore(db); // runs migrations up to SCHEMA_VERSION
    } catch (e) {
      // Migration 3 refuses a staged copy with orphaned or invalid rows: drop exactly the
      // rows it refuses, report them, and run the migrations again. A live store still
      // refuses (it must not lose data silently); the staged copy is disposable, and the
      // backup file itself is never touched. A second refusal keeps the old error below.
      const category = (e as { category?: string } | null)?.category;
      if (category !== 'orphaned_references' && category !== 'invalid_data') throw e;
      stagedSkipped = await dropMigrationBlockers(db);
      await createLocalStore(db);
    }
    // The search columns are this app's own folding, not data to trust from a file: refold
    // them here, so a merge or restore never carries a damaged backup's values, or a folding
    // an older app version wrote before normalizeForSearch changed. Only differing rows write.
    await db.withExclusiveTransactionAsync((tx) => backfillSearchText(tx));
  } catch (e) {
    await db.closeAsync().catch(() => undefined);
    await deleteDbFiles(INCOMING).catch(() => undefined);
    if (e instanceof BackupError) throw e;
    // A migration that refuses the store (orphans, bad rows) keeps its own error, so the screen
    // can say why; anything else is a corrupt backup.
    const category = (e as { category?: string } | null)?.category;
    if (category === 'orphaned_references') throw new BackupError('orphaned_references', e);
    if (category === 'invalid_data') throw new BackupError('invalid_data', e);
    if (category === 'newer_schema') throw new BackupError('newer_schema', e);
    throw new BackupError('corrupt', e);
  }
  await db.closeAsync();
  return stagedSkipped;
}

/**
 * Stages the downloaded backup (`DOWNLOAD_FILE`, written by `DriveClient.download`) for a
 * restore or merge. The file is moved into place, not read into memory: only its 100-byte header
 * is read to learn its schema (review Dec 23, item 14). The download is gone afterwards, whatever
 * happened. Returns the rows the staging dropped from the staged copy (empty when none).
 */
export async function stageIncomingFile(): Promise<SkippedRow[]> {
  try {
    assertKnownBackupVersion(await readSchemaVersion(DOWNLOAD_FILE));
    await deleteDbFiles(INCOMING);
    try {
      await storeFile(DOWNLOAD_FILE).move(storeFile(INCOMING));
    } catch (e) {
      throw toBackupError(e);
    }
    return await checkStagedIncoming();
  } finally {
    await deleteDbFiles(DOWNLOAD_FILE).catch(() => undefined);
  }
}

/**
 * Replaces the store with the staged backup and opens it. The rename to `.next` is the commit
 * point: from there a stop (crash, kill) is finished by the next open.
 */
export async function replaceWithIncoming(): Promise<LocalStore> {
  try {
    // No store is open: this one did not open (audit Dec 24, #13). Its file is kept.
    if (currentStoreOrNull() === null) await keepBrokenStore(STORE_FILE);
    await deleteDbFiles(STORE_FILE + NEXT_SUFFIX);
    // `move` is an async native call (expo-file-system 57): without the await, the swap below
    // ran before the file was in place and a restore could end on an empty store.
    await storeFile(INCOMING).move(storeFile(STORE_FILE + NEXT_SUFFIX));
  } catch (e) {
    throw toBackupError(e);
  }
  await closeLocalStore();
  // The open finishes the swap. If it fails here, the next read of any screen tries again.
  return openLocalStore();
}

/**
 * Rows in the staged backup that break the app's limits (audit M5/L9), as SQL predicates: the
 * merge used to load every incoming row into JS objects to validate them one by one. The
 * predicates mirror the limits the forms enforce (lengths, the occasion type, the direction, the
 * amount range, real calendar dates); the phone is not validated, as before — it is a display
 * value, and an old build's format must not block a merge. The merge collects the rows each
 * predicate matches and skips them (see `mergeIncoming`); it never refuses a backup for them.
 *
 * Two deliberate divergences from a row-by-row check, both on the safe side (they accept, never
 * reject, a backup this app's own forms could have written):
 * - `length()` counts Unicode characters, a JS check counts UTF-16 code units: a name of 100
 *   emoji is 100 characters to SQLite and 200 units in JS. The forms cap what is written, so a
 *   backup from this app never has such a row.
 * - A date is valid when it matches `YYYY-MM-DD` and SQLite's `date()` returns it unchanged: an
 *   impossible day rolls over (`2026-02-30` → `2026-03-02`), so it differs and is invalid.
 */
const isoDate = (col: string) =>
  `(typeof(${col}) <> 'text' OR ${col} NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' ` +
  `OR date(${col}) IS NULL OR date(${col}) <> ${col})`;

const INVALID_WHERE: Record<RecordTable, { where: string; params: SqlParam[] }> = {
  persons: {
    where: `typeof(id) <> 'text' OR length(id) = 0
      OR typeof(name) <> 'text' OR length(name) = 0 OR length(name) > ?
      OR (phone IS NOT NULL AND typeof(phone) <> 'text')
      OR (relationship IS NOT NULL AND (typeof(relationship) <> 'text' OR length(relationship) > ?))
      OR (notes IS NOT NULL AND (typeof(notes) <> 'text' OR length(notes) > ?))
      OR (archived_at IS NOT NULL AND typeof(archived_at) <> 'text')
      OR typeof(created_at) <> 'text' OR length(created_at) = 0
      OR typeof(updated_at) <> 'text' OR length(updated_at) = 0`,
    params: [PERSON_NAME_MAX_LENGTH, PERSON_RELATIONSHIP_MAX_LENGTH, PERSON_NOTES_MAX_LENGTH],
  },
  occasions: {
    where: `typeof(id) <> 'text' OR length(id) = 0
      OR typeof(title) <> 'text' OR length(title) = 0 OR length(title) > ?
      OR typeof(type) <> 'text' OR type NOT IN (${OCCASION_TYPES.map(() => '?').join(', ')})
      OR (occasion_date IS NOT NULL AND ${isoDate('occasion_date')})
      OR (notes IS NOT NULL AND (typeof(notes) <> 'text' OR length(notes) > ?))
      OR (archived_at IS NOT NULL AND typeof(archived_at) <> 'text')
      OR typeof(created_at) <> 'text' OR length(created_at) = 0
      OR typeof(updated_at) <> 'text' OR length(updated_at) = 0`,
    params: [OCCASION_TITLE_MAX_LENGTH, ...OCCASION_TYPES, OCCASION_NOTES_MAX_LENGTH],
  },
  transactions: {
    where: `typeof(id) <> 'text' OR length(id) = 0
      OR typeof(person_id) <> 'text' OR length(person_id) = 0
      OR (occasion_id IS NOT NULL AND (typeof(occasion_id) <> 'text' OR length(occasion_id) = 0))
      OR typeof(direction) <> 'text' OR direction NOT IN ('RECEIVED', 'PAID')
      OR typeof(amount_minor) <> 'integer' OR amount_minor < ? OR amount_minor > ?
      OR ${isoDate('transaction_date')}
      OR (note IS NOT NULL AND (typeof(note) <> 'text' OR length(note) > ?))
      OR (archived_at IS NOT NULL AND typeof(archived_at) <> 'text')
      OR typeof(created_at) <> 'text' OR length(created_at) = 0
      OR typeof(updated_at) <> 'text' OR length(updated_at) = 0`,
    params: [
      TRANSACTION_AMOUNT_MIN_MINOR,
      TRANSACTION_AMOUNT_MAX_MINOR,
      TRANSACTION_NOTE_MAX_LENGTH,
    ],
  },
};

/**
 * Ids of staged transactions whose person is not in the staged copy itself. For a restore the
 * staged copy is the whole notebook, so such a row belongs to nobody (a merge also looks in this
 * device's copy: `ORPHAN_TRANSACTION_IDS`).
 */
const RESTORE_ORPHAN_IDS = `
  SELECT id FROM transactions WHERE person_id NOT IN (SELECT id FROM persons)
`;

/**
 * Before a restore replaces the store with the staged backup: drops from the staged copy the rows
 * a merge would skip (`INVALID_WHERE`: lengths, types, the amount range, real dates), then the
 * transactions left with no person, and returns them so they are reported like a merge's. A
 * transaction whose occasion was dropped stays, without the occasion.
 * Staging alone only drops what migration 3 refuses, and a backup already at this schema runs no
 * migration, so without this a restore took its rows on trust (review Dec 24). The backup file on
 * Drive is never changed; only this staged copy, which the restore then moves into place.
 */
export async function dropInvalidIncomingRows(): Promise<SkippedRow[]> {
  let db;
  try {
    db = await openDb(INCOMING);
  } catch (e) {
    throw new BackupError('corrupt', e);
  }
  const skipped: SkippedRow[] = [];
  try {
    await db.withExclusiveTransactionAsync(async (tx) => {
      const drop = async (table: RecordTable, ids: string[], reason: SkippedReason) => {
        for (const id of ids) {
          skipped.push({ table, id, reason });
          await tx.runAsync(`DELETE FROM ${table} WHERE id = ?`, [id]);
        }
      };
      for (const table of RECORD_TABLES) {
        const { where, params } = INVALID_WHERE[table];
        const rows = await tx.getAllAsync<{ id: string }>(
          `SELECT id FROM ${table} WHERE ${where}`,
          params,
        );
        await drop(
          table,
          rows.map((r) => r.id),
          'invalid_data',
        );
      }
      await tx.execAsync(UNLINK_MISSING_OCCASIONS);
      const orphans = await tx.getAllAsync<{ id: string }>(RESTORE_ORPHAN_IDS);
      await drop(
        'transactions',
        orphans.map((r) => r.id),
        'orphaned_references',
      );
    });
  } catch (e) {
    throw toBackupError(e);
  } finally {
    await db.closeAsync().catch(() => undefined);
  }
  return skipped;
}

/** Why a merge skipped a row: it breaks the app's limits, or it points at a person that is in neither copy (an old backup or corrupt data — deleting a person deletes their transactions, so a live backup never holds one). */
export type SkippedReason = 'invalid_data' | 'orphaned_references';

/** One row a merge skipped: excluded from this merge, never deleted from the backup. */
export type SkippedRow = { table: RecordTable; id: string; reason: SkippedReason };

/** What a merge did: whether it wrote anything, and the rows it skipped (if any). */
export type MergeResult = { changed: boolean; skipped: SkippedRow[] };

/**
 * Ids of incoming transactions that point at a person in neither copy and deleted in neither. A
 * person the merge skips as invalid does not count as existing: a transaction for them is an
 * orphan too, not a row to merge and then delete. One whose occasion is missing or skipped is
 * merged, and `tidyReferences` takes the occasion off it.
 */
const ORPHAN_TRANSACTION_IDS = `
  SELECT t.id AS id FROM incoming.transactions t
  WHERE (
    t.person_id NOT IN (SELECT id FROM main.persons UNION SELECT id FROM incoming.persons WHERE id NOT IN (SELECT id FROM temp.merge_skipped WHERE tbl = 'persons'))
    AND t.person_id NOT IN (SELECT id FROM incoming.deleted_records WHERE record_table = 'persons')
    AND t.person_id NOT IN (SELECT id FROM main.deleted_records WHERE record_table = 'persons')
  );
`;

/**
 * Merges the staged backup into the store, record by record: a record deleted in either copy stays
 * deleted, a record only in one copy is kept, a record in both keeps the copy with the newer
 * `updated_at` (a tie keeps this device's). One transaction: all of it or nothing.
 *
 * A row that breaks the app's limits, or a transaction that points at a person in neither copy,
 * does not abort the merge: it is skipped (collected aside first, then excluded
 * from the merge) and reported in the returned `skipped` list, so the user can fix the source
 * and retry. A skipped row is never deleted from the backup — the backup file itself is never
 * modified; only this merge leaves it out. A transaction for a person the other copy deleted is
 * not an orphan: the delete wins and `tidyReferences` removes it below.
 *
 * Returns whether the merge wrote anything — a merge that changes nothing (this device already
 * holds everything the backup has) must not upload a redundant copy afterwards — and the rows
 * it skipped.
 */
export async function mergeIncoming(store: LocalStore): Promise<MergeResult> {
  const db = store.db;
  const deleted = 'SELECT id FROM main.deleted_records';
  const notSkipped = (table: RecordTable) =>
    `id NOT IN (SELECT id FROM temp.merge_skipped WHERE tbl = '${table}')`;
  const statements = [
    'INSERT OR IGNORE INTO main.deleted_records SELECT * FROM incoming.deleted_records;',
    ...RECORD_TABLES.map((table) => {
      const cols = TABLE_COLUMNS[table];
      const list = cols.join(', ');
      const set = cols
        .filter((c) => c !== 'id')
        .map((c) => `${c} = excluded.${c}`)
        .join(', ');
      return (
        `DELETE FROM main.${table} WHERE id IN (${deleted});\n` +
        `INSERT INTO main.${table} (${list}) SELECT ${list} FROM incoming.${table} ` +
        `WHERE id NOT IN (${deleted}) AND ${notSkipped(table)} ` +
        `ON CONFLICT(id) DO UPDATE SET ${set} WHERE excluded.updated_at > main.${table}.updated_at;`
      );
    }),
  ].join('\n');

  const skipped: SkippedRow[] = [];
  let changed = false;
  await store.serial(async () => {
    await db.execAsync(`ATTACH DATABASE ${quote(sqlitePath(INCOMING))} AS incoming`);
    try {
      await db.execAsync('PRAGMA secure_delete = ON; BEGIN IMMEDIATE;');
      await db.execAsync(
        'DROP TABLE IF EXISTS temp.merge_skipped; CREATE TEMP TABLE merge_skipped (tbl TEXT NOT NULL, id TEXT NOT NULL, reason TEXT NOT NULL);',
      );
      // Phase (a): collect the rows that break the app's limits, table by table.
      for (const table of RECORD_TABLES) {
        const { where, params } = INVALID_WHERE[table];
        const rows = await db.getAllAsync<{ id: string }>(
          `SELECT id FROM incoming.${table} WHERE ${where}`,
          params,
        );
        for (const row of rows) {
          skipped.push({ table, id: row.id, reason: 'invalid_data' });
          await db.runAsync(
            `INSERT INTO temp.merge_skipped (tbl, id, reason) VALUES (?, ?, 'invalid_data')`,
            [table, row.id],
          );
        }
      }
      // Phase (a): transactions pointing at a person in neither copy. A row already
      // skipped as invalid keeps that reason (it is not counted twice).
      const orphans = await db.getAllAsync<{ id: string }>(ORPHAN_TRANSACTION_IDS);
      for (const row of orphans) {
        if (skipped.some((s) => s.table === 'transactions' && s.id === row.id)) continue;
        skipped.push({ table: 'transactions', id: row.id, reason: 'orphaned_references' });
        await db.runAsync(
          `INSERT INTO temp.merge_skipped (tbl, id, reason) VALUES ('transactions', ?, 'orphaned_references')`,
          [row.id],
        );
      }
      // Phase (b): merge only the valid rows, in the same transaction.
      // `total_changes()` counts what this connection wrote: the merge's writes are the delta
      // across its statements. (A change stamp would not do: a newer row whose `updated_at` is
      // still below the table's maximum moves no stamp, yet the merge did change the data.)
      const [{ n: before }] = await db.getAllAsync<{ n: number }>('SELECT total_changes() AS n');
      await db.execAsync(statements);
      await tidyReferences(db);
      const [{ n: after }] = await db.getAllAsync<{ n: number }>('SELECT total_changes() AS n');
      changed = after > before;
      await db.execAsync('COMMIT;');
    } catch (e) {
      await db.execAsync('ROLLBACK').catch(() => undefined);
      throw toBackupError(e);
    } finally {
      await db.execAsync('DETACH DATABASE incoming').catch(() => undefined);
      await db.execAsync('DROP TABLE IF EXISTS temp.merge_skipped').catch(() => undefined);
    }
  });
  await deleteDbFiles(INCOMING).catch(() => undefined);
  return { changed, skipped };
}

export const discardIncoming = () => deleteDbFiles(INCOMING).catch(() => undefined);
