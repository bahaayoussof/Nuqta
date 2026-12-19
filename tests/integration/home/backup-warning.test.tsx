// The backup warning on Home (2026-12-17): shown when backups start failing, not again on the next
// launch, gone after a success; a tap goes to Settings, whose first row is the backup row. A "no
// internet" failure is tried once more first (2026-12-19): it warns only when that fails too.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BackupWarning, RETRY_WHILE_SHOWN_MS } from '@/features/backup/BackupWarning';
import i18n from '@/i18n';
import { readBackupState, writeBackupState } from '@/services/backup/deviceState';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));

/** The retry on return, faked: by default Drive can't be reached, so nothing changes. */
const mockRetry = jest.fn(async (): Promise<unknown> => null);
/** Whether this device holds data Drive doesn't have yet. */
const mockUnsaved = jest.fn(async () => true);
jest.mock('@/services/backup/backupService', () => ({
  ...jest.requireActual('@/services/backup/backupService'),
  retryFailedBackup: () => mockRetry(),
  hasUnsavedChanges: () => mockUnsaved(),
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
  mockNavigate.mockClear();
  mockRetry.mockReset();
  mockRetry.mockResolvedValue(null);
  mockUnsaved.mockReset();
  mockUnsaved.mockResolvedValue(true);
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

test('shows on the first failure, once; a tap opens Settings', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(failing));
  await launch();
  expect(texts()).toEqual([PERMISSION]);
  expect((await readBackupState()).warningsShown).toBe(1);

  await act(async () => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('/settings');
  expect(texts()).toEqual([]);

  await launch(); // next launch, still failing, day 0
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

test('still no internet after the retry: the warning shows, once', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual([OFFLINE]);
  expect((await readBackupState()).warningsShown).toBe(1);
});

test('while it shows, its text follows the latest failure', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  expect(texts()).toEqual([OFFLINE]);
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

test('shown while offline, it goes by itself once the connection is back', async () => {
  const setIntervalSpy = jest.spyOn(global, 'setInterval');
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify(offline));
  await launch();
  expect(texts()).toEqual([OFFLINE]);
  const call = setIntervalSpy.mock.calls.find(([, ms]) => ms === RETRY_WHILE_SHOWN_MS);
  expect(call).toBeDefined();

  // A minute later the connection is back: the retry backs up.
  mockRetry.mockImplementation(async () => {
    await writeBackupState({ lastError: null, failingSince: null, lastSuccessAt: Date.now() });
    return { kind: 'backed_up' };
  });
  await act(async () => (call![0] as () => void)());
  await flush();
  expect(texts()).toEqual([]);
  setIntervalSpy.mockRestore();
});
