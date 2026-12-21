// APK updates from GitHub Releases for APKs with no native updater (1.0.0), sent by OTA (Dec 19):
// Home shows "Nuqta X is available" with one Download button and no icon; the tap opens the APK's
// GitHub link in the browser and the card goes away; a link that can't open shows Try again.
// OTA updates always go first: the two cards never show together.
import { Alert, Linking, Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/design-system/Button';
import {
  checkApkUpdate,
  isNewer,
  LATEST_RELEASE_PAGE,
  pickRelease,
  releaseFromPage,
  RELEASES_URL,
  resetApkUpdate,
  useApkUpdate,
} from '@/features/updates/apkUpdate';
import { showUpdateDiagnostics } from '@/app/(app)/about';
import { ApkUpdateCard, OTA_WAIT_MS } from '@/features/updates/ApkUpdateCard';
import { useAppUpdate } from '@/features/updates/appUpdate';
import i18n from '@/i18n';

let mockVersion: string | undefined = '1.0.0';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: mockVersion };
    },
  },
}));
jest.mock('expo-updates', () => ({
  isEnabled: true,
  isEmbeddedLaunch: false,
  manifest: undefined,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

const apkUrl = (tag: string) =>
  `https://github.com/bahaayoussof/Nuqta/releases/download/${tag}/nuqta-${tag}.apk`;
const release = (tag: string, extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  assets: [{ name: `nuqta-${tag}.apk`, size: 27_000_000, browser_download_url: apkUrl(tag) }],
  ...extra,
});
let releases: unknown[] = [];
const mockHttp = jest.fn(async (url: string) => {
  if (url === RELEASES_URL) return { ok: true, json: async () => releases };
  return { ok: false };
});

const AVAILABLE = 'نسخة 1.0.1 من نقطة متاحة';
const FAILED = 'مقدرناش نفتح رابط تحميل نقطة. جرّب تاني.';

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
const realFetch = globalThis.fetch;
const realOS = Platform.OS;
let tree: ReactTestRenderer | null = null;
let openURL: jest.SpyInstance;

const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

const flush = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show() {
  await act(async () => {
    tree = create(<ApkUpdateCard />);
  });
  await flush();
}

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const press = async () => {
  await act(async () => tree!.root.findByType(Button).props.onPress());
  await flush();
};

beforeAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = false;
  globalThis.fetch = mockHttp as unknown as typeof fetch;
});

afterAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
  globalThis.fetch = realFetch;
  setOS(realOS);
});

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  jest.clearAllMocks();
  setOS('android');
  resetApkUpdate();
  // The OTA check already ran and found nothing.
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: 1, sizeBytes: null, approved: false });
  releases = [release('v1.0.1'), release('v1.0.0')];
  mockVersion = '1.0.0';
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  openURL.mockRestore();
});

describe('picking the release', () => {
  test('skips drafts, prereleases, releases with no APK and links off github.com; takes the newest', () => {
    const picked = pickRelease([
      release('v1.0.4', { draft: true }),
      release('v1.0.3', { prerelease: true }),
      { tag_name: 'v1.0.9', draft: false, prerelease: false, assets: [] },
      {
        tag_name: 'v1.0.8',
        draft: false,
        prerelease: false,
        assets: [{ name: 'x.apk', browser_download_url: 'https://example.com/x.apk' }],
      },
      release('v1.0.1'),
      release('v1.0.2'),
    ]);
    expect(picked).toEqual({ version: '1.0.2', url: apkUrl('v1.0.2'), size: 27_000_000 });
  });

  test('compares versions as numbers', () => {
    expect(isNewer('1.0.10', '1.0.9')).toBe(true);
    expect(isNewer('1.0.1', '1.0.1')).toBe(false);
    expect(isNewer('1.0.0', '1.0.1')).toBe(false);
    expect(isNewer('2.0.0', '1.9.9')).toBe(true);
  });
});

test('a newer APK shows the card with one Download button and no icon', async () => {
  await show();
  expect(mockHttp).toHaveBeenCalledWith(RELEASES_URL, expect.anything());
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);
});

test('Download opens the APK link in the browser and hides the card for this launch', async () => {
  await show();
  await press();
  expect(openURL).toHaveBeenCalledWith(apkUrl('v1.0.1'));
  expect(texts()).toEqual([]);

  // A later check in the same launch doesn't bring it back.
  await act(async () => checkApkUpdate(Date.now(), true));
  await flush();
  expect(texts()).toEqual([]);
});

test('a link that does not open shows Try again, which opens it again', async () => {
  openURL.mockRejectedValueOnce(new Error('no browser'));
  await show();
  await press();
  expect(texts()).toEqual([FAILED, 'حاول تاني']);

  await press();
  expect(openURL).toHaveBeenCalledTimes(2);
  expect(texts()).toEqual([]);
});

test('nothing shows when the installed version is the newest', async () => {
  mockVersion = '1.0.1';
  await show();
  expect(texts()).toEqual([]);
});

test('an unknown installed version counts as 1.0.0, the only APK on this runtime', async () => {
  mockVersion = undefined;
  await show();
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);
  expect(useApkUpdate.getState().lastResult).toBe('api ok 1.0.1; installed 1.0.0');
});

test('when the API fails, the latest release page gives the version and the APK link', async () => {
  mockHttp
    .mockImplementationOnce(async () => ({ ok: false, status: 403 }))
    .mockImplementationOnce(async () => ({
      ok: true,
      status: 200,
      url: 'https://github.com/bahaayoussof/Nuqta/releases/tag/v1.0.1',
    }));
  await show();
  expect(mockHttp.mock.calls.map((c) => c[0])).toEqual([RELEASES_URL, LATEST_RELEASE_PAGE]);
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);
  expect(useApkUpdate.getState().release).toEqual({
    version: '1.0.1',
    url: apkUrl('v1.0.1'),
    size: 0,
  });
  expect(useApkUpdate.getState().lastResult).toBe('api 403; page 200 1.0.1; installed 1.0.0');
});

test('reads only a release tag address on the repo from the latest release page', () => {
  expect(releaseFromPage('https://github.com/bahaayoussof/Nuqta/releases/tag/v1.2.3')?.url).toBe(
    apkUrl('v1.2.3'),
  );
  expect(releaseFromPage('https://github.com/bahaayoussof/Nuqta/releases')).toBeNull();
  expect(releaseFromPage('https://github.com/someone/Nuqta/releases/tag/v9.9.9')).toBeNull();
});

test('a failed or offline check says nothing', async () => {
  mockHttp.mockRejectedValueOnce(new Error('offline'));
  await show();
  expect(texts()).toEqual([]);
});

test('outside Android it never checks', async () => {
  setOS('ios');
  await show();
  expect(mockHttp).not.toHaveBeenCalled();
});

test('checks again at most daily', async () => {
  await act(async () => checkApkUpdate(1_000));
  await act(async () => checkApkUpdate(2_000));
  expect(mockHttp).toHaveBeenCalledTimes(1);
  await act(async () => checkApkUpdate(1_000 + 24 * 60 * 60 * 1000));
  expect(mockHttp).toHaveBeenCalledTimes(2);
});

test('waits while the OTA side has anything to show, and never shows with it', async () => {
  useAppUpdate.setState({ phase: 'downloading' });
  await show();
  expect(mockHttp).not.toHaveBeenCalled();

  await act(async () => useAppUpdate.setState({ phase: 'idle' }));
  await flush();
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);

  await act(async () => useAppUpdate.setState({ phase: 'large', sizeBytes: 12_000_000 }));
  await flush();
  expect(texts()).toEqual([]);
});

test('waits for the first OTA check of the launch', async () => {
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: null });
  await show();
  expect(mockHttp).not.toHaveBeenCalled();

  await act(async () => useAppUpdate.setState({ lastCheckAt: 5 }));
  await flush();
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);
});

test('an OTA check that never ends holds the APK check back for 15 seconds at most', async () => {
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: null });
  jest.useFakeTimers();
  try {
    await act(async () => {
      tree = create(<ApkUpdateCard />);
    });
    expect(mockHttp).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(OTA_WAIT_MS);
    });
  } finally {
    jest.useRealTimers();
  }
  await flush();
  expect(texts()).toEqual([AVAILABLE, 'تحميل']);
});

test('the About screen shows the update diagnostics on a long press', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  useApkUpdate.setState({ lastResult: 'api 403; page error TypeError: x; installed 1.0.0' });
  showUpdateDiagnostics();
  const body = String(alert.mock.calls[0][1]);
  expect(body).toContain('config version: 1.0.0; used: 1.0.0');
  expect(body).toContain('APK result: api 403; page error TypeError: x; installed 1.0.0');
  alert.mockRestore();
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  await show();
  expect(texts()).toEqual(['Nuqta 1.0.1 is available', 'Download']);
  expect(useApkUpdate.getState().release?.version).toBe('1.0.1');
});
