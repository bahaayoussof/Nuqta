// The backup warning on Home (2026-12-17): shown when backups start failing, not again on the next
// launch, gone after a success; a tap goes to Settings, whose first row is the backup row.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BackupWarning } from '@/features/backup/BackupWarning';
import i18n from '@/i18n';
import { readBackupState } from '@/services/backup/deviceState';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));

const PERMISSION = 'النسخ مش شغال — محتاج إذن جوجل. اضغط للتفعيل.';
let tree: ReactTestRenderer | null = null;

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function launch() {
  await act(async () => tree?.unmount());
  await act(async () => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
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
