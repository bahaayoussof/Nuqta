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
import { RECORD_TABLES, SCHEMA_VERSION, TABLE_COLUMNS } from '@/services/local/schema';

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

/**
 * Writes a downloaded backup to `INCOMING` and checks it before anything uses it: an SQLite file
 * by its bytes, a schema this app knows, SQLite's own integrity check, then any migrations to the
 * current schema. Leaves the checked file closed in place.
 */
export async function stageIncoming(bytes: Uint8Array): Promise<void> {
  const version = schemaVersionFromBytes({ main: bytes, wal: null, journal: null, shm: null });
  if (version === 'absent' || version === 'unreadable' || version.version === 0) {
    throw new BackupError('corrupt');
  }
  if (version.version > SCHEMA_VERSION) throw new BackupError('newer_schema');
  await deleteDbFiles(INCOMING);
  try {
    storeFile(INCOMING).write(bytes);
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
    throw e instanceof BackupError ? e : new BackupError('corrupt', e);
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
    // `move` is an async native call (expo-file-system 57): without the await, the swap below
    // ran before the file was in place and a restore could end on an empty store.
    await storeFile(INCOMING).move(storeFile(STORE_FILE + NEXT_SUFFIX));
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
      await db.execAsync(`PRAGMA secure_delete = ON;\nBEGIN IMMEDIATE;\n${statements}`);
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
