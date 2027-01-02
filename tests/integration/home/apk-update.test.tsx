// APK updates from GitHub Releases (Dec 19), from 1.0.1: Home's "Update available" sheet names the
// two versions and the size, with one Update button (UpdateSheet, Dec 26); after the tap it closes
// and the APK downloads in the background; a failure shows Try again. Once downloaded it installs
// with no screen when the user leaves the app from a tab (Android 12+, one-time OK given), or
// Android asks right away. OTA updates always go first. Also the OTA network rule: on Wi-Fi an
// update downloads by itself, on mobile data up to 10 MB does, a bigger one waits for a tap.
import { AppState, type AppStateStatus, Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import * as Sentry from '@sentry/react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import {
  APK_CHECK_INTERVAL_MS,
  DOWNLOAD_PROGRESS_MS,
  isNewer,
  HASH_FETCH_TIMEOUT_MS,
  parseSha256File,
  pickRelease,
  APP_DOWNLOAD_TIMEOUT_MS,
  RELEASES_URL,
  resetApkUpdate,
  STUCK_INSTALL_MS,
  useApkUpdate,
  verifyApkFile,
} from '@/features/updates/apkUpdate';
import { UpdateSheet, useClosedUpdates } from '@/features/updates/UpdateSheet';
import { ApkUpdateRunner } from '@/features/updates/UpdateRunner';
import { updateInBackground, useAppUpdate } from '@/features/updates/appUpdate';
import i18n from '@/i18n';
import { withSystemScreen } from '@/lib/systemScreen';

/** The sheet on Home, with the check that the app's layout runs (UpdateRunner). */
const Ui = () => (
  <>
    <ApkUpdateRunner />
    <UpdateSheet />
  </>
);

const GOOD_HEX = '0123456789abcdef'.repeat(4);

const mockUpdater = {
  versionName: jest.fn(() => '1.0.1'),
  installerPackageName: jest.fn((): string | null => 'com.google.android.packageinstaller'),
  isUnmeteredNetwork: jest.fn(() => true),
  canRequestPackageInstalls: jest.fn(() => true),
  canInstallSilently: jest.fn(() => true),
  openInstallPermissionSettings: jest.fn(),
  confirmPendingInstall: jest.fn(
    async (): Promise<'success' | 'pending_user_action' | 'none'> => 'success',
  ),
  installApk: jest.fn(async (): Promise<'success' | 'pending_user_action'> => 'success'),
  sha256File: jest.fn(async (): Promise<string> => GOOD_HEX),
};
jest.mock('../../../modules/app-updater', () => ({
  get NuqtaAppUpdater() {
    return mockUpdater;
  },
}));

const mockDownload = jest.fn();
type Progress = (d: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void;
let mockProgress: Progress | undefined;
const mockCreateDownload = jest.fn((url: string, path: string) => ({
  downloadAsync: () => mockDownload(url, path),
}));
const mockInfo = jest.fn(async (_path: string) => ({ exists: false }) as Record<string, unknown>);
const mockReadDir = jest.fn(async (_path: string) => [] as string[]);
const mockDeleteAsync = jest.fn(async () => undefined);
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  getInfoAsync: (p: string) => mockInfo(p),
  deleteAsync: (...args: unknown[]) => mockDeleteAsync(...args),
  readDirectoryAsync: (p: string) => mockReadDir(p),
  createDownloadResumable: (url: string, path: string, _o: unknown, onData: Progress) => {
    mockProgress = onData;
    return mockCreateDownload(url, path);
  },
}));

const mockCheck = jest.fn();
const mockFetchUpdate = jest.fn();
jest.mock('expo-updates', () => ({
  isEnabled: true,
  isEmbeddedLaunch: false,
  manifest: undefined,
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetchUpdate(),
  reloadAsync: jest.fn(),
}));
let mockPathname = '/';
let mockBlur: (() => void) | void;
jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
  // Home is the focused screen; a test leaves it by calling `mockBlur`.
  useFocusEffect: (effect: () => () => void) =>
    jest.requireActual('react').useEffect(() => {
      mockBlur = effect();
      return mockBlur;
    }, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const APK = 'https://github.com/bahaayoussof/Nuqta/releases/download/v1.0.2/nuqta-v1.0.2.apk';
const release = (tag: string, extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  assets: [
    {
      name: `nuqta-${tag}.apk`,
      size: 27_000_000,
      browser_download_url: `https://github.com/bahaayoussof/Nuqta/releases/download/${tag}/nuqta-${tag}.apk`,
    },
  ],
  ...extra,
});
const releaseWithHash = (tag: string) =>
  release(tag, {
    assets: [
      {
        name: `nuqta-${tag}.apk`,
        size: 27_000_000,
        browser_download_url: `https://github.com/bahaayoussof/Nuqta/releases/download/${tag}/nuqta-${tag}.apk`,
      },
      {
        name: `nuqta-${tag}.apk.sha256`,
        size: 81,
        browser_download_url: `https://github.com/bahaayoussof/Nuqta/releases/download/${tag}/nuqta-${tag}.apk.sha256`,
      },
    ],
  });
let releases: unknown[] = [];
let sha256FileText: string | null = null;
const mockHttp = jest.fn(async (url: string, init?: { method?: string }) => {
  if (url === RELEASES_URL) return { ok: true, json: async () => releases };
  if (url.endsWith('.sha256')) {
    if (sha256FileText === null) return { ok: false };
    return { ok: true, text: async () => sha256FileText };
  }
  return {
    ok: init?.method === 'HEAD',
    headers: { get: () => '1000' },
  };
});

const AVAILABLE = ['تحديث متاح', 'الإصدار', '\u2066v1.0.2 • 26 MB\u2069', 'تحديث'];
const FAILED_DOWNLOAD = 'تحديث نقطة ماتحمّلش. اتأكد من النت وجرّب تاني.';
const FAILED_INSTALL = 'تحديث نقطة ماتسطّبش. جرّب تاني.';

/** The sheet while the download is coming in: no button, the row fills. */
const coming = (label: string) => ['تحديث متاح', 'الإصدار', '\u2066v1.0.2 • 26 MB\u2069', label];
const fill = () => tree!.root.findAll((n) => n.props.testID === 'update-fill' && !!n.type)[0];
const close = () => act(async () => tree!.root.findByType(BottomSheet).props.onClose());
/** A download that stays on its way until the test finishes it. */
function held() {
  let finish!: (uri?: string) => void;
  mockDownload.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = (uri = 'file:///cache/nuqta-1.0.2.apk') => resolve({ status: 200, uri });
    }),
  );
  return async () => {
    await act(async () => finish());
    await flush();
  };
}

/** Downloads with the sheet closed meanwhile: the install waits for a leave. */
async function downloadClosed() {
  const finish = held();
  await press();
  await close();
  await finish();
}

const failed = (message: string) => [
  'تحديث متاح',
  'الإصدار',
  '\u2066v1.0.2 • 26 MB\u2069',
  message,
  'حاول تاني',
];

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
const realFetch = globalThis.fetch;
let tree: ReactTestRenderer | null = null;
let handlers: ((s: AppStateStatus) => void)[] = [];

const flush = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show() {
  await act(async () => {
    tree = create(<Ui />);
  });
  await flush();
}

async function goTo(pathname: string) {
  mockPathname = pathname;
  await act(async () => tree!.update(<Ui />));
}

async function appGoes(state: AppStateStatus) {
  AppState.currentState = state; // as React Native does before it calls the listeners
  await act(async () => handlers.forEach((h) => h(state)));
  await flush();
}

/** What the sheet says while it is up; nothing while it is closed. */
const texts = () => {
  const sheet = tree!.root.findAllByType(BottomSheet)[0];
  return sheet?.props.visible ? sheet.findAllByType(Text).map((n) => String(n.props.children)) : [];
};
const press = async () => {
  await act(async () => tree!.root.findByType(Button).props.onPress());
  await flush();
};

const realOS = Platform.OS;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

beforeAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = false;
  setOS('android');
  globalThis.fetch = mockHttp as unknown as typeof fetch;
});

afterAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
  setOS(realOS);
  globalThis.fetch = realFetch;
});

beforeEach(async () => {
  useClosedUpdates.setState({ closed: [] });
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  jest.clearAllMocks();
  mockProgress = undefined;
  AppState.currentState = 'active'; // a test that left the app doesn't leak into the next
  resetApkUpdate();
  // The OTA check already ran and found nothing.
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: 1, sizeBytes: null, approved: false });
  // Every release the workflow makes carries its .sha256 asset.
  releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
  mockUpdater.versionName.mockReturnValue('1.0.1');
  mockUpdater.installerPackageName.mockReturnValue('com.google.android.packageinstaller');
  mockUpdater.canRequestPackageInstalls.mockReturnValue(true);
  mockUpdater.canInstallSilently.mockReturnValue(true);
  mockUpdater.isUnmeteredNetwork.mockReturnValue(true);
  mockUpdater.installApk.mockResolvedValue('success');
  mockUpdater.sha256File = jest.fn(async () => GOOD_HEX);
  mockInfo.mockResolvedValue({ exists: false });
  mockReadDir.mockResolvedValue([]);
  sha256FileText = `${GOOD_HEX}  nuqta-v1.0.2.apk\n`;
  mockDownload.mockImplementation(async (_url: string, path: string) => ({
    status: 200,
    uri: path,
  }));
  mockPathname = '/';
  handlers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    handlers.push(handler as (s: AppStateStatus) => void);
    return {
      remove: () => {
        handlers = handlers.filter((h) => h !== handler);
      },
    };
  });
});

afterEach(async () => {
  // A settings screen opened by a test closes with it (see `expectSystemScreen`).
  await appGoes('active');
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

describe('picking the release', () => {
  test('skips drafts, prereleases and releases with no APK, and takes the newest', () => {
    const picked = pickRelease([
      release('v1.0.4', { draft: true }),
      release('v1.0.3', { prerelease: true }),
      { tag_name: 'v1.0.9', draft: false, prerelease: false, assets: [] },
      release('v1.0.1'),
      release('v1.0.2'),
    ]);
    expect(picked).toEqual({ version: '1.0.2', url: APK, size: 27_000_000, sha256Url: null });
  });

  test('picks the .sha256 asset of the same release, and null without one', () => {
    const picked = pickRelease([releaseWithHash('v1.0.2'), release('v1.0.1')]);
    expect(picked).toEqual({
      version: '1.0.2',
      url: APK,
      size: 27_000_000,
      sha256Url:
        'https://github.com/bahaayoussof/Nuqta/releases/download/v1.0.2/nuqta-v1.0.2.apk.sha256',
    });
    expect(pickRelease([release('v1.0.2')])).toMatchObject({ sha256Url: null });
  });

  test('compares versions as numbers', () => {
    expect(isNewer('1.0.10', '1.0.9')).toBe(true);
    expect(isNewer('1.0.1', '1.0.1')).toBe(false);
    expect(isNewer('1.0.0', '1.0.1')).toBe(false);
    expect(isNewer('2.0.0', '1.9.9')).toBe(true);
  });
});

describe('parsing the published hash', () => {
  test('parses sha256sum output, text and binary mode', () => {
    expect(parseSha256File(`${GOOD_HEX}  nuqta-v1.0.2.apk\n`)).toBe(GOOD_HEX);
    expect(parseSha256File(`${GOOD_HEX} *nuqta-v1.0.2.apk\n`)).toBe(GOOD_HEX);
    expect(parseSha256File(`${GOOD_HEX}\n`)).toBe(GOOD_HEX);
  });

  test('rejects anything that is not one 64-hex digest', () => {
    expect(parseSha256File('')).toBeNull();
    expect(parseSha256File('not a hash\n')).toBeNull();
    expect(parseSha256File(`${'a'.repeat(63)}\n`)).toBeNull();
    expect(parseSha256File(`${'g'.repeat(64)}\n`)).toBeNull();
  });

  test('accepts an uppercase digest (PowerShell Get-FileHash) as lowercase', () => {
    expect(parseSha256File(`${GOOD_HEX.toUpperCase()}  nuqta-v1.0.2.apk\r\n`)).toBe(GOOD_HEX);
  });
});

describe('verifyApkFile', () => {
  const hashed = () => pickRelease([releaseWithHash('v1.0.2')])!;
  const path = 'file:///cache/nuqta-1.0.2.apk';

  test('verified when the native hash matches the published one', async () => {
    await expect(verifyApkFile(hashed(), path)).resolves.toEqual({ status: 'verified' });
  });

  test('mismatch when they differ', async () => {
    mockUpdater.sha256File.mockResolvedValue('0'.repeat(64));
    await expect(verifyApkFile(hashed(), path)).resolves.toEqual({ status: 'mismatch' });
  });

  test('unverified with no hash asset, and no hash fetch is made', async () => {
    const noHash = pickRelease([release('v1.0.2')])!;
    await expect(verifyApkFile(noHash, path)).resolves.toEqual({
      status: 'unverified',
      reason: 'no-hash-asset',
    });
    expect(mockHttp).not.toHaveBeenCalledWith(
      expect.stringContaining('.sha256'),
      expect.anything(),
    );
  });

  test('unverified when the native module predates sha256File', async () => {
    const updater = mockUpdater as unknown as { sha256File?: unknown };
    delete updater.sha256File;
    await expect(verifyApkFile(hashed(), path)).resolves.toEqual({
      status: 'unverified',
      reason: 'native-unavailable',
    });
  });

  test('unverified when the hash file cannot be fetched', async () => {
    sha256FileText = null;
    await expect(verifyApkFile(hashed(), path)).resolves.toEqual({
      status: 'unverified',
      reason: 'hash-fetch-failed',
    });
  });

  test('a hash request that never answers gives up after the time limit', async () => {
    jest.useFakeTimers();
    try {
      mockHttp.mockImplementationOnce(
        (_url: string, init?: { signal?: AbortSignal }) =>
          new Promise((_resolve, reject) =>
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
          ),
      );
      const result = verifyApkFile(hashed(), path);
      jest.advanceTimersByTime(HASH_FETCH_TIMEOUT_MS);
      await expect(result).resolves.toEqual({
        status: 'unverified',
        reason: 'hash-fetch-failed',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test('unverified when the hash file is malformed', async () => {
    sha256FileText = 'not a hash\n';
    await expect(verifyApkFile(hashed(), path)).resolves.toEqual({
      status: 'unverified',
      reason: 'hash-malformed',
    });
  });
});

test('a newer APK opens the sheet with the versions, the size and one Update button', async () => {
  await show();
  expect(mockHttp).toHaveBeenCalledWith(RELEASES_URL, expect.anything());
  expect(texts()).toEqual(AVAILABLE);
});

test('nothing shows when the installed APK is the newest', async () => {
  mockUpdater.versionName.mockReturnValue('1.0.2');
  await show();
  expect(texts()).toEqual([]);
});

test('an app installed from Google Play never checks', async () => {
  mockUpdater.installerPackageName.mockReturnValue('com.android.vending');
  await show();
  expect(mockHttp).not.toHaveBeenCalled();
  expect(texts()).toEqual([]);
});

test('waits while the OTA side has anything to show, and never shows with it', async () => {
  useAppUpdate.setState({ phase: 'downloading' });
  await show();
  expect(mockHttp).not.toHaveBeenCalled();

  await act(async () => useAppUpdate.setState({ phase: 'idle' }));
  await flush();
  expect(texts()).toEqual(AVAILABLE);

  // The OTA goes first: its sheet, not the APK's.
  await act(async () => useAppUpdate.setState({ phase: 'large', sizeBytes: 12_000_000 }));
  await flush();
  expect(texts()).toEqual(['تحديث متاح', 'الإصدار', '\u206612 MB\u2069', 'تحديث']);
});

test('after Update the row fills as the download comes in', async () => {
  await show();
  const finish = held();
  await press();
  expect(mockCreateDownload).toHaveBeenCalledWith(APK, 'file:///cache/nuqta-1.0.2.apk');
  expect(texts()).toEqual(coming('جاري التحميل'));

  await act(async () =>
    mockProgress!({ totalBytesWritten: 16_740_000, totalBytesExpectedToWrite: 27_000_000 }),
  );
  expect(texts()).toEqual(coming('جاري التحميل 62%'));
  expect(JSON.stringify(fill().props.style)).toContain('"width":"62%"');
  await finish();
});

test('an open sheet installs as soon as the download is in', async () => {
  await show();
  const finish = held();
  await press();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  await finish();
  expect(mockUpdater.installApk).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
  expect(texts()).toEqual([]);
});

test('closed during the download, it installs only when they leave from a tab', async () => {
  await show();
  const finish = held();
  await press();
  await close();
  expect(texts()).toEqual([]);

  await goTo('/transaction/new');
  await finish();
  expect(useApkUpdate.getState().phase).toBe('downloaded');
  await appGoes('background');
  expect(mockUpdater.installApk).not.toHaveBeenCalled();

  await appGoes('active');
  await goTo('/');
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
});

test('on another screen (adding something) when it is in: nothing installs', async () => {
  await show();
  const finish = held();
  await press();
  await act(async () => mockBlur?.());
  await goTo('/transaction/new');
  await finish();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
});

test('the app left during the download: not installed on the return, but on the next leave', async () => {
  await show();
  const finish = held();
  await press();
  await appGoes('background');
  await finish();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  await appGoes('active');
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
});

test('Android’s screen never opens over something else: the sheet offers it later', async () => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  await show();
  const finish = held();
  await press();
  await close();
  await finish();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  expect(mockUpdater.openInstallPermissionSettings).not.toHaveBeenCalled();

  await appGoes('background');
  await appGoes('active');
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  expect(texts()).toEqual(AVAILABLE);
  await press();
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
  expect(mockCreateDownload).toHaveBeenCalledTimes(1);
});

test('a screen the app opened is not leaving: no install under it', async () => {
  await show();
  await downloadClosed();
  await goTo('/settings');
  await withSystemScreen(async () => {
    await appGoes('background');
  });
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  await appGoes('active');
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
});

// Audit Dec 24, #11: the install waits for the backup and then for the file's hash. If the user is
// back by then, Android would close the app in their hands.
test('back in the app before the hash is ready: nothing installs until they leave again', async () => {
  await show();
  await downloadClosed();
  let hashed!: (hex: string) => void;
  mockUpdater.sha256File.mockReturnValueOnce(new Promise((resolve) => (hashed = resolve)));
  sha256FileText = `${GOOD_HEX}  nuqta-v1.0.2.apk`;
  releases = [releaseWithHash('v1.0.2')];
  await goTo('/');
  await appGoes('background');
  await appGoes('active');
  await goTo('/transaction/new');
  await act(async () => hashed(GOOD_HEX));
  await flush();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  expect(useApkUpdate.getState().phase).toBe('downloaded');

  await goTo('/');
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
});

test('when Android must ask (older Android), it asks right after the download', async () => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  await show();
  await press();
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);
});

test('the first time, Settings asks for the one-time OK, and the install goes on after it', async () => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  mockUpdater.canRequestPackageInstalls.mockReturnValue(false);
  await show();
  await press();
  expect(mockUpdater.openInstallPermissionSettings).toHaveBeenCalledTimes(1);
  expect(mockUpdater.installApk).not.toHaveBeenCalled();

  mockUpdater.canRequestPackageInstalls.mockReturnValue(true);
  await appGoes('active');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
});

test('coming back without the OK shows Try again, which asks again', async () => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  mockUpdater.canRequestPackageInstalls.mockReturnValue(false);
  await show();
  await press();
  await appGoes('active');
  expect(texts()).toEqual(failed(FAILED_INSTALL));

  await press();
  expect(mockUpdater.openInstallPermissionSettings).toHaveBeenCalledTimes(2);
  expect(mockCreateDownload).toHaveBeenCalledTimes(1); // not downloaded again
});

test('a confirmation Android kept while the app was away shows when it is back', async () => {
  mockUpdater.installApk.mockResolvedValue('pending_user_action');
  await show();
  await downloadClosed();
  await goTo('/');
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);

  await appGoes('active');
  expect(mockUpdater.confirmPendingInstall).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);
});

// Audit Dec 24, #36: the result of that screen was lost, so a refused install showed nothing.
test.each([
  [
    'the user declines it',
    () => Promise.reject(Object.assign(new Error('no'), { code: 'E_CANCELLED' })),
  ],
  ['Android has already dropped the install', () => Promise.resolve('none' as const)],
])('a kept confirmation shows Try again when %s', async (_name, answer) => {
  mockUpdater.installApk.mockResolvedValueOnce('pending_user_action');
  mockUpdater.confirmPendingInstall.mockImplementationOnce(answer);
  await show();
  await downloadClosed();
  await goTo('/');
  await appGoes('background');
  await appGoes('active');
  expect(texts()).toEqual(failed(FAILED_INSTALL));

  await press(); // Try again starts a new install from the APK already downloaded
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(2);
  expect(mockCreateDownload).toHaveBeenCalledTimes(1);
});

// Review Dec 23, item 16: Android does not always send the final answer of an install. Back in
// front, a stuck install is given up on, Try again shows, and it installs again.
test('an install Android never answers shows Try again once the app is back, and installs again', async () => {
  mockUpdater.installApk.mockReturnValueOnce(new Promise(() => undefined));
  await show();
  await downloadClosed();
  await goTo('/');
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
  expect(useApkUpdate.getState().phase).toBe('installing');

  const realSetTimeout = global.setTimeout;
  let giveUp: (() => void) | undefined;
  const spy = jest.spyOn(global, 'setTimeout').mockImplementation(((
    fn: () => void,
    ms?: number,
  ) => {
    if (ms === STUCK_INSTALL_MS) {
      giveUp = fn;
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }
    return realSetTimeout(fn, ms);
  }) as typeof setTimeout);
  await appGoes('active');
  spy.mockRestore();
  expect(giveUp).toBeDefined();
  await act(async () => giveUp!());
  await flush();
  expect(texts()).toEqual(failed(FAILED_INSTALL));

  await press(); // Try again: the APK is still there, so it installs on the next leave
  await appGoes('background');
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(2);
});

test('a declined install shows Try again', async () => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  mockUpdater.installApk.mockRejectedValue(Object.assign(new Error('no'), { code: 'E_CANCELLED' }));
  await show();
  await press();
  expect(texts()).toEqual(failed(FAILED_INSTALL));
});

test('a failed download shows Try again, which downloads again', async () => {
  mockDownload.mockRejectedValueOnce(new Error('offline'));
  await show();
  await press();
  expect(texts()).toEqual(failed(FAILED_DOWNLOAD));

  await press();
  expect(mockCreateDownload).toHaveBeenCalledTimes(2);
  expect(useApkUpdate.getState().phase).toBe('downloaded');
});

test('a download inside the app that never ends is cancelled and offers Try again', async () => {
  const cancel = jest.fn(async () => undefined);
  mockCreateDownload.mockImplementationOnce(() => ({
    downloadAsync: () => new Promise(() => undefined),
    cancelAsync: cancel,
  }));
  await show();
  jest.useFakeTimers();
  await act(async () => tree!.root.findByType(Button).props.onPress());
  await act(async () => {
    await jest.advanceTimersByTimeAsync(APP_DOWNLOAD_TIMEOUT_MS);
  });
  jest.useRealTimers();
  await flush();
  expect(cancel).toHaveBeenCalled();
  expect(texts()).toEqual(failed(FAILED_DOWNLOAD));
});

test('an APK already downloaded earlier is not downloaded again', async () => {
  mockInfo.mockResolvedValue({ exists: true, size: 27_000_000 });
  await show();
  expect(texts()).toEqual([]);
  expect(useApkUpdate.getState().phase).toBe('downloaded');
  expect(mockCreateDownload).not.toHaveBeenCalled();
});

// An APK downloaded in an earlier launch and not installed opened Android's screen on every start.
test.each([
  ['the install needs its screen', true],
  ['installing apps is not allowed yet', false],
])('an APK left from an earlier launch opens nothing by itself when %s', async (_n, allowed) => {
  mockUpdater.canInstallSilently.mockReturnValue(false);
  mockUpdater.canRequestPackageInstalls.mockReturnValue(allowed);
  mockInfo.mockResolvedValue({ exists: true, size: 27_000_000 });
  await show();
  expect(mockUpdater.openInstallPermissionSettings).not.toHaveBeenCalled();
  expect(mockUpdater.installApk).not.toHaveBeenCalled();
  expect(texts()).toEqual(AVAILABLE);

  await press();
  expect(mockUpdater.openInstallPermissionSettings).toHaveBeenCalledTimes(allowed ? 0 : 1);
  expect(mockUpdater.installApk).toHaveBeenCalledTimes(allowed ? 1 : 0);
  expect(mockCreateDownload).not.toHaveBeenCalled();
});

describe('hash verification before install', () => {
  const capture = () => Sentry.captureException as jest.Mock;

  test('a matching hash installs when the user leaves, and nothing is reported', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    await show();
    await press();
    expect(useApkUpdate.getState().phase).toBe('downloaded');

    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.sha256File).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
    expect(mockUpdater.installApk).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
    expect(capture()).not.toHaveBeenCalled();
  });

  test('a mismatching hash refuses the install, deletes the APK and reports', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    mockUpdater.sha256File.mockResolvedValue('0'.repeat(64));
    await show();
    await press();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(texts()).toEqual(failed(FAILED_DOWNLOAD));
    expect(mockDeleteAsync).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk', {
      idempotent: true,
    });
    expect(capture()).toHaveBeenCalledTimes(1);
    expect(capture().mock.calls[0][0]).toBeInstanceOf(Error);
    expect(capture().mock.calls[0][0].message).toContain('SHA-256 mismatch');

    // Try again re-downloads; with the hash fixed it verifies and installs.
    mockUpdater.sha256File.mockResolvedValue(GOOD_HEX);
    await press();
    expect(mockCreateDownload).toHaveBeenCalledTimes(2);
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
  });

  test('a release with no hash asset does not install, and is reported', async () => {
    releases = [release('v1.0.2'), release('v1.0.1')];
    await show();
    await press();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(capture()).toHaveBeenCalledTimes(1);
    expect(capture().mock.calls[0][0].message).toContain('SHA-256 asset missing');
    expect(useApkUpdate.getState()).toMatchObject({ phase: 'failed', failedStep: 'install' });
  });

  test('an APK built before the native hash exists still installs, but reports it', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    const updater = mockUpdater as unknown as { sha256File?: unknown };
    delete updater.sha256File;
    await show();
    await downloadClosed();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
    expect(capture()).toHaveBeenCalledTimes(1);
    expect(capture().mock.calls[0][0].message).toContain('native-unavailable');
  });

  // Audit Dec 24, #20: it was installed unchecked, and Try again failed until a restart.
  test('an APK Android cleared from the cache is not installed: Try again downloads it again', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    sha256FileText = `${GOOD_HEX}  nuqta-v1.0.2.apk\n`;
    mockUpdater.sha256File.mockRejectedValueOnce(new Error('ENOENT'));
    await show();
    await press();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(texts()).toEqual(failed(FAILED_DOWNLOAD));
    expect(capture()).not.toHaveBeenCalled();

    await press();
    expect(mockCreateDownload).toHaveBeenCalledTimes(2);
    await appGoes('background');
    expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
  });

  test("a hash that can't be read does not install: Try again reads it again and installs", async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    sha256FileText = null; // the hash request fails (no connection, a timeout)
    await show();
    await press();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(texts()).toEqual(failed(FAILED_INSTALL));
    expect(capture()).not.toHaveBeenCalled(); // a bad connection is not a bug

    sha256FileText = `${GOOD_HEX}  nuqta-v1.0.2.apk\n`;
    mockUpdater.canInstallSilently.mockReturnValue(false);
    await press();
    expect(mockCreateDownload).toHaveBeenCalledTimes(1); // the file is kept, not downloaded again
    expect(mockUpdater.installApk).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk');
  });

  test('a malformed hash file does not install, and is reported', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    sha256FileText = 'not a hash\n';
    await show();
    await press();
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(texts()).toEqual(failed(FAILED_INSTALL));
    expect(capture()).toHaveBeenCalledTimes(1);
    expect(capture().mock.calls[0][0].message).toContain('malformed');
  });

  test('an APK downloaded earlier is verified before it installs', async () => {
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')];
    mockInfo.mockResolvedValue({ exists: true, size: 27_000_000 });
    mockUpdater.sha256File.mockResolvedValue('0'.repeat(64));
    await show();
    expect(useApkUpdate.getState().phase).toBe('downloaded');
    expect(mockCreateDownload).not.toHaveBeenCalled();

    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).not.toHaveBeenCalled();
    expect(texts()).toEqual(failed(FAILED_DOWNLOAD));
  });
});

test('after a download, older APKs are deleted from the cache', async () => {
  mockReadDir.mockResolvedValue(['nuqta-1.0.1.apk', 'nuqta-1.0.0.apk', 'other.txt']);
  await show();
  await press();
  // Three deletes: the download's own same-version file first, then the two older APKs.
  expect(mockDeleteAsync).toHaveBeenCalledTimes(3);
  expect(mockDeleteAsync).toHaveBeenCalledWith('file:///cache/nuqta-1.0.1.apk', {
    idempotent: true,
  });
  expect(mockDeleteAsync).toHaveBeenCalledWith('file:///cache/nuqta-1.0.0.apk', {
    idempotent: true,
  });
  expect(mockDeleteAsync).not.toHaveBeenCalledWith(
    expect.stringContaining('other.txt'),
    expect.anything(),
  );
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  await show();
  expect(texts()).toEqual(['Update available', 'Version', '\u2066v1.0.2 • 26 MB\u2069', 'Update']);
});

describe('OTA updates and the network (APKs with the native updater)', () => {
  beforeEach(() => {
    useAppUpdate.setState({ phase: 'idle', lastCheckAt: null, sizeBytes: null, approved: false });
    mockCheck.mockResolvedValue({
      isAvailable: true,
      manifest: { launchAsset: { url: 'https://assets.test/bundle' }, assets: [] },
    });
    mockFetchUpdate.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false });
  });

  test('on Wi-Fi an update downloads by itself', async () => {
    mockUpdater.isUnmeteredNetwork.mockReturnValue(true);
    await act(async () => updateInBackground(1_000));
    expect(mockFetchUpdate).toHaveBeenCalledTimes(1);
    expect(useAppUpdate.getState().phase).toBe('ready');
  });

  test('on mobile data an update up to 10 MB downloads by itself', async () => {
    mockUpdater.isUnmeteredNetwork.mockReturnValue(false);
    await act(async () => updateInBackground(1_000));
    expect(mockFetchUpdate).toHaveBeenCalledTimes(1);
  });

  test('on mobile data an update over 10 MB waits for a tap', async () => {
    mockUpdater.isUnmeteredNetwork.mockReturnValue(false);
    mockHttp.mockImplementationOnce(async () => ({
      ok: true,
      headers: { get: () => String(12 * 1024 * 1024) },
    }));
    await act(async () => updateInBackground(1_000));
    expect(mockFetchUpdate).not.toHaveBeenCalled();
    expect(useAppUpdate.getState()).toMatchObject({ phase: 'large', sizeBytes: 12 * 1024 * 1024 });
  });
});

test('once the installed APK is the newest, the APK left in the cache is deleted', async () => {
  mockUpdater.versionName.mockReturnValue('1.0.2');
  mockReadDir.mockResolvedValue(['nuqta-1.0.2.apk', 'nuqta-1.0.1.apk', 'other.txt']);
  await show();
  expect(texts()).toEqual([]);
  expect(mockDeleteAsync).toHaveBeenCalledTimes(2);
  expect(mockDeleteAsync).toHaveBeenCalledWith('file:///cache/nuqta-1.0.2.apk', {
    idempotent: true,
  });
  expect(mockDeleteAsync).not.toHaveBeenCalledWith('file:///cache/other.txt', expect.anything());
});

describe('the check runs from the layout, not from Home (Dec 26)', () => {
  test('a newer APK found while Home is not on screen is on the card as soon as Home shows', async () => {
    // Only the layout's runner: Home is hidden (a frozen tab), so no card renders yet.
    await act(async () => {
      tree = create(<ApkUpdateRunner />);
    });
    await flush();
    expect(useApkUpdate.getState().phase).toBe('available');
    expect(texts()).toEqual([]);
    // Home shows: the card is already there, with no new check.
    const calls = mockHttp.mock.calls.length;
    await act(async () => tree!.update(<Ui />));
    expect(texts()).toEqual(AVAILABLE);
    expect(mockHttp.mock.calls.length).toBe(calls);
  });
});

describe('checking again (Dec 26: a check with no internet held the card for a day)', () => {
  const releaseCalls = () => mockHttp.mock.calls.filter(([url]) => url === RELEASES_URL).length;
  /** The card goes away as if seen, keeping what the check remembers (its ETag). */
  const resetCardOnly = () =>
    useApkUpdate.setState({ phase: 'idle', release: null, fileUri: null });

  test("no internet on the first check: it doesn't count, and coming back to the app checks again", async () => {
    mockHttp.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await show();
    expect(texts()).toEqual([]);
    expect(useApkUpdate.getState().lastCheckAt).toBeNull();
    await appGoes('background');
    await appGoes('active');
    expect(texts()).toEqual(AVAILABLE);
  });

  test('every return to the app checks again, past a one-minute gap after GitHub answered', async () => {
    const start = 1_000_000_000_000;
    const now = jest.spyOn(Date, 'now').mockReturnValue(start);
    releases = [releaseWithHash('v1.0.1')]; // nothing newer yet
    await show();
    expect(releaseCalls()).toBe(1);
    expect(texts()).toEqual([]);
    releases = [releaseWithHash('v1.0.2'), release('v1.0.1')]; // published meanwhile
    await appGoes('background');
    await appGoes('active');
    expect(releaseCalls()).toBe(1); // straight back: no second request in the same minute
    now.mockReturnValue(start + APK_CHECK_INTERVAL_MS);
    await appGoes('background');
    await appGoes('active');
    expect(releaseCalls()).toBe(2);
    expect(texts()).toEqual(AVAILABLE);
  });

  test("GitHub's rate limit doesn't count as a check either", async () => {
    mockHttp.mockImplementationOnce(async () => ({ ok: false, status: 403 }) as never);
    await show();
    expect(useApkUpdate.getState().lastCheckAt).toBeNull();
    await appGoes('background');
    await appGoes('active');
    expect(texts()).toEqual(AVAILABLE);
  });

  test('an unchanged list (304) reuses the last answer', async () => {
    const start = 1_000_000_000_000;
    const now = jest.spyOn(Date, 'now').mockReturnValue(start);
    mockHttp.mockImplementationOnce(
      async () =>
        ({
          ok: true,
          status: 200,
          headers: { get: (h: string) => (h.toLowerCase() === 'etag' ? '"v1"' : null) },
          json: async () => releases,
        }) as never,
    );
    await show();
    expect(texts()).toEqual(AVAILABLE);
    await act(async () => resetCardOnly());
    now.mockReturnValue(start + APK_CHECK_INTERVAL_MS);
    mockHttp.mockImplementationOnce(async (_url, init) => {
      const headers = (init as { headers?: Record<string, string> } | undefined)?.headers;
      expect(headers?.['If-None-Match']).toBe('"v1"');
      return { ok: false, status: 304 } as never;
    });
    await appGoes('background');
    await appGoes('active');
    expect(texts()).toEqual(AVAILABLE);
  });
});

// Zaki, Dec 26: from 1.2.0 Android's DownloadManager downloads the APK, so leaving or closing the
// app doesn't cut it off.
describe("Android's download manager (APKs from 1.2.0)", () => {
  const native = mockUpdater as typeof mockUpdater & {
    downloadApk?: jest.Mock;
    hasDownload?: jest.Mock;
    downloadedBytes?: jest.Mock;
    clearDownloads?: jest.Mock;
  };
  const path = 'file:///cache/nuqta-1.0.2.apk';

  beforeEach(() => {
    native.downloadApk = jest.fn(async () => undefined);
    native.hasDownload = jest.fn(() => false);
    native.downloadedBytes = jest.fn(() => -1);
    native.clearDownloads = jest.fn();
  });

  afterEach(() => {
    delete native.downloadApk;
    delete native.hasDownload;
    delete native.downloadedBytes;
    delete native.clearDownloads;
  });

  test('Update hands the APK to Android, and it installs on leave as before', async () => {
    await show();
    await press();
    expect(native.downloadApk).toHaveBeenCalledWith(APK, path, 'Nuqta 1.0.2');
    expect(mockCreateDownload).not.toHaveBeenCalled();
    expect(useApkUpdate.getState()).toMatchObject({ phase: 'downloaded', fileUri: path });
    await goTo('/');
    await appGoes('background');
    expect(mockUpdater.installApk).toHaveBeenCalledWith(path);
  });

  test('a download Android still holds is taken up on the next launch, with no new tap', async () => {
    native.hasDownload!.mockReturnValue(true);
    await show();
    expect(native.hasDownload).toHaveBeenCalledWith('Nuqta 1.0.2');
    expect(native.downloadApk).toHaveBeenCalledTimes(1);
    expect(texts()).toEqual([]);
    expect(useApkUpdate.getState().phase).toBe('downloaded');
  });

  test.each([
    ['silently', true],
    ["with Android's screen", false],
  ])(
    'one that finished while the app was closed, installed %s: not at start',
    async (_n, silent) => {
      mockUpdater.canInstallSilently.mockReturnValue(silent);
      native.hasDownload!.mockReturnValue(true);
      native.downloadedBytes!.mockReturnValue(27_000_000);
      await show();
      expect(useApkUpdate.getState().phase).toBe('downloaded');
      expect(mockUpdater.installApk).not.toHaveBeenCalled();
      expect(texts()).toEqual(silent ? [] : AVAILABLE);

      if (silent) await appGoes('background');
      else await press();
      expect(mockUpdater.installApk).toHaveBeenCalledTimes(1);
    },
  );

  test('the row fills from what Android says it has in', async () => {
    let finish!: () => void;
    native.downloadApk!.mockReturnValueOnce(new Promise<void>((r) => (finish = r)));
    native.downloadedBytes!.mockReturnValue(16_740_000);
    await show();
    await press();
    await act(async () => new Promise((r) => setTimeout(r, DOWNLOAD_PROGRESS_MS + 100)));
    expect(native.downloadedBytes).toHaveBeenCalledWith('Nuqta 1.0.2');
    expect(texts()).toEqual(coming('جاري التحميل 62%'));
    await act(async () => finish());
    await flush();
  });

  test('a failed download shows Try again', async () => {
    native.downloadApk!.mockRejectedValueOnce(
      Object.assign(new Error('failed'), { code: 'E_DOWNLOAD' }),
    );
    await show();
    await press();
    expect(texts()).toEqual(failed(FAILED_DOWNLOAD));
    await press();
    expect(native.downloadApk).toHaveBeenCalledTimes(2);
    expect(useApkUpdate.getState().phase).toBe('downloaded');
  });

  test("with Android's download service off, the app downloads it itself", async () => {
    native.downloadApk!.mockRejectedValueOnce(
      Object.assign(new Error('off'), { code: 'E_UNAVAILABLE' }),
    );
    await show();
    await press();
    expect(mockCreateDownload).toHaveBeenCalledWith(APK, path);
    expect(useApkUpdate.getState().phase).toBe('downloaded');
  });

  test('once up to date, the downloads Android holds are dropped', async () => {
    mockUpdater.versionName.mockReturnValue('1.0.2');
    await show();
    expect(native.clearDownloads).toHaveBeenCalledTimes(1);
  });
});
