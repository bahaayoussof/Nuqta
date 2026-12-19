import * as Updates from 'expo-updates';
import { Appearance, Image } from 'react-native';
import { create } from 'zustand';

import { colorsDark, colorsLight } from '@/design-system/palette';

/**
 * In-app updates (EAS Update). The app keeps itself on the newest published version with no tap
 * (owner, 2026-12-19): it checks and downloads in the background, Home's banner says an update is
 * on its way, and the app restarts on it once it has downloaded, waiting while a form is open
 * (see UpdateBanner). `checkAutomatically: 'NEVER'` in app.config.ts only means the native side
 * does not do this by itself; the JS here does it.
 *
 * A downloaded update lives in the app's data, so "Clear data" removes it and the app falls back
 * to the version inside the APK. On such a launch (an "embedded launch") the splash stays up while
 * the app fetches the newest update and restarts on it, so the user still opens the new version
 * (`runStartupUpdate`, used by StartupUpdateGate).
 *
 * - `idle`: nothing to show (no update, still checking, or a failed check: a check is quiet).
 * - `downloading`: an update was found and is downloading.
 * - `ready`: downloaded; the app restarts on it.
 * - `failed`: the download failed; the banner offers to try again.
 */
export type AppUpdatePhase = 'idle' | 'downloading' | 'ready' | 'failed';

/** Checks again when the app comes back to the front, at most this often. */
export const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** How long the splash waits for the newest update on an embedded launch. */
export const STARTUP_WAIT_MS = 5000;

interface AppUpdateState {
  phase: AppUpdatePhase;
  lastCheckAt: number | null;
}

export const useAppUpdate = create<AppUpdateState>(() => ({ phase: 'idle', lastCheckAt: null }));

/**
 * Updates run only in release APKs built on EAS (a debug build, Metro and Jest have them off).
 */
export function updatesEnabled(): boolean {
  return Updates.isEnabled && !__DEV__;
}

let running: Promise<void> | null = null;

async function checkAndDownload(now: number): Promise<void> {
  let available = false;
  try {
    available = (await Updates.checkForUpdateAsync()).isAvailable;
  } catch {
    // Offline or the server is unreachable: say nothing, try again on a later check.
  }
  useAppUpdate.setState({ lastCheckAt: now });
  if (!available) return;
  useAppUpdate.setState({ phase: 'downloading' });
  try {
    const result = await Updates.fetchUpdateAsync();
    // `isNew: false` means the server had nothing newer after all (for example it was rolled back).
    useAppUpdate.setState({
      phase: result.isNew || result.isRollBackToEmbedded ? 'ready' : 'idle',
    });
  } catch {
    useAppUpdate.setState({ phase: 'failed' });
  }
}

/**
 * Checks for a newer update and, if there is one, downloads it in the background. At most one
 * run at a time, and at most hourly unless `force` (the banner's Try again).
 */
export function updateInBackground(now: number = Date.now(), force = false): Promise<void> {
  if (!updatesEnabled()) return Promise.resolve();
  if (running) return running;
  const { phase, lastCheckAt } = useAppUpdate.getState();
  // Downloaded already: the restart is all that is left.
  if (phase === 'ready') return Promise.resolve();
  if (!force && lastCheckAt !== null && now - lastCheckAt < CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  running = checkAndDownload(now).finally(() => {
    running = null;
  });
  return running;
}

/** The banner's Try again after a failed download. */
export function retryAppUpdate(): Promise<void> {
  return updateInBackground(Date.now(), true);
}

/** The reload screen looks like the splash: the app's background colour and its icon. */
function reloadScreenOptions() {
  const dark = Appearance.getColorScheme() === 'dark';
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const icon = Image.resolveAssetSource(require('../../../assets/images/icon.png'));
  return {
    backgroundColor: (dark ? colorsDark : colorsLight).background,
    image: icon ? { url: icon.uri, width: 200, height: 200 } : undefined,
    imageResizeMode: 'contain' as const,
    spinner: { enabled: false },
  };
}

let restarting = false;

/**
 * Restarts the app on the downloaded update. If the restart fails, the update still opens the
 * next time the app starts.
 */
export async function restartForAppUpdate(): Promise<void> {
  if (useAppUpdate.getState().phase !== 'ready' || restarting) return;
  restarting = true;
  try {
    await Updates.reloadAsync({ reloadScreenOptions: reloadScreenOptions() });
  } catch {
    // Nothing to tell the user: the downloaded update launches on the next start.
  } finally {
    restarting = false;
  }
}

/** The tab screens, where nothing unsaved can be lost by a restart. Forms are pushed above them. */
const TAB_PATHS = new Set(['/', '/persons', '/occasions', '/transactions', '/settings']);

export function isSafeToRestart(pathname: string): boolean {
  return TAB_PATHS.has(pathname);
}

/**
 * True when the app runs the version inside the APK: a fresh install, or the first open after
 * "Clear data" removed the downloaded update. Only then does the splash wait for the newest one.
 */
export function needsStartupUpdate(): boolean {
  return updatesEnabled() && Updates.isEmbeddedLaunch;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * On an embedded launch, while the splash is up: fetch the newest update and restart on it. Gives
 * up waiting after `waitMs` (slow or no network); the download then carries on in the background
 * and the banner takes over. Resolves when the app should go on showing its screens.
 */
export async function runStartupUpdate(waitMs: number = STARTUP_WAIT_MS): Promise<void> {
  if (!needsStartupUpdate()) return;
  await Promise.race([updateInBackground(), sleep(waitMs)]);
  if (useAppUpdate.getState().phase === 'ready') await restartForAppUpdate();
}
