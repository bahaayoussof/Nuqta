// 011 US1 (FR-001–FR-003, FR-024, Clarification Q2): the Language row switches the running app at
// once, saves the choice, navigates nowhere, and every mounted screen keeps its state.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Appearance, ScrollView, Text, TextInput } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PersonsScreen from '@/app/(app)/(tabs)/persons';
import SettingsScreen from '@/app/(app)/(tabs)/settings';
import TransactionsScreen from '@/app/(app)/(tabs)/transactions';
import { FilterChips } from '@/design-system/FilterChips';
import * as toastModule from '@/features/persons/useMutationToast';
import * as personsModule from '@/features/persons/usePersons';
import * as transactionsModule from '@/features/transactions/useTransactions';
import i18n from '@/i18n';

// This suite mounts full screens (Settings, Transactions, Persons) and switches the
// running language: under a full --coverage run the first render can exceed Jest's 5s
// default timeout on slower machines (same pattern as person-details-review-fixes).
jest.setTimeout(15000);

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const list = { loading: false, error: null, retry: jest.fn() };
const page = { total: 0, fetchNextPage: jest.fn(), hasMore: false, isFetchingNextPage: false };
const tx = (id: string, direction: 'RECEIVED' | 'PAID') => ({
  id,
  direction,
  personId: 'p1',
  personName: 'Omar',
  occasionId: null,
  occasionTitle: null,
  note: null,
  amountMinor: 150000,
  date: '2026-12-07',
});

let qc: QueryClient;
const mounted: ReactTestRenderer[] = [];

beforeEach(async () => {
  await AsyncStorage.clear();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  mockPush.mockClear();
  mockBack.mockClear();
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  jest.spyOn(toastModule, 'useMutationToast').mockReturnValue(false);
  jest.spyOn(personsModule, 'usePersonsPage').mockReturnValue({
    ...list,
    ...page,
    persons: [],
    counts: { all: 0, positive: 0, negative: 0, settled: 0 },
  } as never);
  jest.spyOn(transactionsModule, 'useTransactionsPage').mockReturnValue({
    ...list,
    ...page,
    transactions: [tx('t1', 'RECEIVED'), tx('t2', 'PAID')],
    counts: { all: 2, RECEIVED: 1, PAID: 1 },
    total: 2,
  } as never);
});

afterEach(async () => {
  await act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
  qc.clear();
  jest.restoreAllMocks();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
});

const tick = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const render = async (el: ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
    mounted.push(tree);
  });
  await tick();
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => String(n.props.children));
const hasText = (node: ReactTestInstance, text: string) =>
  node.findAllByType(Text).some((n) => n.props.children === text);
const languageGroup = (tree: ReactTestRenderer) =>
  tree.root.find(
    (n) =>
      n.props?.accessibilityRole === 'radiogroup' &&
      n.props.accessibilityLabel === i18n.t('settings:rows.language'),
  );
const segment = (tree: ReactTestRenderer, label: string) =>
  languageGroup(tree).find((n) => n.props?.accessibilityRole === 'radio' && hasText(n, label));
const switchTo = async (language: 'ar' | 'en') => {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
  await tick();
};

describe('Language row (011)', () => {
  test('(a) exactly two options, العربية then English; the applied language is marked', async () => {
    const tree = await render(<SettingsScreen />);
    const radios = () =>
      languageGroup(tree).findAll((n) => n.props?.accessibilityRole === 'radio', { deep: false });
    expect(radios().map((n) => n.findByType(Text).props.children)).toEqual(['العربية', 'English']);
    expect(radios().map((n) => n.props.accessibilityState.checked)).toEqual([true, false]);

    // Applied from anywhere (e.g. the launch load) → the control follows the app, not a cache.
    await switchTo('en');
    expect(radios().map((n) => n.props.accessibilityState.checked)).toEqual([false, true]);
  });

  test('(a2) formatted values on a mounted screen follow the switch (T029, FR-014)', async () => {
    // Rows carry no currency label; their formatted date shows the same thing.
    const tree = await render(<TransactionsScreen />);
    expect(texts(tree).join(' ')).toMatch(/7 ديسمبر 2026/);
    await switchTo('en');
    expect(texts(tree).join(' ')).toMatch(/7 December 2026/);
    expect(texts(tree).join(' ')).not.toMatch(/ديسمبر/);
  });

  test('(b) English switches the app at once, is saved, and navigates nowhere; Settings is not remounted', async () => {
    await AsyncStorage.setItem('nuqta.language', 'ar');
    const tree = await render(<SettingsScreen />);
    const scroll = tree.root.findByType(ScrollView).instance;
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear();

    await act(async () => segment(tree, 'English').props.onPress());
    await tick();

    expect(i18n.language).toBe('en');
    expect(texts(tree)).toContain('Language');
    expect(texts(tree)).toContain('Settings');
    expect(texts(tree)).not.toContain('اللغة');
    expect(setItem).toHaveBeenCalledWith('nuqta.language', 'en');
    expect(segment(tree, 'English').props.accessibilityState.checked).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
    expect(texts(tree)).not.toContain('Coming soon');
    // Same ScrollView instance → not remounted, so its scroll offset is kept (FR-024).
    expect(tree.root.findByType(ScrollView).instance).toBe(scroll);

    await act(async () => segment(tree, 'العربية').props.onPress());
    await tick();
    expect(i18n.language).toBe('ar');
    expect(texts(tree)).toContain('اللغة');
  });

  test('(c) Transactions keeps its search text and direction filter; chips are translated', async () => {
    const tree = await render(<TransactionsScreen />);
    const input = () => tree.root.findByType(TextInput);
    await act(async () => input().props.onChangeText('Om'));
    await act(async () => tree.root.findByType(FilterChips).props.onSelect('RECEIVED'));
    const list = tree.root.findByType(ScrollView).instance;

    await switchTo('en');

    expect(input().props.value).toBe('Om');
    expect(tree.root.findByType(FilterChips).props.selected).toBe('RECEIVED');
    expect(tree.root.findByType(ScrollView).instance).toBe(list);
    const chipLabels = tree.root
      .findByType(FilterChips)
      .props.options.map((o: { label: string }) => o.label);
    expect(chipLabels.join(' ')).toMatch(/Received/);
    expect(chipLabels.join(' ')).not.toMatch(/استلمت/);
  });

  test('(d) Persons keeps its search text', async () => {
    const tree = await render(<PersonsScreen />);
    const input = () => tree.root.findByType(TextInput);
    await act(async () => input().props.onChangeText('Ali'));
    await switchTo('en');
    expect(input().props.value).toBe('Ali');
  });
});
