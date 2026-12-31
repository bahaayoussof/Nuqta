// Device-only backup state. Kept in AsyncStorage, never in the store: a restore copies the store
// file from another device, and this state must stay this device's.
//
// The sensitive half (the linked account, the last backup's id, the Drive folder id) lives in the
// Android Keystore through expo-secure-store (L7); the operational half (timestamps, the last
// error, the warning's clock, the conflict) stays in AsyncStorage. An old build's AsyncStorage
// copy is read once and moved over.
//
// A Keystore read that fails is not "nothing stored" (audit Dec 24, #8: one failed read signed the
// phone out of Drive for good, because the next write saved the empty answer). It is tried again,
// then answered from the copy last read in this run; with neither, the state says `linkLost` and
// nothing is written over the Keystore. A Keystore write that fails leaves the sensitive half in
// AsyncStorage, where it wins over the older Keystore copy and moves over on the next read.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { reportError } from '@/services/diagnostics/sentry';

import type { BackupErrorCode } from './errors';

const DEVICE_ID = 'nuqta.deviceId';
const STARTED = 'nuqta.started';
const BACKUP = 'nuqta.backup';
const SECURE_STATE = 'nuqta.secureState';

/**
 * Rows the last merge or restore skipped, by reason; null when it skipped none (or none ran).
 * `restored`: it was a restore, which has its own words.
 */
export type MergeSkippedSummary = {
  total: number;
  invalid: number;
  orphaned: number;
  restored?: boolean;
};

export type BackupState = {
  /** The Google account Drive backups go to; null = not linked. */
  linkedEmail: string | null;
  /** The linked account's name and photo URL from Google, when it shares them. */
  linkedName: string | null;
  linkedPhoto: string | null;
  /**
   * After signing out: the name of the account that was linked. The notebook's name is still that
   * one unless the user typed another, so the next sign-in knows which of the two it is.
   */
  signedOutName: string | null;
  /** The Drive backup this device's data last matched (uploaded, restored or merged). */
  lastSyncedFileId: string | null;
  /** When this device's data last matched a backup that reached Drive (upload, restore, merge). */
  lastSuccessAt: number | null;
  /** When a backup last ran, whatever its outcome; a failed one never touches `lastSuccessAt`. */
  lastAttemptAt: number | null;
  /** `changeStamp()` of the store when it last matched Drive. */
  lastStamp: string | null;
  /** Why the last backup failed (or that Drive permission is missing); null once one succeeds. */
  lastError: BackupErrorCode | null;
  /** The first failed backup since the last success: the warning's 0 / 7 / 30 days count from it. */
  failingSince: number | null;
  /** How many of those warnings were shown for this run of failures. */
  warningsShown: number;
  /** Drive holds another device's newer copy: the user chooses merge / restore / keep mine. */
  conflict: DriveConflict | null;
  /** Rows the last merge or restore skipped (bad rows, or ones pointing at missing people/occasions). */
  lastMergeSkipped: MergeSkippedSummary | null;
  /** The Drive id of the "Nuqta" backup folder; looked up again when it no longer exists. */
  driveFolderId: string | null;
  /** More than one "Nuqta" folder was found on Drive; the app uses the oldest (L6). */
  driveFolderDuplicate: boolean;
  /**
   * Drive was linked on this phone, but the account can't be read from the Keystore now: backups
   * are stopped, and the screens ask to sign in again. Worked out on every read, never stored.
   */
  linkLost: boolean;
};

/** The counts are Drive's copy's; a conflict recorded by an earlier version has none. */
type DriveConflict = {
  fileId: string;
  createdAt: number;
  persons?: number;
  occasions?: number;
  transactions?: number;
};

export const EMPTY_BACKUP_STATE: BackupState = {
  linkedEmail: null,
  linkedName: null,
  linkedPhoto: null,
  signedOutName: null,
  lastSyncedFileId: null,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastStamp: null,
  lastError: null,
  failingSince: null,
  warningsShown: 0,
  conflict: null,
  lastMergeSkipped: null,
  driveFolderId: null,
  driveFolderDuplicate: false,
  linkLost: false,
};

/** The Nuqta folder id, kept in this device's backup state. */
export const driveFolderIds = {
  get: async () => (await readBackupState()).driveFolderId,
  set: async (driveFolderId: string | null) => {
    await writeBackupState({ driveFolderId });
  },
};

/** The sensitive half of the backup state (the Keystore copy). */
type SecureState = {
  linkedEmail: string | null;
  linkedName: string | null;
  linkedPhoto: string | null;
  signedOutName: string | null;
  lastSyncedFileId: string | null;
  driveFolderId: string | null;
};

const EMPTY_SECURE_STATE: SecureState = {
  linkedEmail: null,
  linkedName: null,
  linkedPhoto: null,
  signedOutName: null,
  lastSyncedFileId: null,
  driveFolderId: null,
};

const SENSITIVE_KEYS = [
  'linkedEmail',
  'linkedName',
  'linkedPhoto',
  'signedOutName',
  'lastSyncedFileId',
  'driveFolderId',
] as const;

/** What AsyncStorage holds: the operational half, and `linked`, which outlives a lost Keystore. */
type StoredState = Partial<Omit<BackupState, 'linkLost'>> & { linked?: boolean };

/** The Keystore copy as last read or written in this run: a later read that fails answers with it. */
let lastSecure: SecureState | null = null;
let readFailureReported = false;
let writeFailureReported = false;

/** Reported once per run, so how often phones fall back to AsyncStorage is known. */
function reportWriteFailure(e: unknown): void {
  if (!writeFailureReported) reportError('backup-keystore', e);
  writeFailureReported = true;
}

const KEYSTORE_RETRY_MS = 100;

/** A Keystore read, tried twice: Android's Keystore can be busy for a moment. Throws when both fail. */
async function readKeystore(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, KEYSTORE_RETRY_MS));
    return SecureStore.getItemAsync(key);
  }
}

/** The Keystore copy, or why there is none: nothing stored (or not readable JSON), or a failed read. */
async function readSecureState(): Promise<SecureState | 'none' | 'failed'> {
  let raw: string | null;
  try {
    raw = await readKeystore(SECURE_STATE);
  } catch (e) {
    // Reported once per run, so how often phones hit this is known.
    if (!readFailureReported) reportError('backup-keystore', e);
    readFailureReported = true;
    return lastSecure ?? 'failed';
  }
  if (!raw) return 'none';
  try {
    lastSecure = { ...EMPTY_SECURE_STATE, ...(JSON.parse(raw) as Partial<SecureState>) };
    return lastSecure;
  } catch {
    return 'none';
  }
}

/** Writes the Keystore copy; false when it cannot be written (the AsyncStorage copy stays). */
async function writeSecureState(state: SecureState): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(SECURE_STATE, JSON.stringify(state));
    lastSecure = state;
    return true;
  } catch (e) {
    reportWriteFailure(e);
    return false;
  }
}

let deviceId: string | null = null;

/**
 * A random id for this install, stored with each backup so another device's copy is known. It
 * lives in the Keystore with a copy in AsyncStorage (it opens nothing), so a Keystore read that
 * fails answers with the same id. AsyncStorage stays on this phone (withDataExtractionRules).
 */
export async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  let stored: string | null = null;
  let readFailed = false;
  try {
    stored = await readKeystore(DEVICE_ID);
  } catch {
    readFailed = true;
  }
  // The copy, or an old build's only record of the id: used instead of minting a new one.
  const copy = await AsyncStorage.getItem(DEVICE_ID).catch(() => null);
  if (!stored) stored = copy;
  else if (stored !== copy) await AsyncStorage.setItem(DEVICE_ID, stored).catch(() => undefined);
  deviceId = stored ?? randomUUID();
  if (!stored) {
    try {
      // After a failed read the Keystore may still hold this phone's id: never write over it, or
      // Drive's backups would look like another phone's from now on.
      if (!readFailed) await SecureStore.setItemAsync(DEVICE_ID, deviceId);
    } catch (e) {
      reportWriteFailure(e);
    }
    await AsyncStorage.setItem(DEVICE_ID, deviceId).catch(() => undefined);
  }
  return deviceId;
}

async function readStoredState(): Promise<StoredState> {
  const raw = await AsyncStorage.getItem(BACKUP);
  if (!raw) return {};
  try {
    // `lastBackupAt` was the name of `lastSuccessAt` before the two timestamps were split.
    const { lastBackupAt, ...rest } = JSON.parse(raw) as StoredState & {
      lastBackupAt?: number | null;
    };
    return { lastSuccessAt: lastBackupAt ?? null, ...rest };
  } catch {
    return {};
  }
}

/** The state, and whether the Keystore copy is known (false after a failed read). */
async function readState(): Promise<{ state: BackupState; secureKnown: boolean }> {
  const { linked, ...stored } = await readStoredState();
  const secure = await readSecureState();
  // The sensitive half in AsyncStorage: an old build's copy, or one a failed Keystore write left
  // there. Either way it is the newer one: it goes away once the Keystore holds it.
  const newer: Partial<SecureState> = {};
  let hasNewer = false;
  for (const key of SENSITIVE_KEYS) {
    if (!(key in stored)) continue;
    newer[key] = stored[key] ?? null;
    if (secure === 'none' ? newer[key] !== null : true) hasNewer = true;
  }
  if (hasNewer) {
    const next = { ...(typeof secure === 'string' ? EMPTY_SECURE_STATE : secure), ...newer };
    if (await writeSecureState(next)) {
      const stripped: StoredState = { ...stored, linked: next.linkedEmail !== null };
      for (const key of SENSITIVE_KEYS) delete stripped[key];
      await AsyncStorage.setItem(BACKUP, JSON.stringify(stripped)).catch(() => undefined);
    }
    return {
      state: { ...EMPTY_BACKUP_STATE, ...stored, ...next, linkLost: false },
      secureKnown: true,
    };
  }
  if (typeof secure !== 'string') {
    // Still marked as linked with no account: the Keystore lost it, and nobody signed in since.
    const linkLost = linked === true && secure.linkedEmail === null;
    return { state: { ...EMPTY_BACKUP_STATE, ...stored, ...secure, linkLost }, secureKnown: true };
  }
  // No account to read. A phone that was linked says so instead of passing for one that never
  // was; one updated from a build without the mark is known by its last successful backup.
  const wasLinked = linked ?? (secure === 'failed' && (stored.lastSuccessAt ?? null) !== null);
  return {
    state: { ...EMPTY_BACKUP_STATE, ...stored, linkLost: wasLinked },
    secureKnown: secure !== 'failed',
  };
}

export async function readBackupState(): Promise<BackupState> {
  return (await readState()).state;
}

let writes: Promise<unknown> = Promise.resolve();

/** Applies the patch after every write before it, so two at once never undo each other. */
export function writeBackupState(patch: Partial<BackupState>): Promise<BackupState> {
  const run = writes.then(() => applyPatch(patch));
  writes = run.catch(() => undefined);
  return run;
}

async function applyPatch(patch: Partial<BackupState>): Promise<BackupState> {
  const { state, secureKnown } = await readState();
  const next = { ...state, ...patch };
  const { linkLost: _derived, ...kept } = next;
  // Signing in or out replaces the whole sensitive half, so it needs no earlier copy.
  const replacesSecure = SENSITIVE_KEYS.every((key) => key in patch);
  if (replacesSecure) next.linkLost = false;
  const operational: StoredState = { ...kept };
  for (const key of SENSITIVE_KEYS) delete operational[key];
  if (!secureKnown && !replacesSecure) {
    // The Keystore could not be read: writing now would save "not linked" over the account. The
    // operational half is kept, and the mark still says the phone was linked.
    operational.linked = state.linkLost;
    await AsyncStorage.setItem(BACKUP, JSON.stringify(operational));
    return next;
  }
  const secure: SecureState = {
    linkedEmail: next.linkedEmail,
    linkedName: next.linkedName,
    linkedPhoto: next.linkedPhoto,
    signedOutName: next.signedOutName,
    lastSyncedFileId: next.lastSyncedFileId,
    driveFolderId: next.driveFolderId,
  };
  const linked = secure.linkedEmail !== null || next.linkLost;
  // The Keystore first; if it fails, the AsyncStorage copy carries the sensitive half until a
  // later read moves it over.
  if (await writeSecureState(secure)) {
    await AsyncStorage.setItem(BACKUP, JSON.stringify({ ...operational, linked }));
  } else {
    await AsyncStorage.setItem(BACKUP, JSON.stringify({ ...kept, linked }));
  }
  return next;
}

/** True once the start screen was passed (Start, or a restore). */
export async function isStarted(): Promise<boolean> {
  return (await AsyncStorage.getItem(STARTED)) === '1';
}

export async function markStarted(): Promise<void> {
  await AsyncStorage.setItem(STARTED, '1');
}

/** Erases the Keystore state (delete account): the install id and the sensitive backup half. */
export async function eraseSecureState(): Promise<void> {
  await SecureStore.deleteItemAsync(DEVICE_ID).catch(() => undefined);
  await SecureStore.deleteItemAsync(SECURE_STATE).catch(() => undefined);
  lastSecure = null;
}

/** Forgets what this run remembers of the Keystore (tests, and erasing the phone's data). */
export function resetDeviceIdCache(): void {
  deviceId = null;
  lastSecure = null;
  readFailureReported = false;
  writeFailureReported = false;
}
