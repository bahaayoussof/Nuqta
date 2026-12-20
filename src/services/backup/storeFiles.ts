// The store's files during backup, restore and merge. All in expo-sqlite's directory:
//   nuqta.snapshot.db  a consistent copy made for upload (VACUUM INTO), deleted after reading
//   nuqta.upload.enc   the snapshot encrypted for upload, deleted after the upload
//   nuqta.incoming.db  a downloaded backup, checked and brought to the current schema
//   nuqta.db.next      a checked backup about to replace the store (finishPendingSwap)
import { FileMode, type File } from 'expo-file-system';

import {
  deleteDbFiles,
  finishPendingSwap,
  NEXT_SUFFIX,
  schemaVersionFromBytes,
  sqlitePath,
  storeFile,
} from '@/services/local/dbFiles';
import { openDb, type SqlParam } from '@/services/local/db';
import {
  closeLocalStore,
  createLocalStore,
  type LocalStore,
  openLocalStore,
  STORE_FILE,
  tidyReferences,
} from '@/services/local/localStore';
import {
  RECORD_TABLES,
  SCHEMA_VERSION,
  TABLE_COLUMNS,
  type RecordTable,
} from '@/services/local/schema';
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

import { decryptBackup, encryptBackup } from './backupCrypto';
import { DOWNLOAD_FILE, type UploadSource } from './driveClient';
import { BackupError, toBackupError } from './errors';

export const SNAPSHOT = 'nuqta.snapshot.db';
export const INCOMING = 'nuqta.incoming.db';
/** The snapshot encrypted for upload (M1), as a file — never held in memory past encryption. */
export const ENCRYPTED_UPLOAD = 'nuqta.upload.enc';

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

/** The encrypted upload: the file and its size, with the MD5 of the bytes Drive must store. */
export type EncryptedUpload = { file: File; size: number; md5: string | null };

/**
 * Encrypts a snapshot for upload (M1) into a temp file: [version][nonce][ciphertext+tag], the
 * same bytes `encryptBackup` makes, so a download still decrypts with `decryptBackup`. The
 * encrypted bytes are never held in memory past this call — the upload reads the file back in
 * chunks. `@noble/ciphers` has no chunked GCM, so the encryption itself is whole-buffer (two
 * copies, transiently: the snapshot and the ciphertext), and the upload is what streams.
 */
export async function encryptSnapshotFile(snapshot: File): Promise<EncryptedUpload> {
  const bytes = await snapshot.bytes();
  const encrypted = await encryptBackup(bytes);
  await deleteDbFiles(ENCRYPTED_UPLOAD);
  const file = storeFile(ENCRYPTED_UPLOAD);
  try {
    file.write(encrypted);
  } catch (e) {
    await deleteDbFiles(ENCRYPTED_UPLOAD).catch(() => undefined);
    throw toBackupError(e);
  }
  return { file, size: file.size, md5: file.md5 ?? null };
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
 * Stages the downloaded backup (`DOWNLOAD_FILE`, written by `DriveClient.download`) for a
 * restore or merge, then deletes it. The file is read once — bounded by the download cap — and
 * never held in memory as a whole download.
 */
export async function stageIncomingFile(): Promise<void> {
  let bytes: Uint8Array;
  try {
    bytes = await storeFile(DOWNLOAD_FILE).bytes();
  } catch (e) {
    throw toBackupError(e);
  }
  try {
    await stageIncoming(bytes);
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
 * Rows in the staged backup that break the app's limits (audit M5/L9), counted in SQL: the merge
 * used to load every incoming row into JS objects to validate them one by one. The predicates
 * mirror the limits the forms enforce (lengths, the occasion type, the direction, the amount
 * range, real calendar dates); the phone is not validated, as before — it is a display value,
 * and an old build's format must not block a merge.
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

const INVALID_ROW_COUNTS: Record<RecordTable, { sql: string; params: SqlParam[] }> = {
  persons: {
    sql: `SELECT count(*) AS n FROM incoming.persons WHERE
      typeof(id) <> 'text' OR length(id) = 0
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
    sql: `SELECT count(*) AS n FROM incoming.occasions WHERE
      typeof(id) <> 'text' OR length(id) = 0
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
    sql: `SELECT count(*) AS n FROM incoming.transactions WHERE
      typeof(id) <> 'text' OR length(id) = 0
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
 * Merges the staged backup into the store, record by record: a record deleted in either copy stays
 * deleted, a record only in one copy is kept, a record in both keeps the copy with the newer
 * `updated_at` (a tie keeps this device's). One transaction: all of it or nothing.
 *
 * Before anything is written, the incoming rows are validated against the app's limits (M5/L9)
 * and a merge whose transactions point at people or occasions that exist in neither copy and
 * were deleted in neither is refused outright — nothing is written, nothing is deleted. A
 * transaction for a person the other copy deleted is not an orphan: the delete wins and
 * `tidyReferences` removes it below.
 *
 * Returns whether the merge wrote anything: a merge that changes nothing (this device already
 * holds everything the backup has) must not upload a redundant copy afterwards.
 */
export async function mergeIncoming(store: LocalStore): Promise<boolean> {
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

  let changed = false;
  await store.serial(async () => {
    await db.execAsync(`ATTACH DATABASE ${quote(sqlitePath(INCOMING))} AS incoming`);
    try {
      await db.execAsync('PRAGMA secure_delete = ON; BEGIN IMMEDIATE;');
      for (const table of RECORD_TABLES) {
        const [{ n }] = await db.getAllAsync<{ n: number }>(
          INVALID_ROW_COUNTS[table].sql,
          INVALID_ROW_COUNTS[table].params,
        );
        if (n > 0) throw new BackupError('invalid_data');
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
      // `total_changes()` counts what this connection wrote: the merge's writes are the delta
      // across its statements. (A change stamp would not do: a newer row whose `updated_at` is
      // still below the table's maximum moves no stamp, yet the merge did change the data.)
      const [{ n: before }] = await db.getAllAsync<{ n: number }>(
        'SELECT total_changes() AS n',
      );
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
    }
  });
  await deleteDbFiles(INCOMING).catch(() => undefined);
  return changed;
}

export const discardIncoming = () => deleteDbFiles(INCOMING).catch(() => undefined);
