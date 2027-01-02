import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { REMINDERS_AHEAD, reminderId } from './backupReminder';

/**
 * What Android holds for Nuqta: the booked reminders, the ones on screen and the daily check.
 * Taking them away needs nothing from the notebook, so "Delete account" (eraseDevice.ts) can use
 * this without loading the backup service, which loads it.
 */

/** The daily check for a new version (updateCheckTask.ts). */
export const UPDATE_CHECK_TASK = 'nuqta-update-check';

const REMINDER_IDS: readonly string[] = Array.from({ length: REMINDERS_AHEAD }, (_, i) =>
  reminderId(i + 1),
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

/** Nothing to remind about any more: the coming reminders go, and any still on screen. */
export async function removeReminders(): Promise<void> {
  await cancelBookedReminders();
  await dismiss(await shownReminders());
}

/**
 * Leaves one reminder on screen. Each has its own id, or Android couldn't hold eight, so a phone
 * where Nuqta isn't opened shows a second one beside the first. Android runs none of our code when
 * one comes: the older one goes at the next daily check, or when the app is next opened.
 */
export async function keepNewestReminder(): Promise<void> {
  await dismiss((await shownReminders()).slice(1));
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
