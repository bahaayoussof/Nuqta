import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { loadLanguage } from '@/features/settings/language';
import {
  apkUpdatesEnabled,
  installedVersion,
  isNewer,
  pickRelease,
  RELEASES_TIMEOUT_MS,
  RELEASES_URL,
  type ApkRelease,
} from '@/features/updates/apkUpdate';
import { withTimeout } from '@/lib/timeout';

import { reminderTestStepMs } from './backupReminder';
import { stopUpdateCheck, UPDATE_CHECK_TASK } from './bookings';
import { loadNotificationPrefs, saveNotificationPrefs } from './notificationPrefs';
import { continueReminders, notificationsActive, postUpdateNotification } from './notifications';

/**
 * The background check for a new APK (1.2.0): Android runs it about once a day while the app is
 * closed (WorkManager), and it posts "Nuqta X is available" once per version. Android decides when
 * it runs: it can come hours late, and on phones that stop apps in the background (battery saver,
 * some makers' own settings) not until Nuqta is opened, when Home's card shows it anyway.
 *
 * Defined when the JS starts (index.ts imports this file first), because Android may start the JS
 * just to run it, with no screen. It is the only code of ours that runs while the app is closed, so
 * it also books the next backup reminder once one has come (`continueReminders`).
 */

/** About once a day; Android treats it as the least wait, not a timetable. */
export const UPDATE_CHECK_MINUTES = 24 * 60;

/** With the debug setting that makes 7 days a few minutes, the check has to come between two. */
const checkEveryMinutes = () => (reminderTestStepMs() === null ? UPDATE_CHECK_MINUTES : 1);

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION=1` lets the check run in a debug build
 * and counts the installed version as 0.0.0, so the newest release always looks new. Ignored in
 * release builds.
 */
export const testingUpdateNotification = (): boolean =>
  __DEV__ && process.env.EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION === '1';

async function newestRelease(): Promise<ApkRelease | null> {
  try {
    return await withTimeout(RELEASES_TIMEOUT_MS, async (signal) => {
      const res = await fetch(RELEASES_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return pickRelease(await res.json());
    });
  } catch {
    return null;
  }
}

/**
 * One run: with the switch on and notifications allowed, looks for a newer APK and posts it if this
 * version wasn't announced yet (by a notification, or by Home's card while the app was open).
 * Never throws: a failed run just waits for the next one.
 */
export async function runUpdateCheck(): Promise<void> {
  const testing = testingUpdateNotification();
  if (!testing && !apkUpdatesEnabled()) return;
  if (!(await notificationsActive())) return;
  const release = await newestRelease();
  const installed = testing ? '0.0.0' : installedVersion();
  if (!release || !installed || !isNewer(release.version, installed)) return;
  const prefs = await loadNotificationPrefs();
  if (prefs.lastUpdateVersion === release.version) return;
  await loadLanguage();
  await postUpdateNotification(release.version, release.size);
  await saveNotificationPrefs({ lastUpdateVersion: release.version });
}

TaskManager.defineTask(UPDATE_CHECK_TASK, async () => {
  try {
    await continueReminders().catch(() => undefined);
    await runUpdateCheck();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Starts the daily check while notifications are on, and stops it otherwise. Never throws. */
export async function syncUpdateCheck(active: boolean): Promise<void> {
  try {
    if (!active) {
      await stopUpdateCheck();
    } else if (!(await TaskManager.isTaskRegisteredAsync(UPDATE_CHECK_TASK))) {
      await BackgroundTask.registerTaskAsync(UPDATE_CHECK_TASK, {
        minimumInterval: checkEveryMinutes(),
      });
    }
  } catch {
    // No background tasks on this phone (or in a test): Home's card still shows a new version.
  }
}

/** Debug builds with the test flag: runs the background check now, to try it on a phone. */
export function runUpdateCheckForTesting(): void {
  if (!testingUpdateNotification()) return;
  void BackgroundTask.triggerTaskWorkerForTestingAsync().catch(() => undefined);
}
