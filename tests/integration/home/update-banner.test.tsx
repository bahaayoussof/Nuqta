// Home's update banner (EAS Update, Dec 18): nothing downloads until the user taps Update; the
// download then runs in the background, and the app restarts on it by itself (owner, Dec 18),
// waiting while a form is open. A failed check stays quiet; a failed download offers Try again.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/design-system/Button';
import { checkForAppUpdate, CHECK_INTERVAL_MS, useAppUpdate } from '@/features/updates/appUpdate';
import { UpdateBanner } from '@/features/updates/UpdateBanner';
import i18n from '@/i18n';

const mockCheck = jest.fn();
const mockFetch = jest.fn();
const mockReload = jest.fn();
let mockPathname = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));
jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: () => mockCheck(),
  fetchUpdateAsync: () => mockFetch(),
  reloadAsync: () => mockReload(),
}));

const AVAILABLE = 'فيه نسخة جديدة من نقطة.';
const DOWNLOADING = 'بنحمّل التحديث، تقدر تكمّل شغلك عادي.';
const READY = 'التحديث جاهز، التطبيق هيعيد التشغيل دلوقتي.';
const FAILED = 'التحديث ماتحمّلش. اتأكد من النت وجرّب تاني.';

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
let tree: ReactTestRenderer | null = null;

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show() {
  await act(async () => {
    tree = create(<UpdateBanner />);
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
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
});

test('nothing shows when there is no update', async () => {
  mockCheck.mockResolvedValue({ isAvailable: false });
  await show();
  expect(mockCheck).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);
});

test('a failed check stays quiet', async () => {
  mockCheck.mockRejectedValue(new Error('offline'));
  await show();
  expect(texts()).toEqual([]);
});

test('an update is only downloaded after the tap, then the app restarts on it', async () => {
  mockCheck.mockResolvedValue({ isAvailable: true });
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();
  expect(texts()).toEqual([AVAILABLE, 'تحديث']);
  expect(mockFetch).not.toHaveBeenCalled();

  await act(async () => button().props.onPress());
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([DOWNLOADING]);
  expect(mockReload).not.toHaveBeenCalled();

  await act(async () => finish({ isNew: true, isRollBackToEmbedded: false }));
  await flush();
  expect(texts()).toEqual([READY]);
  expect(tree!.root.findAllByType(Button)).toEqual([]);
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('waits for the user to leave an open form before restarting', async () => {
  mockCheck.mockResolvedValue({ isAvailable: true });
  let finish!: (v: unknown) => void;
  mockFetch.mockReturnValue(new Promise((r) => (finish = r)));
  await show();
  await act(async () => button().props.onPress());

  // They opened the new-transaction form while it downloaded.
  mockPathname = '/transaction/new';
  await act(async () => tree!.update(<UpdateBanner />));
  await act(async () => finish({ isNew: true, isRollBackToEmbedded: false }));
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
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual([FAILED, 'حاول تاني']);

  mockFetch.mockResolvedValueOnce({ isNew: true, isRollBackToEmbedded: false });
  await act(async () => button().props.onPress());
  await flush();
  expect(texts()).toEqual([READY]);
  expect(mockReload).toHaveBeenCalledTimes(1);
});

test('English copy', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  mockCheck.mockResolvedValue({ isAvailable: true });
  await show();
  expect(texts()).toEqual(['A new version of Nuqta is ready to download.', 'Update']);
});

test('checks at most once an hour', async () => {
  mockCheck.mockResolvedValue({ isAvailable: false });
  await act(async () => checkForAppUpdate(1_000));
  await act(async () => checkForAppUpdate(1_000 + CHECK_INTERVAL_MS - 1));
  expect(mockCheck).toHaveBeenCalledTimes(1);
  await act(async () => checkForAppUpdate(1_000 + CHECK_INTERVAL_MS));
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
