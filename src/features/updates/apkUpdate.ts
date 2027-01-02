import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { NuqtaAppUpdater } from '../../../modules/app-updater';
import { isDevApp } from '@/lib/devApp';
import { expectSystemScreen } from '@/lib/systemScreen';
import { TimeoutError, withTimeout } from '@/lib/timeout';
import { reportError } from '@/services/diagnostics/sentry';

/**
 * New APK versions from GitHub Releases, separate from the in-app (OTA) updates in appUpdate.ts.
 * An OTA update can't add native code, so a new native side ships as a new APK; from 1.0.1 the app
 * finds, downloads and installs it itself (owner, 2026-12-19):
 * - Checks the repo's releases when the app starts, and again every time the app comes back to the
 *   front (Zaki, Dec 26: a check with no internet used to count and hold the offer for a day). A
 *   check counts only when GitHub answered; it is conditional (ETag), so an unchanged list costs
 *   nothing against GitHub's 60 requests an hour. Only after the OTA check found nothing (OTA carries hot fixes and always goes first; the two cards never show
 *   together). Drafts and prereleases are skipped; the newest release with an .apk is compared
 *   with the installed APK's version.
 * - Home shows a sheet with the version change, the size and an Update button (see UpdateSheet).
 *   After the tap it goes away and the APK downloads in the background. A failure shows the sheet
 *   again with Try again.
 * - The download is Android's DownloadManager's where the APK has it (1.2.0 on; Zaki, Dec 26): it
 *   goes on in the background and after the app is closed, waits out a lost connection, and a
 *   later launch takes it up without asking again. Older APKs download inside the app.
 * - Once downloaded: with the user's one-time OK to install apps on Android 12+, it installs with
 *   no screen when the user leaves the app from a tab (like an OTA update). Otherwise Android's
 *   own screen asks right after the download: first the one-time OK in Settings, then the install.
 *   An APK downloaded before this launch opens neither by itself: the sheet offers Update again.
 * - APKs with no native module (1.0.0, sent this code by OTA): the sheet's Update opens the APK's
 *   GitHub link in the browser, which downloads it, and the offer goes away for the rest of that
 *   launch; if the link can't open, the sheet offers Try again. Their version is the app
 *   config's: an OTA keeps the APK's version, because the bump lands only with native changes.
 * - Off in development, outside Android, and when Google Play installed the app (Play updates it).
 *
 * - `idle`: nothing to show (no newer APK, still checking, a quiet failed check, or busy in the
 *   background: downloading, downloaded, installing).
 * - `available`: a newer APK; Home's sheet offers Update.
 * - `failed`: the download or the install failed; Home's sheet offers Try again.
 *
 * Integrity: before any install, the downloaded APK is verified against the release's
 * `.sha256` asset (`nuqta-<tag>.apk.sha256`, published by release.yml next to the APK):
 * the file is hashed natively, streamed in 8 KiB chunks, and compared with the published
 * hash. A mismatch refuses the install, deletes the file and reports to Sentry — a tampered
 * or corrupt download never installs. A release with no `.sha256` asset is refused too, and
 * reported: the release workflow always attaches one (review Dec 23, item 9). The one
 * fail-open case is a native module that predates `sha256File` (an APK built before that
 * native rebuild): the install goes on and reports.
 * When the hash can't be read (no connection, a timeout, a malformed file) the install waits,
 * and Try again (or the next leave) reads it again.
 */
export type ApkUpdatePhase =
  'idle' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'failed';

export const RELEASES_URL = 'https://api.github.com/repos/bahaayoussof/Nuqta/releases?per_page=20';

/**
 * After GitHub answered, the next check waits at least this long, so flicking out of the app and
 * back doesn't ask GitHub twice in a row; past it, every return to the app checks (Zaki, Dec 26:
 * "كل مرة أرجع"). A check that got no answer (no internet, a timeout, a GitHub error or its rate
 * limit) doesn't count: the next return checks again.
 */
export const APK_CHECK_INTERVAL_MS = 60 * 1000;

/** How long GitHub may take to list the releases: no answer must not block the updater. */
export const RELEASES_TIMEOUT_MS = 30 * 1000;
/** The limit of a download inside the app (no Android download service). */
export const APP_DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;

const PLAY_STORE = 'com.android.vending';

export interface ApkRelease {
  version: string;
  url: string;
  size: number;
  /** The release's `.sha256` asset for this APK, or null when the release has none. */
  sha256Url: string | null;
}

interface ApkUpdateState {
  phase: ApkUpdatePhase;
  release: ApkRelease | null;
  fileUri: string | null;
  lastCheckAt: number | null;
  /** The last check got no answer from GitHub (offline, rate limit, a timeout). */
  checkFailed: boolean;
  failedStep: 'download' | 'install' | 'open' | null;
  /** No native module: the version whose link was opened this launch isn't offered again. */
  openedVersion: string | null;
  /** Settings was opened for the one-time OK; the install goes on when the app is back. */
  awaitingPermission: boolean;
  /** Android kept its confirmation screen while the app was in the background. */
  confirmPending: boolean;
  /** The user asked for this download on the sheet: the sheet takes it from there. */
  tapped: boolean;
  /** How much of the download is in, 0 to 99; null before the first bytes. */
  percent: number | null;
}

const initial: ApkUpdateState = {
  phase: 'idle',
  release: null,
  fileUri: null,
  lastCheckAt: null,
  checkFailed: false,
  failedStep: null,
  openedVersion: null,
  awaitingPermission: false,
  confirmPending: false,
  tapped: false,
  percent: null,
};

export const useApkUpdate = create<ApkUpdateState>(() => ({ ...initial }));

export function resetApkUpdate(): void {
  useApkUpdate.setState({ ...initial });
  listTag = null;
  listRelease = null;
}

/**
 * The last release list GitHub sent, by its ETag: the next check asks "changed since?", and a 304
 * (unchanged) reuses it. GitHub doesn't count a 304 against the 60 requests an hour an IP may make.
 */
let listTag: string | null = null;
let listRelease: ApkRelease | null = null;

/**
 * APK updates run only in release builds on Android that Google Play didn't install. Never in
 * Nuqta Dev: the release on GitHub is the real app.
 */
export function apkUpdatesEnabled(): boolean {
  if (__DEV__ || Platform.OS !== 'android' || isDevApp()) return false;
  if (!NuqtaAppUpdater) return true; // 1.0.0: the browser fallback.
  try {
    return NuqtaAppUpdater.installerPackageName() !== PLAY_STORE;
  } catch {
    return false;
  }
}

/** "v1.2.3" or "1.2.3" to [1, 2, 3]; null for anything else. */
export function parseVersion(tag: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isNewer(candidate: string, installed: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(installed);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

interface GithubRelease {
  tag_name?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: { name?: unknown; browser_download_url?: unknown; size?: unknown }[];
}

/** The newest published (not draft, not prerelease) release that has an .apk. */
export function pickRelease(releases: unknown): ApkRelease | null {
  if (!Array.isArray(releases)) return null;
  let best: ApkRelease | null = null;
  for (const r of releases as GithubRelease[]) {
    if (r.draft || r.prerelease || typeof r.tag_name !== 'string') continue;
    const version = r.tag_name.replace(/^v/, '');
    if (!parseVersion(version)) continue;
    const apk = (r.assets ?? []).find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
    );
    if (!apk || typeof apk.browser_download_url !== 'string') continue;
    if (!apk.browser_download_url.startsWith('https://github.com/')) continue;
    // The hash asset for this exact APK, published next to it by release.yml.
    const hash = (r.assets ?? []).find(
      (a) => typeof a.name === 'string' && a.name === `${apk.name}.sha256`,
    );
    const sha256Url =
      hash &&
      typeof hash.browser_download_url === 'string' &&
      hash.browser_download_url.startsWith('https://github.com/')
        ? hash.browser_download_url
        : null;
    if (best && !isNewer(version, best.version)) continue;
    best = {
      version,
      url: apk.browser_download_url,
      size: typeof apk.size === 'number' ? apk.size : 0,
      sha256Url,
    };
  }
  return best;
}

/**
 * The `sha256sum` output for the APK: "<64 lowercase hex>  <filename>" (two spaces) or
 * "<hex> *<filename>" (binary mode). The filename is ignored: the asset's name already ties
 * it to the APK. Null for anything else — a malformed hash file cannot verify anything.
 */
export function parseSha256File(text: string): string | null {
  // sha256sum writes lowercase; PowerShell's Get-FileHash and others write uppercase.
  const first = (text.trim().split(/\s+/, 1)[0] ?? '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(first) ? first : null;
}

/** How long the hash file may take: a stalled request must never hold the update lock. */
export const HASH_FETCH_TIMEOUT_MS = 15_000;

export type ApkVerification =
  | { status: 'verified' }
  | { status: 'mismatch' }
  /** The downloaded file could not be read: cleared from the cache by Android, or damaged. */
  | { status: 'unreadable' }
  | {
      status: 'unverified';
      reason: 'no-hash-asset' | 'hash-fetch-failed' | 'hash-malformed' | 'native-unavailable';
    };

/**
 * Verifies the downloaded APK against the release's published hash. Never throws: anything
 * that stops the check (no hash asset, the hash file unreadable or malformed, the native
 * module predating `sha256File`) is 'unverified', an APK that can't be read is 'unreadable', and
 * only an actual difference is a 'mismatch'. The caller decides: a mismatch refuses the install, 'unverified' installs
 * and reports (see the module comment).
 */
export async function verifyApkFile(
  release: ApkRelease,
  fileUri: string,
): Promise<ApkVerification> {
  if (!release.sha256Url) return { status: 'unverified', reason: 'no-hash-asset' };
  let expected: string | null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HASH_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(release.sha256Url, {
      headers: { Accept: 'text/plain' },
      signal: controller.signal,
    });
    if (!res.ok) return { status: 'unverified', reason: 'hash-fetch-failed' };
    expected = parseSha256File(await res.text());
  } catch {
    return { status: 'unverified', reason: 'hash-fetch-failed' };
  } finally {
    clearTimeout(timer);
  }
  if (!expected) return { status: 'unverified', reason: 'hash-malformed' };
  let actual: string;
  try {
    if (!NuqtaAppUpdater || typeof NuqtaAppUpdater.sha256File !== 'function') {
      return { status: 'unverified', reason: 'native-unavailable' };
    }
    actual = await NuqtaAppUpdater.sha256File(fileUri);
  } catch {
    return { status: 'unreadable' };
  }
  const normalized = actual.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) return { status: 'unreadable' };
  return normalized === expected ? { status: 'verified' } : { status: 'mismatch' };
}

/** The installed version: the APK's own, or the app config's in APKs without the module. */
export function installedVersion(): string | null {
  try {
    if (NuqtaAppUpdater) return NuqtaAppUpdater.versionName();
  } catch {
    return null;
  }
  const v = Constants.expoConfig?.version;
  return typeof v === 'string' && parseVersion(v) ? v : null;
}

function apkPath(version: string): string {
  return `${FileSystem.cacheDirectory ?? ''}nuqta-${version}.apk`;
}

/**
 * Deletes every other `nuqta-*.apk` in the cache: only the newest download stays, so old APKs
 * never accumulate. With no version to keep (the installed APK is already the newest) every one
 * goes, so the APK that just installed doesn't sit in the cache (about 30 MB) until the next
 * update. Best effort — a file that cannot be deleted is left for the next time.
 */
async function cleanupOldApks(keepVersion: string | null): Promise<void> {
  const dir = FileSystem.cacheDirectory;
  if (!dir) return;
  let names: string[];
  try {
    names = await FileSystem.readDirectoryAsync(dir);
  } catch {
    return;
  }
  const keep = keepVersion === null ? null : `nuqta-${keepVersion}.apk`;
  await Promise.all(
    names
      .filter((name) => /^nuqta-.*\.apk$/.test(name) && name !== keep)
      .map((name) =>
        FileSystem.deleteAsync(dir + name, { idempotent: true }).catch(() => undefined),
      ),
  );
}

let running: Promise<void> | null = null;

function run(task: () => Promise<void>): Promise<void> {
  if (running) return running;
  const current: Promise<void> = task().finally(() => {
    // A stuck install given up on (see `resumeApkUpdate`) may settle after a newer run began.
    if (running === current) running = null;
  });
  running = current;
  return current;
}

/**
 * How long an install may stay without Android's final answer once the app is back in front
 * before it is given up on (review Dec 23, item 16): Android does not always send it, and the
 * card stayed hidden until the app was closed. The native module lets a new install replace it.
 */
export const STUCK_INSTALL_MS = 10_000;

/** Bumped by every install and by giving one up: a late answer of an older one changes nothing. */
let installAttempt = 0;

/** The name Android's download notification shows, and how a later launch knows the download. */
const downloadTitle = (version: string) => `Nuqta ${version}`;

/** Whether Android still holds this version's download (the app was closed meanwhile). */
function hasDownload(version: string): boolean {
  try {
    return NuqtaAppUpdater?.hasDownload?.(downloadTitle(version)) ?? false;
  } catch {
    return false;
  }
}

/** Stores the download's progress, only when the whole number changes. */
function showPercent(bytes: number, total: number): void {
  if (!(total > 0) || !(bytes >= 0)) return;
  const percent = Math.min(99, Math.floor((bytes / total) * 100));
  if (percent !== useApkUpdate.getState().percent) useApkUpdate.setState({ percent });
}

/** How often Android's download is asked how far it is. */
export const DOWNLOAD_PROGRESS_MS = 500;

/** Bytes of this version's download Android has in, or -1 when it can't say. */
function heldBytes(version: string): number {
  try {
    return NuqtaAppUpdater?.downloadedBytes?.(downloadTitle(version)) ?? -1;
  } catch {
    return -1;
  }
}

/** Downloads the APK to `path` and gives its file URI. */
async function fetchApk(release: ApkRelease, path: string): Promise<string> {
  await FileSystem.deleteAsync(path, { idempotent: true });
  if (typeof NuqtaAppUpdater?.downloadApk === 'function') {
    const poll = setInterval(
      () => showPercent(heldBytes(release.version), release.size),
      DOWNLOAD_PROGRESS_MS,
    );
    try {
      await NuqtaAppUpdater.downloadApk(release.url, path, downloadTitle(release.version));
      return path;
    } catch (e) {
      // Android's download service is off or missing: download inside the app, as before.
      if ((e as { code?: string }).code !== 'E_UNAVAILABLE') throw e;
    } finally {
      clearInterval(poll);
    }
  }
  const task = FileSystem.createDownloadResumable(release.url, path, {}, (data) =>
    showPercent(data.totalBytesWritten, data.totalBytesExpectedToWrite || release.size),
  );
  // Nothing else ends a stalled download here: past the limit it is cancelled, and the sheet
  // offers Try again.
  const result = await withTimeout(APP_DOWNLOAD_TIMEOUT_MS, () => task.downloadAsync()).catch(
    async (e: unknown) => {
      if (e instanceof TimeoutError) await task.cancelAsync().catch(() => undefined);
      throw e;
    },
  );
  if (!result || result.status !== 200) throw new Error(`HTTP ${result?.status ?? '?'}`);
  return result.uri;
}

async function check(now: number): Promise<void> {
  let release: ApkRelease | null = null;
  try {
    release = await withTimeout(RELEASES_TIMEOUT_MS, async (signal) => {
      const res = await fetch(RELEASES_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          ...(listTag ? { 'If-None-Match': listTag } : null),
        },
        signal,
      });
      if (res.status === 304 && listTag) return listRelease;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const picked = pickRelease(await res.json());
      listTag = res.headers?.get?.('etag') ?? null;
      listRelease = picked;
      return picked;
    });
  } catch {
    // Offline, rate-limited or no answer: say nothing, and don't count it, so the next return to
    // the app checks again.
    useApkUpdate.setState({ checkFailed: true });
    return;
  }
  // GitHub answered: this counts as a check.
  useApkUpdate.setState({ lastCheckAt: now, checkFailed: false });
  const installed = installedVersion();
  if (!release || !installed || !isNewer(release.version, installed)) {
    // Up to date: an APK left from the update that installed it (or an older one) can go.
    if (NuqtaAppUpdater && installed) {
      NuqtaAppUpdater.clearDownloads?.();
      await cleanupOldApks(null);
    }
    return;
  }
  if (!NuqtaAppUpdater) {
    if (useApkUpdate.getState().openedVersion === release.version) return;
    useApkUpdate.setState({ phase: 'available', release, failedStep: null });
    return;
  }
  const known = useApkUpdate.getState().release;
  // The same version is already on its way or downloaded: leave it.
  if (known?.version === release.version && useApkUpdate.getState().phase !== 'idle') return;
  const path = apkPath(release.version);
  const info = await FileSystem.getInfoAsync(path).catch(() => null);
  if (info?.exists && release.size > 0 && 'size' in info && info.size === release.size) {
    // It was tapped for in an earlier launch. Where Android has a screen to show, the sheet offers
    // it: opening that screen here put it in front of them on every start.
    useApkUpdate.setState({
      phase: 'downloaded',
      release,
      fileUri: path,
      failedStep: null,
      tapped: true,
    });
    await cleanupOldApks(release.version);
    return;
  }
  // Android holds this version's download (tapped before the app was closed): take it up.
  if (hasDownload(release.version)) {
    // Still coming in: the sheet shows it, as after the tap. Already in: it installs on leaving,
    // or the sheet offers it, not the moment the app opens.
    const held = heldBytes(release.version);
    useApkUpdate.setState({ release, fileUri: null, tapped: true });
    await download(held >= 0 && held < release.size);
    return;
  }
  useApkUpdate.setState({ phase: 'available', release, fileUri: null, failedStep: null });
}

/**
 * Looks for a newer APK, unless GitHub answered less than a minute ago (or `force`). The caller runs
 * it only when the OTA side has nothing to show.
 */
export function checkApkUpdate(now: number = Date.now(), force = false): Promise<void> {
  if (!apkUpdatesEnabled()) return Promise.resolve();
  const { phase, lastCheckAt } = useApkUpdate.getState();
  if (phase !== 'idle' && phase !== 'available') return Promise.resolve();
  if (!force && lastCheckAt !== null && now - lastCheckAt < APK_CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  return run(() => check(now));
}

/** `show` false: the download is already in and only its file is collected, so nothing shows it. */
async function download(show = true): Promise<void> {
  const { release } = useApkUpdate.getState();
  if (!release) return;
  const path = apkPath(release.version);
  useApkUpdate.setState({
    phase: show ? 'downloading' : 'idle',
    failedStep: null,
    percent: null,
  });
  try {
    const fileUri = await fetchApk(release, path);
    await cleanupOldApks(release.version);
    useApkUpdate.setState({ phase: 'downloaded', fileUri });
  } catch {
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined);
    useApkUpdate.setState({ phase: 'failed', failedStep: 'download' });
  }
  // It installs from the sheet while that is open (`applyApkUpdate`), and a silent one installs on
  // leaving either way. Android's screen never opens over something else.
}

/** No native module: open the APK's link in the browser, which downloads it. */
async function openInBrowser(): Promise<void> {
  const { release } = useApkUpdate.getState();
  if (!release) return;
  useApkUpdate.setState({ phase: 'idle', openedVersion: release.version, failedStep: null });
  try {
    await Linking.openURL(release.url);
  } catch {
    useApkUpdate.setState({ phase: 'failed', failedStep: 'open', openedVersion: null });
  }
}

/** The sheet's Update: the APK downloads, and the sheet shows it coming in until it is closed. */
export function downloadApkUpdate(): Promise<void> {
  if (!apkUpdatesEnabled() || useApkUpdate.getState().phase !== 'available') {
    return Promise.resolve();
  }
  if (NuqtaAppUpdater) useApkUpdate.setState({ tapped: true });
  return run(NuqtaAppUpdater ? download : openInBrowser);
}

/**
 * After the download: with no screen to show (Android 12+, the user's one-time OK), wait until the
 * user leaves the app (`installApkOnLeave`). Otherwise ask now: Settings for the one-time OK, or
 * Android's install screen.
 */
async function afterDownload(stillThere?: () => boolean): Promise<void> {
  if (!NuqtaAppUpdater || useApkUpdate.getState().phase !== 'downloaded') return;
  if (NuqtaAppUpdater.canInstallSilently()) return;
  if (!NuqtaAppUpdater.canRequestPackageInstalls()) {
    useApkUpdate.setState({ awaitingPermission: true });
    expectSystemScreen();
    NuqtaAppUpdater.openInstallPermissionSettings();
    return;
  }
  await install(stillThere);
}

/**
 * Installs a download the user is watching on the sheet, or whose Update they tapped again:
 * with no screen where Android allows it (it closes the app), else its Settings switch or its
 * install screen. `stillThere` is asked again right before, so nothing opens over a form.
 */
export async function applyApkUpdate(stillThere: () => boolean = () => true): Promise<void> {
  await running;
  const { phase, awaitingPermission, confirmPending } = useApkUpdate.getState();
  if (!NuqtaAppUpdater || phase !== 'downloaded' || awaitingPermission || confirmPending) return;
  if (!stillThere()) return;
  if (NuqtaAppUpdater.canInstallSilently()) return run(() => install(stillThere));
  return run(() => afterDownload(stillThere));
}

/**
 * Every install goes through here (after a download, from a cached download, on leave, on
 * retry), so the hash check lives here and nowhere else: the APK is verified against the
 * release's published hash before Android ever sees it. A mismatch, or a file that can't be read
 * (audit Dec 24, #20), deletes the file and fails as a download failure, so Try again re-downloads (and re-verifies) instead of
 * retrying the same bad file. 'unverified' installs and reports (see the module comment).
 */
async function install(stillAway: () => boolean = () => true): Promise<void> {
  const { fileUri, release } = useApkUpdate.getState();
  if (!NuqtaAppUpdater || !fileUri || !release) return;
  const verification = await verifyApkFile(release, fileUri);
  if (verification.status === 'mismatch' || verification.status === 'unreadable') {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
    // Android clearing its cache is ordinary; a file that differs is not.
    if (verification.status === 'mismatch') {
      reportError(
        'apk-update',
        new Error(`APK SHA-256 mismatch for Nuqta ${release.version}: not installing`),
      );
    }
    useApkUpdate.setState({ phase: 'failed', failedStep: 'download', fileUri: null });
    return;
  }
  if (
    verification.status === 'unverified' &&
    (verification.reason === 'hash-fetch-failed' ||
      verification.reason === 'hash-malformed' ||
      verification.reason === 'no-hash-asset')
  ) {
    // A release with no hash asset is not installed either (review Dec 23, item 9): the release
    // workflow always attaches one, so a release without it was not made by it. Reported.
    // The release lists a hash but it couldn't be read: never install unverified. The file
    // stays; Try again (or the next leave) reads the hash again. A malformed file is the
    // release's own mistake, so it is reported; a failed fetch is only a bad connection.
    if (verification.reason === 'hash-malformed') {
      reportError(
        'apk-update',
        new Error(`APK SHA-256 file malformed for Nuqta ${release.version}: not installing`),
      );
    }
    if (verification.reason === 'no-hash-asset') {
      reportError(
        'apk-update',
        new Error(`APK SHA-256 asset missing for Nuqta ${release.version}: not installing`),
      );
    }
    useApkUpdate.setState({ phase: 'failed', failedStep: 'install' });
    return;
  }
  if (verification.status === 'unverified') {
    reportError(
      'apk-update',
      new Error(
        `APK SHA-256 unavailable for Nuqta ${release.version} (${verification.reason}): installing unverified`,
      ),
    );
  }
  // The hash can take a while (the network, then the file): the user may be back by now, typing in
  // a form that Android would close with the app. The next leave installs it.
  if (!stillAway()) return;
  const updater = NuqtaAppUpdater;
  await followInstall(() => updater.installApk(fileUri));
}

/** Runs one native install step and shows how it ended, unless a newer install replaced it. */
async function followInstall(
  step: () => Promise<'success' | 'pending_user_action' | 'none'>,
): Promise<void> {
  installAttempt += 1;
  const attempt = installAttempt;
  useApkUpdate.setState({ phase: 'installing', confirmPending: false });
  try {
    const result = await step();
    if (attempt !== installAttempt) return;
    if (result === 'none') {
      // Android dropped the install while the app was away: offer Try again.
      useApkUpdate.setState({ phase: 'failed', failedStep: 'install' });
      return;
    }
    // On success Android has usually stopped the app already.
    useApkUpdate.setState({
      phase: 'downloaded',
      confirmPending: result === 'pending_user_action',
      // Installed: nothing left to show for it in the moment before Android stops the app.
      ...(result === 'success' ? { tapped: false } : null),
    });
  } catch (e) {
    if (attempt !== installAttempt) return;
    const code = (e as { code?: string }).code;
    if (code === 'E_BUSY') return;
    useApkUpdate.setState({ phase: 'failed', failedStep: 'install' });
  }
}

/**
 * The user left the app from a tab: install a downloaded APK that needs no screen. `stillAway` is
 * asked again right before the install starts (audit Dec 24, #11).
 */
export function installApkOnLeave(stillAway: () => boolean): Promise<void> {
  if (!NuqtaAppUpdater || useApkUpdate.getState().phase !== 'downloaded') return Promise.resolve();
  if (!NuqtaAppUpdater.canInstallSilently() || !stillAway()) return Promise.resolve();
  return run(() => install(stillAway));
}

/**
 * The app came back to the front: go on with an install that waited for the user, either the
 * one-time OK in Settings or Android's confirmation screen kept while the app was away.
 */
export function resumeApkUpdate(): Promise<void> {
  if (!NuqtaAppUpdater) return Promise.resolve();
  const { phase, awaitingPermission, confirmPending } = useApkUpdate.getState();
  if (phase === 'installing') {
    // Back in front with an install still waiting for Android's answer: an answer due now comes
    // within moments; one that never comes is given up on, and Try again starts a new install.
    const attempt = installAttempt;
    setTimeout(() => {
      if (attempt !== installAttempt || useApkUpdate.getState().phase !== 'installing') return;
      installAttempt += 1;
      running = null;
      useApkUpdate.setState({ phase: 'failed', failedStep: 'install' });
    }, STUCK_INSTALL_MS);
    return Promise.resolve();
  }
  if (phase !== 'downloaded') return Promise.resolve();
  if (confirmPending) {
    // The answer to that screen decides the install, so a refusal or a failure shows the banner
    // (audit Dec 24, #36: it was shown and its result lost).
    const updater = NuqtaAppUpdater;
    return run(() => followInstall(() => updater.confirmPendingInstall()));
  }
  if (!awaitingPermission) return Promise.resolve();
  useApkUpdate.setState({ awaitingPermission: false });
  if (!NuqtaAppUpdater.canRequestPackageInstalls()) {
    // They came back without allowing it: the sheet offers to try again.
    useApkUpdate.setState({ phase: 'failed', failedStep: 'install' });
    return Promise.resolve();
  }
  return run(() => afterDownload());
}

/** The sheet's Try again: downloads again, or installs again what is already downloaded. */
export function retryApkUpdate(): Promise<void> {
  const { phase, failedStep, fileUri } = useApkUpdate.getState();
  if (phase !== 'failed') return Promise.resolve();
  if (failedStep === 'open') return run(openInBrowser);
  useApkUpdate.setState({ tapped: true });
  if (failedStep === 'install' && fileUri) {
    useApkUpdate.setState({ phase: 'downloaded', failedStep: null });
    return run(() => afterDownload());
  }
  useApkUpdate.setState({ phase: 'available' });
  return run(download);
}
