// PR #2 review fixes, on rendered screens against the real local store:
// 1. Person Details: when the transactions can't be read, no total shows, never a 0 or خالص.
// 2. Renaming a person / occasion refreshes a mounted Transaction Details (personName /
//    occasionTitle live under transactionsKeys.detail(id), not only the list).
import { MutationObserver, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import OccasionDetailsScreen from '@/app/(app)/occasion/[id]/index';
import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import TransactionDetailsScreen from '@/app/(app)/transaction/[id]/index';
import { PersonHeroCard } from '@/features/persons/PersonHeroCard';
import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { saveOccasionMutationOptions } from '@/features/occasions/useOccasions';
import { savePersonMutationOptions } from '@/features/persons/usePersons';
import i18n from '@/i18n';
import * as occasionsRepository from '@/services/occasions/occasionsRepository';
import * as personsRepository from '@/services/persons/personsRepository';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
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

const pay = (personId: string, direction: 'PAID' | 'RECEIVED', amountMinor: number) =>
  transactionsRepository.createTransaction({
    direction,
    amountMinor,
    personId,
    occasionId: null,
    date: '2026-11-02',
    note: null,
  });

test('ليك and عليك are the sums of the history, and its count is beside the title', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const other = await local.seedPerson({ name: 'منى' });
  await pay(person.id, 'PAID', 1000000);
  await pay(person.id, 'PAID', 200000);
  await pay(person.id, 'RECEIVED', 6200000);
  await pay(other.id, 'RECEIVED', 999900);
  mockParams.id = person.id;

  const screen = await render(<PersonDetailsScreen />, newClient());
  // The card is there while loading too (its skeleton): wait for the read one.
  await waitFor(() =>
    screen.root.findAllByType(PersonHeroCard).some((card) => !card.props.loading),
  );
  const spoken = screen.root
    .findAll((n) => typeof n.type === 'string' && n.props.accessible === true)
    .map((n) => String(n.props.accessibilityLabel));
  expect(spoken.some((l) => l.startsWith('ليك فلوس, 12,000'))).toBe(true);
  expect(spoken.some((l) => l.startsWith('عليك فلوس, 62,000'))).toBe(true);
  // The count is in a badge of its own, and a screen reader hears it with the title.
  expect(texts(screen)).toContain('3');
  expect(spoken).toContain('سجل المعاملات, 3');
});

test('a failed read of the transactions shows no total, never a 0 or خالص, until a retry', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  await pay(person.id, 'PAID', 5000);
  const read = jest
    .spyOn(transactionsRepository, 'listTransactionsFor')
    .mockRejectedValueOnce(new Error('store read failed'));
  mockParams.id = person.id;
  const t = i18n.getFixedT('ar');

  const screen = await render(<PersonDetailsScreen />, newClient());
  await waitFor(() => texts(screen).includes(t('transactions:loadFailed')));

  // The card still says who it is; only the amounts are missing.
  expect(texts(screen)).toContain('محمد');
  expect(screen.root.findByType(PersonHeroCard).props.totals).toBeNull();
  expect(texts(screen)).not.toContain(t('persons:details.settledSubtitle'));
  expect(texts(screen).some((s) => /^[0٠]([.,٫][0٠]+)?$/.test(s.trim()))).toBe(false);
  const retry = screen.root.findAll(
    (n) => n.type === Button && n.props.label === t('persons:retry'),
  );
  expect(retry).toHaveLength(1);

  await act(async () => retry[0].props.onPress());
  await waitFor(() => texts(screen).includes('50'));
  expect(read).toHaveBeenCalledTimes(2);
  expect(texts(screen)).not.toContain(t('transactions:loadFailed'));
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

// Zaki, Dec 24: an error that is alone on the page sits in the middle of it, not under the header.
test.each([
  ['person', PersonDetailsScreen, personsRepository, 'getPerson', 'persons:loadFailed'],
  ['occasion', OccasionDetailsScreen, occasionsRepository, 'getOccasion', 'occasions:loadFailed'],
] as const)('%s page: the error fills the page, and trying again loads it', async (...args) => {
  const [kind, Screen, repository, read, title] = args;
  const person = await local.seedPerson({ name: 'أحمد' });
  const occasion = await local.seedOccasion({ title: 'فرح كريم', occasion_type: 'wedding' });
  jest.spyOn(repository as never, read as never).mockRejectedValueOnce(new Error('io') as never);
  mockParams.id = kind === 'person' ? person.id : occasion.id;
  const screen = await render(<Screen />, newClient());
  await waitFor(() => texts(screen).includes(i18n.t(title)));
  const headerStyle = () => screen.root.findByType(AppFlatList).props.ListHeaderComponentStyle;
  expect(headerStyle()).toEqual({ flexGrow: 1 });

  const retry = screen.root
    .findAllByType(Button)
    .find((b) => b.props.label === i18n.t('persons:retry'))!;
  await act(async () => retry.props.onPress());
  await waitFor(() => texts(screen).includes(kind === 'person' ? 'أحمد' : 'فرح كريم'));
  // With the card on the page nothing stretches.
  expect(headerStyle()).toBeUndefined();
});
