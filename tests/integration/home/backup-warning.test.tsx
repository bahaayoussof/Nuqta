// The backup warning on Home (2026-12-17): shown when backups start failing, not again on the next
// launch, gone after a success; a tap goes to the Account screen for a missing permission, and to
// Settings, whose first row is the backup row, for the rest. A "no internet" failure is tried once
// more first (2026-12-19): it warns only when that fails too.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BackupWarning } from '@/features/backup/BackupWarning';
import i18n from '@/i18n';
import {
  readBackupState,
  resetDeviceIdCache,
  writeBackupState,
} from '@/services/backup/deviceState';

import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));

/** The retry on return, faked: by default Drive can't be reached, so nothing changes. */
const mockRetry = jest.fn(async (): Promise<unknown> => null);
/** Whether this device holds data Drive doesn't have yet. */
const mockUnsaved = jest.fn(async () => true);
/** How long until the next retry tick (null = none due); the tick only runs when this says so. */
const mockDelay = jest.fn((): number | null => null);
jest.mock('@/services/backup/backupService', () => ({
  ...jest.requireActual('@/services/backup/backupService'),
  retryFailedBackup: () => mockRetry(),
  hasUnsavedChanges: () => mockUnsaved(),
  nextRetryDelayMs: (...args: unknown[]) => mockDelay(...args),
}));

const PERMISSION = 'النسخ مش شغال — محتاج إذن جوجل. اضغط للتفعيل.';
const OFFLINE = 'النسخ هيشتغل أول ما النت يرجع.';
const ERROR = 'حصل خطأ. حاول تاني.';
let tree: ReactTestRenderer | null = null;
let client: QueryClient;

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function launch() {
  await act(async () => tree?.unmount());
  await act(async () => {
    tree = create(
      <QueryClientProvider client={(client = new QueryClient())}>
        <BackupWarning />
      </QueryClientProvider>,
    );
  });
  await flush();
}

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  await AsyncStorage.clear();
  resetSecureStoreMock();
  resetDeviceIdCache();
  mockNavigate.mockClear();
  mockRetry.mockReset();
  mockRetry.mockResolvedValue(null);
  mockUnsaved.mockReset();
  mockUnsaved.mockResolvedValue(true);
  mockDelay.mockReset();
  mockDelay.mockReturnValue(null);
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
});

const failing = {
  linkedEmail: 'me@example.com',
  lastError: 'permission',
  lastAttemptAt: Date.now() - 1000,
  failingSince: Date.now() - 1000,
  warningsShown: 0,
};

test('a missing permission shows once; a tap opens the Account screen, where the button is', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(failing));
  await launch();
  expect(texts()).toEqual([PERMISSION]);
  expect((await readBackupState()).warningsShown).toBe(1);

  await act(async () => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('/(app)/backup');
  expect(texts()).toEqual([]);

  await launch(); // next launch, still failing, day 0
  expect(texts()).toEqual([]);
});

test('any other failure: a tap opens Settings', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ ...failing, lastError: 'busy' }));
  await launch();
  await act(async () => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('/settings');
});

test("the phone can't read its Google account: asks to sign in again, and a tap opens the Account screen", async () => {
  // Linked before, but the Keystore holds no account any more (audit Dec 24, #8).
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ linked: true, lastSuccessAt: 1 }));
  await launch();
  expect(texts()).toEqual(['النسخ واقف. اضغط عشان تدخل بحساب Google تاني.']);
  await act(async () => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('/(app)/backup');
  expect(texts()).toEqual([]);
});

test('nothing while backups work', async () => {
  await AsyncStorage.setItem(
    'nuqta.backup',
    JSON.stringify({ linkedEmail: 'me@example.com', lastSuccessAt: Date.now() }),
  );
  await launch();
  expect(texts()).toEqual([]);
});

const offline = { ...failing, lastError: 'offline' };

test('"no internet" on a working connection: the retry backs up and nothing shows', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  mockRetry.mockImplementation(async () => {
    await writeBackupState({ lastError: null, failingSince: null, lastSuccessAt: Date.now() });
    return { kind: 'backed_up' };
  });
  await launch();
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);
  expect((await readBackupState()).warningsShown).toBe(0);
});

test('still no internet after the retry: no banner (offline is normal), and it never counts as shown', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([]);
  expect(texts()).not.toContain(OFFLINE);
  expect((await readBackupState()).warningsShown).toBe(0);
});

test('while it shows, its text follows the latest failure', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  // Offline never shows a banner; the failure that follows it does.
  expect(texts()).toEqual([]);
  await act(async () => {
    await writeBackupState({ lastError: 'generic' });
    await client.invalidateQueries();
  });
  await flush();
  // An unexpected failure is neither "no internet" nor a Drive error.
  expect(texts()).toEqual([ERROR]);
});

test('nothing waiting to be uploaded: no warning, whatever the last attempt said', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  mockUnsaved.mockResolvedValue(false);
  await launch();
  expect(texts()).toEqual([]);
  expect((await readBackupState()).warningsShown).toBe(0);
});

test('a retryable failure is tried again on the backoff delay, even with no banner', async () => {
  const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
  mockDelay.mockReturnValue(1000);
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  expect(texts()).toEqual([]); // offline: no banner, but the retry tick is still scheduled
  const call = setTimeoutSpy.mock.calls.find(([, ms]) => ms === 1000);
  expect(call).toBeDefined();

  // A minute later the connection is back: the retry backs up.
  mockRetry.mockImplementation(async () => {
    await writeBackupState({ lastError: null, failingSince: null, lastSuccessAt: Date.now() });
    return { kind: 'backed_up' };
  });
  await act(async () => (call![0] as () => void)());
  await flush();
  expect(mockRetry).toHaveBeenCalledTimes(2);
  expect(texts()).toEqual([]);
  setTimeoutSpy.mockRestore();
});

test('the waits are scheduled again after a return that failed the same way', async () => {
  const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
  const scheduled = () => setTimeoutSpy.mock.calls.filter(([, ms]) => ms === 60_000).length;
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ ...failing, lastError: 'busy' }));
  await launch(); // the waits are spent: nothing is due
  expect(scheduled()).toBe(0);

  // Back in the app: the retry failed with the same error, and the next one is due in a minute.
  mockDelay.mockReturnValue(60_000);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 2));
    await client.invalidateQueries();
  });
  await flush();
  expect(scheduled()).toBeGreaterThan(0);
  setTimeoutSpy.mockRestore();
});

test.each([
  ['a conflict waits for the user', { conflict: { fileId: 'f9', createdAt: 1 } }],
  ['the account cannot be read', { linkedEmail: null, linked: true }],
])(
  'no retry is scheduled while %s: it would be due again at once, without end',
  async (_, part) => {
    mockDelay.mockImplementation(((lastError: unknown) => (lastError ? 0 : null)) as never);
    await AsyncStorage.setItem(
      'nuqta.backup',
      JSON.stringify({ ...failing, lastError: 'busy', warningsShown: 3, ...part }),
    );
    await launch();
    await flush();
    expect(mockRetry).not.toHaveBeenCalled();
  },
);
