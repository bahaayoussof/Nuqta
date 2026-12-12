// Drive backup trial: backup, restore and merge end to end on real SQLite files (node:sqlite behind
// the expo-sqlite mock, real files behind expo-file-system), with Google and Drive faked. Covers the
// three conflict choices, the checks a downloaded backup must pass, the interrupted swap and the
// automatic backup's conditions.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  AUTO_BACKUP_GAP_MS,
  autoBackupIfDue,
  backupNow,
  type BackupDeps,
  keepThisDevice,
  KEEP_BACKUPS,
  findRestorableBackup,
  hasUnsavedChanges,
  linkDrive,
  linkedAccount,
  mergeWithLatest,
  restoreLatest,
  setBackupDeps,
  unlinkDrive,
} from '@/services/backup/backupService';
import {
  getDeviceId,
  readBackupState,
  resetDeviceIdCache,
  writeBackupState,
} from '@/services/backup/deviceState';
import type { BackupProps, DriveBackup, DriveClient } from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';
import type { Db } from '@/services/local/db';
import {
  closeLocalStore,
  createLocalStore,
  openLocalStore,
  type LocalStore,
  requireCurrentStore,
} from '@/services/local/localStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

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
}));

// --- Fake Google and Drive ---------------------------------------------------------------------

type Stored = DriveBackup & { bytes: Uint8Array };

let files: Stored[];
let clock: number;
let corruptNextUpload: boolean;
let nextId: number;

const md5 = (bytes: Uint8Array) => createHash('md5').update(bytes).digest('hex');

const drive: DriveClient = {
  list: async () =>
    [...files].sort((a, b) => b.createdAt - a.createdAt).map(({ bytes: _b, ...meta }) => meta),
  upload: async (bytes: Uint8Array, props: BackupProps) => {
    const stored = { ...props, id: `f${++nextId}`, name: 'x', md5: md5(bytes), bytes };
    if (corruptNextUpload) {
      corruptNextUpload = false;
      stored.md5 = 'damaged';
    }
    files.push(stored);
    const { bytes: _b, ...meta } = stored;
    return meta;
  },
  download: async (id) => {
    const f = files.find((x) => x.id === id);
    if (!f) throw new Error('not found');
    return f.bytes;
  },
  remove: async (id) => {
    files = files.filter((x) => x.id !== id);
  },
};

const auth = {
  link: jest.fn(async () => ({ email: 'me@example.com', name: null, photo: null })),
  profile: jest.fn(async () => ({
    email: 'me@example.com',
    name: 'Zaki',
    photo: 'https://lh3.example/p.jpg' as string | null,
  })),
  accessToken: jest.fn(async () => 'token'),
  invalidate: jest.fn(async () => undefined),
  unlink: jest.fn(async () => undefined),
};

const deps: BackupDeps = {
  auth,
  drive,
  now: () => clock,
  appVersion: '1.0.0',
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

function putOnDrive(bytes: Uint8Array, deviceId: string, createdAt: number) {
  files.push({
    id: `f${++nextId}`,
    name: 'x',
    md5: md5(bytes),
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
  resetDeviceIdCache();
  files = [];
  clock = Date.UTC(2026, 11, 12, 10);
  corruptNextUpload = false;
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
  expect(files[0]).toMatchObject({ deviceId: await getDeviceId(), schema: 2, persons: 1 });
  const state = await readBackupState();
  expect(state).toMatchObject({
    linkedEmail: 'me@example.com',
    lastSyncedFileId: files[0].id,
    lastError: null,
    conflict: null,
  });
  expect(leftovers()).toEqual([]);
});

test(`keeps the newest ${KEEP_BACKUPS} backups after each verified upload`, async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  for (let i = 0; i < 4; i++) {
    clock += 60_000;
    await backupNow();
  }
  expect(files).toHaveLength(KEEP_BACKUPS);
  expect(files.map((f) => f.id)).toEqual(['f3', 'f4', 'f5']);
});

test('an upload Drive stored damaged is removed and never deletes an older backup', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  for (let i = 0; i < 2; i++) {
    clock += 60_000;
    await backupNow();
  }
  corruptNextUpload = true;
  clock += 60_000;
  await expect(backupNow()).rejects.toMatchObject({ code: 'generic' });
  expect(files.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
  expect((await readBackupState()).lastError).toBe('generic');
});

test('another device’s unseen backup on Drive: nothing is uploaded, the conflict is recorded', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  const result = await linkDrive();
  expect(result).toEqual({ kind: 'conflict' });
  expect(files).toHaveLength(1);
  expect((await readBackupState()).conflict).toEqual({ fileId: theirs, createdAt: clock - 1000 });
});

test('keep this device’s copy: uploads it as the newest backup and clears the conflict', async () => {
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  await linkDrive();
  const kept = await keepThisDevice();
  expect(kept.deviceId).toBe(await getDeviceId());
  expect((await readBackupState()).conflict).toBeNull();
  // The next backup sees its own copy on top: no new conflict.
  clock += 60_000;
  await expect(backupNow()).resolves.toMatchObject({ kind: 'backed_up' });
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

// --- Restore ----------------------------------------------------------------------------------

test('restore replaces this device’s data with Drive’s newest backup', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const theirs = putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]]), 'dev-other', clock - 1000);
  await restoreLatest();
  expect(await names()).toEqual(['Basma']);
  expect(await readBackupState()).toMatchObject({ lastSyncedFileId: theirs, conflict: null });
  expect(leftovers()).toEqual([]);
  // In sync now: the next backup uploads instead of reporting a conflict.
  await writeBackupState({ linkedEmail: 'me@example.com' });
  await expect(backupNow()).resolves.toMatchObject({ kind: 'backed_up' });
});

test('a backup from a newer app version is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  putOnDrive(await otherDeviceBytes([['b', 'Basma', 1]], 99), 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'newer_schema' });
  expect(await names()).toEqual(['Amal']);
  expect((await readBackupState()).lastError).toBe('newer_schema');
});

test('a damaged backup is refused and this device’s data stays', async () => {
  await putPerson(requireCurrentStore().db, 'a', 'Amal', 1);
  const bytes = await otherDeviceBytes([['b', 'Basma', 1]]);
  putOnDrive(bytes.slice(0, 100), 'dev-other', clock);
  await expect(restoreLatest()).rejects.toMatchObject({ code: 'corrupt' });
  expect(await names()).toEqual(['Amal']);
  expect(leftovers()).toEqual([]);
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
  clock = (await readBackupState()).lastBackupAt! + AUTO_BACKUP_GAP_MS - 1;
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

test('linking saves the Google name as the notebook’s name, and it stays after sign-out', async () => {
  const store = requireCurrentStore();
  await store.setProfile({ displayName: 'Typed', currency: 'EGP' });
  (auth.link as jest.Mock).mockResolvedValueOnce({
    email: 'me@example.com',
    name: ' Zaki Youssef ',
    photo: null,
  });
  await linkDrive();
  expect((await store.profile()).displayName).toBe('Zaki Youssef');
  await unlinkDrive();
  expect((await store.profile()).displayName).toBe('Zaki Youssef');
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
