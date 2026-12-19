// In-app updates (EAS Update, Dec 19): the app checks and downloads a new version by itself, Home's
// banner says so, and the app restarts on it once downloaded, waiting while a form is open. After
// a fresh install or "Clear data" (an embedded launch) the splash waits for the newest update.
// A failed check stays quiet; a failed download offers Try again.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/design-system/Button';
import {
  CHECK_INTERVAL_MS,
  runStartupUpdate,
  updateInBackground,
  useAppUpdate,
} from '@/features/updates/appUpdate';
import { StartupUpdateGate } from '@/features/updates/StartupUpdateGate';
import { UpdateBanner } from '@/features/updates/UpdateBanner';
import i18n from '@/i18n';

const mockCheck = jest.fn();
const mockFetch = jest.fn();
const mockReload = jest.fn();
let mockEmbedded = false;
jest.mock('expo-updates', () => ({
  isEnabled: true,
  get isEmbeddedLaunch() {
    return mockEmbedded;
  },
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetch(),
  reloadAsync: (options: unknown) => mockReload(options),
}));
let mockPathname = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));

const DOWNLOADING = 'فيه نسخة جديدة من نقطة بتتحمّل، والتطبيق هيتحدّث لوحده لما تخلص.';
const READY = 'التحديث جاهز، التطبيق هيعيد التشغيل دلوقتي.';
const FAILED = 'التحديث ماتحمّلش. اتأكد من النت وجرّب تاني.';
const NEW = { isNew: true, isRollBackToEmbedded: false };

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
let tree: ReactTestRenderer | null = null;

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show(el: React.ReactElement = <UpdateBanner />) {
  await act(async () => {
    tree = create(el);
  });
  await flush();
}

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const button = () => tree!.root.findByType(Button);

beforeAll(() => {
  // Updates run only in release builds; Jest runs as a dev build.
  (globalThis as { __DEV__: boolean }).__DEV__ = false;
});

afterAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
});

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  useAppUpdate.setState({ phase: 'idle', lastCheckAt: null });
  mockCheck.mockReset();
  mockFetch.mockReset();
  mockReload.mockReset();
  mockPathname = '/';
  mockEmbedded = false;
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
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

test('a new version downloads by itself, then the app restarts on it', async () => {
  mockCheck.mockResolvedValue({ isAvailable: true });
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([DOWNLOADING]);
  expect(tree!.root.findAllByType(Button)).toEqual([]);
  expect(mockReload).not.toHaveBeenCalled();

  await act(async () => finish(NEW));
  await flush();
  expect(texts()).toEqual([READY]);
  expect(mockReload).toHaveBeenCalledTimes(1);
  // The reload screen looks like the splash.
  expect(mockReload.mock.calls[0][0].reloadScreenOptions.backgroundColor).toBeTruthy();
});

test('waits for the user to leave an open form before restarting', async () => {
  mockCheck.mockResolvedValue({ isAvailable: true });
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();

  // They opened the new-transaction form while it downloaded.
  mockPathname = '/transaction/new';
  await act(async () => tree!.update(<UpdateBanner />));
  await act(async () => finish(NEW));
  await flush();
  expect(mockReload).not.toHaveBeenCalled();

  mockPathname = '/persons';
  await act(async () => tree!.update(<UpdateBanner />));
  await flush();
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('a failed download offers Try again', async () => {
  mockCheck.mockResolvedValue({ isAvailable: true });
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await show();
  expect(texts()).toEqual([FAILED, 'حاول تاني']);

  mockFetch.mockResolvedValueOnce(NEW);
  await act(async () => button().props.onPress());
  await flush();
  expect(mockCheck).toHaveBeenCalledTimes(2);
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  mockCheck.mockResolvedValue({ isAvailable: true });
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();
  expect(texts()).toEqual([
    'A new version of Nuqta is downloading. The app updates itself when it is done.',
  ]);
  await act(async () => finish({ isNew: false, isRollBackToEmbedded: false }));
  await flush();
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
  const screen = <Text>app</Text>;

  test('the splash waits, the newest update downloads, and the app restarts on it', async () => {
    mockEmbedded = true;
    mockCheck.mockResolvedValue({ isAvailable: true });
    mockFetch.mockResolvedValue(NEW);
    await show(<StartupUpdateGate>{screen}</StartupUpdateGate>);
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('with no newer update the app opens after the check', async () => {
    mockEmbedded = true;
    let answer!: (v: unknown) => void;
    mockCheck.mockReturnValue(new Promise((r) => (answer = r)));
    await show(<StartupUpdateGate>{screen}</StartupUpdateGate>);
    expect(texts()).toEqual([]); // splash still up
    await act(async () => answer({ isAvailable: false }));
    await flush();
    expect(texts()).toEqual(['app']);
    expect(mockReload).not.toHaveBeenCalled();
  });

  test('a slow download stops holding the splash and carries on in the background', async () => {
    mockEmbedded = true;
    mockCheck.mockResolvedValue({ isAvailable: true });
    let finish!: (v: unknown) => void;
    mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
    await act(async () => runStartupUpdate(10));
    expect(useAppUpdate.getState().phase).toBe('downloading');
    expect(mockReload).not.toHaveBeenCalled();

    await act(async () => finish(NEW));
    await show();
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('any other launch opens at once', async () => {
    mockCheck.mockResolvedValue({ isAvailable: false });
    await show(<StartupUpdateGate>{screen}</StartupUpdateGate>);
    expect(texts()).toEqual(['app']);
    expect(mockCheck).not.toHaveBeenCalled();
  });
});
