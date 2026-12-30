/**
 * When the backup reminders go off (1.2.0, Zaki Dec 26: "كل 7 ايام"): every 7 days from the first
 * change that Drive doesn't have yet, until a backup takes it. Pure, so the app and the tests read
 * the same answer.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const REMINDER_EVERY_DAYS = 7;

/**
 * How many reminders are booked ahead. The app books them again on every start and every time it
 * goes to the background, so this only covers a phone where Nuqta isn't opened for a long time:
 * 8 × 7 days is about two months, then it stops until the next opening.
 */
export const REMINDERS_AHEAD = 8;

/**
 * Debug builds only: `EXPO_PUBLIC_BACKUP_REMINDER_MINUTES=1` makes each 7-day step one minute, so a
 * phone test doesn't wait a week. Ignored in release builds.
 */
export function reminderStepMs(): number {
  const minutes = __DEV__ ? Number(process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES) : NaN;
  if (Number.isFinite(minutes) && minutes > 0) return minutes * 60 * 1000;
  return REMINDER_EVERY_DAYS * DAY_MS;
}

/** Why the notebook isn't backed up, which decides the reminder's words and where a tap goes. */
export type ReminderKind =
  /** No Google account linked: the notebook is only on this phone. */
  | 'unlinked'
  /** Linked, and the last backup failed. */
  | 'failing'
  /** Linked, nothing failed, but these changes haven't gone to Drive yet. */
  | 'pending';

export interface BookedReminder {
  /** Its own id, so booking again replaces it instead of adding a second one. */
  id: string;
  at: number;
  /** The days counted in its title: 7, 14, 21… */
  days: number;
}

export const reminderId = (step: number) => `backup-reminder-${step}`;

/**
 * The next `REMINDERS_AHEAD` reminders after `now`, counted from `since` (7, 14, 21… days after it).
 * Their ids are the slots 1…8, so booking again replaces the same eight. A `since` in the future (a
 * wrong clock) counts as now.
 */
export function bookedReminders(
  since: number,
  now: number,
  step: number = reminderStepMs(),
): BookedReminder[] {
  const start = Math.min(since, now);
  const first = Math.floor((now - start) / step) + 1;
  const out: BookedReminder[] = [];
  for (let i = 0; i < REMINDERS_AHEAD; i++) {
    const k = first + i;
    out.push({ id: reminderId(i + 1), at: start + k * step, days: k * REMINDER_EVERY_DAYS });
  }
  return out;
}
