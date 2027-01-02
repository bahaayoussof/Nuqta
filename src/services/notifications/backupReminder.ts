/**
 * When the backup reminders go off: in the evening, at 20:00 on the phone's clock, counted in days
 * from the first change that Drive doesn't have yet, until a backup takes it (spec 020). With a
 * Google account linked, every 7 days (1.2.0, Zaki Dec 26: "كل 7 ايام"). With none, every 7 days
 * for the first 3 and then every 30, so someone who doesn't want Drive isn't asked every week (Zaki,
 * Jan 2). Pure, so the app and the tests read the same answer.
 */

export const REMINDER_EVERY_DAYS = 7;
export const REMINDER_HOUR = 20;

/** With no account linked: this many weekly reminders, and then one every `MONTH_DAYS`. */
export const WEEKLY_WHILE_UNLINKED = 3;
export const MONTH_DAYS = 30;

/**
 * How many reminders are booked ahead. The app books them again on every start and every time it
 * goes to the background, so this only covers a phone where Nuqta isn't opened for a long time:
 * 8 × 7 days is about two months (about six with no account linked), then it stops until the next
 * opening.
 */
export const REMINDERS_AHEAD = 8;

/**
 * Debug builds only: `EXPO_PUBLIC_BACKUP_REMINDER_MINUTES=1` makes each 7 days one minute (and 30
 * days a little over 4), with no waiting for 20:00, so a phone test doesn't take a week. Null in
 * release builds, which ignore it.
 */
export function reminderTestStepMs(): number | null {
  const minutes = __DEV__ ? Number(process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES) : NaN;
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60 * 1000 : null;
}

/** Why the notebook isn't backed up, which decides the reminder's words and how often it comes. */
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

/** Released builds booked under these ids too, so a phone that updates replaces what it holds. */
export const reminderId = (step: number) => `backup-reminder-${step}`;

/** How many days after the first change the n-th reminder comes (n from 1). */
function reminderDays(n: number, kind: ReminderKind): number {
  const weekly = kind === 'unlinked' ? Math.min(n, WEEKLY_WHILE_UNLINKED) : n;
  return weekly * REMINDER_EVERY_DAYS + (n - weekly) * MONTH_DAYS;
}

/**
 * 20:00 on the day `days` after `since`. Built from the calendar day, not by adding hours, so it
 * stays 20:00 across a clock change, and a change made at 23:00 is reminded about at 20:00 too.
 */
function eveningAfter(since: number, days: number): number {
  const day = new Date(since);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, REMINDER_HOUR).getTime();
}

/**
 * The next `REMINDERS_AHEAD` reminders after `now`, counted from `since`. Their ids are the slots
 * 1…8, so booking again replaces the same eight. A `since` in the future (a wrong clock) counts as
 * now.
 */
export function bookedReminders(
  since: number,
  now: number,
  kind: ReminderKind,
  testStepMs: number | null = reminderTestStepMs(),
): BookedReminder[] {
  const start = Math.min(since, now);
  const out: BookedReminder[] = [];
  for (let n = 1; out.length < REMINDERS_AHEAD; n++) {
    const days = reminderDays(n, kind);
    const at =
      testStepMs === null
        ? eveningAfter(start, days)
        : start + (days / REMINDER_EVERY_DAYS) * testStepMs;
    if (at > now) out.push({ id: reminderId(out.length + 1), at, days });
  }
  return out;
}
