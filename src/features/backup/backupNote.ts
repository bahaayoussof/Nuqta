import type { TFunction } from 'i18next';

import { calendarDaysBetween, formatLocalDate, formatTime } from '@/lib/dates';
import { backupHealth } from '@/services/backup/backupHealth';
import type { BackupState } from '@/services/backup/deviceState';

/** `ok` green, `stale` amber, `failed` red (the icon only; the text stays muted). */
export type BackupNoteTone = 'ok' | 'stale' | 'failed';

export interface BackupNote {
  tone: BackupNoteTone;
  text: string;
}

/** From this many calendar days the last backup reads as old (amber). */
export const STALE_AFTER_DAYS = 3;
/** Past this many days the note gives the date instead of "N days ago". */
const RELATIVE_UP_TO_DAYS = 7;

/**
 * The note above the Settings Account card (owner, Dec 18): when the last backup was, in relative
 * words, or that it failed (tap to retry). Null when there is nothing to say: no Google account,
 * or linked with nothing backed up and nothing failed. Missing Drive permission counts as failed:
 * its retry is Google's consent. A merge or restore that skipped rows shows that instead of the date (amber).
 */
export function backupNote(
  t: TFunction,
  state: BackupState,
  now: number,
  language: string,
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
  // Amber, like an old backup — and it takes precedence over the date, since it needs the user.
  if (state.lastMergeSkipped && state.lastMergeSkipped.total > 0) {
    const { total, invalid, orphaned, restored } = state.lastMergeSkipped;
    return {
      tone: 'stale',
      text: restored
        ? t('backup:note.restoreSkipped', { total, invalid, orphaned })
        : t('backup:note.mergeSkipped', { total, invalid, orphaned }),
    };
  }

  return lastBackupNote(t, health.at, now, language);
}

/** When the last backup was, in relative words: also the line in the Account screen's sync card. */
export function lastBackupNote(
  t: TFunction,
  at: number,
  now: number,
  language: string,
): BackupNote {
  const days = calendarDaysBetween(at, now);
  const tone: BackupNoteTone = days >= STALE_AFTER_DAYS ? 'stale' : 'ok';
  if (days === 0) {
    return { tone, text: t('backup:note.today', { time: formatTime(at, language) }) };
  }
  if (days === 1) {
    return { tone, text: t('backup:note.yesterday', { time: formatTime(at, language) }) };
  }
  if (days === 2) return { tone, text: t('backup:note.twoDays') };
  if (days <= RELATIVE_UP_TO_DAYS) return { tone, text: t('backup:note.days', { days }) };
  return { tone, text: t('backup:note.date', { date: formatLocalDate(at, language) }) };
}
