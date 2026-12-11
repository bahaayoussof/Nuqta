import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import OccasionDetailsScreen from '@/app/(app)/occasion/[id]/index';
import { EmptyState } from '@/design-system/EmptyState';
import { OccasionHeroCard } from '@/design-system/OccasionHeroCard';
import { TransactionRow } from '@/design-system/TransactionRow';
import i18n from '@/i18n';
import { syncEngine } from '@/services/sync/syncEngine';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('@/features/auth/useAuth', () => ({ useAuth: () => ({ profile: { currency: 'EGP' } }) }));
const mockParams: { id?: string } = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;

beforeEach(async () => {
  local = await openLocalHarness();
  jest.spyOn(syncEngine, 'trigger').mockImplementation(() => undefined);
  mockRouter.back.mockClear();
  mockRouter.push.mockClear();
  mockRouter.dismissTo.mockClear();
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  local.close();
});

async function render(screen: React.ReactElement, qc: QueryClient) {
  await act(async () => {
    tree = create(<QueryClientProvider client={qc}>{screen}</QueryClientProvider>);
  });
  return tree!;
}

async function waitFor(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(check()).toBe(true);
}

const texts = (t: ReactTestRenderer) =>
  t.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

test('empty occasion: hides stat boxes, shows EmptyState, FAB opens add transaction with occasionId', async () => {
  const occasion = await local.seedOccasion({
    title: 'فرح سارة',
    occasion_type: 'wedding',
    occasion_date: '2026-08-15',
  });
  mockParams.id = occasion.id;
  const t = i18n.getFixedT('ar', 'occasions');

  const screen = await render(<OccasionDetailsScreen />, newClient());
  await waitFor(() => screen.root.findAllByType(OccasionHeroCard).length === 1);

  expect(screen.root.findAllByType(EmptyState)).toHaveLength(1);
  expect(texts(screen)).toContain(t('details.totalLabel'));
  expect(texts(screen)).toContain('0');
  expect(texts(screen)).not.toContain(t('details.statsLastTransaction'));
  expect(texts(screen)).toContain(t('history.title'));

  const fab = screen.root.findAll(
    (n) =>
      n.props.accessibilityLabel === t('details.addTransaction') &&
      typeof n.props.onPress === 'function',
  );
  expect(fab).toHaveLength(1);
  await act(async () => fab[0].props.onPress());
  expect(mockRouter.push).toHaveBeenCalledWith(`/transaction/new?occasionId=${occasion.id}`);
});

test('occasion with transactions: shows total, stats, and toggles newest/oldest sort', async () => {
  const person = await local.seedPerson({ name: 'أحمد' });
  const occasion = await local.seedOccasion({
    title: 'فرح كريم',
    occasion_type: 'wedding',
    occasion_date: '2026-09-01',
  });
  await transactionsRepository.createTransaction({
    direction: 'RECEIVED',
    amountMinor: 50000,
    personId: person.id,
    occasionId: occasion.id,
    date: '2026-09-01',
    note: null,
  });
  await transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 25000,
    personId: person.id,
    occasionId: occasion.id,
    date: '2026-09-05',
    note: null,
  });

  mockParams.id = occasion.id;
  const t = i18n.getFixedT('ar', 'occasions');
  const screen = await render(<OccasionDetailsScreen />, newClient());
  await waitFor(() => screen.root.findAllByType(TransactionRow).length === 2);

  expect(screen.root.findAllByType(EmptyState)).toHaveLength(0);
  expect(texts(screen)).toContain('750');
  expect(texts(screen)).toContain(t('details.statsTransactions'));
  expect(texts(screen)).toContain(t('details.statsLastTransaction'));

  const rowsNewest = screen.root.findAllByType(TransactionRow);
  expect(rowsNewest.map((r) => r.props.date)).toEqual(['2026-09-05', '2026-09-01']);

  const sortBtn = screen.root.findAll(
    (n) =>
      n.props.accessibilityLabel === t('history.sortNewest') &&
      typeof n.props.onPress === 'function',
  );
  expect(sortBtn).toHaveLength(1);
  await act(async () => sortBtn[0].props.onPress());

  const rowsOldest = screen.root.findAllByType(TransactionRow);
  expect(rowsOldest.map((r) => r.props.date)).toEqual(['2026-09-01', '2026-09-05']);
  expect(
    screen.root.findAll(
      (n) =>
        n.props.accessibilityLabel === t('history.sortOldest') &&
        typeof n.props.onPress === 'function',
    ),
  ).toHaveLength(1);
});
