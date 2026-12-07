// PR #2 review fixes, on rendered screens against the real local store:
// 1. Person Details: a failed balances query shows "couldn't load the balance" + retry, never a 0.
// 2. Renaming a person / occasion refreshes a mounted Transaction Details (personName /
//    occasionTitle live under transactionsKeys.detail(id), not only the list).
import { MutationObserver, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import TransactionDetailsScreen from '@/app/(app)/transaction/[id]/index';
import { BalanceSummary } from '@/design-system/BalanceSummary';
import { Button } from '@/design-system/Button';
import { saveOccasionMutationOptions } from '@/features/occasions/useOccasions';
import { savePersonMutationOptions } from '@/features/persons/usePersons';
import i18n from '@/i18n';
import { syncEngine } from '@/services/sync/syncEngine';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => name }));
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

/** Waits up to 3 s (full-suite load) for a condition on the rendered tree. */
async function waitFor(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(check()).toBe(true);
}

const texts = (t: ReactTestRenderer) =>
  t.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

test('a failed balances query shows the error state with retry, never a 0 balance', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const balances = jest
    .spyOn(transactionsRepository, 'personBalances')
    .mockRejectedValueOnce(new Error('store read failed'));
  mockParams.id = person.id;
  const t = i18n.getFixedT('ar', 'persons');

  const screen = await render(<PersonDetailsScreen />, newClient());
  await waitFor(() => texts(screen).includes(t('details.balanceFailed')));

  expect(screen.root.findAllByType(BalanceSummary)).toHaveLength(0);
  expect(texts(screen).some((s) => /^[0٠]([.,٫][0٠]+)?$/.test(s.trim()))).toBe(false);
  const retry = screen.root.findAll((n) => n.type === Button && n.props.label === t('retry'));
  expect(retry).toHaveLength(1);

  // Retry reloads the balance (the read works again): the real summary replaces the error.
  await act(async () => retry[0].props.onPress());
  await waitFor(() => screen.root.findAllByType(BalanceSummary).length === 1);
  expect(balances).toHaveBeenCalledTimes(2);
  expect(texts(screen)).not.toContain(t('details.balanceFailed'));
});

test('renaming a person refreshes a mounted Transaction Details', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const { id } = await transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 5000,
    personId: person.id,
    occasionId: null,
    date: '2026-11-02',
    note: null,
  });
  mockParams.id = id;
  const qc = newClient();
  const screen = await render(<TransactionDetailsScreen />, qc);
  await waitFor(() => texts(screen).includes('محمد'));

  await act(async () => {
    await new MutationObserver(qc, savePersonMutationOptions(qc)).mutate({
      id: person.id,
      input: { name: 'أحمد', phone: null, relationship: null, notes: null },
    });
  });

  await waitFor(() => texts(screen).includes('أحمد'));
  expect(texts(screen)).not.toContain('محمد');
});

test('renaming an occasion refreshes a mounted Transaction Details', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const occasion = await local.seedOccasion({ title: 'فرح' });
  const { id } = await transactionsRepository.createTransaction({
    direction: 'RECEIVED',
    amountMinor: 5000,
    personId: person.id,
    occasionId: occasion.id,
    date: '2026-11-02',
    note: null,
  });
  mockParams.id = id;
  const qc = newClient();
  const screen = await render(<TransactionDetailsScreen />, qc);
  await waitFor(() => texts(screen).includes('فرح'));

  await act(async () => {
    await new MutationObserver(qc, saveOccasionMutationOptions(qc)).mutate({
      id: occasion.id,
      input: { title: 'عقيقة', type: 'wedding', date: null, notes: null },
    });
  });

  await waitFor(() => texts(screen).includes('عقيقة'));
  expect(texts(screen)).not.toContain('فرح');
});
