import { apkUpdatesEnabled, checkApkUpdate, useApkUpdate } from './apkUpdate';
import { updateInBackground, updatesEnabled, useAppUpdate } from './appUpdate';

/** Whether this build can look for updates at all: a debug build and Metro can't. */
export const canCheckForUpdates = () => updatesEnabled() || apkUpdatesEnabled();

/**
 * "Check for update" in Settings: both checks now, without the usual waits between them, the OTA
 * one first as always. What they find lands in their stores, under the same rules as the checks
 * that run by themselves (size limit on mobile data, restart only on a tap or on leaving).
 * False: a check got no answer, so nothing can be said about being up to date.
 */
export async function checkForUpdatesNow(): Promise<boolean> {
  if (updatesEnabled()) {
    await updateInBackground(Date.now(), true);
    const { phase, checkFailed } = useAppUpdate.getState();
    if (phase !== 'idle') return true;
    if (checkFailed) return false;
  }
  if (!apkUpdatesEnabled()) return true;
  await checkApkUpdate(Date.now(), true);
  const { phase, checkFailed } = useApkUpdate.getState();
  return phase !== 'idle' || !checkFailed;
}
