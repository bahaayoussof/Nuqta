import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

/**
 * What Android holds for Nuqta: the booked reminder, the one on screen and the daily check.
 * Taking them away needs nothing from the notebook, so "Delete account" (eraseDevice.ts) can use
 * this without loading the backup service, which loads it.
 */

/** The daily check for a new version (updateCheckTask.ts). */
export const UPDATE_CHECK_TASK = 'nuqta-update-check';

/**
 * The id a reminder is booked under. Android keeps one booking for each id, and shows a notification
 * in place of the one on screen only when their ids are the same. None of our code runs when one
 * comes with the app closed, so two ids would put two on screen: only one reminder is booked at a
 * time, under the id of the one on screen (spec 020, FR-012).
 */
export const REMINDER_ID = 'backup-reminder-1';

/** 1.2.0 booked eight at once, `backup-reminder-1` to `-8`: a phone that updates still holds them. */
const REMINDER_IDS: readonly string[] = Array.from(
  { length: 8 },
  (_, i) => `backup-reminder-${i + 1}`,
);

let turn: Promise<unknown> = Promise.resolve();

/**
 * One change to the bookings at a time. Several things ask for one (leaving, coming back, a backup
 * that ended), and two at once could book a reminder that the other had just cancelled.
 */
export function inTurn<T>(change: () => Promise<T>): Promise<T> {
  const next = turn.then(change);
  turn = next.catch(() => undefined);
  return next;
}

export async function cancelBookedReminders(): Promise<void> {
  await Promise.all(
    REMINDER_IDS.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined),
    ),
  );
}

/** The ids of the reminders still to come. Null when Android can't say. */
export async function bookedReminderIds(): Promise<string[] | null> {
  const booked = await Notifications.getAllScheduledNotificationsAsync().catch(() => null);
  return booked && booked.map((n) => n.identifier).filter((id) => REMINDER_IDS.includes(id));
}

/** The reminders on screen, the newest first. Nothing when Android can't say. */
async function shownReminders(): Promise<string[]> {
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  return shown
    .filter((n) => REMINDER_IDS.includes(n.request.identifier))
    .sort((a, b) => b.date - a.date)
    .map((n) => n.request.identifier);
}

async function dismiss(ids: readonly string[]): Promise<void> {
  await Promise.all(
    ids.map((id) => Notifications.dismissNotificationAsync(id).catch(() => undefined)),
  );
}

/** Nothing to remind about any more: the coming reminder goes, and the one still on screen. */
export async function removeReminders(): Promise<void> {
  await cancelBookedReminders();
  await dismiss(await shownReminders());
}

/**
 * The id of the reminder on screen, for the next one to take its place. What 1.2.0 booked can have
 * put several there: only the newest stays.
 */
export async function keepNewestReminder(): Promise<string | undefined> {
  const [newest, ...older] = await shownReminders();
  await dismiss(older);
  return newest;
}

export async function stopUpdateCheck(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(UPDATE_CHECK_TASK)) {
    await BackgroundTask.unregisterTaskAsync(UPDATE_CHECK_TASK);
  }
}

/**
 * "Delete account": nothing may come, or stay on screen, about a notebook that is gone. It waits
 * for a booking under way, and forgets the last tap, which would open its screen in the next
 * notebook. Never throws: the erase goes on either way.
 */
export function eraseNotifications(): Promise<void> {
  return inTurn(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
    await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
    forgetLastTap();
    await stopUpdateCheck().catch(() => undefined);
  });
}

/** Android's side keeps the last tap until told: a screen opened from it must not open twice. */
export function forgetLastTap(): void {
  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // Not available here (tests, older native side).
  }
}
