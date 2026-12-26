// Drive backup trial, welcome screen: one "Continue with Google"; a Drive backup is offered for
// restore before anything is replaced; with none the app opens linked; Google can be skipped.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StartScreen from '@/app/start';
import { setBackupDeps } from '@/services/backup/backupService';
import { readBackupState } from '@/services/backup/deviceState';
import type { AccountSource } from '@/services/backup/googleAuth';
import type { DriveBackup } from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';
import * as sentry from '@/services/diagnostics/sentry';
import * as gateModule from '@/features/startup/useStoreGate';
import i18n from '@/i18n';

import { openLocalHarness } from '../../helpers/localStoreHarness';
import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  // Backup encryption (M1) draws its key and nonce from here.
  getRandomBytesAsync: async (n: number) =>
    new Uint8Array(jest.requireActual('node:crypto').randomBytes(n)),
}));

const backup: DriveBackup = {
  id: 'f1',
  name: 'x',
  md5: null,
  schema: 1,
  deviceId: 'other',
  createdAt: Date.UTC(2026, 11, 10, 9),
  appVersion: '1.0.0',
  persons: 4,
  occasions: 2,
  transactions: 9,
  deleted: 0,
};

let onDrive: DriveBackup[];
const markStarted = jest.fn(async () => undefined);
const link = jest.fn(async (_from?: AccountSource) => ({
  email: 'me@example.com',
  name: null,
  photo: null,
  driveGranted: true,
}));
let tree: ReactTestRenderer | null = null;
let qc: QueryClient;

beforeEach(async () => {
  await AsyncStorage.clear();
  // Device state and the backup key live in SecureStore now (L7, M1): clear them too.
  resetSecureStoreMock();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  onDrive = [];
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  mockReplace.mockClear();
  markStarted.mockClear();
  link.mockClear();
  jest
    .spyOn(gateModule, 'useStoreGate')
    .mockReturnValue({ state: 'ready', started: false, retry: jest.fn() } as never);
  jest.spyOn(gateModule, 'useMarkStarted').mockReturnValue(markStarted);
  setBackupDeps({
    auth: {
      link,
      profile: jest.fn(),
      accessToken: jest.fn(),
      invalidate: jest.fn(),
      unlink: jest.fn(),
    },
    drive: {
      list: async () => onDrive,
      upload: jest.fn(),
      download: jest.fn(),
      remove: jest.fn(),
      removeFolder: jest.fn(),
    },
    now: () => Date.UTC(2026, 11, 12),
    appVersion: '1.0.0',
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  qc.clear();
  setBackupDeps(null);
  jest.restoreAllMocks();
});

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const hasText = (node: ReactTestInstance, text: string) =>
  node.findAllByType(Text).some((n) => n.props.children === text);
const press = async (label: string) => {
  const target = tree!.root.find(
    (n) => typeof n.props?.onPress === 'function' && n.props.accessibilityRole && hasText(n, label),
  );
  await act(async () => target.props.onPress());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function render() {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <StartScreen />
      </QueryClientProvider>,
    );
  });
}

test('one Google button and a quiet way to start without an account; no separate Start or Restore', async () => {
  await render();
  expect(texts()).toEqual(
    expect.arrayContaining([
      i18n.t('backup:start.continueWithGoogle'),
      i18n.t('backup:start.withoutGoogle'),
    ]),
  );
  expect(texts()).not.toContain('ابدأ');
  expect(texts()).not.toContain('رجّع نسخة من Google Drive');
});

test('no backup on Drive: opens the app, linked', async () => {
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(link).toHaveBeenCalledTimes(1);
  expect(markStarted).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(app)/(tabs)');
  expect((await readBackupState()).linkedEmail).toBe('me@example.com');
});

test('"another or new account" signs in from the list; the Google button from the sheet', async () => {
  await render();
  await press(i18n.t('backup:otherAccount'));
  expect(link).toHaveBeenLastCalledWith('list');
  expect(mockReplace).toHaveBeenCalledWith('/(app)/(tabs)');
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(link).toHaveBeenLastCalledWith(undefined);
});

test('a backup on Drive is shown with its counts before anything is replaced', async () => {
  onDrive = [backup];
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(texts()).toContain(i18n.t('backup:start.foundTitle'));
  expect(texts().some((s) => s.includes('9'))).toBe(true);
  expect(markStarted).not.toHaveBeenCalled();
  await press(i18n.t('backup:start.startEmpty'));
  expect(mockReplace).toHaveBeenCalledWith('/(app)/(tabs)');
});

// Phone test (Dec 20): stopping the app on "Backup found" brought back the welcome screen, so
// the backup was only offered again after going through Google's screens once more.
test('stopped on "Backup found": the next start offers that backup again, with no Google screen', async () => {
  onDrive = [backup];
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(texts()).toContain(i18n.t('backup:start.foundTitle'));
  // The app is stopped: the screen and its cached reads are gone, the sign-in stays.
  await act(async () => tree?.unmount());
  qc.clear();
  link.mockClear();
  await render();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(texts()).toContain(i18n.t('backup:start.foundTitle'));
  expect(texts().some((s) => s.includes('9'))).toBe(true);
  expect(link).not.toHaveBeenCalled();
  await press(i18n.t('backup:start.startEmpty'));
  expect(mockReplace).toHaveBeenCalledWith('/(app)/(tabs)');
});

test('a first start, not signed in yet, shows the welcome screen', async () => {
  onDrive = [backup];
  await render();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(texts()).toContain(i18n.t('backup:start.continueWithGoogle'));
  expect(texts()).not.toContain(i18n.t('backup:start.foundTitle'));
});

// Phone test (Dec 20): "1 people, 1 occasions and 1 transactions" on the English screen.
test('"Backup found" uses the singular for one, in English and in Arabic', async () => {
  onDrive = [{ ...backup, persons: 1, occasions: 1, transactions: 1 }];
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  const body = () => texts().find((s) => s.startsWith('Made ')) ?? '';
  expect(body()).toContain('with 1 person, 1 occasion and 1 transaction.');

  await act(async () => tree?.unmount());
  qc.clear();
  // Signed out again: a start that finds the account offers the backup by itself, without the button
  // pressed below, and which of the two came first depended on the machine's load.
  await AsyncStorage.clear();
  resetSecureStoreMock();
  onDrive = [{ ...backup, persons: 1, occasions: 2, transactions: 3 }];
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(texts().some((s) => s.includes('وفيها شخص واحد ومناسبتين و3 معاملات.'))).toBe(true);
});

test('"Backup found" counts above ten keep the Arabic singular, and English the plural', async () => {
  onDrive = [{ ...backup, persons: 12, occasions: 0, transactions: 25 }];
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(texts().some((s) => s.includes('وفيها 12 شخص و0 مناسبات و25 معاملة.'))).toBe(true);
});

test('use without an account: asks for a name, then opens the app, not linked', async () => {
  const harness = await openLocalHarness();
  try {
    await render();
    await press(i18n.t('backup:start.withoutGoogle'));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(texts()).toContain(i18n.t('backup:start.nameTitle'));
    const cont = () =>
      tree!.root.find(
        (n) =>
          typeof n.props?.onPress === 'function' &&
          n.props.accessibilityRole &&
          hasText(n, i18n.t('backup:start.nameContinue')),
      );
    // Continue waits for a name.
    expect(cont().props.disabled ?? cont().props.accessibilityState?.disabled).toBe(true);
    const field = tree!.root.find(
      (n) => typeof n.props?.onChangeText === 'function' && n.props.value === '',
    );
    await act(async () => field.props.onChangeText('  Zaki  '));
    await press(i18n.t('backup:start.nameContinue'));
    expect(link).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/(app)/(tabs)');
    expect((await harness.store.profile()).displayName).toBe('Zaki');
    expect((await readBackupState()).linkedEmail).toBeNull();
  } finally {
    harness.close();
  }
});

test('closing the name sheet stays on the welcome screen', async () => {
  await render();
  await press(i18n.t('backup:start.withoutGoogle'));
  const close = tree!.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' &&
      n.props.accessibilityLabel === i18n.t('backup:start.nameClose'),
  );
  await act(async () => close.props.onPress());
  expect(mockReplace).not.toHaveBeenCalled();
  expect(markStarted).not.toHaveBeenCalled();
});

test('closing Google’s screen shows no error and stays on the welcome screen', async () => {
  link.mockRejectedValueOnce(new BackupError('cancelled'));
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(mockReplace).not.toHaveBeenCalled();
  expect(tree!.root.findAll((n) => n.props?.accessibilityRole === 'alert')).toHaveLength(0);
});

// Audit Dec 24, #26: the start button did nothing, with no message.
test('a phone that cannot store the step says so, and the next tap tries again', async () => {
  jest.spyOn(sentry, 'reportError').mockImplementation(() => undefined);
  markStarted.mockRejectedValueOnce(new Error('disk'));
  await render();
  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(mockReplace).not.toHaveBeenCalled();
  expect(texts()).toContain(i18n.t('backup:errors.generic'));
  expect(sentry.reportError).toHaveBeenCalledWith('start', expect.any(Error));

  await press(i18n.t('backup:start.continueWithGoogle'));
  expect(mockReplace).toHaveBeenCalledTimes(1);
});
