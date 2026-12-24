// The notebook as it was before a restore, kept on the phone for a week so the restore can be undone
// (audit Dec 24, improvement 1). A restore used to delete the old store for good: picking the wrong
// backup lost everything written since it.
//
// One copy only, of the last restore: a plain store file next to the store, and a small record of when
// it was made. The record is written after the copy is whole and removed before the copy is
// touched, so a copy without a record is a leftover, never something to offer.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteDbFiles, NEXT_SUFFIX, sqlitePath, storeFile } from '@/services/db/dbFiles';
import {
  closeLocalStore,
  type LocalStore,
  openLocalStore,
  STORE_FILE,
} from '@/services/db/localStore';

import { BackupError, toBackupError } from './errors';

export const BEFORE_RESTORE = 'nuqta.before-restore.db';
const RECORD = 'nuqta.beforeRestore';

const DAY_MS = 24 * 60 * 60 * 1000;
export const UNDO_RESTORE_FOR_MS = 7 * DAY_MS;

export type BeforeRestore = {
  /** When the restore ran. */
  at: number;
  /** The last successful backup of the notebook that was replaced. */
  lastSuccessAt: number | null;
  /** `changeStamp()` right after the restore; null when the restore stopped before it was read. */
  restoredStamp: string | null;
};

async function writeRecord(record: BeforeRestore): Promise<void> {
  await AsyncStorage.setItem(RECORD, JSON.stringify(record));
}

/** Copies the open store aside, before a restore replaces it. An empty notebook leaves no copy. */
export async function keepBeforeRestore(
  store: LocalStore,
  now: number,
  lastSuccessAt: number | null,
): Promise<void> {
  await dropBeforeRestore();
  const { persons, occasions, transactions } = await store.counts();
  if (persons + occasions + transactions === 0) return;
  try {
    const path = sqlitePath(BEFORE_RESTORE).replace(/'/g, "''");
    await store.serial(() => store.db.execAsync(`VACUUM INTO '${path}'`));
    await writeRecord({ at: now, lastSuccessAt, restoredStamp: null });
  } catch (e) {
    await dropBeforeRestore().catch(() => undefined);
    // A phone with no room for the copy keeps its notebook: the restore stops here and says why.
    if (/SQLITE_FULL|database or disk is full/i.test(String(e))) {
      throw new BackupError('storage_full', e);
    }
    throw toBackupError(e);
  }
}

/** The restore finished: remembers what it brought, to know later whether anything was added. */
export async function markRestored(restoredStamp: string): Promise<void> {
  const record = await readRecord();
  if (record) await writeRecord({ ...record, restoredStamp });
}

async function readRecord(): Promise<BeforeRestore | null> {
  const raw = await AsyncStorage.getItem(RECORD).catch(() => null);
  if (!raw) return null;
  try {
    const record = JSON.parse(raw) as BeforeRestore;
    return typeof record.at === 'number' ? record : null;
  } catch {
    return null;
  }
}

/** The kept copy while it can still be used, else null. Reads only. */
export async function readBeforeRestore(now: number): Promise<BeforeRestore | null> {
  const record = await readRecord();
  if (!record) return null;
  const age = now - record.at;
  // More than a day "in the future" is a clock that was wrong: such a copy would never expire.
  if (age > UNDO_RESTORE_FOR_MS || age < -DAY_MS) return null;
  return storeFile(BEFORE_RESTORE).exists ? record : null;
}

export async function dropBeforeRestore(): Promise<void> {
  await AsyncStorage.removeItem(RECORD);
  await deleteDbFiles(BEFORE_RESTORE);
}

/**
 * Puts the kept copy back as the store and opens it. The move to `.next` is the commit point, as
 * in a restore: from there a stop is finished by the next open.
 */
export async function reopenBeforeRestore(): Promise<LocalStore> {
  try {
    await deleteDbFiles(STORE_FILE + NEXT_SUFFIX);
    await storeFile(BEFORE_RESTORE).move(storeFile(STORE_FILE + NEXT_SUFFIX));
  } catch (e) {
    throw toBackupError(e);
  }
  await AsyncStorage.removeItem(RECORD).catch(() => undefined);
  await closeLocalStore();
  return openLocalStore(); // moves `.next` into place first
}
