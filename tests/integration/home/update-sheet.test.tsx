// In-app updates (EAS Update, Dec 19): updates carry hot fixes. On Wi-Fi one downloads by itself; on
// mobile data (or an unknown network) one of up to 10 MB does too (Dec 26), and a bigger one, or
// one whose size cannot be read, waits for Update on Home's "Update available" sheet (UpdateSheet,
// in place of the old banner). Once downloaded, the app restarts on it when the user leaves the app
// from a tab (never from a form). A failed check stays quiet; a failed download offers Try again.
import { AppState, type AppStateStatus, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import {
  AUTO_DOWNLOAD_LIMIT_BYTES,
  CHECK_INTERVAL_MS,
  updateDownloadSize,
  updateInBackground,
  useAppUpdate,
} from '@/features/updates/appUpdate';
import { UpdateSheet, useClosedUpdates, useHomeBusy } from '@/features/updates/UpdateSheet';
import * as whatsNewModule from '@/features/updates/whatsNew';
import * as backupModule from '@/features/backup/useBackup';
import { useNotificationsAsk } from '@/features/notifications/useNotifications';
import * as tourModule from '@/features/onboarding/SectionTour';
import { OtaUpdateRunner } from '@/features/updates/UpdateRunner';
import i18n from '@/i18n';
import { withSystemScreen } from '@/lib/systemScreen';
import { withUnfinishedWork } from '@/lib/unfinishedWork';
import * as backupQueue from '@/services/backup/backupQueue';

/** The sheet on Home, with the checks that the app's layout runs (UpdateRunner). */
const Ui = () => (
  <>
    <OtaUpdateRunner />
    <UpdateSheet />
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

// The native updater module (1.0.1+): null unless a test sets it, as in Jest without the module
// (1.0.0 behaviour). A getter, not a plain object: the mock factory is hoisted and a plain
// object comes back undefined.
let mockUpdater: { isUnmeteredNetwork: () => boolean; versionName: () => string } | null = null;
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

/** What the sheet says while it is up; nothing while it is closed. */
const texts = () => {
  const sheet = tree!.root.findAllByType(BottomSheet)[0];
  return sheet?.props.visible ? sheet.findAllByType(Text).map((n) => String(n.props.children)) : [];
};
const button = () => tree!.root.findByType(Button);

/** The sheet for an update over the air: no version of its own, so the row has the size alone. */
const offer = (size: string | null, action = 'تحديث', title = 'تحديث متاح', label = 'الإصدار') => [
  title,
  ...(size ? [label, `\u2066${size}\u2069`] : []),
  action,
];
const failed = () => ['تحديث متاح', FAILED, 'حاول تاني'];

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
  useClosedUpdates.setState({ closed: [] });
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  useAppUpdate.setState({
    phase: 'idle',
    lastCheckAt: null,
    checkFailed: false,
    sizeBytes: null,
    approved: false,
    tapped: false,
  });
  AppState.currentState = 'active'; // a test that left the app doesn't leak into the next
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

test('a screen the app opened (a folder picker) is not leaving: the restart waits', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  await goTo('/settings');
  let closePicker!: () => void;
  const picker = withSystemScreen(() => new Promise<void>((r) => (closePicker = r)));
  await appGoes('background');
  expect(mockReload).not.toHaveBeenCalled();
  closePicker();
  await picker;
  await appGoes('active');
  expect(mockReload).not.toHaveBeenCalled();

  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('leaving while the sheet is being saved does not restart; the next leave does', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  await goTo('/settings');
  let save!: () => void;
  const saving = withUnfinishedWork(() => new Promise<void>((r) => (save = r)));
  await appGoes('background');
  expect(mockReload).not.toHaveBeenCalled();
  save();
  await saving;
  await flush();
  // Saved while they were away: the result waits for them, so still no restart.
  expect(mockReload).not.toHaveBeenCalled();

  await appGoes('active');
  await appGoes('background');
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('back from a screen the app opened, a closed sheet stays closed', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  await show();
  await act(async () => tree!.root.findByType(BottomSheet).props.onClose());
  await withSystemScreen(async () => {
    await appGoes('background');
  });
  await appGoes('active');
  expect(texts()).toEqual([]);
});

test('an update over 10 MB waits for Update, with its size', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(offer('13 MB'));

  // A later check (back to the front) leaves the card as it is.
  await appGoes('active');
  expect(mockCheck).toHaveBeenCalledTimes(1);

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(mockReload).toHaveBeenCalledTimes(1); // the sheet was up: it restarts at once
});

test('Try again after a failed big download does not ask again', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual(failed());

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

test('an update whose size cannot be read waits for Update (unknown size, unknown network)', async () => {
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  // The network is unknown here (no native updater in Jest), so an unknown size must not
  // download unlimited: the card shows without a size, and the user decides.
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(offer(null));
  expect(AUTO_DOWNLOAD_LIMIT_BYTES).toBe(10 * MB);

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('on Wi-Fi an update whose size cannot be read downloads by itself (hot fixes first)', async () => {
  mockUpdater = { isUnmeteredNetwork: () => true, versionName: () => '1.0.1' };
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('on mobile data an update whose size cannot be read waits for Update', async () => {
  mockUpdater = { isUnmeteredNetwork: () => false, versionName: () => '1.0.1' };
  delete sizes['https://assets.test/icon'];
  await expect(updateDownloadSize(UPDATE)).resolves.toBeNull();
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(texts()).toEqual(offer(null));

  await act(async () => button().props.onPress());
  await flush();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('a failed download offers Try again', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  expect(texts()).toEqual(failed());

  mockFetch.mockResolvedValueOnce(NEW);
  await act(async () => button().props.onPress());
  await flush();
  expect(mockCheck).toHaveBeenCalledTimes(2);
  expect(useAppUpdate.getState().phase).toBe('ready');
  expect(texts()).toEqual([]); // no banner once it's ready
});

test('a failed update that was withdrawn goes away, and the next one is offered again', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual(failed());

  mockCheck.mockResolvedValue({ isAvailable: false });
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual([]);
  expect(useAppUpdate.getState().phase).toBe('idle'); // `idle` lets the APK check run again

  // Their OK was for the withdrawn one: another big update asks.
  mockCheck.mockResolvedValue(AVAILABLE);
  await act(async () => updateInBackground(Date.now(), true));
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual(offer('13 MB'));
});

test('a failed download stays offered when the next check gets no answer', async () => {
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  mockCheck.mockRejectedValue(new Error('offline'));
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual(failed());
});

test('on mobile data an update up to 10 MB downloads by itself; a bigger one waits', async () => {
  mockUpdater = { isUnmeteredNetwork: () => false, versionName: () => '1.0.1' };
  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);

  await act(async () => tree!.unmount());
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: null });
  sizes['https://assets.test/bundle'] = 12 * MB;
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual(offer('13 MB'));
});

test('closed with ✕ it stays closed until they next come back to the app', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  await show();
  await act(async () => tree!.root.findByType(BottomSheet).props.onClose());
  expect(texts()).toEqual([]);

  // Home drawn afresh while they are still in the app: still closed.
  await act(async () => tree!.unmount());
  await show();
  expect(texts()).toEqual([]);

  await appGoes('background');
  await appGoes('active');
  expect(texts()).toEqual(offer('13 MB'));
  expect(mockFetch).not.toHaveBeenCalled();

  // And again on the next return, until they update.
  await act(async () => tree!.root.findByType(BottomSheet).props.onClose());
  expect(texts()).toEqual([]);
  await appGoes('background');
  await appGoes('active');
  expect(texts()).toEqual(offer('13 MB'));
});

test('waits while Home is busy, and while they are on another screen', async () => {
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  await show(
    <>
      <OtaUpdateRunner />
      <UpdateSheet blocked />
    </>,
  );
  expect(texts()).toEqual([]);

  await act(async () => tree!.update(<Ui />));
  expect(texts()).toEqual(offer('13 MB'));

  await act(async () => mockBlur?.());
  expect(texts()).toEqual([]);
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockCheck.mockResolvedValue(AVAILABLE);
  await show();
  expect(texts()).toEqual(offer('13 MB', 'Update', 'Update available', 'Version'));

  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual(['Update available', 'Version', '\u206613 MB\u2069', 'Downloading']);
  await act(async () => finish(NEW));
  await flush();
});

// Zaki, Dec 26: the app restarts by itself only while the sheet is still up.
describe('a tapped download that finishes', () => {
  let finish: () => Promise<void>;
  let settle: () => void;

  async function start() {
    sizes['https://assets.test/bundle'] = 12 * MB;
    mockCheck.mockResolvedValue(AVAILABLE);
    let done!: (v: unknown) => void;
    mockFetch.mockReturnValue(new Promise((r) => (done = r)));
    finish = async () => {
      await act(async () => done(NEW));
      await flush();
    };
    await show();
    await act(async () => button().props.onPress());
    await flush();
    // expo-updates counts files, not bytes, so no percent here.
    expect(texts()).toEqual(['تحديث متاح', 'الإصدار', '\u206613 MB\u2069', 'جاري التحميل']);
  }
  const holdBackup = () =>
    jest
      .spyOn(backupQueue, 'backupsSettled')
      .mockReturnValue(new Promise<void>((r) => (settle = r)));
  const settled = async () => {
    await act(async () => settle());
    await flush();
  };
  const close = () => act(async () => tree!.root.findByType(BottomSheet).props.onClose());

  test('with the sheet up: restarts at once, after the backup', async () => {
    holdBackup();
    await start();
    await finish();
    expect(mockReload).not.toHaveBeenCalled();
    expect(texts()).toContain('جاري التحميل 100%');
    await settled();
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('closed: restarts only when they leave from a tab', async () => {
    await start();
    await close();
    await goTo('/transaction/new');
    await finish();
    expect(mockReload).not.toHaveBeenCalled();
    await appGoes('background');
    expect(mockReload).not.toHaveBeenCalled();
    await appGoes('active');
    await goTo('/');
    await appGoes('background');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('closed while the backup is still settling: no restart', async () => {
    holdBackup();
    await start();
    await finish();
    await close();
    await settled();
    expect(mockReload).not.toHaveBeenCalled();
  });

  test('on another screen (adding something): no restart', async () => {
    await start();
    await act(async () => mockBlur?.());
    await finish();
    expect(mockReload).not.toHaveBeenCalled();
  });

  test('something else over Home (the add chooser): no restart', async () => {
    await start();
    await act(async () =>
      tree!.update(
        <>
          <OtaUpdateRunner />
          <UpdateSheet blocked />
        </>,
      ),
    );
    await finish();
    expect(mockReload).not.toHaveBeenCalled();
  });
});

test('checks at most once an hour', async () => {
  mockCheck.mockResolvedValue({ isAvailable: false });
  await act(async () => updateInBackground(1_000));
  await act(async () => updateInBackground(1_000 + CHECK_INTERVAL_MS - 1));
  expect(mockCheck).toHaveBeenCalledTimes(1);
  await act(async () => updateInBackground(1_000 + CHECK_INTERVAL_MS));
  expect(mockCheck).toHaveBeenCalledTimes(2);
});

test('a check with no answer does not count: the next return to the app checks again', async () => {
  mockCheck.mockRejectedValueOnce(new Error('offline'));
  await show();
  expect(mockCheck).toHaveBeenCalledTimes(1);

  mockCheck.mockResolvedValue(AVAILABLE);
  mockFetch.mockResolvedValue(NEW);
  await appGoes('background');
  await appGoes('active');
  expect(mockCheck).toHaveBeenCalledTimes(2);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

// What expo-updates answers when the newest thing published is "roll back to embedded".
describe('a roll back to the code inside the APK', () => {
  const ROLLBACK = { isAvailable: false, isRollBackToEmbedded: true };
  const ROLLED_BACK = { isNew: false, isRollBackToEmbedded: true };

  beforeEach(() => {
    mockCheck.mockResolvedValue(ROLLBACK);
    mockFetch.mockResolvedValue(ROLLED_BACK);
  });

  test('is taken by itself, also on mobile data, and applies when the user leaves', async () => {
    mockUpdater = { isUnmeteredNetwork: () => false, versionName: () => '1.0.1' };
    await show();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(texts()).toEqual([]);
    expect(mockReload).not.toHaveBeenCalled();

    await appGoes('background');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('on that code already: recorded, with no restart', async () => {
    mockEmbedded = true;
    await show();
    // Still fetched: it keeps a withdrawn update that is on the phone from opening next time.
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(useAppUpdate.getState().phase).toBe('idle');
    await appGoes('background');
    expect(mockReload).not.toHaveBeenCalled();
  });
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
  sizes['https://assets.test/bundle'] = 12 * MB;
  mockUpdater = { isUnmeteredNetwork: () => wifi, versionName: () => '1.0.1' };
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

test('Home is busy while the conflict, What’s new or the first tour is over it', () => {
  const backup = jest.spyOn(backupModule, 'useBackupState');
  const news = jest.spyOn(whatsNewModule, 'useWhatsNew');
  const tour = jest.spyOn(tourModule, 'useTourDone');
  const busy = (
    conflict: boolean,
    newsOpen: boolean,
    tourDone: boolean | undefined,
    homeFailed = false,
  ) => {
    backup.mockReturnValue({
      data: { conflict: conflict ? {} : null },
      isPending: false,
    } as never);
    news.mockReturnValue({ data: newsOpen ? { open: true } : null, isPending: false } as never);
    tour.mockReturnValue({ data: tourDone } as never);
    const seen = jest.fn();
    const Probe = () => {
      seen(useHomeBusy(homeFailed));
      return null;
    };
    let probe: ReactTestRenderer;
    act(() => {
      probe = create(<Probe />);
    });
    act(() => probe.unmount());
    return seen.mock.lastCall?.[0];
  };
  expect(busy(false, false, true)).toBe(false);
  // The notifications question (1.2.0) is asked over Home: the sheet waits for it.
  act(() => useNotificationsAsk.setState({ visible: true }));
  expect(busy(false, false, true)).toBe(true);
  act(() => useNotificationsAsk.setState({ visible: false }));
  expect(busy(true, false, true)).toBe(true);
  expect(busy(false, true, true)).toBe(true);
  expect(busy(false, false, false)).toBe(true);
  expect(busy(false, false, undefined)).toBe(true);
  // The tour never starts over a failed Home, so the sheet doesn't wait for it there.
  expect(busy(false, false, false, true)).toBe(false);
});
