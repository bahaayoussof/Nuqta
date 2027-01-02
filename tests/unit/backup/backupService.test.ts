// Drive backup trial: backup, restore and merge end to end on real SQLite files (node:sqlite behind
// the expo-sqlite mock, real files behind expo-file-system), with Google and Drive faked. Covers the
// three conflict choices, the checks a downloaded backup must pass, the interrupted swap and the
// automatic backup's conditions.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { APPEARANCE_KEY } from '@/features/settings/appearance';
import { LANGUAGE_KEY } from '@/features/settings/language';
import {
  AUTO_BACKUP_GAP_MS,
  BACKOFF_DELAYS_MS,
  autoBackupIfDue,
  backupNow,
  type BackupDeps,
  deleteAccount,
  enableDrive,
  keepThisDevice,
  KEEP_BACKUPS,
  findRestorableBackup,
  hasUnsavedChanges,
  linkDrive,
  linkForRestore,
  linkedAccount,
  markWarningShown,
  mergeWithLatest,
  nextRetryDelayMs,
  OFFLINE_RETRY_POLL_MS,
  restoreLatest,
  retryFailedBackup,
  retryOnReturn,
  setBackupDeps,
  unlinkDrive,
} from '@/services/backup/backupService';
import { backupHealth, dueWarning } from '@/services/backup/backupHealth';
import {
  getDeviceId,
  readBackupState,
  resetDeviceIdCache,
  writeBackupState,
} from '@/services/backup/deviceState';
import type {
  BackupProps,
  DriveBackup,
  DriveClient,
  UploadSource,
} from '@/services/backup/driveClient';
import { DOWNLOAD_FILE, UPLOAD_CHUNK_BYTES } from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';
import { eraseDevice, KEPT_KEYS } from '@/services/backup/eraseDevice';
import { fileChunkReader, SNAPSHOT, takeSnapshot } from '@/services/backup/storeFiles';
import type { Db } from '@/services/db/db';
import * as dbFiles from '@/services/db/dbFiles';
import { deleteDbFiles, exportStoreFiles } from '@/services/db/dbFiles';
import {
  closeLocalStore,
  createLocalStore,
  openLocalStore,
  type LocalStore,
  requireCurrentStore,
} from '@/services/db/localStore';
import * as sentry from '@/services/diagnostics/sentry';
import * as personsRepository from '@/services/persons/personsRepository';
import { migrations, runMigrations, SCHEMA_VERSION } from '@/services/db/schema';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';
import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-backup-'));
const otherDir = mkdtempSync(join(tmpdir(), 'nuqta-backup-other-'));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) => {
    const db = jest
      .requireActual('../../helpers/nodeSqliteDb')
      .openNodeSqliteDb(jest.requireActual('node:path').join(mockDir, name));
    return { ...db, closeAsync: async () => db.close() };
  },
}));
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  // Backup encryption (M1) draws its key and nonce from here.
  getRandomBytesAsync: async (n: number) =>
    new Uint8Array(jest.requireActual('node:crypto').randomBytes(n)),
}));

// --- Fake Google and Drive ---------------------------------------------------------------------

type Stored = DriveBackup & { bytes: Uint8Array };

let files: Stored[];
let clock: number;
let corruptNextUpload: boolean;
let nextId: number;
/** Drive's own clock; null = Drive gives no time and the phone's stamp stands in for it. */
let driveClock: (() => number) | null;

const md5 = (bytes: Uint8Array) => createHash('md5').update(bytes).digest('hex');

/** Whether the user allowed Drive on Google's consent screen (sign-in can leave it unticked). */
let driveAllowed: boolean;
/** Whether the last folder lookup found more than one "Nuqta" folder (L6). */
let folderAmbiguous: boolean;
const requireDrive = () => {
  if (!driveAllowed) throw new BackupError('permission');
};

const drive: DriveClient = {
  list: async () => {
    requireDrive();
    return [...files]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(({ bytes: _b, ...meta }) => meta);
  },
  uploadFile: async (source: UploadSource, props: BackupProps) => {
    requireDrive();
    // The real client reads the snapshot file in chunks; the fake does the same, so a test
    // that breaks the chunking breaks here too.
    const chunks: Uint8Array[] = [];
    for (;;) {
      const chunk = await source.read(UPLOAD_CHUNK_BYTES);
      if (chunk.length === 0) break;
      chunks.push(chunk);
    }
    source.close();
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    const stored = {
      ...props,
      createdAt: driveClock ? driveClock() : props.createdAt,
      id: `f${++nextId}`,
      name: 'x',
      md5: md5(bytes),
      size: bytes.length,
      bytes,
    };
    if (corruptNextUpload) {
      corruptNextUpload = false;
      stored.md5 = 'damaged';
    }
    files.push(stored);
    const { bytes: _b, ...meta } = stored;
    return meta;
  },
  download: async (backup) => {
    const f = files.find((x) => x.id === backup.id);
    if (!f) throw new Error('not found');
    writeFileSync(join(mockDir, DOWNLOAD_FILE), f.bytes);
  },
  remove: async (id) => {
    files = files.filter((x) => x.id !== id);
  },
  exists: jest.fn(async (id: string) => {
    requireDrive();
    return files.some((x) => x.id === id);
  }),
  removeFolder: jest.fn(async () => {
    requireDrive();
    files = [];
  }),
  wasFolderAmbiguous: () => folderAmbiguous,
};

const auth = {
  link: jest.fn(async () => ({
    email: 'me@example.com',
    name: null as string | null,
    photo: null,
    driveGranted: driveAllowed,
  })),
  profile: jest.fn(async () => ({
    email: 'me@example.com',
    name: 'Zaki',
    photo: 'https://lh3.example/p.jpg' as string | null,
  })),
  accessToken: jest.fn(async () => 'token'),
  invalidate: jest.fn(async () => undefined),
  reconsent: jest.fn(async () => {
    driveAllowed = true; // the user ticks Drive this time
  }),
  unlink: jest.fn(async () => undefined),
};

/** Whether the OS reports a connection (the native module in production). */
let online = true;

const deps: BackupDeps = {
  auth,
  drive,
  now: () => clock,
  appVersion: '1.0.0',
  isOnline: () => online,
};

// --- Data helpers -----------------------------------------------------------------------------

const iso = (minute: number) => new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString();

async function putPerson(db: Db, id: string, name: string, minute: number) {
  await db.runAsync(
    `INSERT INTO persons (id, name, archived_at, created_at, updated_at) VALUES (?, ?, null, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
    [id, name, iso(0), iso(minute)],
  );
}

const names = async () =>
  (
    await requireCurrentStore().db.getAllAsync<{ name: string }>(
      'SELECT name FROM persons ORDER BY name',
    )
  ).map((r) => r.name);

let otherCount = 0;
/** A backup file made on another device, with the given people (id, name, minute). */
async function otherDeviceBytes(
  people: [string, string, number][],
  userVersion?: number,
  extra?: (store: LocalStore) => Promise<void>,
) {
  otherCount += 1;
  const dbPath = join(otherDir, `other-${otherCount}.db`);
  const snapPath = join(otherDir, `snap-${otherCount}.db`);
  const db = openNodeSqliteDb(dbPath);
  const store = await createLocalStore(db);
  for (const [id, name, minute] of people) await putPerson(db, id, name, minute);
  await extra?.(store);
  await db.execAsync(`VACUUM INTO '${snapPath}'`);
  db.close();
  const bytes = new Uint8Array(readFileSync(snapPath));
  if (userVersion !== undefined) new DataView(bytes.buffer).setUint32(60, userVersion);
  return bytes;
}

/**
 * A backup file at a genuinely old schema version: only migrations 1..version run, and the
 * rows are written with that version's columns (no normalized search columns before 4).
 * `VACUUM INTO` keeps the version, so the bytes carry it — no header stamping, unlike
 * `otherDeviceBytes`, whose tables are always current-schema.
 */
async function oldVersionBytes(
  version: 1 | 2 | 4,
  seed: (db: Db) => Promise<void>,
): Promise<Uint8Array> {
  otherCount += 1;
  const dbPath = join(otherDir, `old-${otherCount}.db`);
  const snapPath = join(otherDir, `old-snap-${otherCount}.db`);
  const db = openNodeSqliteDb(dbPath);
  await runMigrations(db, migrations.slice(0, version));
  await seed(db);
  await db.execAsync(`VACUUM INTO '${snapPath}'`);
  db.close();
  return new Uint8Array(readFileSync(snapPath));
}

/** A row in an old backup, written with that version's columns (raw SQL: no norm columns). */
const oldPerson = (
  db: Db,
  id: string,
  name: string,
  minute: number,
  archivedAt: string | null = null,
  phone: string | null = null,
  relationship: string | null = null,
  notes: string | null = null,
) =>
  db.runAsync(
    `INSERT INTO persons (id, name, phone, relationship, notes, archived_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, name, phone, relationship, notes, archivedAt, iso(0), iso(minute)],
  );

const oldTransaction = (db: Db, id: string, personId: string, minute: number) =>
  db.runAsync(
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date,
       note, archived_at, created_at, updated_at)
     VALUES (?, ?, NULL, 'PAID', 100, '2026-12-01', NULL, NULL, ?, ?)`,
    [id, personId, iso(0), iso(minute)],
  );

/** Schema 4 is what 1.1.0 wrote: an occasion still has its type. */
const oldOccasion = (db: Db, id: string, title: string, type: string, minute: number) =>
  db.runAsync(
    `INSERT INTO occasions (id, title, type, occasion_date, notes, archived_at, created_at, updated_at)
     VALUES (?, ?, ?, '2026-12-01', NULL, NULL, ?, ?)`,
    [id, title, type, iso(0), iso(minute)],
  );

const occasionsAndLinks = async () => {
  const db = requireCurrentStore().db;
  return {
    columns: (
      await db.getAllAsync<{ name: string }>("SELECT name FROM pragma_table_info('occasions')")
    ).map((c) => c.name),
    occasions: await db.getAllAsync('SELECT id, title FROM occasions ORDER BY id'),
    links: await db.getAllAsync('SELECT id, occasion_id FROM transactions ORDER BY id'),
  };
};

const schema4Backup = () =>
  oldVersionBytes(4, async (db) => {
    await oldPerson(db, 'b', 'Basma', 1);
    await oldOccasion(db, 'o1', 'فرح أحمد', 'wedding', 1);
    await oldOccasion(db, 'o2', 'سبوع', 'newborn', 1);
    await oldTransaction(db, 't1', 'b', 1);
    await db.runAsync("UPDATE transactions SET occasion_id = 'o1' WHERE id = 't1'");
  });

function putOnDrive(bytes: Uint8Array, deviceId: string, createdAt: number) {
  files.push({
    id: `f${++nextId}`,
    name: 'x',
    md5: md5(bytes),
    size: bytes.length,
    schema: 1,
    deviceId,
    createdAt,
    appVersion: '1.0.0',
    persons: 1, // every backup put here holds people
    occasions: 0,
    transactions: 0,
    deleted: 0,
    bytes,
  });
  return `f${nextId}`;
}

const leftovers = () => readdirSync(mockDir).filter((f) => /snapshot|incoming|\.next/.test(f));

beforeEach(async () => {
  await closeLocalStore();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f), { force: true });
  await AsyncStorage.clear();
  // Device state and the backup key live in SecureStore now (L7, M1): clear them too.
  resetSecureStoreMock();
  resetDeviceIdCache();
  files = [];
  clock = Date.UTC(2026, 11, 12, 10);
  corruptNextUpload = false;
  driveClock = null;
  driveAllowed = true;
  folderAmbiguous = false;
  online = true;
  nextId = 0;
  jest.clearAllMocks();
  setBackupDeps(deps);
  await openLocalStore();
});

afterAll(async () => {
  await closeLocalStore();
  setBackupDeps(null);
  rmSync(mockDir, { recursive: true, force: true });
  rmSync(otherDir, { recursive: true, force: true });
});

// --- Backup -----------------------------------------------------------------------------------

test('linking with an empty Drive uploads a backup of this device, with its counts', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const result = await linkDrive();
  expect(result.kind).toBe('backed_up');
  expect(files).toHaveLength(1);
  expect(files[0]).toMatchObject({
    deviceId: await getDeviceId(),
    schema: 6, // SCHEMA_VERSION — migration 6 added the big-notebook indexes
    persons: 1,
  });
  // The bytes on Drive are a plain SQLite file (no app encryption, owner 2026-12-20), so any
  // phone signed in to the account can restore it.
  expect(new TextDecoder().decode(files[0].bytes.slice(0, 15))).toBe('SQLite format 3');
  const state = await readBackupState();
  expect(state).toMatchObject({
    linkedEmail: 'me@example.com',
    lastSyncedFileId: files[0].id,
    lastError: null,
    conflict: null,
  });
  expect(leftovers()).toEqual([]);
});

test('the upload reads the snapshot file back in chunks, byte for byte', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const store = requireCurrentStore();
  const snapshot = await takeSnapshot(store);
  try {
    const bytes = await snapshot.file.bytes();
    // The MD5 Drive is checked against is the MD5 of the snapshot itself.
    expect(snapshot.file.md5).toBe(md5(bytes));
    const reader = fileChunkReader(snapshot.file);
    const chunks: Uint8Array[] = [];
    try {
      for (;;) {
        const chunk = await reader.read(256);
        if (chunk.length === 0) break;
        chunks.push(chunk);
      }
    } finally {
      reader.close();
    }
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    expect(all).toEqual(bytes);
  } finally {
    await deleteDbFiles(SNAPSHOT).catch(() => undefined);
  }
});

test('a backup leaves no snapshot temp file behind', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  expect(
    readdirSync(mockDir).filter((f) => f.includes('snapshot') || f.includes('upload.enc')),
  ).toEqual([]);
});

// --- a Drive folder lookup that finds more than one "Nuqta" folder (L6) ------------------------

test('two Nuqta folders on Drive are remembered on the device until the extras are gone', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  folderAmbiguous = true;
  await linkDrive();
  expect((await readBackupState()).driveFolderDuplicate).toBe(true);

  folderAmbiguous = false;
  await backupNow();
  expect((await readBackupState()).driveFolderDuplicate).toBe(false);
});

test('one Nuqta folder: no duplicate is recorded', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  expect((await readBackupState()).driveFolderDuplicate).toBe(false);
});

test(`keeps the newest ${KEEP_BACKUPS} backups after each verified upload`, async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  for (let i = 0; i < 4; i++) {
    clock += 60_000;
    // A backup with nothing new uploads nothing: each round changes something first.
    await putPerson(requireCurrentStore().db, `p${i}`, `Person ${i}`, 10 + i);
    expect(await backupNow()).toMatchObject({ kind: 'backed_up', backup: { id: `f${i + 2}` } });
  }
  expect(files).toHaveLength(KEEP_BACKUPS);
  expect(files.map((f) => f.id)).toEqual(['f3', 'f4', 'f5']);
});

test('an upload Drive stored damaged is removed and never deletes an older backup', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  for (let i = 0; i < 2; i++) {
    clock += 60_000;
    await putPerson(requireCurrentStore().db, `p${i}`, `Person ${i}`, 10 + i);
    await backupNow();
  }
  corruptNextUpload = true;
  clock += 60_000;
  await putPerson(requireCurrentStore().db, 'p9', 'Person 9', 19);
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  await expect(backupNow()).rejects.toMatchObject({ code: 'generic' });
  // An unexpected failure is reported, not hidden behind the banner.
  expect(capture).toHaveBeenCalledTimes(1);
  expect(files.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
  expect((await readBackupState()).lastError).toBe('generic');
});

// --- Offline-first: no attempt without a connection, no upload without a change -------------

test('back up now with nothing new uploads nothing', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  expect(files).toHaveLength(1);
  await expect(backupNow()).resolves.toEqual({ kind: 'nothing_to_save' });
  expect(files).toHaveLength(1);
});

test('offline: no upload attempt at all, the tap says so, and nothing is recorded as a failure', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const succeededAt = clock;
  await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
  const list = jest.spyOn(drive, 'list');
  const upload = jest.spyOn(drive, 'uploadFile');
  list.mockClear();
  upload.mockClear();

  online = false;
  clock += 60_000;
  // The tap says "no internet" (not a silent nothing), but it is not a failed backup.
  await expect(backupNow()).rejects.toMatchObject({ code: 'offline' });
  expect(list).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(await readBackupState()).toMatchObject({
    lastError: null,
    lastAttemptAt: succeededAt,
    failingSince: null,
  });
  // The automatic backup skips the same way, and the change is still there to upload later.
  clock += AUTO_BACKUP_GAP_MS + 1;
  expect(await autoBackupIfDue()).toEqual({ kind: 'nothing_to_save' });
  expect(upload).not.toHaveBeenCalled();
  expect(await hasUnsavedChanges()).toBe(true);

  online = true;
  await expect(backupNow()).resolves.toMatchObject({ kind: 'backed_up' });
  expect(files).toHaveLength(2);
  list.mockRestore();
  upload.mockRestore();
});

test('offline: turning Drive on waits instead of opening Google’s screen', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const before = await readBackupState();
  online = false;
  await expect(enableDrive()).rejects.toMatchObject({ code: 'offline' });
  expect(auth.reconsent).not.toHaveBeenCalled();
  expect(await readBackupState()).toEqual(before);
});

test('offline: "keep mine" and "merge" on the conflict sheet say so and change nothing', async () => {
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const before = await readBackupState();
  expect(before.conflict).not.toBeNull();
  const count = files.length;

  online = false;
  await expect(keepThisDevice()).rejects.toMatchObject({ code: 'offline' });
  await expect(mergeWithLatest()).rejects.toMatchObject({ code: 'offline' });
  expect(await readBackupState()).toEqual(before);
  expect(files).toHaveLength(count);
});

test('another device’s unseen backup on Drive: nothing is uploaded, the conflict is recorded', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  const result = await linkDrive();
  expect(result).toEqual({ kind: 'conflict' });
  expect(files).toHaveLength(1);
  expect((await readBackupState()).conflict).toMatchObject({
    fileId: theirs,
    createdAt: clock - 1000,
    persons: expect.any(Number),
    transactions: expect.any(Number),
  });
});

test('keep this device’s copy: uploads it as the newest backup and clears the conflict', async () => {
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const kept = await keepThisDevice();
  expect(kept.deviceId).toBe(await getDeviceId());
  expect((await readBackupState()).conflict).toBeNull();
  // The next backup sees its own copy on top: no new conflict — and with nothing new to save,
  // it uploads nothing.
  clock += 60_000;
  await expect(backupNow()).resolves.toEqual({ kind: 'nothing_to_save' });
  expect((await readBackupState()).conflict).toBeNull();
});

// --- Empty phone (review finding 1) -----------------------------------------------------------

test('an empty phone linking to another device’s backup uploads nothing and raises no conflict', async () => {
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  // Nothing uploaded; the backup already on Drive comes back for the user to decide on first.
  expect(await linkDrive()).toMatchObject({ kind: 'nothing_to_save', found: { id: theirs } });
  expect(files.map((f) => f.id)).toEqual([theirs]);
  expect((await readBackupState()).conflict).toBeNull();
  expect((await findRestorableBackup())?.id).toBe(theirs);
  clock += AUTO_BACKUP_GAP_MS + 1;
  expect(await autoBackupIfDue()).toEqual({ kind: 'nothing_to_save' });
  await expect(backupNow()).resolves.toEqual({ kind: 'nothing_to_save' });
  expect(files).toHaveLength(1);
});

test('keep this device’s copy on an empty phone uploads nothing and keeps the real backup', async () => {
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await writeBackupState({
    linkedEmail: 'me@example.com',
    conflict: { fileId: theirs, createdAt: clock - 1000 },
  });
  expect(await keepThisDevice()).toBeNull();
  expect(files.map((f) => f.id)).toEqual([theirs]);
  expect((await readBackupState()).conflict).toBeNull();
  expect((await findRestorableBackup())?.id).toBe(theirs);
});

test('an empty backup on top never hides the older real one: restore brings that back', async () => {
  const real = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 2000);
  files.unshift({ ...files[0], id: 'empty', persons: 0, createdAt: clock - 1000 });
  await writeBackupState({ linkedEmail: 'me@example.com' });
  expect((await findRestorableBackup())?.id).toBe(real);
  await restoreLatest();
  expect(await names()).toEqual(['Basma']);
  expect((await readBackupState()).lastSyncedFileId).toBe(real);
});

test('this device’s own copy on top hides Restore', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await writeBackupState({ linkedEmail: 'me@example.com' });
  await keepThisDevice();
  expect(await findRestorableBackup()).toBeNull();
});

// --- The last backup is gone from Drive (phone test, Dec 24) -----------------------------------

describe('Drive lost this device’s last backup', () => {
  beforeEach(async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    clock += 1000;
  });

  test('back up now uploads again though nothing changed here', async () => {
    files = [];
    expect((await backupNow()).kind).toBe('backed_up');
    expect(files).toHaveLength(1);
    expect(await readBackupState()).toMatchObject({
      lastSyncedFileId: files[0].id,
      lastSuccessAt: clock,
    });
  });

  test('opening the backup screen forgets it: no last backup, and the data is unsaved', async () => {
    files = [];
    expect(await hasUnsavedChanges()).toBe(false);
    expect(await findRestorableBackup()).toBeNull();
    expect(await hasUnsavedChanges()).toBe(true);
    expect(await readBackupState()).toMatchObject({
      linkedEmail: 'me@example.com',
      lastSyncedFileId: null,
      lastSuccessAt: null,
      lastError: null,
    });
  });

  test('an older backup of this phone is still there: that is the last one', async () => {
    const older = files[0];
    await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
    await backupNow();
    files = [older];
    expect((await findRestorableBackup())?.id).toBe(older.id);
    expect((await readBackupState()).lastSuccessAt).toBe(older.createdAt);
    expect((await backupNow()).kind).toBe('backed_up');
  });

  test.each(['offline', 'busy', 'generic'] as const)(
    'a Drive that did not answer (%s) is not an empty Drive',
    async (code) => {
      const before = await readBackupState();
      const list = jest.spyOn(drive, 'list').mockRejectedValue(new BackupError(code));
      await expect(findRestorableBackup()).rejects.toMatchObject({ code });
      list.mockRestore();
      expect(await readBackupState()).toEqual(before);

      // Listed as empty, but the question about the file itself got no answer.
      const empty = jest.spyOn(drive, 'list').mockResolvedValue([]);
      jest.mocked(drive.exists).mockRejectedValueOnce(new BackupError(code));
      await expect(findRestorableBackup()).rejects.toMatchObject({ code });
      empty.mockRestore();
      expect(await readBackupState()).toEqual(before);
      expect(await hasUnsavedChanges()).toBe(false);
    },
  );

  test('offline: back up now says so and keeps the last backup', async () => {
    files = [];
    online = false;
    const before = await readBackupState();
    await expect(backupNow()).rejects.toMatchObject({ code: 'offline' });
    expect(await readBackupState()).toEqual(before);
  });

  test('a list that lags behind the upload changes nothing: the file itself is still there', async () => {
    const before = await readBackupState();
    const list = jest.spyOn(drive, 'list').mockResolvedValue([]);
    await findRestorableBackup();
    list.mockRestore();
    expect(await readBackupState()).toEqual(before);
  });

  test('another phone’s backup on top stays a conflict for the user', async () => {
    files = [];
    putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock);
    await expect(backupNow()).resolves.toEqual({ kind: 'conflict' });
    expect(files).toHaveLength(1);
  });

  test('the permission was taken back (account deleted on another phone): turning Drive on backs up', async () => {
    files = [];
    driveAllowed = false;
    await expect(findRestorableBackup()).rejects.toMatchObject({ code: 'permission' });
    expect(await readBackupState()).toMatchObject({ lastError: 'permission', failingSince: clock });
    expect((await enableDrive()).kind).toBe('backed_up');
    expect(files).toHaveLength(1);
    expect((await readBackupState()).lastError).toBeNull();
  });
});

// --- Restore ----------------------------------------------------------------------------------

test('restore replaces this device’s data with Drive’s newest backup', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await restoreLatest();
  expect(await names()).toEqual(['Basma']);
  expect(await readBackupState()).toMatchObject({ lastSyncedFileId: theirs, conflict: null });
  expect(leftovers()).toEqual([]);
  // In sync now: the next backup uploads nothing and reports no conflict.
  await writeBackupState({ linkedEmail: 'me@example.com' });
  await expect(backupNow()).resolves.toEqual({ kind: 'nothing_to_save' });
  expect((await readBackupState()).conflict).toBeNull();
});

test('restore drops the backup’s bad rows instead of taking them on trust', async () => {
  // A backup at this schema runs no migration, so before the Dec 24 fix nothing checked its rows.
  putOnDrive(
    await otherDeviceBytes([['b', 'Basma', 1]], undefined, async (other) => {
      await other.db.runAsync(
        `INSERT INTO occasions (id, title, occasion_date, notes, archived_at, created_at, updated_at)
           VALUES ('o1', 'Wedding', '2026-02-30', NULL, NULL, ?, ?)`,
        [iso(0), iso(1)],
      );
    }),
    'dev-other',
    clock - 1000,
  );
  await restoreLatest();
  expect(await names()).toEqual(['Basma']);
  expect(await ids('occasions')).toEqual([]);
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 1, invalid: 1, orphaned: 0, restored: true },
  });
  expect(leftovers()).toEqual([]);
});

test('a backup from a newer app version is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]], 99), 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'newer_schema' });
  expect(await names()).toEqual(['Amal']);
  // A restore is not a backup run: its failure is the screen's to show, not a failed backup.
  expect((await readBackupState()).lastError).toBeNull();
});

test('a backup with no schema version is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]], 0), 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'corrupt' });
  expect(await names()).toEqual(['Amal']);
  expect(leftovers()).toEqual([]);
});

test('a damaged backup is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const bytes = await otherDeviceBytes([['b', 'Basma', 1]]);
  putOnDrive(bytes.slice(0, 100), 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'corrupt' });
  expect(await names()).toEqual(['Amal']);
  expect(leftovers()).toEqual([]);
});

// Review Dec 23, item 8: the app's schema has no triggers or views, so a backup with one was not
// made by it, and its SQL would run inside the app once restored.
test('a backup carrying a trigger is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const bytes = await otherDeviceBytes([['b', 'Basma', 1]], undefined, (store) =>
    store.db.execAsync(
      'CREATE TRIGGER sneaky AFTER INSERT ON persons BEGIN DELETE FROM transactions; END;',
    ),
  );
  putOnDrive(bytes, 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'corrupt' });
  expect(await names()).toEqual(['Amal']);
  expect(leftovers()).toEqual([]);
});

// Phone test 4 (Dec 20): "your data is back", then every list empty even after a restart. The
// file moves are async on the phone; one ran unawaited, and the store gate opening the store
// while the restore reopened it ran the swap a second time and deleted the restored file.
test('restore: a store open that arrives during the swap never empties the restored store', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock);
  let done = false;
  const restoring = restoreLatest().finally(() => {
    done = true;
  });
  const opens: Promise<unknown>[] = [];
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    opens.push(openLocalStore().catch((e: unknown) => e));
  }
  await restoring;
  const opened = await Promise.all(opens);
  expect(opened.filter((o) => o instanceof Error)).toEqual([]);
  expect(await names()).toEqual(['Basma']);
  // A restart opens the same file: the restored rows are on disk, not only in memory.
  await closeLocalStore();
  await openLocalStore();
  expect(await names()).toEqual(['Basma']);
  expect(leftovers()).toEqual([]);
});

// Zaki's phone, Dec 24: a person's page said the people could not be loaded, and "try again" did not
// help: the store was not open and nothing opened it but a restart.
describe('the store is gone while the app is up', () => {
  test('the next read opens it again', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await closeLocalStore();
    expect(await personsRepository.getPerson('a')).toMatchObject({ name: 'Amal' });
  });

  test('Fast Refresh: the module runs again with no store of its own, and reads still work', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    let again!: typeof personsRepository;
    let closeAgain!: typeof closeLocalStore;
    jest.isolateModules(() => {
      again = jest.requireActual('@/services/persons/personsRepository');
      closeAgain = jest.requireActual('@/services/db/localStore').closeLocalStore;
    });
    try {
      expect(await again.getPerson('a')).toMatchObject({ name: 'Amal' });
    } finally {
      // The second module opened the file itself. Left open, Windows refuses to delete it (EPERM),
      // and every test after this one fails.
      await closeAgain();
    }
  });

  test('a restore that fails after closing it: the next read finishes the restore', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock);
    const swap = jest
      .spyOn(dbFiles, 'finishPendingSwap')
      .mockRejectedValueOnce(new Error('rename failed'));
    await expect(restoreLatest()).rejects.toMatchObject({ code: 'generic' });
    swap.mockRestore();
    expect((await personsRepository.listActivePersons()).map((p) => p.name)).toEqual(['Basma']);
    expect(leftovers()).toEqual([]);
  });

  test('a read during delete account waits for it, and finds nothing', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    const erasing = eraseDevice();
    const read = personsRepository.listActivePersons();
    await erasing;
    expect(await read).toEqual([]);
  });

  test('a read that fails says why to Sentry, and not when the person is just not there', async () => {
    await closeLocalStore();
    const report = jest.spyOn(sentry, 'reportError').mockReturnValue();
    await expect(personsRepository.getPerson('nobody')).rejects.toMatchObject({
      category: 'not_found',
    });
    expect(report).not.toHaveBeenCalled();
    const cause = new Error('disk I/O error');
    jest.spyOn(requireCurrentStore(), 'get').mockRejectedValueOnce(cause);
    await expect(personsRepository.getPerson('a')).rejects.toMatchObject({
      category: 'server_error',
    });
    expect(report).toHaveBeenCalledWith('store', cause);
    report.mockRestore();
  });
});

// Phone test (Dec 20): right after a restore the name row showed the empty placeholder, and only
// the next start filled it from the linked Google account.
test('restore: a backup with no name takes the linked Google name at once', async () => {
  await writeBackupState({ linkedEmail: 'me@example.com', linkedName: 'Zaki' });
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock);
  await restoreLatest();
  expect((await requireCurrentStore().profile()).displayName).toBe('Zaki');
});

test('restore: a backup with its own name keeps it', async () => {
  await writeBackupState({ linkedEmail: 'me@example.com', linkedName: 'Zaki' });
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await requireCurrentStore().setProfile({ displayName: 'Typed', currency: 'EGP' });
  // This device's own backup carries the name the user typed.
  await backupNow();
  await requireCurrentStore().setProfile({ displayName: null, currency: 'EGP' });
  await restoreLatest();
  expect((await requireCurrentStore().profile()).displayName).toBe('Typed');
});

test('restore: a version-2 backup migrates to the current schema and replaces the store', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const bytes = await oldVersionBytes(2, async (db) => {
    await oldPerson(db, 'b', 'Basma', 1);
    await oldPerson(db, 'c', 'أحمد', 2);
  });
  const theirs = putOnDrive(bytes, 'dev-other', clock - 1000);
  await restoreLatest();
  expect(await names()).toEqual(['Basma', 'أحمد']);
  // The staged copy ran every migration: the store is current, and migration 4's backfilled
  // search text is there (the Arabic name folds to its search form).
  const store = requireCurrentStore();
  expect(
    (await store.db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version,
  ).toBe(SCHEMA_VERSION);
  expect(await store.db.getAllAsync('SELECT name_norm FROM persons WHERE id = ?', ['c'])).toEqual([
    { name_norm: 'احمد' },
  ]);
  expect(await readBackupState()).toMatchObject({
    lastSyncedFileId: theirs,
    lastMergeSkipped: null,
  });
  // The backup on Drive is never modified: the staged copy is what was migrated.
  expect(files[0].bytes).toEqual(bytes);
  expect(leftovers()).toEqual([]);
});

test('restore: a version-1 backup migrates (migration 2 cleans the hidden rows) and restores', async () => {
  const bytes = await oldVersionBytes(1, async (db) => {
    await oldPerson(db, 'a', 'Amal', 1);
    // Hidden by the old "delete": kept only as a name, since their transaction stays.
    await oldPerson(db, 'h', 'Hidden', 1, '2026-01-01', '555', 'friend', 'note');
    await oldTransaction(db, 't1', 'h', 2);
  });
  putOnDrive(bytes, 'dev-other', clock - 1000);
  await restoreLatest();
  expect(await names()).toEqual(['Amal', 'Hidden']);
  expect(
    await requireCurrentStore().db.getAllAsync(
      'SELECT phone, relationship, notes, archived_at FROM persons WHERE id = ?',
      ['h'],
    ),
  ).toEqual([{ phone: null, relationship: null, notes: null, archived_at: '2026-01-01' }]);
  expect(await ids('transactions')).toEqual(['t1']);
  expect(leftovers()).toEqual([]);
});

test('restore: a 1.1.0 backup comes in whole, its occasions without a type', async () => {
  const bytes = await schema4Backup();
  putOnDrive(bytes, 'dev-other', clock - 1000);
  await restoreLatest();
  const { columns, occasions, links } = await occasionsAndLinks();
  expect(columns).not.toContain('type');
  expect(occasions).toEqual([
    { id: 'o1', title: 'فرح أحمد' },
    { id: 'o2', title: 'سبوع' },
  ]);
  expect(links).toEqual([{ id: 't1', occasion_id: 'o1' }]);
  expect(await readBackupState()).toMatchObject({ lastMergeSkipped: null });
  // The backup on Drive is never modified: the staged copy is what was migrated.
  expect(files[0].bytes).toEqual(bytes);
  expect(leftovers()).toEqual([]);
});

test('merge: a 1.1.0 backup adds its occasions to this device’s, none skipped', async () => {
  await requireCurrentStore().writeChange('occasion', 'create', 'mine', {
    title: 'خطوبة كريم',
    occasion_date: null,
    notes: null,
  });
  putOnDrive(await schema4Backup(), 'dev-other', clock - 1000);
  await linkDrive();
  await mergeWithLatest();
  const { occasions, links } = await occasionsAndLinks();
  expect(occasions).toEqual([
    { id: 'mine', title: 'خطوبة كريم' },
    { id: 'o1', title: 'فرح أحمد' },
    { id: 'o2', title: 'سبوع' },
  ]);
  expect(links).toEqual([{ id: 't1', occasion_id: 'o1' }]);
  expect(await readBackupState()).toMatchObject({ lastMergeSkipped: { total: 0 } });
  expect(leftovers()).toEqual([]);
});

test('restore picks the newest backup of several', async () => {
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 3000);
  const newest = putOnDrive(await otherDeviceBytes([['c', 'Camal', 1]]), 'dev-other', clock - 1000);
  putOnDrive(await otherDeviceBytes([['d', 'Dalia', 1]]), 'dev-other', clock - 2000);
  await restoreLatest();
  expect(await names()).toEqual(['Camal']);
  expect((await readBackupState()).lastSyncedFileId).toBe(newest);
});

// --- Re-consent after the scope change (drive.appdata → drive.file) ------------------------------

test('back up now: a missing scope asks Google once, then the backup runs again', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await writeBackupState({ linkedEmail: 'me@example.com' });
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('reconsent'));
  await expect(backupNow()).resolves.toMatchObject({ kind: 'backed_up' });
  expect(auth.reconsent).toHaveBeenCalledTimes(1);
  expect(files).toHaveLength(1);
});

test('restore: a missing scope asks Google once, then restores', async () => {
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('reconsent'));
  await restoreLatest();
  expect(auth.reconsent).toHaveBeenCalledTimes(1);
  expect(await names()).toEqual(['Basma']);
});

test('closing Google’s consent screen leaves the "new permission" line, never silence', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await writeBackupState({ linkedEmail: 'me@example.com' });
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('reconsent'));
  auth.reconsent.mockRejectedValueOnce(new BackupError('cancelled'));
  await expect(backupNow()).rejects.toMatchObject({ code: 'reconsent' });
  expect((await readBackupState()).lastError).toBe('reconsent');
  expect(files).toHaveLength(0);
});

test('an automatic backup never opens Google’s screen; it records the line instead', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await writeBackupState({ linkedEmail: 'me@example.com' });
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('reconsent'));
  await expect(autoBackupIfDue()).resolves.toBeNull();
  expect(auth.reconsent).not.toHaveBeenCalled();
  expect((await readBackupState()).lastError).toBe('reconsent');
});

test('an empty Drive has nothing to restore', async () => {
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'not_found' });
});

test('a restore stopped after its commit point is finished by the next open', async () => {
  // Stage Drive's backup as the pending replacement, as a restore does before it swaps.
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const bytes = await otherDeviceBytes([['b', 'Basma', 1]]);
  await closeLocalStore();
  writeFileSync(join(mockDir, 'nuqta.db.next'), bytes);
  await openLocalStore();
  expect(await names()).toEqual(['Basma']);
  expect(existsSync(join(mockDir, 'nuqta.db.next'))).toBe(false);
});

// --- Merge ------------------------------------------------------------------------------------

test('merge keeps records from both copies; the newer edit wins and a tie keeps this device’s', async () => {
  const db = requireCurrentStore().db;
  await putPerson(db, 'a', 'Amal', 1); // only here
  await putPerson(db, 'x', 'Xena (here, newer)', 5);
  await putPerson(db, 'y', 'Yara (theirs, newer)', 2);
  await putPerson(db, 't', 'Tie (here)', 3);
  putOnDrive(
    await otherDeviceBytes([
      ['b', 'Basma', 1], // only there
      ['x', 'Xena (theirs, older)', 4],
      ['y', 'Yara (theirs, newer)', 9],
      ['t', 'Tie (theirs)', 3],
    ]),
    'dev-other',
    clock - 1000,
  );
  await linkDrive(); // records the conflict
  const merged = await mergeWithLatest();
  expect(await names()).toEqual([
    'Amal',
    'Basma',
    'Tie (here)',
    'Xena (here, newer)',
    'Yara (theirs, newer)',
  ]);
  expect(merged.deviceId).toBe(await getDeviceId());
  expect(merged.persons).toBe(5);
  expect(await readBackupState()).toMatchObject({ lastSyncedFileId: merged.id, conflict: null });
  expect(leftovers()).toEqual([]);
});

async function putTransaction(db: Db, id: string, personId: string, minute: number) {
  await db.runAsync(
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date,
       note, archived_at, created_at, updated_at)
     VALUES (?, ?, NULL, 'PAID', 100, '2026-12-01', NULL, NULL, ?, ?)`,
    [id, personId, iso(0), iso(minute)],
  );
}

const ids = async (table: string) =>
  (
    await requireCurrentStore().db.getAllAsync<{ id: string }>(
      `SELECT id FROM ${table} ORDER BY id`,
    )
  ).map((r) => r.id);

test('merge: a record deleted here stays deleted, even when the other copy edited it later', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await putPerson(store.db, 'k', 'Keep', 1);
  await store.remove('person', 'a');
  putOnDrive(
    await otherDeviceBytes([
      ['a', 'Amal (edited there later)', 50],
      ['k', 'Keep', 1],
    ]),
    'dev-other',
    clock - 1000,
  );
  await linkDrive();
  await mergeWithLatest();
  expect(await names()).toEqual(['Keep']);
  expect(await ids('deleted_records')).toEqual(['a']);
});

test('merge: a record deleted in the other copy is deleted here, with its marker', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await putPerson(store.db, 'k', 'Keep', 1);
  await putTransaction(store.db, 't1', 'a', 2);
  putOnDrive(
    await otherDeviceBytes(
      [
        ['a', 'Amal', 1],
        ['k', 'Keep', 1],
      ],
      undefined,
      async (other) => {
        await putTransaction(other.db, 't1', 'a', 2);
        await other.remove('person', 'a'); // with their transactions
      },
    ),
    'dev-other',
    clock - 1000,
  );
  await linkDrive();
  await mergeWithLatest();
  expect(await names()).toEqual(['Keep']);
  expect(await ids('transactions')).toEqual([]);
  expect(await ids('deleted_records')).toEqual(['a', 't1']);
});

test('merge: a transaction added here for a person the other copy deleted with their transactions goes too', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await putTransaction(store.db, 't-new', 'a', 9); // added here, after their copy was made
  putOnDrive(
    await otherDeviceBytes([['a', 'Amal', 1]], undefined, (other) => other.remove('person', 'a')),
    'dev-other',
    clock - 1000,
  );
  await linkDrive();
  await mergeWithLatest();
  expect(await ids('persons')).toEqual([]);
  expect(await ids('transactions')).toEqual([]);
  expect(await ids('deleted_records')).toEqual(['a', 't-new']);
});

test('merge: a row that breaks the app’s limits is skipped, the good rows still merge', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  // The other copy holds a good person and an occasion on an impossible day (raw SQL: the forms
  // would never write one, and the schema has no date check — only the merge's validation
  // catches it). The bad row is skipped, not a reason to refuse the merge.
  putOnDrive(
    await otherDeviceBytes([['b', 'Basma', 2]], undefined, async (other) => {
      await other.db.runAsync(
        `INSERT INTO occasions (id, title, occasion_date, notes, archived_at, created_at, updated_at)
           VALUES ('o1', 'Wedding', '2026-02-30', NULL, NULL, ?, ?)`,
        [iso(0), iso(1)],
      );
    }),
    'dev-other',
    clock - 1000,
  );
  await linkDrive();
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  await mergeWithLatest();
  expect(await names()).toEqual(['Amal', 'Basma']);
  expect(await ids('occasions')).toEqual([]); // the bad occasion never merged
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 1, invalid: 1, orphaned: 0 },
  });
  // Counts by table and reason only — never record contents, never row ids.
  expect(capture).toHaveBeenCalledTimes(1);
  expect((capture.mock.calls[0][0] as Error).message).toBe(
    'merge skipped 1 rows (occasions:invalid_data 1)',
  );
  expect(leftovers()).toEqual([]);
});

test('merge: a backup with only bad rows merges nothing and reports all of them', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await linkDrive(); // uploads Amal first, so "nothing to upload" below is about the merge
  // The other copy holds nothing but occasions on impossible days (raw SQL: the forms would
  // never write one, and the schema has no date check — only the merge's validation catches it).
  putOnDrive(
    await otherDeviceBytes([], undefined, async (other) => {
      await other.db.runAsync(
        `INSERT INTO occasions (id, title, occasion_date, notes, archived_at, created_at, updated_at)
         VALUES ('o1', 'Wedding', '2026-02-30', NULL, NULL, ?, ?)`,
        [iso(0), iso(1)],
      );
      await other.db.runAsync(
        `INSERT INTO occasions (id, title, occasion_date, notes, archived_at, created_at, updated_at)
         VALUES ('o2', 'Birthday', '2026-13-01', NULL, NULL, ?, ?)`,
        [iso(0), iso(1)],
      );
    }),
    'dev-other',
    clock + 1000,
  );
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  expect(await mergeWithLatest()).toBeNull(); // nothing merged, nothing to upload
  expect(await names()).toEqual(['Amal']);
  expect(await ids('occasions')).toEqual([]);
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 2, invalid: 2, orphaned: 0 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
  expect((capture.mock.calls[0][0] as Error).message).toBe(
    'merge skipped 2 rows (occasions:invalid_data 2)',
  );
  expect(leftovers()).toEqual([]);
});

test('merge: a transaction pointing at a missing person is skipped, the rest still merges', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  // The other copy holds a good person and a transaction for a person in neither copy (an old
  // backup or corrupt data: deleting a person deletes their transactions). The orphan is
  // skipped, not a reason to refuse the merge. Foreign keys are off for the raw insert: the
  // forms would never write one, and the staged copy's own checks do not run at stage time.
  putOnDrive(
    await otherDeviceBytes([['b', 'Basma', 2]], undefined, async (other) => {
      await other.db.execAsync('PRAGMA foreign_keys = OFF');
      await other.db.runAsync(
        `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date,
             note, archived_at, created_at, updated_at)
           VALUES ('t-orphan', 'missing-person', NULL, 'PAID', 100, '2026-12-01', NULL, NULL, ?, ?)`,
        [iso(0), iso(1)],
      );
      await other.db.execAsync('PRAGMA foreign_keys = ON');
    }),
    'dev-other',
    clock - 1000,
  );
  await linkDrive();
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  await mergeWithLatest();
  expect(await names()).toEqual(['Amal', 'Basma']);
  expect(await ids('transactions')).toEqual([]);
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 1, invalid: 0, orphaned: 1 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
  expect((capture.mock.calls[0][0] as Error).message).toBe(
    'merge skipped 1 rows (transactions:orphaned_references 1)',
  );
  expect(leftovers()).toEqual([]);
});

test('merge: a version-2 backup with an orphan and an invalid row migrates, merges the good rows and reports the skipped ones', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  // A version-2 copy: a good person, a person whose name is longer than the forms allow, and
  // a transaction for a person in neither copy. Migration 3 would have refused the whole
  // backup for them; the staging drops them instead and the merge reports them.
  const bytes = await oldVersionBytes(2, async (db) => {
    await oldPerson(db, 'b', 'Basma', 2);
    await oldPerson(db, 'x', 'x'.repeat(101), 2);
    await db.execAsync('PRAGMA foreign_keys = OFF');
    await oldTransaction(db, 't-orphan', 'missing-person', 2);
    await db.execAsync('PRAGMA foreign_keys = ON');
  });
  putOnDrive(bytes, 'dev-other', clock - 1000);
  await linkDrive();
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  await mergeWithLatest();
  expect(await names()).toEqual(['Amal', 'Basma']);
  expect(await ids('transactions')).toEqual([]);
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 2, invalid: 1, orphaned: 1 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
  expect((capture.mock.calls[0][0] as Error).message).toBe(
    'merge skipped 2 rows (persons:invalid_data 1, transactions:orphaned_references 1)',
  );
  // The backup on Drive is never modified: the staged copy is what was migrated.
  expect(files[0].bytes).toEqual(bytes);
  expect(leftovers()).toEqual([]);
});

test('merge: a version-2 backup with only bad rows merges nothing and reports all of them', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await linkDrive(); // uploads Amal first, so "nothing to upload" below is about the merge
  const bytes = await oldVersionBytes(2, async (db) => {
    await oldPerson(db, 'x', 'x'.repeat(101), 2);
    await db.execAsync('PRAGMA foreign_keys = OFF');
    await oldTransaction(db, 't-orphan', 'missing-person', 2);
    await db.execAsync('PRAGMA foreign_keys = ON');
  });
  putOnDrive(bytes, 'dev-other', clock + 1000);
  const capture = Sentry.captureException as jest.Mock;
  capture.mockClear();
  expect(await mergeWithLatest()).toBeNull(); // nothing merged, nothing to upload
  expect(await names()).toEqual(['Amal']);
  expect(await readBackupState()).toMatchObject({
    lastMergeSkipped: { total: 2, invalid: 1, orphaned: 1 },
  });
  expect(capture).toHaveBeenCalledTimes(1);
  expect((capture.mock.calls[0][0] as Error).message).toBe(
    'merge skipped 2 rows (persons:invalid_data 1, transactions:orphaned_references 1)',
  );
  expect(leftovers()).toEqual([]);
});

test('merge: a backup that holds nothing new uploads nothing and marks this device in sync', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive(); // uploads 'a'; the stamp is this device's
  expect(files).toHaveLength(1);
  // Another device's newer copy holds exactly the same data (same rows, same stamps).
  const theirs = putOnDrive(await otherDeviceBytes([['a', 'Amal', 1]]), 'dev-other', clock + 1000);
  // A backup now sees the other copy on top and records the conflict instead of uploading.
  expect(await backupNow()).toEqual({ kind: 'conflict' });
  expect((await readBackupState()).conflict).toMatchObject({
    fileId: theirs,
    createdAt: clock + 1000,
  });

  expect(await mergeWithLatest()).toBeNull();
  expect(files).toHaveLength(2); // no redundant copy: ours + theirs, the merge uploaded nothing
  expect(await readBackupState()).toMatchObject({
    lastSyncedFileId: theirs,
    conflict: null,
    lastError: null,
  });
  expect(await hasUnsavedChanges()).toBe(false);
});

// --- Deleting everything ----------------------------------------------------------------------

test('a notebook where everything was deleted still backs up, so Drive’s newest copy drops it', async () => {
  const store = requireCurrentStore();
  await putPerson(store.db, 'a', 'Amal', 1);
  await linkDrive();
  expect(files).toHaveLength(1);

  await store.remove('person', 'a');
  expect(await hasUnsavedChanges()).toBe(true);
  clock += AUTO_BACKUP_GAP_MS + 1;
  expect(await autoBackupIfDue()).toMatchObject({ kind: 'backed_up' });
  expect(files).toHaveLength(2);
  const newest = files[1];
  expect(newest).toMatchObject({ persons: 0, occasions: 0, transactions: 0, deleted: 1 });
  // The all-deleted copy is the one a restore uses, not the older copy that still has Amal.
  const listed = await drive.list();
  expect(listed[0].id).toBe(newest.id);
  await restoreLatest();
  expect(await names()).toEqual([]);
});

// --- Automatic backup -------------------------------------------------------------------------

test('automatic backup: only when linked, changed, and at least 15 minutes after the last', async () => {
  const db = requireCurrentStore().db;
  await putPerson(db, 'a', 'Amal', 1);
  expect(await autoBackupIfDue()).toBeNull(); // not linked
  await linkDrive();
  expect(files).toHaveLength(1);

  clock += AUTO_BACKUP_GAP_MS + 1;
  expect(await autoBackupIfDue()).toBeNull(); // nothing changed

  await putPerson(db, 'b', 'Basma', 2);
  clock = (await readBackupState()).lastSuccessAt! + AUTO_BACKUP_GAP_MS - 1;
  expect(await autoBackupIfDue()).toBeNull(); // too soon

  clock += 2;
  expect(await autoBackupIfDue()).toMatchObject({ kind: 'backed_up' });
  expect(files).toHaveLength(2);
});

test('automatic backup never runs while a conflict waits for the user', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await linkDrive();
  await putPerson(requireCurrentStore().db, 'c', 'Camelia', 2);
  clock += AUTO_BACKUP_GAP_MS + 1;
  expect(await autoBackupIfDue()).toBeNull();
  expect(files).toHaveLength(1);
});

// --- Linked account (name and photo) ---------------------------------------------------------

describe('linkedAccount', () => {
  test('not linked: null, Google never asked', async () => {
    expect(await linkedAccount()).toBeNull();
    expect(auth.profile).not.toHaveBeenCalled();
  });

  test('a link that kept the name and photo answers from the device', async () => {
    await writeBackupState({
      linkedEmail: 'me@example.com',
      linkedName: 'Zaki',
      linkedPhoto: null,
    });
    expect(await linkedAccount()).toEqual({ email: 'me@example.com', name: 'Zaki', photo: null });
    expect(auth.profile).not.toHaveBeenCalled();
  });

  test('an older link without them reads them once from Google and keeps them', async () => {
    await writeBackupState({ linkedEmail: 'me@example.com' });
    const account = { email: 'me@example.com', name: 'Zaki', photo: 'https://lh3.example/p.jpg' };
    expect(await linkedAccount()).toEqual(account);
    expect(await readBackupState()).toMatchObject({
      linkedName: 'Zaki',
      linkedPhoto: 'https://lh3.example/p.jpg',
    });
    expect(await linkedAccount()).toEqual(account);
    expect(auth.profile).toHaveBeenCalledTimes(1);
  });

  test('when Google cannot be read (offline, old grant) the email stands alone', async () => {
    await writeBackupState({ linkedEmail: 'me@example.com' });
    auth.profile.mockRejectedValueOnce(new BackupError('permission'));
    expect(await linkedAccount()).toEqual({ email: 'me@example.com', name: null, photo: null });
  });

  test('another account’s profile is never shown', async () => {
    await writeBackupState({ linkedEmail: 'me@example.com' });
    auth.profile.mockResolvedValueOnce({ email: 'other@example.com', name: 'X', photo: null });
    expect(await linkedAccount()).toEqual({ email: 'me@example.com', name: null, photo: null });
  });
});

test('an empty phone linking to an empty Drive finds nothing and uploads nothing', async () => {
  expect(await linkDrive()).toEqual({ kind: 'nothing_to_save', found: null });
  expect(files).toHaveLength(0);
});

// --- The Google name is kept on the phone (review finding 5) ------------------------------------

const linkAs = async (email: string, name: string | null) => {
  (auth.link as jest.Mock).mockResolvedValueOnce({ email, name, photo: null, driveGranted: true });
  await linkDrive();
};

test('linking fills an empty name from Google, and it stays after sign-out', async () => {
  const store = requireCurrentStore();
  await linkAs('me@example.com', ' Zaki Youssef ');
  expect((await store.profile()).displayName).toBe('Zaki Youssef');
  await unlinkDrive();
  expect((await store.profile()).displayName).toBe('Zaki Youssef');
});

// Phone test (Dec 26): "طارق", typed before linking, came back as the Google account's name.
test('linking keeps a name the user typed, before the first link or between two', async () => {
  const store = requireCurrentStore();
  await store.setProfile({ displayName: 'Typed', currency: 'EGP' });
  await linkAs('me@example.com', 'Zaki');
  expect((await store.profile()).displayName).toBe('Typed');
  await unlinkDrive();
  await linkAs('me@example.com', 'Zaki');
  expect((await store.profile()).displayName).toBe('Typed');
});

test('another account brings its own name in place of the earlier account’s', async () => {
  const store = requireCurrentStore();
  await linkAs('me@example.com', 'Zaki ');
  await unlinkDrive();
  await linkAs('other@example.com', 'Basma');
  expect((await store.profile()).displayName).toBe('Basma');
  // Signing in again over an account that is still linked, too.
  await linkAs('third@example.com', 'Amal');
  expect((await store.profile()).displayName).toBe('Amal');
});

test('an older link fills an empty name from Google, but never replaces an edited one', async () => {
  const store = requireCurrentStore();
  await writeBackupState({ linkedEmail: 'me@example.com' });
  await linkedAccount();
  expect((await store.profile()).displayName).toBe('Zaki');
  await store.setProfile({ displayName: 'Edited', currency: 'EGP' });
  await linkedAccount();
  expect((await store.profile()).displayName).toBe('Edited');
});

// --- Drive permission at sign-in, honest backup state, the warning (2026-12-17) ------------------

const DAY = 24 * 60 * 60 * 1000;

describe('Drive permission left unticked at sign-in', () => {
  beforeEach(() => {
    driveAllowed = false;
  });

  test('sign-in still completes; nothing is uploaded and Google is not asked again', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    expect(await linkDrive()).toEqual({ kind: 'nothing_to_save' });
    const state = await readBackupState();
    expect(state).toMatchObject({
      linkedEmail: 'me@example.com',
      lastError: 'permission',
      lastAttemptAt: null, // no backup ran yet
      failingSince: null,
    });
    expect(backupHealth(state)).toEqual({ kind: 'needs_permission' });
    expect(auth.reconsent).not.toHaveBeenCalled();
    expect(files).toHaveLength(0);
  });

  test('the start screen sign-in completes too, with nothing to restore', async () => {
    expect(await linkForRestore()).toBeNull();
    expect(await readBackupState()).toMatchObject({
      linkedEmail: 'me@example.com',
      lastError: 'permission',
    });
  });

  test('an automatic backup records a failed attempt with its reason, never a silent skip', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    clock += 60_000;
    expect(await autoBackupIfDue()).toBeNull();
    expect(auth.reconsent).not.toHaveBeenCalled();
    expect(await readBackupState()).toMatchObject({
      lastError: 'permission',
      lastAttemptAt: clock,
      lastSuccessAt: null,
      failingSince: clock,
    });
  });

  test('turning it on runs Google’s consent once, then the backup succeeds', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    clock += 60_000;
    await autoBackupIfDue(); // a failed attempt first
    clock += 60_000;
    expect(await enableDrive()).toMatchObject({ kind: 'backed_up' });
    expect(auth.reconsent).toHaveBeenCalledTimes(1);
    expect(files).toHaveLength(1);
    const state = await readBackupState();
    expect(state).toMatchObject({
      lastError: null,
      lastSuccessAt: clock,
      lastAttemptAt: clock,
      failingSince: null,
    });
    expect(backupHealth(state)).toEqual({ kind: 'healthy', at: clock });
  });

  test('closing the consent screen changes nothing and asks nothing more', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    auth.reconsent.mockRejectedValueOnce(new BackupError('cancelled'));
    await expect(enableDrive()).rejects.toMatchObject({ code: 'cancelled' });
    expect(auth.reconsent).toHaveBeenCalledTimes(1);
    expect(files).toHaveLength(0);
    expect(backupHealth(await readBackupState())).toEqual({ kind: 'needs_permission' });
  });
});

test('a failed attempt never freshens the success date', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const succeededAt = clock;
  await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
  clock += AUTO_BACKUP_GAP_MS + 1;
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('offline'));
  expect(await autoBackupIfDue()).toBeNull();
  const state = await readBackupState();
  expect(state).toMatchObject({
    lastSuccessAt: succeededAt,
    lastAttemptAt: clock,
    lastError: 'offline',
  });
  expect(backupHealth(state)).toEqual({ kind: 'failing', at: clock, reason: 'offline' });
});

test('the warning shows once, returns on the 7-day boundary, and clears after a success', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  expect(dueWarning(await readBackupState(), clock)).toBeNull(); // healthy

  // Backups start failing.
  await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
  clock += AUTO_BACKUP_GAP_MS + 1;
  driveAllowed = false;
  await autoBackupIfDue();
  const failedAt = clock;
  expect(dueWarning(await readBackupState(), clock)).toBe('permission');
  await markWarningShown();
  // Not on the next launch, nor any day before the 7th.
  expect(dueWarning(await readBackupState(), clock + 1000)).toBeNull();
  clock = failedAt + 7 * DAY - 1;
  await autoBackupIfDue(); // still failing
  expect(dueWarning(await readBackupState(), clock)).toBeNull();
  clock = failedAt + 7 * DAY;
  expect(dueWarning(await readBackupState(), clock)).toBe('permission');
  await markWarningShown();
  expect(dueWarning(await readBackupState(), failedAt + 30 * DAY - 1)).toBeNull();
  expect(dueWarning(await readBackupState(), failedAt + 30 * DAY)).toBe('permission');

  // A backup succeeds: the warning is gone, and its clock with it.
  clock = failedAt + 8 * DAY;
  await expect(enableDrive()).resolves.toMatchObject({ kind: 'backed_up' });
  const state = await readBackupState();
  expect(state).toMatchObject({ lastError: null, failingSince: null, warningsShown: 0 });
  expect(dueWarning(state, failedAt + 30 * DAY)).toBeNull();
});

test('a phone opened long after the failure shows one warning, not one per missed step', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
  clock += AUTO_BACKUP_GAP_MS + 1;
  jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('generic'));
  await autoBackupIfDue();
  const failedAt = clock;
  await markWarningShown(); // day 0
  clock = failedAt + 40 * DAY;
  expect(dueWarning(await readBackupState(), clock)).toBe('error');
  await markWarningShown();
  expect(dueWarning(await readBackupState(), clock + DAY)).toBeNull();
});

// --- Retry on return (2026-12-19) ---------------------------------------------------------------

/** Linked with one good backup, then an automatic backup on leaving the app fails with `error`. */
async function failedOnLeaving(error: BackupError) {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
  clock += AUTO_BACKUP_GAP_MS + 1;
  jest.spyOn(drive, 'list').mockRejectedValueOnce(error);
  await autoBackupIfDue();
  clock += 1000; // the user is back
}

describe('a failed backup is tried again when the app is back on screen', () => {
  afterEach(() => {
    if (jest.isMockFunction(drive.list)) (drive.list as jest.Mock).mockRestore();
  });

  test('"no internet" from leaving the app: the retry backs up and the warning never comes', async () => {
    await failedOnLeaving(new BackupError('offline'));
    expect(dueWarning(await readBackupState(), clock)).toBe('offline');

    await expect(retryFailedBackup()).resolves.toMatchObject({ kind: 'backed_up' });
    const state = await readBackupState();
    expect(state).toMatchObject({ lastError: null, failingSince: null, lastSuccessAt: clock });
    expect(dueWarning(state, clock)).toBeNull();
    expect(files).toHaveLength(2);
  });

  test('still offline: the failure is recorded again and the warning stays due', async () => {
    await failedOnLeaving(new BackupError('offline'));
    const { failingSince } = await readBackupState();
    jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('offline'));
    await expect(retryFailedBackup()).resolves.toBeNull();
    const state = await readBackupState();
    expect(state).toMatchObject({ lastError: 'offline', lastAttemptAt: clock, failingSince });
    expect(dueWarning(state, clock)).toBe('offline');
  });

  test('a short drop: offline on leaving, still offline on return, then back: the next retry saves', async () => {
    await failedOnLeaving(new BackupError('offline'));
    jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('offline'));
    await retryFailedBackup(); // back in the app, connection not back yet
    expect((await readBackupState()).lastError).toBe('offline');
    clock += BACKOFF_DELAYS_MS[0]; // a minute later the connection is back
    await expect(retryFailedBackup()).resolves.toMatchObject({ kind: 'backed_up' });
    expect(await readBackupState()).toMatchObject({ lastError: null, failingSince: null });
    expect(await hasUnsavedChanges()).toBe(false);
  });

  test('nothing left to upload (Drive has it all): the failure is cleared, nothing uploaded', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    // "Back up now" with nothing new, and the connection drops.
    jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('offline'));
    await expect(backupNow()).rejects.toMatchObject({ code: 'offline' });
    expect(dueWarning(await readBackupState(), clock)).toBe('offline');
    expect(await hasUnsavedChanges()).toBe(false);

    const upload = jest.spyOn(drive, 'uploadFile');
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(upload).not.toHaveBeenCalled();
    const state = await readBackupState();
    expect(state).toMatchObject({ lastError: null, failingSince: null, warningsShown: 0 });
    expect(dueWarning(state, clock)).toBeNull();
    upload.mockRestore();
  });

  test('one retry per return, however many screens ask', async () => {
    await failedOnLeaving(new BackupError('offline'));
    const list = jest.spyOn(drive, 'list').mockRejectedValue(new BackupError('offline'));
    list.mockClear();
    await Promise.all([retryFailedBackup(), retryFailedBackup()]);
    clock += BACKOFF_DELAYS_MS[0] - 1;
    await retryFailedBackup();
    expect(list).toHaveBeenCalledTimes(1);
    clock += 1;
    await retryFailedBackup();
    expect(list).toHaveBeenCalledTimes(2);
  });

  test('backoff: the waits grow (a minute, then five), then the retry stops until a success', async () => {
    await failedOnLeaving(new BackupError('offline'));
    const list = jest.spyOn(drive, 'list').mockRejectedValue(new BackupError('offline'));
    list.mockClear();

    await retryFailedBackup(); // fails: next try in a minute
    expect(list).toHaveBeenCalledTimes(1);
    clock += BACKOFF_DELAYS_MS[0] - 1;
    await retryFailedBackup();
    expect(list).toHaveBeenCalledTimes(1);

    clock += 1;
    await retryFailedBackup(); // fails: next try in five minutes
    expect(list).toHaveBeenCalledTimes(2);
    expect(nextRetryDelayMs('offline', clock, true)).toBe(BACKOFF_DELAYS_MS[1]);
    clock += BACKOFF_DELAYS_MS[1] - 1;
    await retryFailedBackup();
    expect(list).toHaveBeenCalledTimes(2);

    clock += 1;
    await retryFailedBackup(); // fails a third time: the backoff is spent
    expect(list).toHaveBeenCalledTimes(3);
    expect(nextRetryDelayMs('offline', clock, true)).toBeNull();
    clock += 60 * 60 * 1000;
    await retryFailedBackup();
    expect(list).toHaveBeenCalledTimes(3);

    // A backup that succeeds starts the cycle over: the next failure retries at once.
    list.mockRestore();
    await expect(backupNow()).resolves.toMatchObject({ kind: 'backed_up' });
    expect(nextRetryDelayMs('offline', clock, true)).toBe(0);
    list.mockRestore();
  });

  test('coming back to the app starts the waits over: at once, then a minute, then five', async () => {
    await failedOnLeaving(new BackupError('busy'));
    const list = jest.spyOn(drive, 'list').mockRejectedValue(new BackupError('busy'));
    await retryFailedBackup();
    clock += BACKOFF_DELAYS_MS[0];
    await retryFailedBackup();
    clock += BACKOFF_DELAYS_MS[1];
    await retryFailedBackup(); // the third failure: the waits are spent
    expect(nextRetryDelayMs('busy', clock, true)).toBeNull();

    list.mockClear();
    await retryOnReturn();
    expect(list).toHaveBeenCalledTimes(1);
    expect(nextRetryDelayMs('busy', clock, true)).toBe(BACKOFF_DELAYS_MS[0]);
    clock += BACKOFF_DELAYS_MS[0];
    await retryFailedBackup();
    expect(nextRetryDelayMs('busy', clock, true)).toBe(BACKOFF_DELAYS_MS[1]);
    clock += BACKOFF_DELAYS_MS[1];
    list.mockRestore();
    await expect(retryFailedBackup()).resolves.toMatchObject({ kind: 'backed_up' });
  });

  test('coming back retries only what clears by itself', async () => {
    await failedOnLeaving(new BackupError('drive_full'));
    const list = jest.spyOn(drive, 'list');
    for (const lastError of ['drive_full', 'permission', 'generic'] as const) {
      await writeBackupState({ lastError });
      list.mockClear();
      await expect(retryOnReturn()).resolves.toBeNull();
      expect(list).not.toHaveBeenCalled();
    }
  });

  test('offline: the retry makes no attempt, records nothing, and waits for no backoff', async () => {
    await failedOnLeaving(new BackupError('offline'));
    const { lastAttemptAt, failingSince } = await readBackupState();
    const list = jest.spyOn(drive, 'list');
    list.mockClear();

    online = false;
    clock += 60_000;
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect(await readBackupState()).toMatchObject({
      lastError: 'offline',
      lastAttemptAt,
      failingSince,
    });
    // Still offline: the wait does not grow, and the retry stays due for when it is back.
    expect(nextRetryDelayMs('offline', clock, false)).toBe(OFFLINE_RETRY_POLL_MS);
    clock += OFFLINE_RETRY_POLL_MS;
    await retryFailedBackup();
    expect(list).not.toHaveBeenCalled();

    // The connection is back: the retry runs at once, with the waits starting over.
    online = true;
    await expect(retryFailedBackup()).resolves.toMatchObject({ kind: 'backed_up' });
    expect(list).toHaveBeenCalledTimes(2); // the conflict check, then the upload's pruning read
    expect((await readBackupState()).lastError).toBeNull();
    list.mockRestore();
  });

  test('an unexpected failure is not retried: it is a bug, and its banner already reports it', async () => {
    await failedOnLeaving(new BackupError('generic'));
    const list = jest.spyOn(drive, 'list');
    list.mockClear();
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect((await readBackupState()).lastError).toBe('generic');
    expect(nextRetryDelayMs('generic', clock, true)).toBeNull();
    list.mockRestore();
  });

  test('a failure only the user can fix is not retried: missing permission, a full Drive', async () => {
    await failedOnLeaving(new BackupError('drive_full'));
    const list = jest.spyOn(drive, 'list');
    list.mockClear();
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect((await readBackupState()).lastError).toBe('drive_full');

    await writeBackupState({ lastError: 'permission' });
    clock += BACKOFF_DELAYS_MS[0];
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  test('nothing to retry while backups work, or while a conflict waits for the user', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    const list = jest.spyOn(drive, 'list');
    list.mockClear();
    await expect(retryFailedBackup()).resolves.toBeNull();
    await writeBackupState({ lastError: 'offline', conflict: { fileId: 'f9', createdAt: clock } });
    clock += BACKOFF_DELAYS_MS[0];
    await expect(retryFailedBackup()).resolves.toBeNull();
    expect(list).not.toHaveBeenCalled();
  });
});

// --- Delete account (2026-12-17) ---------------------------------------------------------------

describe('delete account', () => {
  const kept = { [LANGUAGE_KEY]: 'ar', [APPEARANCE_KEY]: 'dark' };

  async function fillPhone() {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    for (const [key, value] of Object.entries(kept)) await AsyncStorage.setItem(key, value);
    await AsyncStorage.setItem('nuqta.started', '1');
    writeFileSync(join(mockDir, 'nuqta-11111111-2222-3333-4444-555555555555.db'), 'old');
    await getDeviceId();
  }

  test('keeps exactly the language and the appearance', () => {
    expect([...KEPT_KEYS].sort()).toEqual([APPEARANCE_KEY, LANGUAGE_KEY].sort());
  });

  test('deletes the Drive folder, signs out, and wipes the phone but its look', async () => {
    await fillPhone();
    const id = await getDeviceId();
    expect(files).toHaveLength(1);

    await deleteAccount(true);

    expect(drive.removeFolder).toHaveBeenCalledTimes(1);
    expect(auth.unlink).toHaveBeenCalledTimes(1);
    expect(files).toHaveLength(0);
    expect(readdirSync(mockDir)).toEqual([]);
    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(Object.keys(kept).sort());
    expect(await readBackupState()).toMatchObject({ linkedEmail: null });
    await openLocalStore();
    expect(await names()).toEqual([]);
    expect(await getDeviceId()).not.toBe(id);
  });

  test('when Drive fails, nothing on the phone is touched', async () => {
    await fillPhone();
    const erase = jest.fn(async () => undefined);
    driveAllowed = false;
    (auth.reconsent as jest.Mock).mockRejectedValueOnce(new BackupError('cancelled'));

    await expect(deleteAccount(true, deps, erase)).rejects.toBeInstanceOf(BackupError);

    expect(erase).not.toHaveBeenCalled();
    expect(auth.unlink).not.toHaveBeenCalled();
    expect(await names()).toEqual(['Amal']);
    expect((await readBackupState()).linkedEmail).toBe('me@example.com');
  });

  test('without a Google account, only the phone is wiped', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    const erase = jest.fn(async () => undefined);

    await deleteAccount(false, deps, erase);

    expect(drive.removeFolder).not.toHaveBeenCalled();
    expect(auth.unlink).not.toHaveBeenCalled();
    expect(erase).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['said the backups go, and the account can no longer be read', true],
    ['said a backup stays, and the account can be read again', false],
  ])('when the sheet %s: nothing is deleted anywhere', async (_, driveToo) => {
    await fillPhone();
    if (driveToo) {
      resetSecureStoreMock(); // the Keystore lost the account
      resetDeviceIdCache();
      expect(await readBackupState()).toMatchObject({ linkedEmail: null, linkLost: true });
    }
    const erase = jest.fn(async () => undefined);

    await expect(deleteAccount(driveToo, deps, erase)).rejects.toMatchObject({ code: 'generic' });

    expect(drive.removeFolder).not.toHaveBeenCalled();
    expect(auth.unlink).not.toHaveBeenCalled();
    expect(erase).not.toHaveBeenCalled();
    expect(files).toHaveLength(1);
    expect(await names()).toEqual(['Amal']);
  });

  test('the linked account cannot be read and the sheet said so: the phone is wiped, Drive is not asked', async () => {
    await fillPhone();
    resetSecureStoreMock();
    resetDeviceIdCache();
    await deleteAccount(false);
    expect(drive.removeFolder).not.toHaveBeenCalled();
    expect(files).toHaveLength(1);
    expect(readdirSync(mockDir)).toEqual([]);
  });
});

// --- Audit Dec 24 -------------------------------------------------------------------------------

describe("the phone's clock was wrong (audit #1)", () => {
  const HOUR = 60 * 60 * 1000;
  let real: number;
  beforeEach(() => {
    real = clock;
    driveClock = () => (real += 1000);
  });

  /** One change and one tap on "Back up now", with the phone's clock at `at`. */
  async function change(id: string, minute: number, at: number) {
    await putPerson(requireCurrentStore().db, id, `Person ${id}`, minute);
    clock = at;
    return backupNow();
  }

  test.each([
    ['Drive gives its own time', true],
    ['Drive gives no time', false],
  ])('an hour ahead for three backups: the next one stays on Drive (%s)', async (_n, hasClock) => {
    if (!hasClock) driveClock = null;
    await linkDrive();
    for (let i = 1; i <= 3; i++) await change(`p${i}`, i, real + HOUR + i);
    const result = await change('new', 9, real + 5000);
    expect(result).toMatchObject({ kind: 'backed_up' });
    const uploaded = (result as { backup: DriveBackup }).backup.id;
    expect(files.map((f) => f.id)).toContain(uploaded);
    expect(files).toHaveLength(KEEP_BACKUPS);
  });

  test('a year ahead for one backup: automatic backups go on once it is right again', async () => {
    await linkDrive();
    await change('a', 1, real + 365 * DAY);
    clock = real + DAY;
    await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
    expect(await autoBackupIfDue()).toMatchObject({ kind: 'backed_up' });
    expect((await readBackupState()).lastSuccessAt).toBe(clock);
  });

  test('restored from a phone that was 60 days ahead: automatic backups run here', async () => {
    putOnDrive(await otherDeviceBytes([['a', 'Amal', 1]]), 'dev-other', real + 60 * DAY);
    await linkForRestore();
    await restoreLatest();
    await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
    expect(await autoBackupIfDue()).toMatchObject({ kind: 'backed_up' });
  });

  test('a failure recorded a year ahead still warns, and counts its days from now', async () => {
    await linkDrive();
    await change('a', 1, real);
    await writeBackupState({ lastError: 'generic', failingSince: clock + 365 * DAY });
    expect(dueWarning(await readBackupState(), clock)).toBe('error');
    await markWarningShown();
    expect(dueWarning(await readBackupState(), clock)).toBeNull();
    await putPerson(requireCurrentStore().db, 'b', 'Basma', 2);
    clock += AUTO_BACKUP_GAP_MS + 1;
    jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('generic'));
    await autoBackupIfDue();
    (drive.list as jest.Mock).mockRestore();
    expect((await readBackupState()).failingSince).toBe(clock);
    expect(dueWarning(await readBackupState(), clock + 7 * DAY)).toBe('error');
  });

  test('moved back during the backoff: the retry does not wait for the old time', async () => {
    await failedOnLeaving(new BackupError('offline'));
    jest.spyOn(drive, 'list').mockRejectedValueOnce(new BackupError('offline'));
    await retryFailedBackup();
    (drive.list as jest.Mock).mockRestore();
    clock -= 365 * DAY;
    expect(nextRetryDelayMs('offline', clock, true)).toBe(0);
    expect(await retryFailedBackup()).toMatchObject({ kind: 'backed_up' });
  });
});

describe('what counts as a change (audit #9)', () => {
  test('an edit below a stamp from the future is uploaded', async () => {
    const { db } = requireCurrentStore();
    await putPerson(db, 'future', 'Fatma', 60 * 24 * 365);
    await putPerson(db, 'a', 'Amal', 1);
    await linkDrive();
    await putPerson(db, 'a', 'Amal Samy', 2);
    expect(await hasUnsavedChanges()).toBe(true);
    expect(await backupNow()).toMatchObject({ kind: 'backed_up' });
    expect(await hasUnsavedChanges()).toBe(false);
  });

  test("a new name for the notebook's owner is uploaded", async () => {
    const store = requireCurrentStore();
    await putPerson(store.db, 'a', 'Amal', 1);
    await linkDrive();
    await store.setProfile({ ...(await store.profile()), displayName: 'Bahaa' });
    expect(await backupNow()).toMatchObject({ kind: 'backed_up' });
  });

  test('a name on an empty notebook is still nothing to save', async () => {
    const store = requireCurrentStore();
    await linkDrive();
    await store.setProfile({ ...(await store.profile()), displayName: 'Bahaa' });
    expect(await hasUnsavedChanges()).toBe(false);
    expect(await backupNow()).toEqual({ kind: 'nothing_to_save' });
  });
});

describe('Drive is busy (audit #10)', () => {
  afterEach(() => {
    if (jest.isMockFunction(drive.list)) (drive.list as jest.Mock).mockRestore();
  });

  test('it is tried again on return, and never reported as a bug', async () => {
    const capture = Sentry.captureException as jest.Mock;
    capture.mockClear();
    await failedOnLeaving(new BackupError('busy'));
    expect(capture).not.toHaveBeenCalled();
    expect(await retryFailedBackup()).toMatchObject({ kind: 'backed_up' });
    expect((await readBackupState()).lastError).toBeNull();
  });

  test('an old failure is cleared once Drive answers and nothing is left to upload', async () => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    await linkDrive();
    await writeBackupState({ lastError: 'generic', failingSince: clock, lastAttemptAt: clock });
    expect(await backupNow()).toEqual({ kind: 'nothing_to_save' });
    expect(await readBackupState()).toMatchObject({ lastError: null, failingSince: null });
  });

  test('on an empty notebook too, but a missing permission stays', async () => {
    await linkDrive();
    await writeBackupState({ lastError: 'generic', failingSince: clock });
    await backupNow();
    expect((await readBackupState()).lastError).toBeNull();
    await writeBackupState({ lastError: 'permission' });
    await backupNow();
    expect((await readBackupState()).lastError).toBe('permission');
  });
});

describe('an occasion with a damaged row keeps its transactions (audit #14)', () => {
  const damaged = (occasion: boolean) =>
    otherDeviceBytes([['b', 'Basma', 1]], undefined, async (other) => {
      await other.db.execAsync('PRAGMA foreign_keys = OFF');
      if (occasion) {
        await other.db.runAsync(
          `INSERT INTO occasions (id, title, occasion_date, notes, archived_at, created_at, updated_at)
             VALUES ('o1', 'Wedding', '2026-02-30', NULL, NULL, ?, ?)`,
          [iso(0), iso(1)],
        );
      }
      for (const id of ['t1', 't2', 't3']) {
        await other.db.runAsync(
          `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
               transaction_date, note, archived_at, created_at, updated_at)
             VALUES (?, 'b', 'o1', 'PAID', 100, '2026-12-01', NULL, NULL, ?, ?)`,
          [id, iso(0), iso(1)],
        );
      }
    });
  const transactions = () =>
    requireCurrentStore().db.getAllAsync('SELECT id, occasion_id FROM transactions ORDER BY id');
  const UNLINKED = ['t1', 't2', 't3'].map((id) => ({ id, occasion_id: null }));

  test.each([
    ['the occasion row is damaged', true, 1],
    ['the occasion row is missing', false, 0],
  ])('restore: %s', async (_name, occasion, skipped) => {
    putOnDrive(await damaged(occasion), 'dev-other', clock - 1000);
    await restoreLatest();
    expect(await transactions()).toEqual(UNLINKED);
    expect((await readBackupState()).lastMergeSkipped?.total ?? 0).toBe(skipped);
  });

  test.each([
    ['the occasion row is damaged', true, 1],
    ['the occasion row is missing', false, 0],
  ])('merge: %s', async (_name, occasion, skipped) => {
    await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
    putOnDrive(await damaged(occasion), 'dev-other', clock - 1000);
    await linkDrive();
    await mergeWithLatest();
    expect(await transactions()).toEqual(UNLINKED);
    expect((await readBackupState()).lastMergeSkipped?.total ?? 0).toBe(skipped);
  });

  test('restore: a version-2 backup keeps them too', async () => {
    const bytes = await oldVersionBytes(2, async (db) => {
      await oldPerson(db, 'b', 'Basma', 1);
      await oldTransaction(db, 't1', 'b', 1);
      await db.execAsync("UPDATE transactions SET occasion_id = 'gone'");
    });
    putOnDrive(bytes, 'dev-other', clock - 1000);
    await restoreLatest();
    expect(await transactions()).toEqual([{ id: 't1', occasion_id: null }]);
  });
});

// Audit Dec 24, #13: a notebook that does not open can be replaced by a Drive backup. The file that
// did not open stays on the phone (its records may still be saved from it), and goes with the
// account.
test('restoring over a notebook that does not open keeps its file until the account is deleted', async () => {
  await linkDrive(deps);
  await putPerson(requireCurrentStore().db, 'a', 'علي', 1);
  await backupNow();
  await closeLocalStore();
  for (const side of ['-wal', '-shm']) rmSync(join(mockDir, `nuqta.db${side}`), { force: true });
  writeFileSync(join(mockDir, 'nuqta.db'), 'not a database');
  await expect(openLocalStore()).rejects.toMatchObject({ category: 'unreadable' });

  await restoreLatest();
  expect(await names()).toEqual(['علي']);
  const kept = readdirSync(mockDir).filter((f) => f.startsWith('nuqta.broken-'));
  expect(kept).toHaveLength(1);
  expect(readFileSync(join(mockDir, kept[0]), 'utf8')).toBe('not a database');

  await restoreLatest(); // a notebook that opens leaves no copy behind
  expect(readdirSync(mockDir).filter((f) => f.startsWith('nuqta.broken-'))).toEqual(kept);

  await deleteAccount(true);
  expect(readdirSync(mockDir).filter((f) => f.startsWith('nuqta.broken-'))).toEqual([]);
});

// `File.write` is async on the phone: unawaited, a failed copy went unnoticed.
test('a copy of the unopened file that cannot be written stops the restore', async () => {
  await linkDrive(deps);
  await putPerson(requireCurrentStore().db, 'a', 'علي', 1);
  await backupNow();
  await closeLocalStore();
  for (const side of ['-wal', '-shm']) rmSync(join(mockDir, `nuqta.db${side}`), { force: true });
  writeFileSync(join(mockDir, 'nuqta.db'), 'not a database');
  await expect(openLocalStore()).rejects.toMatchObject({ category: 'unreadable' });

  const { __faults } = jest.requireMock('expo-file-system');
  __faults.write = /nuqta\.broken-/;
  try {
    await expect(restoreLatest()).rejects.toBeInstanceOf(BackupError);
  } finally {
    delete __faults.write;
  }
  expect(readFileSync(join(mockDir, 'nuqta.db'), 'utf8')).toBe('not a database');
});

test('save a copy: a file that cannot be written is not reported as saved', async () => {
  const { Directory } = jest.requireMock('expo-file-system');
  Directory.pickDirectoryAsync = async () => ({
    createFile: () => ({ write: () => Promise.reject(new Error('disk full')) }),
  });
  try {
    await expect(exportStoreFiles('nuqta.db')).rejects.toThrow('disk full');
  } finally {
    delete Directory.pickDirectoryAsync;
  }
});
