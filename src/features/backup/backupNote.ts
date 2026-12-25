import type { TFunction } from 'i18next';

import { calendarDaysBetween, formatLocalDate, formatTime } from '@/lib/dates';
import { backupHealth } from '@/services/backup/backupHealth';
import type { BackupState } from '@/services/backup/deviceState';

/**
 * `ok` green, `stale` amber (something here is not on Drive, or needs a look), `failed` red. The icon
 * only; the text stays muted.
 */
export type BackupNoteTone = 'ok' | 'stale' | 'failed';

export interface BackupNote {
  tone: BackupNoteTone;
  text: string;
  /** The last backup's date as the Settings row shows it: shorter where its cloud says the rest. */
  short?: string;
}

/** Past this many days the note gives the date instead of "N days ago". */
const RELATIVE_UP_TO_DAYS = 7;

/**
 * The line under the name at the top of Settings (owner, Dec 18): when the last backup was, in
 * relative words, or that it failed (the Account screen has the retry). Null when there is nothing to
 * say: no Google account, or linked with nothing backed up and nothing failed. Missing Drive
 * permission counts as failed: its retry is Google's consent. A merge or restore that skipped rows
 * shows that instead of the date (amber).
 *
 * `unsaved`: this device has data Drive does not have yet. Only that makes the date amber, never its
 * age: a month with nothing new is still fully backed up (Zaki, Dec 25).
 */
export function backupNote(
  t: TFunction,
  state: BackupState,
  now: number,
  language: string,
  unsaved: boolean,
): BackupNote | null {
  const health = backupHealth(state);
  if (health.kind === 'needs_sign_in') {
    return { tone: 'failed', text: t('backup:note.signInAgain') };
  }
  if (health.kind === 'failing' || health.kind === 'needs_permission') {
    return { tone: 'failed', text: t('backup:note.failed') };
  }
  if (health.kind !== 'healthy') return null;

  // The last merge or restore skipped rows: the backup is healthy, but some of its rows did not come over.
  // Amber — and it takes precedence over the date, since it needs the user.
  if (state.lastMergeSkipped && state.lastMergeSkipped.total > 0) {
    const { total, invalid, orphaned, restored } = state.lastMergeSkipped;
    return {
      tone: 'stale',
      text: restored
        ? t('backup:note.restoreSkipped', { total, invalid, orphaned })
        : t('backup:note.mergeSkipped', { total, invalid, orphaned }),
    };
  }

  return {
    tone: unsaved ? 'stale' : 'ok',
    text: lastBackupText(t, health.at, now, language),
    short: lastBackupText(t, health.at, now, language, true),
  };
}

/** When the last backup was, in relative words: also the line in the Account screen's sync card. */
export function lastBackupText(
  t: TFunction,
  at: number,
  now: number,
  language: string,
  short = false,
): string {
  const say = (when: 'today' | 'yesterday' | 'twoDays' | 'days' | 'date', values = {}) => {
    const key = short ? (`short.${when}` as const) : when;
    return t(`backup:note.${key}`, values);
  };
  const days = calendarDaysBetween(at, now);
  if (days === 0) return say('today', { time: formatTime(at, language) });
  if (days === 1) return say('yesterday', { time: formatTime(at, language) });
  if (days === 2) return say('twoDays');
  if (days <= RELATIVE_UP_TO_DAYS) return say('days', { days });
  return say('date', { date: formatLocalDate(at, language) });
}
