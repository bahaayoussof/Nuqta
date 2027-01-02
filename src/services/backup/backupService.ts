// Drive backup, restore and merge (constitution IX: optional full-copy backup, whole-record
// newest-`updated_at` merge). The store stays the only source of truth; Drive holds copies.
import Constants from 'expo-constants';

import { reportError } from '@/services/diagnostics/sentry';
import { deleteDbFiles } from '@/services/db/dbFiles';
import { currentStoreOrNull, type LocalStore, requireCurrentStore } from '@/services/db/localStore';
import { SCHEMA_VERSION } from '@/services/db/schema';

import { exclusive } from './backupQueue';
import { isDeviceOnline } from './connectivity';
import { backupHealth, warningsShownAt } from './backupHealth';
import {
  type BackupState,
  driveFolderIds,
  getDeviceId,
  type MergeSkippedSummary,
  readBackupState,
  writeBackupState,
  EMPTY_BACKUP_STATE,
} from './deviceState';
import { createDriveClient, type DriveBackup, type DriveClient } from './driveClient';
import { eraseDevice } from './eraseDevice';
import { BackupError, type BackupErrorCode, toBackupError } from './errors';
import { type GoogleAccount, type GoogleAuth, googleAuth } from './googleAuth';
import {
  discardIncoming,
  dropInvalidIncomingRows,
  fileChunkReader,
  mergeIncoming,
  replaceWithIncoming,
  SNAPSHOT,
  stageIncomingFile,
  takeSnapshot,
  type SkippedRow,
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
  /** The OS network state (native module): false = no upload attempt at all, anywhere. */
  isOnline: () => boolean;
};

let defaults: BackupDeps | null = null;
function defaultDeps(): BackupDeps {
  if (!defaults) {
    const auth = googleAuth();
    defaults = {
      auth,
      drive: createDriveClient(auth, undefined, driveFolderIds),
      now: Date.now,
      appVersion: Constants.expoConfig?.version ?? '',
      isOnline: isDeviceOnline,
    };
  }
  return defaults;
}

/** Tests only: swap Google and Drive for fakes (and forget the last retry on return). */
export function setBackupDeps(deps: BackupDeps | null): void {
  defaults = deps;
  retrying = null;
  resetBackoff();
  lastOnline = null;
}

/**
 * An unexpected backup failure is a bug, not a condition the screens explain: report the
 * original error so it reaches the developer instead of hiding behind the banner. Expected
 * failures (offline, permission, drive_full, ...) are not reported.
 */
function reportUnexpected(error: BackupError): void {
  if (error.code === 'generic') reportError('backup', error.cause ?? error);
}

/**
 * A tap the user made with no connection (back up now, turn Drive on, keep mine, merge): the
 * screen says "no internet" instead of the tap silently doing nothing. Thrown before `attempt`,
 * so it is not a failed backup — nothing is recorded, nothing is retried, no warning's clock
 * starts. Automatic backups keep skipping in silence (`backupUnlessConflict`).
 */
function requireOnline(deps: BackupDeps): void {
  if (!deps.isOnline()) throw new BackupError('offline');
}

/** Counts of the rows a merge skipped, by reason, for the backup screen's note. */
function summarizeSkipped(skipped: SkippedRow[]): MergeSkippedSummary {
  return {
    total: skipped.length,
    invalid: skipped.filter((row) => row.reason === 'invalid_data').length,
    orphaned: skipped.filter((row) => row.reason === 'orphaned_references').length,
  };
}

/**
 * Skipped rows are a data-quality signal, not an error: the merge finished, and the user fixes
 * the source and retries. Reported so the developer sees them (counts by table and reason
 * only — never record contents, and never row ids).
 */
function reportSkippedRows(skipped: SkippedRow[]): void {
  const byKey = new Map<string, number>();
  for (const row of skipped) {
    const key = `${row.table}:${row.reason}`;
    byKey.set(key, (byKey.get(key) ?? 0) + 1);
  }
  const detail = [...byKey.entries()].map(([key, n]) => `${key} ${n}`).join(', ');
  reportError('backup', new Error(`merge skipped ${skipped.length} rows (${detail})`));
}

/**
 * A backup run (on demand or automatic): a failure is recorded as a failed attempt with its reason,
 * never skipped in silence, and starts the warning's clock. `lastSuccessAt` is left as it was. A
 * cancelled Google screen is not a failure. Rethrows.
 */
async function attempt<T>(deps: BackupDeps, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const error = toBackupError(e);
    reportUnexpected(error);
    if (error.code !== 'cancelled') await recordFailure(deps, error.code);
    throw error;
  }
}

async function recordFailure(deps: BackupDeps, code: BackupErrorCode): Promise<void> {
  const now = deps.now();
  const { failingSince } = await readBackupState();
  await writeBackupState({
    lastError: code,
    lastAttemptAt: now,
    // A start in the future is a clock that was wrong then: the 7 and 30 days count from now.
    failingSince: failingSince !== null && failingSince <= now ? failingSince : now,
  });
}

/** A backup reached Drive (or this device now matches one): the failure and its warning end. */
const SUCCEEDED = { lastError: null, failingSince: null, warningsShown: 0 } as const;

const needsPermission = (e: unknown) =>
  e instanceof BackupError && (e.code === 'reconsent' || e.code === 'permission');

/**
 * An action the user started (the app is on screen): when Drive permission is missing, Google's
 * consent screen is shown once and the action runs again. Automatic backups never ask; they
 * record the failed attempt, which Settings and the warning show.
 */
async function withConsent<T>(deps: BackupDeps, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!needsPermission(e)) throw e;
    // Closing Google's screen still leaves the line on the backup screen (never silent).
    await deps.auth.reconsent().catch((c: unknown) => {
      throw c instanceof BackupError && c.code === 'cancelled' ? e : c;
    });
    return fn();
  }
}

type DriveStatus =
  | { kind: 'empty' }
  | { kind: 'in_sync'; latest: DriveBackup }
  | { kind: 'conflict'; latest: DriveBackup };

/**
 * This device's last backup may be gone from Drive: deleted by hand, or by "Delete account" on
 * another phone. Then nothing here is saved any more, so the last backup is forgotten and the data
 * counts as unsaved again (phone test, Dec 24: the app kept showing the old date and offered no
 * backup). `all` is what Drive just listed; a list alone can lag behind a fresh upload, so Drive is
 * asked about that one file too. No answer (offline, busy, no permission) throws and changes
 * nothing. Another device's newer backup on top is a conflict, settled by the user.
 */
async function forgetLostBackup(deps: BackupDeps, all: DriveBackup[]): Promise<void> {
  const { lastSyncedFileId } = await readBackupState();
  if (!lastSyncedFileId || all.some((b) => b.id === lastSyncedFileId)) return;
  const latest: DriveBackup | undefined = all[0];
  if (latest && latest.deviceId !== (await getDeviceId())) return;
  if (await deps.drive.exists(lastSyncedFileId)) return;
  await writeBackupState({
    lastSyncedFileId: null,
    lastStamp: null,
    // An older backup of this phone may still be there: that is then the last one.
    lastSuccessAt: latest?.createdAt ?? null,
  });
}

/** How Drive's newest backup relates to this device's data. */
async function driveStatus(deps: BackupDeps, state: BackupState): Promise<DriveStatus> {
  const all = await deps.drive.list();
  await forgetLostBackup(deps, all);
  const latest: DriveBackup | undefined = all[0];
  // The folder lookup may have found more than one "Nuqta" folder (L6): remember it, so the
  // backup screen can warn until the extras are deleted from Drive.
  const ambiguous = deps.drive.wasFolderAmbiguous?.() ?? false;
  if (ambiguous !== state.driveFolderDuplicate) {
    await writeBackupState({ driveFolderDuplicate: ambiguous });
  }
  if (!latest) return { kind: 'empty' };
  const deviceId = await getDeviceId();
  if (latest.id === state.lastSyncedFileId || latest.deviceId === deviceId) {
    return { kind: 'in_sync', latest };
  }
  return { kind: 'conflict', latest };
}

async function upload(deps: BackupDeps, store: LocalStore): Promise<DriveBackup> {
  // Last line of defence: an empty copy never reaches Drive, whatever path asked for it.
  if (await isEmpty(store)) throw new BackupError('generic', new Error('empty notebook'));
  const stamp = await store.changeStamp();
  const snapshot = await takeSnapshot(store);
  try {
    // Uploaded as is, a plain SQLite file like every released version's (owner, 2026-12-20: no
    // app encryption, so any phone signed in to the account can restore it). The upload reads the snapshot file in chunks,
    // so no copy of the backup is held in memory.
    const md5 = snapshot.file.md5 ?? null;
    const uploaded = await deps.drive.uploadFile(fileChunkReader(snapshot.file), {
      schema: SCHEMA_VERSION,
      deviceId: await getDeviceId(),
      createdAt: deps.now(),
      appVersion: deps.appVersion,
      ...(await store.counts()),
      deleted: await store.deletedCount(),
    });
    // Drive's checksum of what it stored against the bytes sent: a damaged upload is removed and
    // never counts as a backup (and never makes an older one deleted).
    if (md5 && uploaded.md5 && md5.toLowerCase() !== uploaded.md5.toLowerCase()) {
      await deps.drive.remove(uploaded.id).catch(() => undefined);
      throw new BackupError('generic', new Error('uploaded backup does not match'));
    }
    await writeBackupState({
      lastSyncedFileId: uploaded.id,
      // This phone's clock, like the one the next automatic backup's gap is measured with.
      lastSuccessAt: deps.now(),
      lastAttemptAt: deps.now(),
      lastStamp: stamp,
      conflict: null,
      ...SUCCEEDED,
    });
    resetBackoff(); // a backup that reached Drive ends the retry cycle, whatever path uploaded it
    // Never the one just uploaded, wherever Drive's list puts it (audit Dec 24, #1).
    const others = (await deps.drive.list().catch(() => [] as DriveBackup[])).filter(
      (b) => b.id !== uploaded.id,
    );
    for (const old of others.slice(KEEP_BACKUPS - 1)) {
      await deps.drive.remove(old.id).catch(() => undefined);
    }
    return uploaded;
  } finally {
    await deleteDbFiles(SNAPSHOT).catch(() => undefined);
  }
}

export type BackupResult =
  | { kind: 'backed_up'; backup: DriveBackup }
  | { kind: 'conflict' }
  /** `found`: on linking, Drive's newest backup with data, for the user to decide on first. */
  | { kind: 'nothing_to_save'; found?: DriveBackup | null };

/**
 * A notebook that never held a person, occasion or transaction. One where everything was deleted
 * is not empty: its backup is what removes the deleted records from Drive's newest copy.
 */
async function isEmpty(store: LocalStore): Promise<boolean> {
  const counts = await store.counts();
  if (counts.persons + counts.occasions + counts.transactions > 0) return false;
  return (await store.deletedCount()) === 0;
}

/**
 * Uploads this device's data unless Drive's newest copy came from another device and was never
 * seen here: then nothing is uploaded and the conflict is recorded for the user to settle. An
 * empty notebook uploads nothing and raises no conflict: an empty copy on top of Drive would hide
 * the real backup and, after `KEEP_BACKUPS` more, delete it.
 *
 * Two gates before any upload (offline-first): with no connection there is no attempt at all —
 * nothing is recorded, nothing is retried — and with nothing changed since the last backup there
 * is nothing to upload. The conflict check still runs first, so a manual backup still reports a
 * conflict and still refreshes the duplicate-folder flag.
 */
async function backupUnlessConflict(deps: BackupDeps, store: LocalStore): Promise<BackupResult> {
  const state = await readBackupState();
  if (await isEmpty(store)) {
    // Nothing to lose, so an old failure no longer matters; a missing permission still does.
    if (state.lastError && state.lastError !== 'permission' && state.lastError !== 'reconsent') {
      await writeBackupState(SUCCEEDED);
    }
    return { kind: 'nothing_to_save' };
  }
  if (!deps.isOnline()) return { kind: 'nothing_to_save' };
  const status = await driveStatus(deps, state);
  if (status.kind === 'conflict') {
    const { id: fileId, createdAt, persons, occasions, transactions } = status.latest;
    await writeBackupState({
      conflict: { fileId, createdAt, persons, occasions, transactions },
      lastError: null,
    });
    return { kind: 'conflict' };
  }
  if (!(await hasUnsavedChanges())) {
    // Drive answered and already has everything: an earlier failure is over (audit Dec 24, #10).
    if (state.lastError) await writeBackupState(SUCCEEDED);
    return { kind: 'nothing_to_save' };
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
  return !(await isEmpty(store));
}

/**
 * Google sign-in, asking for the email and Drive together (one consent screen). Keeps the account
 * whatever the user allowed: without Drive the sign-in still completes and the missing permission
 * is recorded, for Settings to offer once more. Nothing asks again on its own. True when Drive was
 * allowed.
 */
async function signIn(deps: BackupDeps): Promise<boolean> {
  const account = await deps.auth.link();
  const before = await readBackupState();
  await writeBackupState({
    ...EMPTY_BACKUP_STATE,
    linkedEmail: account.email,
    linkedName: account.name,
    linkedPhoto: account.photo,
    lastError: account.driveGranted ? null : 'permission',
  });
  await keepGoogleName(account.name, before.linkedName ?? before.signedOutName);
  return account.driveGranted;
}

/**
 * Links Google Drive (Google's screens), then backs up straight away, or records a conflict when
 * Drive already holds another device's data. Without Drive permission it only signs in.
 */
export function linkDrive(deps = defaultDeps()): Promise<BackupResult> {
  return exclusive(async () => {
    if (!(await signIn(deps))) return { kind: 'nothing_to_save' };
    return attempt(deps, async () => {
      const result = await backupUnlessConflict(deps, requireCurrentStore());
      if (result.kind !== 'nothing_to_save') return result;
      // An empty phone uploads nothing; a backup already on Drive is shown to the user first.
      return { kind: 'nothing_to_save', found: newestWithData(await deps.drive.list()) };
    });
  });
}

/**
 * Settings / backup screen "Turn on Google Drive backup": Google's consent screen once, then a
 * backup. Closing it (or leaving Drive unticked) changes nothing and asks nothing more.
 */
export function enableDrive(deps = defaultDeps()): Promise<BackupResult> {
  return exclusive(async () => {
    // No connection: Google's consent screen could not load anyway — the screen says so, and
    // the user taps again when online.
    requireOnline(deps);
    await deps.auth.reconsent();
    const { lastError } = await readBackupState();
    // The permission is there now: that run of failures is over (the backup below may start another).
    if (lastError === 'permission' || lastError === 'reconsent') await writeBackupState(SUCCEEDED);
    return attempt(deps, () => backupUnlessConflict(deps, requireCurrentStore()));
  });
}

/** The warning was shown: it comes back only at its next step (7, then 30 days). */
export async function markWarningShown(deps = defaultDeps()): Promise<void> {
  const state = await readBackupState();
  await writeBackupState({ warningsShown: warningsShownAt(state, deps.now()) });
}

/**
 * Keeps the Google name as the notebook's own display name, so Home still greets by name after
 * sign-out and a backup carries it. It fills an empty name, and at a new sign-in takes the place of
 * the earlier account's name (`replaces`); a name the user typed stays (phone test, Dec 26).
 */
async function keepGoogleName(name: string | null, replaces: string | null = null): Promise<void> {
  const store = currentStoreOrNull();
  const trimmed = name?.trim();
  if (!store || !trimmed) return;
  const profile = await store.profile();
  const current = profile.displayName?.trim();
  if (current && current !== replaces?.trim()) return;
  if (profile.displayName === trimmed) return;
  await store.setProfile({ ...profile, displayName: trimmed });
}

/**
 * The linked Google account as the app shows it (backup screen, Home), or null when not linked.
 * A link made before the name and photo were kept has neither: they are read once from Google,
 * silently; when that fails (offline, or the old grant lacks the profile scope) the email is shown.
 */
export async function linkedAccount(deps = defaultDeps()): Promise<GoogleAccount | null> {
  const state = await readBackupState();
  if (!state.linkedEmail) return null;
  const known = { email: state.linkedEmail, name: state.linkedName, photo: state.linkedPhoto };
  if (known.name !== null || known.photo !== null) {
    await keepGoogleName(known.name).catch(() => undefined);
    return known;
  }
  const fresh = await deps.auth.profile().catch(() => null);
  if (!fresh || fresh.email !== state.linkedEmail) return known;
  await writeBackupState({ linkedName: fresh.name, linkedPhoto: fresh.photo });
  await keepGoogleName(fresh.name).catch(() => undefined);
  return { ...known, name: fresh.name, photo: fresh.photo };
}

export function unlinkDrive(deps = defaultDeps()): Promise<void> {
  return exclusive(async () => {
    await deps.auth.unlink();
    const { linkedName } = await readBackupState();
    await writeBackupState({ ...EMPTY_BACKUP_STATE, signedOutName: linkedName });
  });
}

/**
 * "Delete account": Drive goes first, the "Nuqta" folder with every backup in it, then Google's
 * access ends and this phone's notebook and account are erased, so the app opens on the start
 * screen like a first run. When Drive can't be reached nothing changes on the phone and the error
 * shows: erasing here while the backups stay on Drive is not what the user asked for. Not linked,
 * or the linked account can't be read: only the phone is erased, and the sheet says that a backup
 * on Drive stays there.
 *
 * `driveToo` is what that sheet told the user. When the account read now says otherwise (the
 * Keystore failed, or answers again, since the sheet was drawn) nothing is deleted anywhere: the
 * sheet is read again and the user decides on what is true.
 */
export function deleteAccount(
  driveToo: boolean,
  deps = defaultDeps(),
  erase: () => Promise<void> = eraseDevice,
) {
  return exclusive(async () => {
    try {
      const linked = Boolean((await readBackupState()).linkedEmail);
      if (linked !== driveToo) {
        throw new BackupError('generic', new Error('linked account changed under the sheet'));
      }
      if (linked) {
        await withConsent(deps, () => deps.drive.removeFolder());
        await deps.auth.unlink();
      }
      await erase();
    } catch (e) {
      const error = toBackupError(e);
      reportUnexpected(error);
      throw error;
    }
  });
}

/** "Back up now". */
export function backupNow(deps = defaultDeps()): Promise<BackupResult> {
  return exclusive(async () => {
    requireOnline(deps);
    return attempt(deps, () =>
      withConsent(deps, () => backupUnlessConflict(deps, requireCurrentStore())),
    );
  });
}

/**
 * On leaving the app: only when linked, changed since the last backup and not too soon. Without
 * Drive permission it still runs, and records the failed attempt ("needs permission").
 */
export function autoBackupIfDue(deps = defaultDeps()): Promise<BackupResult | null> {
  return exclusive(async () => {
    const store = currentStoreOrNull();
    const state = await readBackupState();
    if (!store || !state.linkedEmail || state.conflict) return null;
    // A last backup "in the future" is a clock that was wrong, not a recent backup: it stopped the
    // automatic ones for as long as the clock had been ahead (audit Dec 24, #1).
    const since = state.lastSuccessAt === null ? Infinity : deps.now() - state.lastSuccessAt;
    if (since >= 0 && since < AUTO_BACKUP_GAP_MS) return null;
    if ((await store.changeStamp()) === state.lastStamp) return null;
    return attempt(deps, () => backupUnlessConflict(deps, store)).catch(() => null);
  });
}

/**
 * Failures that clear up by themselves: no connection, or Drive or Play Services answering badly
 * for a moment. The others wait for the user (permission, a full Drive, a full phone). A bug
 * ('generic') is never retried automatically: it would only fail again, and its banner already
 * reports it.
 */
const RETRY_ON_RETURN: ReadonlySet<BackupErrorCode> = new Set(['offline', 'unavailable', 'busy']);
export const clearsByItself = (code: BackupErrorCode | null): boolean =>
  code !== null && RETRY_ON_RETURN.has(code);

/**
 * Increasing waits between automatic retries of a failed backup: one minute, then five minutes,
 * then no more until the user comes back or the connection returns. A retry while offline polls
 * for the connection again after `OFFLINE_RETRY_POLL_MS` — one OS network-state read, no network.
 * Five minutes, not one (review Dec 23, item 12): the app coming back to the front retries at once
 * anyway, so a shorter poll only wakes the phone more often while Home is open offline.
 */
export const BACKOFF_DELAYS_MS = [60 * 1000, 5 * 60 * 1000] as const;
export const OFFLINE_RETRY_POLL_MS = 5 * 60 * 1000;
let consecutiveRetryFailures = 0;
let nextRetryAt = -Infinity;
let retrying: Promise<BackupResult | null> | null = null;
/** The last connectivity a retry saw (null = never checked): offline → online starts over. */
let lastOnline: boolean | null = null;

/** How long until the next retry; a wait longer than any backoff is a clock moved back: none. */
function retryWaitMs(now: number): number {
  if (nextRetryAt === Infinity) return Infinity;
  const wait = nextRetryAt - now;
  return wait > Math.max(...BACKOFF_DELAYS_MS) ? 0 : Math.max(0, wait);
}

function resetBackoff(): void {
  consecutiveRetryFailures = 0;
  nextRetryAt = -Infinity;
}

/**
 * How long Home waits before trying the failed backup again, or null when no retry is due: the
 * failure does not clear by itself, or the backoff is spent. While offline the wait is the
 * connectivity poll, so a retry is never scheduled into a dead connection.
 */
export function nextRetryDelayMs(
  lastError: BackupErrorCode | null,
  now: number,
  online: boolean,
): number | null {
  if (!clearsByItself(lastError)) return null;
  if (nextRetryAt === Infinity) return null;
  if (!online) return OFFLINE_RETRY_POLL_MS;
  return retryWaitMs(now);
}

/**
 * The app is on screen again (or just opened) after a backup failed for a reason that clears by
 * itself: tries once more, before Home decides on its warning. An automatic backup runs as the app
 * leaves the screen, where Android may already have cut its network (battery saver, background
 * data off, the app frozen), so its "no internet" is often stale by the time the user is back.
 * With nothing left to upload the failure is simply cleared. Resolves null when nothing was
 * uploaded (nothing to try, nothing to upload, or the retry failed, recorded as a failed attempt).
 *
 * Offline is not a retry: no attempt is made, nothing is recorded, and the backoff does not
 * advance — the failure stays as it was until the connection is back. A retryable failure waits
 * longer each time (one minute, then five), then stops until the user comes back or the
 * connection returns.
 */
export function retryFailedBackup(deps = defaultDeps()): Promise<BackupResult | null> {
  if (retrying) return retrying;
  const run = exclusive(async () => {
    const store = currentStoreOrNull();
    const state = await readBackupState();
    if (!store || !state.linkedEmail || state.conflict) return null;
    if (!clearsByItself(state.lastError)) return null;
    if (!deps.isOnline()) {
      lastOnline = false;
      return null;
    }
    if (lastOnline === false) resetBackoff(); // the connection is back: the waits start over
    lastOnline = true;
    if (retryWaitMs(deps.now()) > 0) return null;
    // Drive already has everything (nothing changed since the last backup, or the notebook is
    // empty): there is nothing to upload, so that failure no longer matters.
    if (!(await hasUnsavedChanges())) {
      await writeBackupState(SUCCEEDED);
      resetBackoff();
      return null;
    }
    try {
      return await attempt(deps, () => backupUnlessConflict(deps, store));
    } catch (e) {
      if (clearsByItself(toBackupError(e).code)) {
        consecutiveRetryFailures += 1;
        nextRetryAt =
          consecutiveRetryFailures <= BACKOFF_DELAYS_MS.length
            ? deps.now() + BACKOFF_DELAYS_MS[consecutiveRetryFailures - 1]
            : Infinity;
      }
      return null;
    }
  }).finally(() => {
    if (retrying === run) retrying = null;
  });
  retrying = run;
  return run;
}

/**
 * The app came back to the front: the waits start over, so a failure whose retries were spent is
 * tried at once, then after one and five minutes again. Only the waits: which failures are tried
 * again at all is still `clearsByItself`.
 */
export function retryOnReturn(deps = defaultDeps()): Promise<BackupResult | null> {
  resetBackoff();
  return retryFailedBackup(deps);
}

/**
 * Conflict choice "keep this device's copy": uploads it as the newest backup. An empty notebook
 * uploads nothing (it would bury the real backup); the conflict is cleared and Drive's backup
 * stays restorable.
 */
export function keepThisDevice(deps = defaultDeps()): Promise<DriveBackup | null> {
  return exclusive(async () => {
    requireOnline(deps);
    return attempt(deps, () =>
      withConsent(deps, async () => {
        const store = requireCurrentStore();
        if (await isEmpty(store)) {
          await writeBackupState({ conflict: null, lastError: null });
          return null;
        }
        // ("Keep mine" re-uploads by design even when nothing changed since the last backup:
        // the upload is what makes this device's copy the newest on Drive, so the change gate
        // does not apply here — only the connectivity gate above does. Offline, the conflict
        // stays for the user to settle when the connection is back.)
        return upload(deps, store);
      }),
    );
  });
}

/** A backup of a notebook that was used (one where everything was later deleted included). */
function holdsData(backup: DriveBackup): boolean {
  return backup.persons + backup.occasions + backup.transactions + backup.deleted > 0;
}

/** Drive's newest backup that holds data (an empty copy on top never hides an older real one). */
function newestWithData(all: DriveBackup[]): DriveBackup | null {
  return all.find(holdsData) ?? null;
}

async function latestBackup(deps: BackupDeps): Promise<DriveBackup> {
  const latest = newestWithData(await deps.drive.list());
  if (!latest) throw new BackupError('not_found');
  return latest;
}

/**
 * The backup "Restore from Google Drive" would bring back: Drive's newest backup that holds data,
 * unless this device already holds it or something newer (its own last backup, restore or merge
 * is on top). Otherwise null, and the backup screen hides the button.
 *
 * It is also where the backup screen learns that Drive changed behind this phone: the last backup
 * is gone (`forgetLostBackup`), or the permission was taken back, which is recorded so the screen
 * offers to turn Drive on again. Any other failure changes nothing.
 */
export async function findRestorableBackup(deps = defaultDeps()): Promise<DriveBackup | null> {
  let all: DriveBackup[];
  try {
    all = await deps.drive.list();
    // In the queue: a backup that is uploading now finishes first, and its new file is the one asked about.
    await exclusive(() => forgetLostBackup(deps, all));
  } catch (e) {
    if (needsPermission(e)) {
      const { code } = e as BackupError;
      await exclusive(async () => {
        const { kind } = backupHealth(await readBackupState());
        // Signed out meanwhile, or already known: nothing to record.
        if (kind === 'unlinked' || kind === 'needs_sign_in' || kind === 'needs_permission') return;
        await recordFailure(deps, code);
      });
    }
    throw e;
  }
  const state = await readBackupState();
  if (all[0] && all[0].id === state.lastSyncedFileId) return null;
  const latest = newestWithData(all);
  return latest && latest.id !== state.lastSyncedFileId ? latest : null;
}

/**
 * Replaces this device's data with Drive's newest backup that holds data. Returns the store. Not a
 * backup run: a failure is shown by the screen that asked and leaves the backup state alone; a
 * success means this device matches a backup on Drive.
 */
export function restoreLatest(deps = defaultDeps()): Promise<LocalStore> {
  return exclusive(async () => {
    try {
      // Only the Drive reads may ask for consent; replacing the store runs once.
      const { latest } = await withConsent(deps, async () => {
        const found = await latestBackup(deps);
        await deps.drive.download(found);
        return { latest: found };
      });
      const stagedSkipped = await stageIncomingFile();
      // A restore takes the whole staged copy: drop the rows a merge would skip first.
      stagedSkipped.push(
        ...(await dropInvalidIncomingRows().catch(async (e) => {
          await discardIncoming();
          throw e;
        })),
      );
      const store = await replaceWithIncoming().catch(async (e) => {
        await discardIncoming();
        throw e;
      });
      if (stagedSkipped.length > 0) reportSkippedRows(stagedSkipped);
      // A backup made before the name was kept has none: fill it from the linked Google account
      // now, before the screens read the profile again (otherwise the name row showed the empty
      // placeholder until the next start filled it).
      await keepGoogleName((await readBackupState()).linkedName).catch(() => undefined);
      await writeBackupState({
        lastSyncedFileId: latest.id,
        lastSuccessAt: latest.createdAt,
        lastStamp: await store.changeStamp(),
        conflict: null,
        // A restore replaces the store, so a previous merge's skipped rows no longer apply —
        // only the rows this restore's staging dropped, if any.
        lastMergeSkipped:
          stagedSkipped.length > 0 ? { ...summarizeSkipped(stagedSkipped), restored: true } : null,
        ...SUCCEEDED,
      });
      return store;
    } catch (e) {
      const error = toBackupError(e);
      reportUnexpected(error);
      throw error;
    }
  });
}

/**
 * Merges Drive's newest backup that holds data into this device's, then backs up the result.
 * Null when nothing was uploaded: the merge changed nothing and this device
 * already holds everything Drive has — then the device is marked in sync with that backup and
 * the conflict clears, instead of uploading a redundant copy.
 */
export function mergeWithLatest(deps = defaultDeps()): Promise<DriveBackup | null> {
  return exclusive(async () => {
    requireOnline(deps);
    return attempt(deps, async () => {
      const store = requireCurrentStore();
      const latest = await withConsent(deps, async () => {
        const found = await latestBackup(deps);
        await deps.drive.download(found);
        return found;
      });
      const stagedSkipped = await stageIncomingFile();
      let changed: boolean;
      let mergeSkipped: SkippedRow[];
      try {
        ({ changed, skipped: mergeSkipped } = await mergeIncoming(store));
      } catch (e) {
        await discardIncoming();
        throw e;
      }
      // Rows dropped while migrating the staged copy are reported together with the rows the
      // merge itself skipped: the two sets are disjoint (the merge never sees a dropped row),
      // and the note shows their total.
      const skipped = [...stagedSkipped, ...mergeSkipped];
      if (skipped.length > 0) reportSkippedRows(skipped);
      // The summary is written even when nothing was skipped (null clears an older note); it is
      // the merge's own record, independent of whether an upload follows.
      await writeBackupState({ lastMergeSkipped: summarizeSkipped(skipped) });
      if (!changed && !(await hasUnsavedChanges())) {
        await writeBackupState({
          lastSyncedFileId: latest.id,
          lastSuccessAt: latest.createdAt,
          lastStamp: await store.changeStamp(),
          conflict: null,
          ...SUCCEEDED,
        });
        return null;
      }
      return upload(deps, store);
    });
  });
}

/**
 * Start screen after the app was stopped on "Backup found": already signed in, not started yet.
 * Reads Drive's newest backup that holds data again, with no Google screen, so the start screen
 * can offer it once more. Null when not linked, without Drive permission, or when Drive can't be
 * read now (the welcome screen then shows as usual).
 */
export function findStartBackup(deps = defaultDeps()): Promise<DriveBackup | null> {
  return exclusive(async () => {
    const state = await readBackupState();
    if (!state.linkedEmail || state.lastError === 'permission') return null;
    try {
      return newestWithData(await deps.drive.list());
    } catch {
      return null;
    }
  });
}

/**
 * Start screen: signs in to Google, then reads the newest backup that holds data (no upload).
 * Without Drive permission the sign-in stands and there is nothing to read: null.
 */
export function linkForRestore(deps = defaultDeps()): Promise<DriveBackup | null> {
  return exclusive(async () => {
    try {
      if (!(await signIn(deps))) return null;
      return newestWithData(await deps.drive.list());
    } catch (e) {
      const error = toBackupError(e);
      reportUnexpected(error);
      throw error;
    }
  });
}
