// What the Settings backup row and the backup warning say, from the device's backup state. Pure:
// the screens and the tests read the same answers.
import type { BackupState } from './deviceState';
import type { BackupErrorCode } from './errors';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The warning shows when backups start failing, again after 7 days, and a last time after 30. */
export const WARNING_AFTER_DAYS = [0, 7, 30] as const;

const isPermission = (code: BackupErrorCode | null) =>
  code === 'permission' || code === 'reconsent';

export type BackupHealth =
  | { kind: 'unlinked' }
  /** Was linked, but the account can't be read from the Keystore: backups wait for a new sign-in. */
  | { kind: 'needs_sign_in' }
  /** Signed in, but Google's Drive permission is missing: one tap opens the consent screen. */
  | { kind: 'needs_permission' }
  | { kind: 'failing'; at: number; reason: BackupErrorCode }
  | { kind: 'healthy'; at: number }
  /** Linked, nothing backed up yet and nothing failed (an empty notebook). */
  | { kind: 'none' };

export function backupHealth(state: BackupState): BackupHealth {
  if (state.linkLost) return { kind: 'needs_sign_in' };
  if (!state.linkedEmail) return { kind: 'unlinked' };
  if (isPermission(state.lastError)) return { kind: 'needs_permission' };
  if (state.lastError && state.lastAttemptAt !== null) {
    return { kind: 'failing', at: state.lastAttemptAt, reason: state.lastError };
  }
  if (state.lastSuccessAt !== null) return { kind: 'healthy', at: state.lastSuccessAt };
  return { kind: 'none' };
}

/** The short reason after "last attempt failed: {date} —" (backup:reasons). */
export function reasonKey(code: BackupErrorCode): string {
  if (isPermission(code)) return 'backup:reasons.permission';
  if (code === 'offline') return 'backup:reasons.offline';
  if (code === 'drive_full') return 'backup:reasons.driveFull';
  if (code === 'storage_full') return 'backup:reasons.storageFull';
  if (code === 'orphaned_references') return 'backup:reasons.orphanedReferences';
  if (code === 'invalid_data') return 'backup:reasons.invalidData';
  if (code === 'generic') return 'backup:reasons.generic';
  return 'backup:reasons.drive';
}

export type BackupWarning = 'permission' | 'offline' | 'drive' | 'error';

/** Which warning a failure shows. */
export function warningFor(code: BackupErrorCode): BackupWarning {
  if (isPermission(code)) return 'permission';
  if (code === 'offline') return 'offline';
  // An unexpected failure is neither "no internet" nor a Drive error: it gets its own banner.
  if (code === 'generic') return 'error';
  return 'drive';
}

/** How long backups have been failing; a start in the future (a wrong clock) counts as just now. */
const failingFor = (state: BackupState, now: number) =>
  Math.max(0, now - (state.failingSince ?? now));

/** The warning due now, or null: only while backups fail, and once per 0 / 7 / 30-day step. */
export function dueWarning(state: BackupState, now: number): BackupWarning | null {
  if (!state.linkedEmail || !state.lastError || state.failingSince === null) return null;
  const step = WARNING_AFTER_DAYS[state.warningsShown];
  if (step === undefined || failingFor(state, now) < step * DAY_MS) return null;
  return warningFor(state.lastError);
}

/**
 * `warningsShown` after a warning was shown at `now`: every step already reached counts, so a
 * phone opened on day 40 shows one warning, not the 7-day and the 30-day one on two launches.
 */
export function warningsShownAt(state: BackupState, now: number): number {
  const elapsed = failingFor(state, now);
  return WARNING_AFTER_DAYS.filter((days) => elapsed >= days * DAY_MS).length;
}
