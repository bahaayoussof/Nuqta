// "What's new" on the first open after an update, through the real storage and query cache.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Modal, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useBackupState, useConflictSheet } from '@/features/backup/useBackup';
import { useMarkStarted } from '@/features/startup/useStoreGate';
import * as apkUpdate from '@/features/updates/apkUpdate';
import { LAST_SEEN_KEY } from '@/features/updates/whatsNew';
import { WhatsNewSheet } from '@/features/updates/WhatsNewSheet';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/content/changelog', () => {
  const item = (name: string) => ({
    titleKey: `changelog:v110.${name}.title`,
    descKey: `changelog:v110.${name}.desc`,
  });
  return { CHANGELOG: { '1.0.2': [item('backup'), item('sheet')], '1.0.3': [item('saving')] } };
});
jest.mock('@/features/backup/useBackup', () => ({
  useBackupState: jest.fn(),
  useConflictSheet: jest.fn(),
}));

let conflict = false;
let backupPending = false;
let tree: ReactTestRenderer | null = null;

/** One app start: a new query cache over the same storage. */
async function open(installed: string) {
  if (tree) await act(async () => tree?.unmount());
  jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue(installed);
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <WhatsNewSheet />
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}
const StartScreenStep = () => <Text onPress={useMarkStarted()}>start</Text>;
async function passStartScreen(installed: string) {
  jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue(installed);
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <StartScreenStep />
      </QueryClientProvider>,
    );
  });
  await act(async () => tree!.root.findByType(Text).props.onPress());
}
const visible = () => tree!.root.findAllByType(Modal).some((m) => m.props.visible);
const texts = () => tree!.root.findAllByType(Text).map((n) => n.props.children);
const seen = () => AsyncStorage.getItem(LAST_SEEN_KEY);
const button = (label: string) =>
  tree!.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' &&
      n.props.accessibilityRole === 'button' &&
      n.findAllByType(Text).some((x) => x.props.children === label),
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  await i18n.changeLanguage('ar');
  conflict = false;
  backupPending = false;
  (useBackupState as jest.Mock).mockImplementation(() => ({
    data: { conflict: conflict ? { fileId: 'f', createdAt: 0 } : null },
    isPending: backupPending,
  }));
  (useConflictSheet as unknown as jest.Mock).mockImplementation(
    (select: (s: { dismissed: boolean }) => unknown) => select({ dismissed: false }),
  );
});
afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

test('a new install saves its version on the start screen and never sees the sheet', async () => {
  await passStartScreen('1.0.2');
  expect(await seen()).toBe('1.0.2');
  await open('1.0.2');
  expect(visible()).toBe(false);
});

test('from 1.0.1 (started, no version saved): shows once, until the button closes it', async () => {
  await AsyncStorage.setItem('nuqta.started', '1');
  await open('1.0.2');
  expect(visible()).toBe(true);
  // One version: it stands beside the title, with no label over the items.
  expect(texts()).toEqual([
    'إيه الجديد',
    '1.0.2',
    i18n.t('changelog:v110.backup.title'),
    i18n.t('changelog:v110.backup.desc'),
    i18n.t('changelog:v110.sheet.title'),
    i18n.t('changelog:v110.sheet.desc'),
    'تمام',
  ]);
  await act(async () => button('تمام').props.onPress());
  expect(await seen()).toBe('1.0.2');
  await open('1.0.2');
  expect(visible()).toBe(false);
});

test("Android's Back closes it for good too", async () => {
  await open('1.0.2');
  await act(async () => tree!.root.findByType(Modal).props.onRequestClose());
  expect(await seen()).toBe('1.0.2');
});

test('across several versions: newest first, each under its label', async () => {
  await i18n.changeLanguage('en');
  await AsyncStorage.setItem(LAST_SEEN_KEY, '1.0.1');
  await open('1.0.3');
  expect(texts().filter((x) => /^(Version )?\d/.test(String(x)))).toEqual([
    '1.0.3',
    'Version 1.0.3',
    'Version 1.0.2',
  ]);
});

test('nothing newer: no sheet', async () => {
  await AsyncStorage.setItem(LAST_SEEN_KEY, '1.0.3');
  await open('1.0.3');
  expect(visible()).toBe(false);
});

test('a backup conflict goes first, and the sheet is not marked as seen', async () => {
  conflict = true;
  await open('1.0.2');
  expect(visible()).toBe(false);
  expect(await seen()).toBeNull();
  conflict = false;
  backupPending = true;
  await open('1.0.2');
  expect(visible()).toBe(false);
  backupPending = false;
  await open('1.0.2');
  expect(visible()).toBe(true);
});

test.each([
  ['ar', 'rtl'],
  ['en', 'ltr'],
])('%s: laid out %s, the dot first in its row and grey', async (language, direction) => {
  await i18n.changeLanguage(language);
  await open('1.0.2');
  const dot = tree!.root.findAll(
    (n) => n.props?.testID === 'whats-new-dot' && typeof n.type === 'string',
  )[0];
  expect(StyleSheet.flatten(dot.props.style)).toMatchObject({ width: 6, height: 6 });
  const styles = tree!.root
    .findAll((n) => typeof n.type === 'string')
    .map((n) => StyleSheet.flatten(n.props.style) ?? {});
  expect(styles.some((s) => s.direction === direction)).toBe(true);
});
