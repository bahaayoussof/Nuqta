import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

/**
 * New APK versions from GitHub Releases, separate from the in-app (OTA) updates in appUpdate.ts.
 * An OTA update can't add native code, so a new native side ships as a new APK. This is the
 * version for APKs with no native updater (1.0.0), sent to them by OTA (owner, 2026-12-19):
 * - Checks the repo's releases when the app starts and then at most daily, only after the OTA
 *   check found nothing (OTA carries hot fixes and always goes first; the two cards never show
 *   together). Drafts and prereleases are skipped; the newest release with an .apk is compared
 *   with the installed version.
 * - Home shows one card, "Nuqta X is available", with a Download button and no icon. The tap opens
 *   the APK's GitHub link in the browser, which downloads it; Android then asks to install it.
 *   The card goes away for the rest of that launch and comes back on a later check until the new
 *   version is installed. If the link can't open, a Try again banner shows.
 * - The installed version is the app config's version: an OTA update keeps the APK's version,
 *   because the version bump lands only with native changes, which no OTA can bring to 1.0.0.
 * - Off in development and outside Android.
 * - Hotfix for 1.0.0 (owner, 2026-12-21: 1.0.1 was published and the card did not show on 1.0.0,
 *   with nothing in the release logs): the installed version falls back to 1.0.0 when the config
 *   gives none (only the 1.0.0 APK takes updates for this runtime); when the API request fails or
 *   finds nothing newer, the latest release's page on github.com gives the tag (APK named
 *   nuqta-<tag>.apk, as release.yml uploads it); and each check keeps a one-line result that the
 *   About screen shows on a long press of the version.
 *
 * - `idle`: nothing to show (no newer APK, still checking, a quiet failed check, or tapped).
 * - `available`: a newer APK; Home's card offers Download.
 * - `failed`: the link didn't open; Home's banner offers Try again.
 */
export type ApkUpdatePhase = 'idle' | 'available' | 'failed';

export const RELEASES_URL = 'https://api.github.com/repos/bahaayoussof/Nuqta/releases?per_page=20';
/** Redirects to the latest published release's page, `/releases/tag/<tag>`. */
export const LATEST_RELEASE_PAGE = 'https://github.com/bahaayoussof/Nuqta/releases/latest';
/** The only APK version that takes updates for this runtime. */
export const RUNTIME_APK_VERSION = '1.0.0';

/** After the first check of a launch, checks again at most this often. */
export const APK_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface ApkRelease {
  version: string;
  url: string;
  size: number;
}

interface ApkUpdateState {
  phase: ApkUpdatePhase;
  release: ApkRelease | null;
  lastCheckAt: number | null;
  /** The version whose link was opened this launch: it isn't offered again until a relaunch. */
  openedVersion: string | null;
  /** What the last check found, in one line, for the About screen's diagnostics. */
  lastResult: string | null;
}

const initial: ApkUpdateState = {
  phase: 'idle',
  release: null,
  lastCheckAt: null,
  openedVersion: null,
  lastResult: null,
};

export const useApkUpdate = create<ApkUpdateState>(() => ({ ...initial }));

export function resetApkUpdate(): void {
  useApkUpdate.setState({ ...initial });
}

/** APK update checks run only in release builds on Android. */
export function apkUpdatesEnabled(): boolean {
  return !__DEV__ && Platform.OS === 'android';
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

/** The newest published (not draft, not prerelease) release that has an .apk on github.com. */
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
    if (best && !isNewer(version, best.version)) continue;
    best = {
      version,
      url: apk.browser_download_url,
      size: typeof apk.size === 'number' ? apk.size : 0,
    };
  }
  return best;
}

/** The version the app config gives, x.y.z, or null if it gives none. */
export function configVersion(): string | null {
  const v = Constants.expoConfig?.version;
  return typeof v === 'string' && parseVersion(v) ? v : null;
}

/** The installed version, x.y.z: the config's, or 1.0.0 (the only APK on this runtime). */
export function installedVersion(): string {
  return configVersion() ?? RUNTIME_APK_VERSION;
}

/** The release from the latest release page's address, `.../releases/tag/v1.2.3`; null if none. */
export function releaseFromPage(finalUrl: string): ApkRelease | null {
  const m = /\/bahaayoussof\/Nuqta\/releases\/tag\/(v?\d+\.\d+\.\d+)$/i.exec(finalUrl.trim());
  if (!m) return null;
  const tag = m[1];
  return {
    version: tag.replace(/^v/, ''),
    url: `https://github.com/bahaayoussof/Nuqta/releases/download/${tag}/nuqta-${tag}.apk`,
    size: 0,
  };
}

const errorText = (e: unknown): string =>
  e instanceof Error ? `${e.name}: ${e.message}` : String(e);

async function fromApi(): Promise<{ release: ApkRelease | null; note: string }> {
  try {
    const res = await fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return { release: null, note: `api ${res.status}` };
    const release = pickRelease(await res.json());
    return { release, note: `api ok ${release?.version ?? 'none'}` };
  } catch (e) {
    return { release: null, note: `api error ${errorText(e)}` };
  }
}

async function fromPage(): Promise<{ release: ApkRelease | null; note: string }> {
  try {
    const res = await fetch(LATEST_RELEASE_PAGE, { method: 'HEAD' });
    const release = res.ok ? releaseFromPage(res.url) : null;
    return { release, note: `page ${res.status} ${release?.version ?? 'none'}` };
  } catch (e) {
    return { release: null, note: `page error ${errorText(e)}` };
  }
}

let running: Promise<void> | null = null;

async function check(now: number): Promise<void> {
  useApkUpdate.setState({ lastCheckAt: now });
  const installed = installedVersion();
  const api = await fromApi();
  let release = api.release;
  let note = api.note;
  if (!release || !isNewer(release.version, installed)) {
    // The API failed or found nothing newer: the latest release page on github.com says too.
    const page = await fromPage();
    note = `${note}; ${page.note}`;
    if (page.release && (!release || isNewer(page.release.version, release.version))) {
      release = page.release;
    }
  }
  useApkUpdate.setState({ lastResult: `${note}; installed ${installed}` });
  if (!release || !isNewer(release.version, installed)) return;
  if (useApkUpdate.getState().openedVersion === release.version) return;
  useApkUpdate.setState({ phase: 'available', release });
}

/**
 * Looks for a newer APK, at most daily after the first check of a launch (or `force`). The caller
 * runs it only when the OTA side has nothing to show.
 */
export function checkApkUpdate(now: number = Date.now(), force = false): Promise<void> {
  if (!apkUpdatesEnabled() || running) return running ?? Promise.resolve();
  const { phase, lastCheckAt } = useApkUpdate.getState();
  if (phase === 'failed') return Promise.resolve();
  if (!force && lastCheckAt !== null && now - lastCheckAt < APK_CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  running = check(now).finally(() => {
    running = null;
  });
  return running;
}

/**
 * Home card's Download, and the banner's Try again: opens the APK's link in the browser, which
 * downloads it. The card goes away until the next launch; if the link can't open, the banner
 * offers to try again.
 */
export async function downloadApkUpdate(): Promise<void> {
  const { phase, release } = useApkUpdate.getState();
  if (!release || (phase !== 'available' && phase !== 'failed')) return;
  useApkUpdate.setState({ phase: 'idle', openedVersion: release.version });
  try {
    await Linking.openURL(release.url);
  } catch {
    useApkUpdate.setState({ phase: 'failed', openedVersion: null });
  }
}
