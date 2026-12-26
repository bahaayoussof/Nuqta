// In-app updates (EAS Update, Dec 19): updates carry hot fixes. One of up to 10 MB downloads by
// itself and Home's banner says so; a bigger one shows its size and a Download button. One whose
// size cannot be read waits for Download too, unless the network is known to be Wi-Fi. Once
// downloaded, the app restarts on it when the user leaves the app from a tab (never from a form).
// After a fresh install or "Clear data" (an embedded launch) the splash waits for the newest
// update. A failed check stays quiet; a failed download offers Try again.
import { AppState, type AppStateStatus, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import {
  AUTO_DOWNLOAD_LIMIT_BYTES,
  CHECK_INTERVAL_MS,
  updateDownloadSize,
  updateInBackground,
  useAppUpdate,
} from '@/features/updates/appUpdate';
import { UpdateBanner } from '@/features/updates/UpdateBanner';
import { OtaUpdateRunner } from '@/features/updates/UpdateRunner';
import i18n from '@/i18n';
import * as backupQueue from '@/services/backup/backupQueue';

/** The banner on Home, with the checks that the app's layout runs (UpdateRunner). */
const Ui = () => (
  <>
    <OtaUpdateRunner />
    <UpdateBanner />
  </>
);

const mockCheck = jest.fn();
const mockFetch = jest.fn();
const mockReload = jest.fn();
let mockEmbedded = false;
let mockRunning: unknown = undefined;
jest.mock('expo-updates', () => ({
  isEnabled: true,
  get isEmbeddedLaunch() {
    return mockEmbedded;
  },
  get manifest() {
    return mockRunning;
  },
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetch(),
  reloadAsync: (options: unknown) => mockReload(options),
}));
let mockPathname = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));

// The native updater module (1.0.1+): null unless a test sets it, as in Jest without the module
// (1.0.0 behaviour). A getter, not a plain object: the mock factory is hoisted and a plain
// object comes back undefined.
let mockUpdater: { isUnmeteredNetwork: () => boolean } | null = null;
jest.mock('../../../modules/app-updater', () => ({
  get NuqtaAppUpdater() {
    return mockUpdater;
  },
}));

const FAILED = 'التحديث ماتحمّلش. اتأكد من النت وجرّب تاني.';
const NEW = { isNew: true, isRollBackToEmbedded: false };
const MB = 1024 * 1024;

const UPDATE = {
  launchAsset: { url: 'https://assets.test/bundle' },
  assets: [{ url: 'https://assets.test/font' }, { url: 'https://assets.test/icon' }],
};
const AVAILABLE = { isAvailable: true, manifest: UPDATE };

/** HEAD sizes by url; a missing url answers 404. */
let sizes: Record<string, number> = {};
const mockHttp = jest.fn(async (url: string) => {
  const size = sizes[url];
  return {
    ok: size !== undefined,
    headers: { get: (h: string) => (h === 'content-length' ? String(size) : null) },
  };
});

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
const realFetch = globalThis.fetch;
let tree: ReactTestRenderer | null = null;
let appStateHandlers: ((s: AppStateStatus) => void)[] = [];

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show(el: React.ReactElement = <Ui />) {
  await act(async () => {
    tree = create(el);
  });
  await flush();
}

async function goTo(pathname: string) {
  mockPathname = pathname;
  await act(async () => tree!.update(<Ui />));
}

async function appGoes(state: AppStateStatus) {
  AppState.currentState = state; // as React Native does before it calls the listeners
  await act(async () => appStateHandlers.forEach((h) => h(state)));
  await flush();
}

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const button = () => tree!.root.findByType(Button);

beforeAll(() => {
  // Updates run only in release builds; Jest runs as a dev build.
  (globalThis as { __DEV__: boolean }).__DEV__ = false;
  globalThis.fetch = mockHttp as unknown as typeof fetch;
});

afterAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
  globalThis.fetch = realFetch;
});

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: null, sizeBytes: null, approved: false });
  mockCheck.mockReset();
  mockFetch.mockReset();
  mockReload.mockReset();
  mockHttp.mockClear();
  mockPathname = '/';
  mockUpdater = null;
  mockEmbedded = false;
  mockRunning = undefined;
  sizes = {
    'https://assets.test/bundle': 3 * MB,
    'https://assets.test/font': 60_000,
    'https://assets.test/icon': 40_000,
  };
  appStateHandlers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateHandlers.push(handler as (s: AppStateStatus) => void);
    return {
      remove: () => {
        appStateHandlers = appStateHandlers.filter((h) => h !== handler);
      },
    };
  });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

test('nothing shows when there is no update', async () => {
  mockCheck.mockResolvedValue({ isAvailable: false });
  await show();
  expect(mockCheck).toHaveBeenCalledTimes(1);
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual([]);
});

test('a failed check stays quiet', async () => {
  mockCheck.mockRejectedValue(new Error('offline'));
  await show();
  expect(texts()).toEqual([]);
});

test('a small update downloads by itself and applies when the user leaves the app', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('downloading');
  expect(texts()).toEqual([]); // no banner while it downloads
  expect(tree!.root.findAllByType(Button)).toEqual([]);

  await act(async () => finish(NEW));
  await flush();
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready
  // Downloaded, but the app does not restart while they are using it.
  expect(mockReload).not.toHaveBeenCalled();

  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
  // The reload screen looks like the splash.
  expect(mockReload.mock.calls[0][0].reloadScreenOptions.backgroundColor).toBeTruthy();
});

test('leaving from a form does not restart; the next time they leave from a tab does', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready

  // They opened the new-transaction form, then switched to another app (or picked a photo).
  await goTo('/transaction/new');
  await appGoes('background');
  expect(mockReload).not.toHaveBeenCalled();

  await appGoes('active');
  await goTo('/persons');
  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
});

// Audit Dec 24, #11: the restart waits for the backup that leaving starts.
test('back in the app before the backup ends: it does not restart until they leave again', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  let settled!: () => void;
  const backup = jest
    .spyOn(backupQueue, 'backupsSettled')
    .mockReturnValueOnce(new Promise((resolve) => (settled = resolve)));
  await appGoes('background');
  await appGoes('active');
  await act(async () => settled());
  await flush();
  expect(mockReload).not.toHaveBeenCalled();

  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
  backup.mockRestore();
});

test('an update over 10 MB waits for Download, with its size', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(['فيه نسخة جديدة من نقطة حجمها 13 ميجا.', 'تحميل']);

  // A later check (back to the front) leaves the card as it is.
  await appGoes('active');
  expect(mockCheck).toHaveBeenCalledTimes(1);

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready
  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('Try again after a failed big download does not ask again', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual([FAILED, 'حاول تاني']);

  mockFetch.mockResolvedValueOnce(NEW);
  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready
});

test('the size counts only files the running version does not have', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  // The running update already has the big file (the same url is the same content).
  mockRunning = { launchAsset: { url: 'https://assets.test/bundle' }, assets: [] };
  await expect(updateDownloadSize(UPDATE)).resolves.toBe(100_000);
});

test('an update whose files are all on the phone already is 0 bytes and applies by itself', async () => {
  // A rollback, or an update that only repoints files the running version has.
  mockRunning = UPDATE;
  await expect(updateDownloadSize(UPDATE)).resolves.toBe(0);
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  // Unknown network (no native updater in Jest), but nothing to download: no card.
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('an update whose size cannot be read waits for Download (unknown size, unknown network)', async () => {
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  // The network is unknown here (no native updater in Jest), so an unknown size must not
  // download unlimited: the card shows without a size, and the user decides.
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(['فيه نسخة جديدة من نقطة.', 'تحميل']);
  expect(AUTO_DOWNLOAD_LIMIT_BYTES).toBe(10 * MB);

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('on Wi-Fi an update whose size cannot be read downloads by itself (hot fixes first)', async () => {
  mockUpdater = { isUnmeteredNetwork: () => true };
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('on mobile data an update whose size cannot be read waits for Download', async () => {
  mockUpdater = { isUnmeteredNetwork: () => false };
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(['فيه نسخة جديدة من نقطة.', 'تحميل']);

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('a failed download offers Try again', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  expect(texts()).toEqual([FAILED, 'حاول تاني']);

  mockFetch.mockResolvedValueOnce(NEW);
  await act(async () => button().props.onPress());
  await flush();
  expect(mockCheck).toHaveBeenCalledTimes(2);
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  await show();
  expect(texts()).toEqual(['A new version of Nuqta is available (13 MB).', 'Download']);

  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual([]); // downloading quietly
  await act(async () => finish(NEW));
  await flush();
  expect(texts()).toEqual([]);
});

test('checks at most once an hour', async () => {
  mockCheck.mockResolvedValue({ isAvailable: false });
  await act(async () => updateInBackground(1_000));
  await act(async () => updateInBackground(1_000 + CHECK_INTERVAL_MS - 1));
  expect(mockCheck).toHaveBeenCalledTimes(1);
  await act(async () => updateInBackground(1_000 + CHECK_INTERVAL_MS));
  expect(mockCheck).toHaveBeenCalledTimes(2);
});

test('does nothing in a dev build', async () => {
  (globalThis as { __DEV__: boolean }).__DEV__ = true;
  try {
    await show();
    expect(mockCheck).not.toHaveBeenCalled();
  } finally {
    (globalThis as { __DEV__: boolean }).__DEV__ = false;
  }
});

describe('after a fresh install or Clear data', () => {
  test('the app opens at once; the update downloads in the background and applies on leave', async () => {
    mockEmbedded = true;
    mockCheck.mockResolvedValue(AVAILABLE);
    mockFetch.mockResolvedValue(NEW);
    await show();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockReload).not.toHaveBeenCalled();
    expect(useAppUpdate.getState().phase).toBe('ready');
    expect(texts()).toEqual([]); // no banner once it's ready

    await appGoes('background');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });
});

// Audit Dec 24, #21: an update first seen on mobile data waited for a tap even on Wi-Fi later.
test('an update that waited on mobile data downloads by itself once on Wi-Fi', async () => {
  let wifi = false;
  mockUpdater = { isUnmeteredNetwork: () => wifi };
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(useAppUpdate.getState().phase).toBe('large');
  await appGoes('active');
  expect(mockFetch).not.toHaveBeenCalled();

  wifi = true;
  await appGoes('active');
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});
