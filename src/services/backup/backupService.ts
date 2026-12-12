// Drive backup, restore and merge (constitution IX: optional full-copy backup, whole-record
// newest-`updated_at` merge). The store stays the only source of truth; Drive holds copies.
import Constants from 'expo-constants';

import {
  currentStoreOrNull,
  type LocalStore,
  requireCurrentStore,
} from '@/services/local/localStore';
import { SCHEMA_VERSION } from '@/services/local/schema';

import {
  type BackupState,
  getDeviceId,
  readBackupState,
  writeBackupState,
  EMPTY_BACKUP_STATE,
} from './deviceState';
import { createDriveClient, type DriveBackup, type DriveClient } from './driveClient';
import { BackupError, toBackupError } from './errors';
import { type GoogleAuth, googleAuth } from './googleAuth';
import {
  discardIncoming,
  mergeIncoming,
  replaceWithIncoming,
  stageIncoming,
  takeSnapshot,
} from './storeFiles';

/** Backups kept on Drive; older ones are deleted after a verified upload. */
export const KEEP_BACKUPS = 3;
/** Automatic backups (on leaving the app) wait at least this long after the last one. */
export const AUTO_BACKUP_GAP_MS = 15 * 60 * 1000;

export type BackupDeps = {
  auth: GoogleAuth;
  drive: DriveClient;
  now: () => number;
  appVersion: string;
};

let defaults: BackupDeps | null = null;
function defaultDeps(): BackupDeps {
  if (!defaults) {
    const auth = googleAuth();
    defaults = {
      auth,
      drive: createDriveClient(auth),
      now: Date.now,
      appVersion: Constants.expoConfig?.version ?? '',
    };
  }
  return defaults;
}

/** Tests only: swap Google and Drive for fakes. */
export function setBackupDeps(deps: BackupDeps | null): void {
  defaults = deps;
}

/** One backup operation at a time: an automatic backup never runs inside a restore or merge. */
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn);
  queue = next.catch(() => undefined);
  return next;
}

/** Records a failure for the backup screen (a cancelled Google screen is not one) and rethrows. */
async function recorded<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const error = toBackupError(e);
    if (error.code !== 'cancelled') await writeBackupState({ lastError: error.code });
    throw error;
  }
}

export type DriveStatus =
  | { kind: 'empty' }
  | { kind: 'in_sync'; latest: DriveBackup }
  | { kind: 'conflict'; latest: DriveBackup };

/** How Drive's newest backup relates to this device's data. */
async function driveStatus(deps: BackupDeps, state: BackupState): Promise<DriveStatus> {
  const [latest] = await deps.drive.list();
  if (!latest) return { kind: 'empty' };
  const deviceId = await getDeviceId();
  if (latest.id === state.lastSyncedFileId || latest.deviceId === deviceId) {
    return { kind: 'in_sync', latest };
  }
  return { kind: 'conflict', latest };
}

async function upload(deps: BackupDeps, store: LocalStore): Promise<DriveBackup> {
  const stamp = await store.changeStamp();
  const snapshot = await takeSnapshot(store);
  const uploaded = await deps.drive.upload(snapshot.bytes, {
    schema: SCHEMA_VERSION,
    deviceId: await getDeviceId(),
    createdAt: deps.now(),
    appVersion: deps.appVersion,
    ...(await store.counts()),
  });
  // Drive's checksum of what it stored against the bytes sent: a damaged upload is removed and
  // never counts as a backup (and never makes an older one deleted).
  if (snapshot.md5 && uploaded.md5 && snapshot.md5.toLowerCase() !== uploaded.md5.toLowerCase()) {
    await deps.drive.remove(uploaded.id).catch(() => undefined);
    throw new BackupError('generic', new Error('uploaded backup does not match'));
  }
  await writeBackupState({
    lastSyncedFileId: uploaded.id,
    lastBackupAt: uploaded.createdAt,
    lastStamp: stamp,
    lastError: null,
    conflict: null,
  });
  const all = await deps.drive.list().catch(() => [] as DriveBackup[]);
  for (const old of all.slice(KEEP_BACKUPS)) {
    await deps.drive.remove(old.id).catch(() => undefined);
  }
  return uploaded;
}

export type BackupResult = { kind: 'backed_up'; backup: DriveBackup } | { kind: 'conflict' };

/**
 * Uploads this device's data unless Drive's newest copy came from another device and was never
 * seen here: then nothing is uploaded and the conflict is recorded for the user to settle.
 */
async function backupUnlessConflict(deps: BackupDeps, store: LocalStore): Promise<BackupResult> {
  const state = await readBackupState();
  const status = await driveStatus(deps, state);
  if (status.kind === 'conflict') {
    await writeBackupState({
      conflict: { fileId: status.latest.id, createdAt: status.latest.createdAt },
      lastError: null,
    });
    return { kind: 'conflict' };
  }
  return { kind: 'backed_up', backup: await upload(deps, store) };
}

export function getBackupState(): Promise<BackupState> {
  return readBackupState();
}

/**
 * Whether this device holds data Drive does not have yet: changed since the last backup, restore
 * or merge. An empty notebook that was never backed up has nothing to save.
 */
export async function hasUnsavedChanges(): Promise<boolean> {
  const store = currentStoreOrNull();
  if (!store) return false;
  const state = await readBackupState();
  const stamp = await store.changeStamp();
  if (stamp === state.lastStamp) return false;
  if (state.lastStamp === null) {
    const counts = await store.counts();
    return counts.persons + counts.occasions + counts.transactions > 0;
  }
  return true;
}

/**
 * Links Google Drive (Google's screens), then backs up straight away, or records a conflict when
 * Drive already holds another device's data.
 */
export function linkDrive(deps = defaultDeps()): Promise<BackupResult> {
  return exclusive(() =>
    recorded(async () => {
      const account = await deps.auth.link();
      await writeBackupState({
        ...EMPTY_BACKUP_STATE,
        linkedEmail: account.email,
        linkedName: account.name,
        linkedPhoto: account.photo,
      });
      return backupUnlessConflict(deps, requireCurrentStore());
    }),
  );
}

export function unlinkDrive(deps = defaultDeps()): Promise<void> {
  return exclusive(async () => {
    await deps.auth.unlink();
    await writeBackupState(EMPTY_BACKUP_STATE);
  });
}

/** "Back up now". */
export function backupNow(deps = defaultDeps()): Promise<BackupResult> {
  return exclusive(() => recorded(() => backupUnlessConflict(deps, requireCurrentStore())));
}

/** On leaving the app: only when linked, changed since the last backup and not too soon. */
export function autoBackupIfDue(deps = defaultDeps()): Promise<BackupResult | null> {
  return exclusive(async () => {
    const store = currentStoreOrNull();
    const state = await readBackupState();
    if (!store || !state.linkedEmail || state.conflict) return null;
    if (state.lastBackupAt !== null && deps.now() - state.lastBackupAt < AUTO_BACKUP_GAP_MS) {
      return null;
    }
    if ((await store.changeStamp()) === state.lastStamp) return null;
    return recorded(() => backupUnlessConflict(deps, store)).catch(() => null);
  });
}

/** Conflict choice "keep this device's copy": uploads it as the newest backup. */
export function keepThisDevice(deps = defaultDeps()): Promise<DriveBackup> {
  return exclusive(() => recorded(() => upload(deps, requireCurrentStore())));
}

async function latestBackup(deps: BackupDeps): Promise<DriveBackup> {
  const [latest] = await deps.drive.list();
  if (!latest) throw new BackupError('not_found');
  return latest;
}

/** The newest backup on Drive (for the start screen's preview), or null. */
export function findLatestBackup(deps = defaultDeps()): Promise<DriveBackup | null> {
  return deps.drive.list().then((all) => all[0] ?? null);
}

/** Replaces this device's data with Drive's newest backup. Returns the reopened store. */
export function restoreLatest(deps = defaultDeps()): Promise<LocalStore> {
  return exclusive(() =>
    recorded(async () => {
      const latest = await latestBackup(deps);
      await stageIncoming(await deps.drive.download(latest.id));
      const store = await replaceWithIncoming().catch(async (e) => {
        await discardIncoming();
        throw e;
      });
      await writeBackupState({
        lastSyncedFileId: latest.id,
        lastBackupAt: latest.createdAt,
        lastStamp: await store.changeStamp(),
        lastError: null,
        conflict: null,
      });
      return store;
    }),
  );
}

/** Merges Drive's newest backup into this device's data, then backs up the result. */
export function mergeWithLatest(deps = defaultDeps()): Promise<DriveBackup> {
  return exclusive(() =>
    recorded(async () => {
      const store = requireCurrentStore();
      const latest = await latestBackup(deps);
      await stageIncoming(await deps.drive.download(latest.id));
      await mergeIncoming(store);
      return upload(deps, store);
    }),
  );
}

/** Start screen: links Google only to read the newest backup (no upload). */
export function linkForRestore(deps = defaultDeps()): Promise<DriveBackup | null> {
  return exclusive(() =>
    recorded(async () => {
      const account = await deps.auth.link();
      await writeBackupState({
        ...EMPTY_BACKUP_STATE,
        linkedEmail: account.email,
        linkedName: account.name,
        linkedPhoto: account.photo,
      });
      return (await deps.drive.list())[0] ?? null;
    }),
  );
}
