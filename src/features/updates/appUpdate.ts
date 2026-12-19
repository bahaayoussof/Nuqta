import * as Updates from 'expo-updates';
import { Appearance, Image } from 'react-native';
import { create } from 'zustand';

import { colorsDark, colorsLight } from '@/design-system/palette';

import { NuqtaAppUpdater } from '../../../modules/app-updater';

/**
 * In-app updates (EAS Update). Updates carry hot fixes, so the app keeps itself on the newest
 * published version (owner, 2026-12-19):
 * - APKs from 1.0.1 (native updater module): on Wi-Fi an update downloads in the background with
 *   no tap; on mobile data it waits on Home's card, which shows its size and a Download button.
 *   1.0.0 can't tell the network: an update of up to `AUTO_DOWNLOAD_LIMIT_BYTES` (10 MB)
 *   downloads by itself there and a bigger one waits on the card.
 * - Once downloaded, the app restarts on it when the user leaves the app (goes to the background)
 *   from one of the tabs. Leaving from a form or a pushed screen does not restart, so nothing they
 *   typed is lost; the next time they leave from a tab it does (see UpdateBanner). If the app is
 *   closed first, the downloaded update opens on the next start anyway.
 * `checkAutomatically: 'NEVER'` in app.config.ts only means the native side does not do this by
 * itself; the JS here does it.
 *
 * A downloaded update lives in the app's data, so "Clear data" removes it and the app falls back
 * to the version inside the APK. On such a launch (an "embedded launch") the splash stays up while
 * the app fetches the newest update and restarts on it, so the user still opens the new version
 * (`runStartupUpdate`, used by StartupUpdateGate). A big update is not fetched there either.
 *
 * - `idle`: nothing to show (no update, still checking, or a failed check: a check is quiet).
 * - `large`: an update that waits for the user's Download tap (mobile data, or over the limit).
 * - `downloading`: an update is downloading.
 * - `ready`: downloaded; the app restarts on it when the user leaves the app from a tab.
 * - `failed`: the download failed; the banner offers to try again.
 */
export type AppUpdatePhase = 'idle' | 'large' | 'downloading' | 'ready' | 'failed';

/** Checks again when the app comes back to the front, at most this often. */
export const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** How long the splash waits for the newest update on an embedded launch. */
export const STARTUP_WAIT_MS = 5000;

/** Updates up to this size download by themselves; bigger ones wait for a tap (owner, Dec 19). */
export const AUTO_DOWNLOAD_LIMIT_BYTES = 10 * 1024 * 1024;

/** How long the size check waits for the update server before it gives up. */
const SIZE_CHECK_TIMEOUT_MS = 10_000;

interface AppUpdateState {
  phase: AppUpdatePhase;
  lastCheckAt: number | null;
  /** The size of a `large` update, in bytes. */
  sizeBytes: number | null;
  /** The user tapped Download on a big update: Try again downloads it without asking again. */
  approved: boolean;
}

export const useAppUpdate = create<AppUpdateState>(() => ({
  phase: 'idle',
  lastCheckAt: null,
  sizeBytes: null,
  approved: false,
}));

/**
 * Updates run only in release APKs built on EAS (a debug build, Metro and Jest have them off).
 */
export function updatesEnabled(): boolean {
  return Updates.isEnabled && !__DEV__;
}

interface AssetRef {
  url?: unknown;
}

function assetUrls(manifest: unknown): string[] {
  const m = manifest as { launchAsset?: AssetRef; assets?: AssetRef[] } | null | undefined;
  const refs = [m?.launchAsset, ...(Array.isArray(m?.assets) ? m.assets : [])];
  return refs.flatMap((a) => (typeof a?.url === 'string' ? [a.url] : []));
}

async function headSize(url: string, signal: AbortSignal): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD', signal });
    if (!res.ok) return null;
    const length = Number(res.headers.get('content-length'));
    return Number.isFinite(length) && length > 0 ? length : null;
  } catch {
    return null;
  }
}

/**
 * The download size of an update, in bytes: the size of each of its files that the running
 * version does not already have (expo-updates keeps those). The update server does not say the
 * size before a download, so each file is asked for its size. Returns null when a size can't be
 * read; the update then downloads by itself, because a hot fix should not wait on a size check.
 */
export async function updateDownloadSize(manifest: unknown): Promise<number | null> {
  const have = new Set(assetUrls(Updates.manifest));
  const urls = [...new Set(assetUrls(manifest))].filter((u) => !have.has(u));
  if (urls.length === 0) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SIZE_CHECK_TIMEOUT_MS);
  try {
    const sizes = await Promise.all(urls.map((u) => headSize(u, controller.signal)));
    if (sizes.some((s) => s === null)) return null;
    return (sizes as number[]).reduce((sum, s) => sum + s, 0);
  } finally {
    clearTimeout(timer);
  }
}

async function download(): Promise<void> {
  useAppUpdate.setState({ phase: 'downloading' });
  try {
    const result = await Updates.fetchUpdateAsync();
    // `isNew: false` means the server had nothing newer after all (for example it was rolled back).
    useAppUpdate.setState({
      phase: result.isNew || result.isRollBackToEmbedded ? 'ready' : 'idle',
      sizeBytes: null,
      approved: false,
    });
  } catch {
    useAppUpdate.setState({ phase: 'failed' });
  }
}

/**
 * Whether an available update waits for the user's Download tap (and shows the card if so).
 * APKs with the native updater (1.0.1+) know the network: on Wi-Fi (unmetered) every update
 * downloads by itself, on mobile data every update asks first (owner, 2026-12-19). Older APKs
 * can't tell, so there an update over `AUTO_DOWNLOAD_LIMIT_BYTES` asks and a smaller one doesn't.
 */
async function needsApproval(manifest: unknown): Promise<boolean> {
  let unmetered: boolean | null = null;
  try {
    unmetered = NuqtaAppUpdater ? NuqtaAppUpdater.isUnmeteredNetwork() : null;
  } catch {
    unmetered = null;
  }
  if (unmetered === true) return false;
  const size = await updateDownloadSize(manifest);
  if (unmetered === false || (size !== null && size > AUTO_DOWNLOAD_LIMIT_BYTES)) {
    useAppUpdate.setState({ phase: 'large', sizeBytes: size });
    return true;
  }
  return false;
}

let running: Promise<void> | null = null;

async function checkAndDownload(now: number): Promise<void> {
  let check: Updates.UpdateCheckResult | null = null;
  try {
    check = await Updates.checkForUpdateAsync();
  } catch {
    // Offline or the server is unreachable: say nothing, try again on a later check.
  }
  useAppUpdate.setState({ lastCheckAt: now });
  if (!check?.isAvailable) return;
  if (!useAppUpdate.getState().approved && (await needsApproval(check.manifest))) return;
  await download();
}

function run(task: () => Promise<void>): Promise<void> {
  running = task().finally(() => {
    running = null;
  });
  return running;
}

/**
 * Checks for a newer update and, if there is one up to the size limit, downloads it in the
 * background. At most one run at a time, and at most hourly unless `force` (the banner's Try
 * again).
 */
export function updateInBackground(now: number = Date.now(), force = false): Promise<void> {
  if (!updatesEnabled()) return Promise.resolve();
  if (running) return running;
  const { phase, lastCheckAt } = useAppUpdate.getState();
  // Downloaded already: the restart is all that is left. A big update waits for the user's tap.
  if (phase === 'ready' || phase === 'large') return Promise.resolve();
  if (!force && lastCheckAt !== null && now - lastCheckAt < CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  return run(() => checkAndDownload(now));
}

/** Home card's Download on an update bigger than the limit. */
export function downloadLargeUpdate(): Promise<void> {
  if (!updatesEnabled()) return Promise.resolve();
  if (running) return running;
  if (useAppUpdate.getState().phase !== 'large') return Promise.resolve();
  useAppUpdate.setState({ approved: true });
  return run(download);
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
 * The user left the app (it went to the background) while on `pathname`: restart on a downloaded
 * update if they left from a tab. Leaving from a form waits for the next time.
 */
export function restartOnLeave(pathname: string): Promise<void> {
  if (!isSafeToRestart(pathname)) return Promise.resolve();
  return restartForAppUpdate();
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
