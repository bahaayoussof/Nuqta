// The store's files during backup, restore and merge. All in expo-sqlite's directory:
//   nuqta.snapshot.db  a consistent copy made for upload (VACUUM INTO), deleted after reading
//   nuqta.incoming.db  a downloaded backup, checked and brought to the current schema
//   nuqta.db.next      a checked backup about to replace the store (finishPendingSwap)
import {
  deleteDbFiles,
  finishPendingSwap,
  NEXT_SUFFIX,
  schemaVersionFromBytes,
  sqlitePath,
  storeFile,
} from '@/services/local/dbFiles';
import { openDb } from '@/services/local/db';
import {
  closeLocalStore,
  createLocalStore,
  type LocalStore,
  openLocalStore,
  STORE_FILE,
  tidyReferences,
} from '@/services/local/localStore';
import { validateIncomingRow } from '@/services/local/recordValidation';
import { RECORD_TABLES, SCHEMA_VERSION, TABLE_COLUMNS } from '@/services/local/schema';

import { decryptBackup } from './backupCrypto';
import { BackupError, toBackupError } from './errors';

export const SNAPSHOT = 'nuqta.snapshot.db';
export const INCOMING = 'nuqta.incoming.db';

const quote = (path: string) => `'${path.replace(/'/g, "''")}'`;

export type Snapshot = { bytes: Uint8Array; md5: string | null };

/** A consistent copy of the store, taken between writes. */
export async function takeSnapshot(store: LocalStore): Promise<Snapshot> {
  await deleteDbFiles(SNAPSHOT);
  const file = storeFile(SNAPSHOT);
  try {
    await store.serial(() => store.db.execAsync(`VACUUM INTO ${quote(sqlitePath(SNAPSHOT))}`));
    return { bytes: await file.bytes(), md5: file.md5 ?? null };
  } catch (e) {
    throw toBackupError(e);
  } finally {
    await deleteDbFiles(SNAPSHOT).catch(() => undefined);
  }
}

const MD5_TMP = 'nuqta.upload-tmp.db';

/** The MD5 of bytes, through a temp file (`File.md5` is the only checksum). */
export async function md5OfBytes(bytes: Uint8Array): Promise<string | null> {
  await deleteDbFiles(MD5_TMP);
  try {
    const file = storeFile(MD5_TMP);
    file.write(bytes);
    return file.md5 ?? null;
  } catch (e) {
    throw toBackupError(e);
  } finally {
    await deleteDbFiles(MD5_TMP).catch(() => undefined);
  }
}

/**
 * Writes a downloaded backup to `INCOMING` and checks it before anything uses it: an encrypted
 * backup is decrypted first (a plaintext one passes through, M1), then an SQLite file by its
 * bytes, a schema this app knows, SQLite's own integrity check, then any migrations to the
 * current schema. Leaves the checked file closed in place.
 */
export async function stageIncoming(bytes: Uint8Array): Promise<void> {
  const plain = await decryptBackup(bytes);
  const version = schemaVersionFromBytes({ main: plain, wal: null, journal: null, shm: null });
  if (version === 'absent' || version === 'unreadable' || version.version === 0) {
    throw new BackupError('corrupt');
  }
  if (version.version > SCHEMA_VERSION) throw new BackupError('newer_schema');
  await deleteDbFiles(INCOMING);
  try {
    storeFile(INCOMING).write(plain);
  } catch (e) {
    throw toBackupError(e);
  }
  let db;
  try {
    db = await openDb(INCOMING);
  } catch (e) {
    await deleteDbFiles(INCOMING).catch(() => undefined);
    throw new BackupError('corrupt', e);
  }
  try {
    const check = await db.getAllAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    if (check.length !== 1 || check[0].integrity_check !== 'ok') throw new BackupError('corrupt');
    await createLocalStore(db); // runs migrations up to SCHEMA_VERSION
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
}

/**
 * Replaces the store with the staged backup and opens it. The rename to `.next` is the commit
 * point: from there a stop (crash, kill) is finished by the next open.
 */
export async function replaceWithIncoming(): Promise<LocalStore> {
  try {
    await deleteDbFiles(STORE_FILE + NEXT_SUFFIX);
    storeFile(INCOMING).move(storeFile(STORE_FILE + NEXT_SUFFIX));
  } catch (e) {
    throw toBackupError(e);
  }
  await closeLocalStore();
  await finishPendingSwap(STORE_FILE);
  return openLocalStore();
}

/**
 * Merges the staged backup into the store, record by record: a record deleted in either copy stays
 * deleted, a record only in one copy is kept, a record in both keeps the copy with the newer
 * `updated_at` (a tie keeps this device's). One transaction: all of it or nothing.
 *
 * Before anything is written, the incoming rows are validated against the app's limits (M5/L9)
 * and a merge whose transactions point at people or occasions that exist in neither copy and
 * were deleted in neither is refused outright — nothing is written, nothing is deleted. A
 * transaction for a person the other copy deleted is not an orphan: the delete wins and
 * `tidyReferences` removes it below.
 */
export async function mergeIncoming(store: LocalStore): Promise<void> {
  const db = store.db;
  const deleted = 'SELECT id FROM main.deleted_records';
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
        `WHERE id NOT IN (${deleted}) ` +
        `ON CONFLICT(id) DO UPDATE SET ${set} WHERE excluded.updated_at > main.${table}.updated_at;`
      );
    }),
  ].join('\n');

  await store.serial(async () => {
    await db.execAsync(`ATTACH DATABASE ${quote(sqlitePath(INCOMING))} AS incoming`);
    try {
      await db.execAsync('PRAGMA secure_delete = ON; BEGIN IMMEDIATE;');
      for (const table of RECORD_TABLES) {
        const rows = await db.getAllAsync<Record<string, unknown>>(
          `SELECT * FROM incoming.${table}`,
        );
        for (const row of rows) validateIncomingRow(table, row);
      }
      const [{ n: orphans }] = await db.getAllAsync<{ n: number }>(`
        SELECT count(*) AS n FROM incoming.transactions t
        WHERE (
          t.person_id NOT IN (SELECT id FROM main.persons UNION SELECT id FROM incoming.persons)
          AND t.person_id NOT IN (SELECT id FROM incoming.deleted_records WHERE record_table = 'persons')
          AND t.person_id NOT IN (SELECT id FROM main.deleted_records WHERE record_table = 'persons')
        ) OR (
          t.occasion_id IS NOT NULL
          AND t.occasion_id NOT IN (SELECT id FROM main.occasions UNION SELECT id FROM incoming.occasions)
          AND t.occasion_id NOT IN (SELECT id FROM incoming.deleted_records WHERE record_table = 'occasions')
          AND t.occasion_id NOT IN (SELECT id FROM main.deleted_records WHERE record_table = 'occasions')
        );
      `);
      if (orphans > 0) throw new BackupError('orphaned_references');
      await db.execAsync(statements);
      await tidyReferences(db);
      await db.execAsync('COMMIT;');
    } catch (e) {
      await db.execAsync('ROLLBACK').catch(() => undefined);
      throw toBackupError(e);
    } finally {
      await db.execAsync('DETACH DATABASE incoming').catch(() => undefined);
    }
  });
  await deleteDbFiles(INCOMING).catch(() => undefined);
}

export const discardIncoming = () => deleteDbFiles(INCOMING).catch(() => undefined);
