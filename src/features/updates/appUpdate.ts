import * as Updates from 'expo-updates';
import { Appearance, AppState, Image } from 'react-native';
import { create } from 'zustand';

import { systemScreenOpen } from '@/lib/systemScreen';
import { TimeoutError, withTimeout } from '@/lib/timeout';
import { workUnfinished } from '@/lib/unfinishedWork';
import { colorsDark, colorsLight } from '@/theme/palette';

import { NuqtaAppUpdater } from '../../../modules/app-updater';

/**
 * In-app updates (EAS Update). Updates carry hot fixes, so the app keeps itself on the newest
 * published version (owner, 2026-12-19):
 * - On Wi-Fi an update downloads in the background with no tap (APKs from 1.0.1 know the network).
 * - On mobile data (and in 1.0.0, which can't tell) an update up to `AUTO_DOWNLOAD_LIMIT_BYTES`
 *   (10 MB) downloads by itself too (Zaki, Dec 26); a bigger one, and one whose size can't be
 *   read, waits for Update on Home's sheet (see UpdateSheet).
 * - Once downloaded, the app restarts on it when the user leaves the app (goes to the background)
 *   from one of the tabs. Leaving from a form or a pushed screen does not restart, so nothing they
 *   typed is lost; the next time they leave from a tab it does (see UpdateRunner). If the app is
 *   closed first, the downloaded update opens on the next start anyway.
 * - A roll back to the code inside the APK (`eas update:roll-back-to-embedded`) is taken the same
 *   way: nothing to download, and it applies on the next leave from a tab.
 * `checkAutomatically: 'NEVER'` in app.config.ts only means the native side does not do this by
 * itself; the JS here does it.
 *
 * The app never holds the splash for an update (owner, 2026-12-19: a long splash reads as a
 * fault). After a fresh install or "Clear data" (an "embedded launch", on the version inside the
 * APK) it opens at once like any other launch, and the newest update follows the same rules.
 *
 * - `idle`: nothing to show (no update, still checking, or a failed check: a check is quiet).
 * - `large`: an update that waits for the user's Update tap (over the limit, or of unknown size,
 *   on a connection that might be metered).
 * - `downloading`: an update is downloading.
 * - `ready`: downloaded; the app restarts on it when the user leaves the app from a tab.
 * - `failed`: the download failed; the sheet offers to try again.
 */
export type AppUpdatePhase = 'idle' | 'large' | 'downloading' | 'ready' | 'failed';

/**
 * Checks again when the app comes back to the front, at most this often. A check that got no answer
 * (no internet) doesn't count: the next return checks again.
 */
export const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** On mobile data, updates up to this size download by themselves (Zaki, Dec 26). */
export const AUTO_DOWNLOAD_LIMIT_BYTES = 10 * 1024 * 1024;

/** How long the size check waits for the update server before it gives up. */
const SIZE_CHECK_TIMEOUT_MS = 10_000;

/** How long a check may take: expo-updates sets no limit on the whole call, so it could hang. */
export const CHECK_TIMEOUT_MS = 30 * 1000;

/** How long a download is waited for. Long, so that a slow one that is still coming in isn't. */
export const FETCH_TIMEOUT_MS = 10 * 60 * 1000;

interface AppUpdateState {
  phase: AppUpdatePhase;
  /** When the last check ended, answered or not: the APK check waits for the first one. */
  lastCheckAt: number | null;
  /** The last check got no answer (offline, or the update server didn't respond). */
  checkFailed: boolean;
  /** The size of a `large` update, in bytes. */
  sizeBytes: number | null;
  /** The user tapped Download on a big update: Try again downloads it without asking again. */
  approved: boolean;
  /** The user asked for this download on the sheet: the sheet shows it coming in. */
  tapped: boolean;
}

export const useAppUpdate = create<AppUpdateState>(() => ({
  phase: 'idle',
  lastCheckAt: null,
  checkFailed: false,
  sizeBytes: null,
  approved: false,
  tapped: false,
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
 * size before a download, so each file is asked for its size. Returns 0 when the phone already
 * has every file, and null when a size can't be read. The caller decides what null means: on an unmetered connection the update still
 * downloads by itself (a hot fix should not wait on a size check); otherwise it waits for the
 * user's tap, because an unknown size must not download unlimited on a metered connection.
 */
export async function updateDownloadSize(manifest: unknown): Promise<number | null> {
  const have = new Set(assetUrls(Updates.manifest));
  const urls = [...new Set(assetUrls(manifest))].filter((u) => !have.has(u));
  // Every file is already on the phone (or a rollback, which has none): nothing to download.
  if (urls.length === 0) return 0;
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

function downloaded(result: Updates.UpdateFetchResult): void {
  // `isNew: false` means the server had nothing newer after all (for example it was withdrawn). A
  // roll back while the APK's own code is running is only recorded: a restart would change nothing.
  const brought = result.isNew || (result.isRollBackToEmbedded && !Updates.isEmbeddedLaunch);
  // Unless a download we had stopped waiting for has come in meanwhile: it is on the phone.
  if (!brought && useAppUpdate.getState().phase === 'ready') return;
  useAppUpdate.setState({ phase: brought ? 'ready' : 'idle', approved: false });
}

async function download(): Promise<void> {
  useAppUpdate.setState({ phase: 'downloading' });
  let fetching: Promise<Updates.UpdateFetchResult> | undefined;
  try {
    fetching = Updates.fetchUpdateAsync();
    const pending = fetching;
    downloaded(await withTimeout(FETCH_TIMEOUT_MS, () => pending));
  } catch (e) {
    useAppUpdate.setState({ phase: 'failed' });
    // The limit only ends the waiting: the download can't be cancelled, and may still come in.
    if (e instanceof TimeoutError) void fetching?.then(downloaded, () => undefined);
  }
}

/** On Wi-Fi: true. On mobile data: false. Null when the phone can't tell (APKs before 1.0.1). */
function isUnmetered(): boolean | null {
  try {
    return NuqtaAppUpdater ? NuqtaAppUpdater.isUnmeteredNetwork() : null;
  } catch {
    return null;
  }
}

/**
 * Whether an available update waits for the user's Update tap (and shows the sheet if so). On
 * Wi-Fi (unmetered; APKs from 1.0.1 know the network) every update downloads by itself. On mobile
 * data, or when the phone can't tell (1.0.0), an update up to `AUTO_DOWNLOAD_LIMIT_BYTES` with a
 * known size downloads by itself too (Zaki, Dec 26); a bigger one, and one whose size can't be
 * read, asks: an unknown size must not download unlimited on a metered connection (Dec 20).
 */
async function needsApproval(manifest: unknown): Promise<boolean> {
  if (isUnmetered() === true) return false;
  const size = await updateDownloadSize(manifest);
  if (size !== null && size <= AUTO_DOWNLOAD_LIMIT_BYTES) return false;
  useAppUpdate.setState({ phase: 'large', sizeBytes: size });
  return true;
}

let running: Promise<void> | null = null;

async function checkAndDownload(now: number): Promise<void> {
  let check: Updates.UpdateCheckResult | null = null;
  try {
    check = await withTimeout(CHECK_TIMEOUT_MS, () => Updates.checkForUpdateAsync());
  } catch {
    // Offline, unreachable or no answer in time: say nothing, try again on a later check.
  }
  useAppUpdate.setState({ lastCheckAt: now, checkFailed: check === null });
  // `isAvailable` is false for a roll back to the APK's own code, which `fetchUpdateAsync` takes.
  if (!check?.isAvailable && !check?.isRollBackToEmbedded) {
    // An answer of "nothing" also ends a failed download: that update was withdrawn, and its
    // message would hold back the APK check until the app is closed.
    const withdrawn = check !== null && useAppUpdate.getState().phase === 'failed';
    useAppUpdate.setState({
      tapped: false,
      ...(withdrawn ? { phase: 'idle' as const, approved: false } : null),
    });
    return;
  }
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
 * background. At most one run at a time, and at most hourly once the server has answered, unless
 * `force` (the sheet's Try again).
 */
export function updateInBackground(now: number = Date.now(), force = false): Promise<void> {
  if (!updatesEnabled()) return Promise.resolve();
  if (running) return running;
  const { phase, lastCheckAt, checkFailed } = useAppUpdate.getState();
  // Downloaded already: the restart is all that is left.
  if (phase === 'ready') return Promise.resolve();
  // It waited for the user's tap on mobile data. On Wi-Fi now, it needs none (audit Dec 24, #21).
  if (phase === 'large') return isUnmetered() === true ? run(download) : Promise.resolve();
  const answeredAt = checkFailed ? null : lastCheckAt;
  if (!force && answeredAt !== null && now - answeredAt < CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  return run(() => checkAndDownload(now));
}

/** The sheet's Update on an update bigger than the limit. */
export function downloadLargeUpdate(): Promise<void> {
  if (!updatesEnabled()) return Promise.resolve();
  if (running) return running;
  if (useAppUpdate.getState().phase !== 'large') return Promise.resolve();
  useAppUpdate.setState({ approved: true, tapped: true });
  return run(download);
}

/** The sheet's Try again after a failed download. */
export function retryAppUpdate(): Promise<void> {
  useAppUpdate.setState({ tapped: true });
  return updateInBackground(Date.now(), true);
}

/** The reload screen looks like the splash: the app's background colour and its icon. */
function reloadScreenOptions() {
  const dark = Appearance.getColorScheme() === 'dark';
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
 * The app is in the background now, on a tab, with nothing half saved. Asked right before a restart
 * or an install, because both wait for the backup first and the user may have come back to a form
 * meanwhile (audit Dec 24, #11).
 */
export function awayFromTab(pathname: string): boolean {
  return (
    !systemScreenOpen() &&
    !workUnfinished() &&
    AppState.currentState !== 'active' &&
    isSafeToRestart(pathname)
  );
}

/**
 * The user left the app (it went to the background) while on `pathname`: restart on a downloaded
 * update if they left from a tab and are still away. Leaving from a form waits for the next time.
 */
export function restartOnLeave(pathname: string): Promise<void> {
  if (!awayFromTab(pathname)) return Promise.resolve();
  return restartForAppUpdate();
}
