// Audit Dec 24, #25: a failed read said "not found" or "add a person first", as if records were gone.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditTransactionScreen from '@/app/(app)/transaction/[id]/edit';
import TransactionDetailsScreen from '@/app/(app)/transaction/[id]/index';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import { Button } from '@/components/Button';
import i18n from '@/i18n';
import * as personsRepository from '@/services/persons/personsRepository';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }),
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;
const t = i18n.getFixedT('ar', 'transactions');

beforeEach(async () => {
  local = await openLocalHarness();
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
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
const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const pressRetry = async () => {
  const retry = tree!.root.findAllByType(Button).find((b) => b.props.label === t('retry'))!;
  await act(async () => retry.props.onPress());
  await settle();
};

async function seedTransaction() {
  const personId = (await local.seedPerson({ name: 'محمد' })).id;
  const { id } = await transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 1000,
    personId,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  });
  mockParams.id = id;
}

test.each([
  ['details', <TransactionDetailsScreen key="d" />],
  ['edit', <EditTransactionScreen key="e" />],
])('%s: a failed read says so, and Try again shows the transaction', async (_name, screen) => {
  await seedTransaction();
  const read = jest
    .spyOn(transactionsRepository, 'getTransaction')
    .mockRejectedValue(new Error('disk'));
  await show(screen);
  expect(texts()).toContain(t('loadFailed'));
  expect(texts()).not.toContain(t('errors.notFound'));

  read.mockRestore();
  await pressRetry();
  expect(texts()).not.toContain(t('loadFailed'));
  expect(texts()).toContain('محمد');
});

test('a transaction that is gone still says "not found"', async () => {
  mockParams.id = 'missing';
  await show(<TransactionDetailsScreen />);
  expect(texts()).toContain(t('errors.notFound'));
});

test('new transaction: people that could not be read are not "no people yet"', async () => {
  delete mockParams.id;
  await local.seedPerson({ name: 'محمد' });
  const read = jest
    .spyOn(personsRepository, 'listActivePersons')
    .mockRejectedValue(new Error('disk'));
  await show(<NewTransactionScreen />);
  expect(texts()).toContain(t('form.loadFailed'));
  expect(tree!.root.findAll((n) => n.props?.keyboardType === 'decimal-pad')).toEqual([]);

  read.mockRestore();
  await pressRetry();
  expect(texts()).toContain(t('form.save'));
});
