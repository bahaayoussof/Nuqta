// Tab FAB (owner, 2026-12-10): headers carry no add button; each list screen's FAB adds its own
// thing straight away, and Home's FAB opens a sheet with the three adds in order. An empty People
// or Transactions list's FAB opens a sheet too: the add, or an import from a sheet (Dec 26).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import OccasionsScreen from '@/app/(app)/(tabs)/occasions';
import PersonsScreen from '@/app/(app)/(tabs)/persons';
import TransactionsScreen from '@/app/(app)/(tabs)/transactions';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Fab } from '@/components/Fab';
import { SettingsRow } from '@/components/SettingsRow';
import { StateView } from '@/components/StateView';
import * as backupModule from '@/features/backup/useBackup';
import * as dashboardModule from '@/features/home/useDashboard';
import * as notebookModule from '@/features/home/useNotebookEmpty';
import * as occasionsModule from '@/features/occasions/useOccasions';
import * as toastModule from '@/hooks/useMutationToast';
import * as personsModule from '@/features/persons/usePersons';
import * as profileModule from '@/features/profile/useProfile';
import * as transactionsModule from '@/features/transactions/useTransactions';
import i18n from '@/i18n';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const list = { loading: false, error: null, retry: jest.fn() };
const page = { total: 0, fetchNextPage: jest.fn(), hasMore: false, isFetchingNextPage: false };
const mounted: ReactTestRenderer[] = [];

beforeEach(() => {
  mockPush.mockClear();
  jest.spyOn(toastModule, 'useMutationToast').mockReturnValue(false);
  jest.spyOn(notebookModule, 'useNotebookEmpty').mockReturnValue(false);
  jest.spyOn(profileModule, 'useProfile').mockReturnValue({ profile: null } as never);
  jest.spyOn(backupModule, 'useLinkedAccount').mockReturnValue({ data: null } as never);
  jest.spyOn(personsModule, 'usePersonsPage').mockReturnValue({
    ...list,
    ...page,
    persons: [],
    counts: { all: 0, positive: 0, negative: 0, settled: 0 },
  } as never);
  jest.spyOn(transactionsModule, 'useTransactionsPage').mockReturnValue({
    ...list,
    ...page,
    transactions: [],
    counts: { all: 0, RECEIVED: 0, PAID: 0 },
  } as never);
  jest.spyOn(occasionsModule, 'useOccasionsPage').mockReturnValue({
    ...list,
    ...page,
    occasions: [],
    totalAll: 0,
  } as never);
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    ...list,
    transactions: [],
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent: [],
    months: [],
  } as never);
});

afterEach(() => {
  act(() => mounted.splice(0).forEach((tree) => tree.unmount()));
  jest.restoreAllMocks();
});

const render = (el: ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);
  });
  mounted.push(tree);
  return tree;
};

const withRows = () => {
  jest.spyOn(personsModule, 'usePersonsPage').mockReturnValue({
    ...list,
    ...page,
    persons: [],
    counts: { all: 1, positive: 0, negative: 0, settled: 1 },
  } as never);
  jest.spyOn(transactionsModule, 'useTransactionsPage').mockReturnValue({
    ...list,
    ...page,
    transactions: [],
    counts: { all: 1, RECEIVED: 1, PAID: 0 },
  } as never);
  jest.spyOn(occasionsModule, 'useOccasionsPage').mockReturnValue({
    ...list,
    ...page,
    featured: null,
    occasions: [],
    totalAll: 1,
  } as never);
};

test.each([
  ['persons', PersonsScreen, 'person', '/person/new'],
  ['transactions', TransactionsScreen, 'transaction', '/transaction/new'],
  ['occasions', OccasionsScreen, 'occasion', '/occasion/new'],
] as const)('%s: FAB adds straight away; no header add button', (_ns, Screen, key, href) => {
  // Each adds straight away once it has something; empty is below.
  withRows();
  const tree = render(<Screen />);
  // No compact add button in the header (its old `add` label was removed with it).
  const header = tree.root.findAll(
    (n) =>
      n.type === Button && n.props?.size === 'compact' && typeof n.props?.onPress === 'function',
  );
  expect(header).toHaveLength(0);
  const fab = tree.root.findByType(Fab);
  expect(fab.props.accessibilityLabel).toBe(i18n.t(`common:add.${key}`));
  act(() => fab.props.onPress());
  expect(mockPush.mock.calls).toEqual([[href]]);
});

test('home: FAB opens the sheet with the three adds; a row opens its form', () => {
  const tree = render(<HomeScreen />);
  const labels = ['transaction', 'person', 'occasion'].map((k) => i18n.t(`common:add.${k}`));
  expect(labels).toEqual(['معاملة', 'شخص', 'مناسبة']);
  const sheet = () => tree.root.findByType(BottomSheet);
  expect(sheet().props.visible).toBe(false);
  act(() => tree.root.findByType(Fab).props.onPress());
  expect(tree.root.findByType(Fab).props.accessibilityLabel).toBe('إضافة');
  expect(sheet().props.visible).toBe(true);
  const rows = sheet().findAllByType(SettingsRow);
  expect(rows.map((r) => r.props.label)).toEqual(labels);
  act(() => rows[1].props.onPress());
  expect(mockPush.mock.calls).toEqual([['/person/new']]);
  expect(sheet().props.visible).toBe(false);
});

// Zaki, Dec 26 (Occasions: Dec 27): an empty list has no buttons; its FAB opens a sheet with the
// normal add or an import from a sheet.
test.each([
  ['persons', PersonsScreen, 'person', '/person/new'],
  ['transactions', TransactionsScreen, 'transaction', '/transaction/new'],
  ['occasions', OccasionsScreen, 'occasion', '/occasion/new'],
] as const)('%s, empty: FAB opens the sheet with add and import', (_ns, Screen, key, href) => {
  const tree = render(<Screen />);
  const state = tree.root.findByType(StateView);
  expect(state.props.action).toBeUndefined();
  expect(state.props.secondaryAction).toBeUndefined();
  const sheet = () => tree.root.findByType(BottomSheet);
  expect(sheet().props.visible).toBe(false);
  const open = () => act(() => tree.root.findByType(Fab).props.onPress());
  open();
  expect(mockPush).not.toHaveBeenCalled();
  expect(sheet().props.visible).toBe(true);
  const rows = () => sheet().findAllByType(SettingsRow);
  expect(rows().map((r) => r.props.label)).toEqual([i18n.t(`common:add.${key}`), 'استورد من شيت']);
  act(() => rows()[0].props.onPress());
  expect(sheet().props.visible).toBe(false);
  open();
  act(() => rows()[1].props.onPress());
  expect(sheet().props.visible).toBe(false);
  expect(mockPush.mock.calls).toEqual([[href], ['/(app)/sheet-import']]);
});

// Zaki, Dec 27: a notebook with nothing in it yet can start from a sheet, from Home too.
test('home, empty notebook: the sheet adds an import row under the three adds', () => {
  jest.spyOn(notebookModule, 'useNotebookEmpty').mockReturnValue(true);
  const tree = render(<HomeScreen />);
  const sheet = () => tree.root.findByType(BottomSheet);
  act(() => tree.root.findByType(Fab).props.onPress());
  const rows = sheet().findAllByType(SettingsRow);
  expect(rows.map((r) => r.props.label)).toEqual(['معاملة', 'شخص', 'مناسبة', 'استورد من شيت']);
  act(() => rows[3].props.onPress());
  expect(mockPush.mock.calls).toEqual([['/(app)/sheet-import']]);
  expect(sheet().props.visible).toBe(false);
});
