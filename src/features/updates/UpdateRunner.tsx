import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { systemScreenOpen } from '@/lib/systemScreen';
import { workUnfinished } from '@/lib/unfinishedWork';
import { backupsSettled } from '@/services/backup/backupQueue';

import {
  apkUpdatesEnabled,
  checkApkUpdate,
  installApkOnLeave,
  resumeApkUpdate,
  useApkUpdate,
} from './apkUpdate';
import {
  awayFromTab,
  isSafeToRestart,
  restartOnLeave,
  updateInBackground,
  updatesEnabled,
  useAppUpdate,
} from './appUpdate';

/**
 * Both update checks, run from the app's layout instead of from Home (Zaki, Dec 26): the tabs are
 * frozen while hidden (`freezeOnBlur`), so a check that lived in Home stopped as soon as he left
 * it, and the APK offer showed only after he stood on Home for a while. Here the OTA check starts
 * with the app and when it comes back to the front, the APK check follows it, and both remember
 * what they found in their stores. Home's sheet only shows that, so it is already there
 * whenever Home opens. Renders nothing.
 */
export function UpdateRunner() {
  return (
    <>
      <OtaUpdateRunner />
      <ApkUpdateRunner />
    </>
  );
}

/**
 * EAS Update: checks at start and when the app comes back to the front (at most hourly, see
 * `updateInBackground`); once an update is downloaded, restarts on it when the user leaves the
 * app from a tab.
 */
export function OtaUpdateRunner() {
  const phase = useAppUpdate((s) => s.phase);
  useEffect(() => {
    if (!updatesEnabled()) return;
    void updateInBackground();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void updateInBackground();
    });
    return () => sub.remove();
  }, []);
  return phase === 'ready' ? <RestartOnLeave /> : null;
}

/**
 * New APKs on GitHub Releases: after each OTA check that found nothing, and every time the app comes
 * back to the front (a check with no answer doesn't count; see `checkApkUpdate`). OTA updates carry
 * hot fixes and always go first.
 */
export function ApkUpdateRunner() {
  const otaPhase = useAppUpdate((s) => s.phase);
  const otaCheckedAt = useAppUpdate((s) => s.lastCheckAt);
  const phase = useApkUpdate((s) => s.phase);

  useEffect(() => {
    if (!apkUpdatesEnabled() || otaPhase !== 'idle') return;
    if (updatesEnabled() && otaCheckedAt === null) return;
    void checkApkUpdate();
  }, [otaPhase, otaCheckedAt]);

  useEffect(() => {
    if (!apkUpdatesEnabled()) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void resumeApkUpdate();
      // Back in front: check again every time (Zaki, Dec 26), unless the OTA side has something
      // to show or hasn't checked yet.
      const ota = useAppUpdate.getState();
      if (ota.phase === 'idle' && (!updatesEnabled() || ota.lastCheckAt !== null)) {
        void checkApkUpdate();
      }
    });
    return () => sub.remove();
  }, []);

  return phase === 'downloaded' ? <InstallOnLeave /> : null;
}

/**
 * The app went to the background because the user left it: not for a screen the app opened itself,
 * and not while something is still being saved (the next leave counts then).
 */
const leftApp = (next: AppStateStatus) =>
  next === 'background' && !systemScreenOpen() && !workUnfinished();

/**
 * Restarts on the downloaded update when the user leaves the app from one of the tabs. Mounted
 * only once the download is done, so the route is read only then.
 */
function RestartOnLeave() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      // After the automatic backup that leaving the app starts: a restart now would cut it off.
      if (leftApp(next)) {
        void backupsSettled().then(() => restartOnLeave(pathnameRef.current));
      }
    });
    return () => sub.remove();
  }, []);
  return null;
}

/**
 * A downloaded APK that needs no screen installs when the user leaves the app from a tab, like an
 * OTA update: never from a form, where Android stopping the app would lose what they typed.
 * Mounted only once the APK is downloaded, so the route is read only then.
 */
function InstallOnLeave() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      // After the automatic backup that leaving the app starts: Android stops the app to install.
      if (!leftApp(next)) return;
      if (isSafeToRestart(pathnameRef.current)) {
        // The backup can take a while: only while the user is still away from a tab.
        void backupsSettled().then(() => installApkOnLeave(() => awayFromTab(pathnameRef.current)));
      }
    });
    return () => sub.remove();
  }, []);
  return null;
}
