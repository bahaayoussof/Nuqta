import * as Updates from 'expo-updates';
import { create } from 'zustand';

/**
 * In-app updates (EAS Update, Dec 18). Nothing downloads by itself: app.config.ts sets
 * `checkAutomatically: 'NEVER'`, the app only asks whether an update exists, Home shows a banner,
 * and the download starts when the user taps Update. It runs while they keep using the app; when
 * it is done the app restarts on the new version by itself (owner, 2026-12-18), unless a form is
 * open: then it waits until they are back on a tab (see UpdateBanner).
 *
 * - `idle`: nothing to show (no update, still checking, or a failed check: a check is quiet).
 * - `available`: an update exists and has not been downloaded.
 * - `downloading`: the user tapped Update.
 * - `ready`: downloaded; the app restarts on it.
 * - `failed`: the download failed; the banner offers to try again.
 */
export type AppUpdatePhase = 'idle' | 'available' | 'downloading' | 'ready' | 'failed';

/** Checks again when the app comes back to the front, at most this often. */
export const CHECK_INTERVAL_MS = 60 * 60 * 1000;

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

let checking = false;

/** Asks the update server whether a newer update exists. Never downloads. */
export async function checkForAppUpdate(now: number = Date.now()): Promise<void> {
  const { phase, lastCheckAt } = useAppUpdate.getState();
  if (!updatesEnabled() || checking) return;
  // Once found (or downloading, or downloaded) there is nothing more to ask until a restart.
  if (phase !== 'idle') return;
  if (lastCheckAt !== null && now - lastCheckAt < CHECK_INTERVAL_MS) return;
  checking = true;
  try {
    const result = await Updates.checkForUpdateAsync();
    useAppUpdate.setState({
      lastCheckAt: now,
      phase: result.isAvailable ? 'available' : 'idle',
    });
  } catch {
    // Offline or the server is unreachable: say nothing, try again on a later check.
    useAppUpdate.setState({ lastCheckAt: now });
  } finally {
    checking = false;
  }
}

/** The user tapped Update (or Try again): downloads in the background. */
export async function downloadAppUpdate(): Promise<void> {
  const { phase } = useAppUpdate.getState();
  if (phase !== 'available' && phase !== 'failed') return;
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

let restarting = false;

/**
 * Restarts the app on the downloaded update. If the restart fails, the update still opens the
 * next time the app starts.
 */
export async function restartForAppUpdate(): Promise<void> {
  if (useAppUpdate.getState().phase !== 'ready' || restarting) return;
  restarting = true;
  try {
    await Updates.reloadAsync();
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
