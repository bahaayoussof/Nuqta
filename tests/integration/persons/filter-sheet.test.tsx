// Zaki, Dec 30 (189-filter-sheet.png): the lists' filter is a sheet behind the search field's
// button, which shows only once there is a first transaction.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonsScreen from '@/app/(app)/(tabs)/persons';
import TransactionsScreen from '@/app/(app)/(tabs)/transactions';
import { FilterPill, FilterSheet } from '@/components/FilterSheet';
import { SearchInput } from '@/components/SearchInput';
import i18n from '@/i18n';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;

beforeEach(async () => {
  local = await openLocalHarness();
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  local.close();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });
async function show(screen: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await act(async () => {
    tree = create(<QueryClientProvider client={qc}>{screen}</QueryClientProvider>);
  });
  await settle();
}
const search = () => tree!.root.findByType(SearchInput).props;
const sheet = () => tree!.root.findByType(FilterSheet).props;
const pills = () => tree!.root.findAllByType(FilterPill);
const names = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));

async function seedTransaction() {
  const ali = await local.seedPerson({ name: 'علي' });
  await local.seedPerson({ name: 'منى' });
  await transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 1000,
    personId: ali.id,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  });
}

test('people with no transaction yet: no filter button', async () => {
  await local.seedPerson({ name: 'علي' });
  await show(<PersonsScreen />);
  expect(names()).toContain('علي');
  expect(search().onFilterPress).toBeUndefined();
  expect(pills()).toHaveLength(0);
});

test.each([
  ['people', <PersonsScreen key="p" />, 'negative', [2, 0, 1, 1]],
  ['transactions', <TransactionsScreen key="t" />, 'PAID', [1, 0, 1]],
])('%s: the sheet lists each choice with its count; a pick shows and comes off', async (...row) => {
  const [, screen, value, counts] = row;
  await seedTransaction();
  await show(screen);
  expect(sheet().visible).toBe(false);
  await act(async () => search().onFilterPress!());
  expect(sheet().visible).toBe(true);
  expect(sheet().options.map((o: { count: number }) => o.count)).toEqual(counts);

  await act(async () => sheet().onSelect(value));
  await settle();
  expect(search().filterActive).toBe(true);
  expect(pills()).toHaveLength(1);
  const label = sheet().options.find((o: { value: string }) => o.value === value).label;
  expect(pills()[0].props.label).toBe(label);
  // The list holds what the pick counted: علي paid, so he is the one row (Jan 1 tester report).
  expect(names()).toContain('علي');
  expect(names()).not.toContain('منى');
  expect(names()).not.toContain(i18n.getFixedT('ar')('persons:noResults.title'));

  await act(async () => pills()[0].props.onClear());
  await settle();
  expect(search().filterActive).toBe(false);
  expect(pills()).toHaveLength(0);
});

test('the words follow the language', async () => {
  expect(i18n.getFixedT('en')('common:filter.title')).toBe('Filter');
  expect(i18n.getFixedT('ar')('common:filter.title')).toBe('الفلتر');
});
