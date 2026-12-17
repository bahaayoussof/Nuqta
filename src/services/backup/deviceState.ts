// Device-only backup state. Kept in AsyncStorage, never in the store: a restore copies the store
// file from another device, and this state must stay this device's.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

import type { BackupErrorCode } from './errors';

const DEVICE_ID = 'nuqta.deviceId';
const STARTED = 'nuqta.started';
const BACKUP = 'nuqta.backup';

export type BackupState = {
  /** The Google account Drive backups go to; null = not linked. */
  linkedEmail: string | null;
  /** The linked account's name and photo URL from Google, when it shares them. */
  linkedName: string | null;
  linkedPhoto: string | null;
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
  /** The Drive id of the "Nuqta" backup folder; looked up again when it no longer exists. */
  driveFolderId: string | null;
};

type DriveConflict = { fileId: string; createdAt: number };

export const EMPTY_BACKUP_STATE: BackupState = {
  linkedEmail: null,
  linkedName: null,
  linkedPhoto: null,
  lastSyncedFileId: null,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastStamp: null,
  lastError: null,
  failingSince: null,
  warningsShown: 0,
  conflict: null,
  driveFolderId: null,
};

/** The Nuqta folder id, kept in this device's backup state. */
export const driveFolderIds = {
  get: async () => (await readBackupState()).driveFolderId,
  set: async (driveFolderId: string | null) => {
    await writeBackupState({ driveFolderId });
  },
};

let deviceId: string | null = null;

/** A random id for this install, stored with each backup so another device's copy is known. */
export async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  const stored = await AsyncStorage.getItem(DEVICE_ID);
  deviceId = stored ?? randomUUID();
  if (!stored) await AsyncStorage.setItem(DEVICE_ID, deviceId);
  return deviceId;
}

export async function readBackupState(): Promise<BackupState> {
  const raw = await AsyncStorage.getItem(BACKUP);
  if (!raw) return EMPTY_BACKUP_STATE;
  try {
    // `lastBackupAt` was the name of `lastSuccessAt` before the two timestamps were split.
    const { lastBackupAt, ...stored } = JSON.parse(raw) as Partial<BackupState> & {
      lastBackupAt?: number | null;
    };
    return { ...EMPTY_BACKUP_STATE, lastSuccessAt: lastBackupAt ?? null, ...stored };
  } catch {
    return EMPTY_BACKUP_STATE;
  }
}

export async function writeBackupState(patch: Partial<BackupState>): Promise<BackupState> {
  const next = { ...(await readBackupState()), ...patch };
  await AsyncStorage.setItem(BACKUP, JSON.stringify(next));
  return next;
}

/** True once the start screen was passed (Start, or a restore). */
export async function isStarted(): Promise<boolean> {
  return (await AsyncStorage.getItem(STARTED)) === '1';
}

export async function markStarted(): Promise<void> {
  await AsyncStorage.setItem(STARTED, '1');
}

/** Forgets the cached install id (tests, and erasing the phone's data). */
export function resetDeviceIdCache(): void {
  deviceId = null;
}
