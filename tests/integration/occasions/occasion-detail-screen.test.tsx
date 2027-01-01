import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import OccasionDetailsScreen from '@/app/(app)/occasion/[id]/index';
import { LIST_BUTTON } from '@/components/SortButton';
import { StateView } from '@/components/StateView';
import { Fab } from '@/components/Fab';
import { OccasionHeroCard } from '@/features/occasions/OccasionHeroCard';
import { TransactionRow } from '@/components/TransactionRow';
import i18n from '@/i18n';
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
const spoken = (t: ReactTestRenderer, label: string) =>
  t.root.findAll((n) => n.props.accessibilityLabel === label).length > 0;
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

test('empty occasion: no count, shows StateView, FAB opens add transaction with occasionId', async () => {
  const occasion = await local.seedOccasion({
    title: 'فرح سارة',
    occasion_date: '2026-08-15',
  });
  mockParams.id = occasion.id;
  const t = i18n.getFixedT('ar', 'occasions');

  const screen = await render(<OccasionDetailsScreen />, newClient());
  await waitFor(() => screen.root.findAllByType(OccasionHeroCard).length === 1);

  expect(screen.root.findAllByType(StateView)).toHaveLength(1);
  expect(texts(screen)).toContain(t('details.totalLabel'));
  expect(texts(screen)).toContain('0');
  expect(spoken(screen, t('history.title'))).toBe(true);
  expect(texts(screen)).toContain(t('history.title'));

  const fab = screen.root.findByType(Fab);
  expect(fab.props.accessibilityLabel).toBe(t('details.addTransaction'));
  await act(async () => fab.props.onPress());
  expect(mockRouter.push).toHaveBeenCalledWith(`/transaction/new?occasionId=${occasion.id}`);
});

test('occasion with transactions: shows the total, the count beside the title, and toggles newest/oldest sort', async () => {
  const person = await local.seedPerson({ name: 'أحمد' });
  const occasion = await local.seedOccasion({
    title: 'فرح كريم',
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

  expect(screen.root.findAllByType(StateView)).toHaveLength(0);
  expect(texts(screen)).toContain('750');
  expect(texts(screen)).toContain('2');
  expect(spoken(screen, `${t('history.title')}, 2`)).toBe(true);
  // The occasion's own date in the card, and not the last transaction's.
  const card = screen.root.findByType(OccasionHeroCard).findAllByType(Text);
  const inCard = card.map((n) => String(n.props.children));
  expect(inCard).toContain('1 سبتمبر 2026');
  expect(inCard.join()).not.toContain('زفاف');
  expect(inCard.join()).not.toContain('5 سبتمبر');

  const rowsNewest = screen.root.findAllByType(TransactionRow);
  expect(rowsNewest.map((r) => r.props.date)).toEqual(['2026-09-05', '2026-09-01']);

  const sortBtn = screen.root.findAll(
    (n) =>
      n.props.accessibilityLabel === t('history.sortNewest') &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole === 'button',
  );
  expect(sortBtn).toHaveLength(1);
  await act(async () => sortBtn[0].props.onPress());
  // The other order is read from the store (a page at a time); the rows stay until it lands.
  await waitFor(() => screen.root.findAllByType(TransactionRow)[0]?.props.date === '2026-09-01');

  const rowsOldest = screen.root.findAllByType(TransactionRow);
  expect(rowsOldest.map((r) => r.props.date)).toEqual(['2026-09-01', '2026-09-05']);
  expect(
    screen.root.findAll(
      (n) =>
        n.props.accessibilityLabel === t('history.sortOldest') &&
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button',
    ),
  ).toHaveLength(1);
});

test('the note shows once, in the hero card, also when the transactions cannot be read', async () => {
  const occasion = await local.seedOccasion({
    title: 'فرح كريم',
    notes: 'القاعة عند الكوبري',
  });
  jest
    .spyOn(transactionsRepository, 'historySummary')
    .mockRejectedValueOnce(new Error('store read failed'));
  mockParams.id = occasion.id;
  const t = i18n.getFixedT('ar', 'occasions');
  const screen = await render(<OccasionDetailsScreen />, newClient());
  await waitFor(() => texts(screen).includes(t('transactions:loadFailed')));

  const notes = () =>
    screen.root
      .findAllByType(Text)
      .filter((n) => n.props.testID !== 'hero-note-measure')
      .filter((n) => n.props.children === 'القاعة عند الكوبري');
  const inCard = () =>
    screen.root
      .findByType(OccasionHeroCard)
      .findAllByType(Text)
      .some((n) => n.props.children === 'القاعة عند الكوبري');
  expect(notes()).toHaveLength(1);
  expect(inCard()).toBe(true);
  // Never a total of zero for transactions nobody read.
  expect(texts(screen)).not.toContain(t('details.totalLabel'));
  expect(texts(screen)).not.toContain('0');

  const retry = screen.root
    .findAll((n) => n.props.accessibilityLabel === t('retry'))
    .find((n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button')!;
  await act(async () => retry.props.onPress());
  await waitFor(() => texts(screen).includes(t('details.totalLabel')));
  expect(texts(screen)).toContain('0');
  expect(notes()).toHaveLength(1);
});

test('history search: filters by person or note, keeps the sort, shows no results, closes back', async () => {
  const ahmed = await local.seedPerson({ name: 'أحمد' });
  const sara = await local.seedPerson({ name: 'سارة' });
  const occasion = await local.seedOccasion({ title: 'فرح كريم' });
  const add = (personId: string, date: string, note: string | null) =>
    transactionsRepository.createTransaction({
      direction: 'RECEIVED',
      amountMinor: 10000,
      personId,
      occasionId: occasion.id,
      date,
      note,
    });
  await add(ahmed.id, '2026-09-01', null);
  await add(sara.id, '2026-09-02', 'هدية من احمد');
  await add(sara.id, '2026-09-03', null);

  mockParams.id = occasion.id;
  const t = i18n.getFixedT('ar', 'occasions');
  const screen = await render(<OccasionDetailsScreen />, newClient());
  await waitFor(() => screen.root.findAllByType(TransactionRow).length === 3);

  const button = (label: string) =>
    screen.root.findAll(
      (n) =>
        n.props.accessibilityLabel === label &&
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button',
    );
  const input = () =>
    screen.root
      .findAllByType(TextInput)
      .filter((n) => n.props.accessibilityLabel === t('history.search'));
  const dates = () => screen.root.findAllByType(TransactionRow).map((r) => r.props.date);

  expect(input()).toHaveLength(0);
  // Small boxes that are 44 to touch, without covering each other over the gap of 8 (Arabic: the
  // sort button is on the left).
  const [searchSlop, sortSlop] = [t('history.search'), t('history.sortNewest')].map(
    (label) => button(label)[0].props.hitSlop,
  );
  expect(LIST_BUTTON.size + sortSlop.left + sortSlop.right).toBe(44);
  expect(LIST_BUTTON.size + searchSlop.left + searchSlop.right).toBe(44);
  expect(LIST_BUTTON.size + sortSlop.top + sortSlop.bottom).toBe(44);
  expect(sortSlop.right + searchSlop.left).toBeLessThanOrEqual(LIST_BUTTON.gap);
  await act(async () => button(t('history.search'))[0].props.onPress());
  expect(input()).toHaveLength(1);
  // The sort button stays.
  expect(button(t('history.sortNewest'))).toHaveLength(1);

  // أحمد by name, and by note («احمد» without its hamza).
  await act(async () => input()[0].props.onChangeText('أحمد'));
  await waitFor(() => dates().length === 2);
  expect(dates()).toEqual(['2026-09-02', '2026-09-01']);
  await act(async () => button(t('history.sortNewest'))[0].props.onPress());
  await waitFor(() => dates()[0] === '2026-09-01');
  expect(dates()).toEqual(['2026-09-01', '2026-09-02']);

  await act(async () => input()[0].props.onChangeText('خطوبة'));
  await waitFor(() => dates().length === 0);
  expect(dates()).toEqual([]);
  expect(texts(screen)).toContain(t('history.noResults.title'));
  expect(texts(screen)).toContain(t('history.noResults.body'));

  await act(async () => button(t('history.closeSearch'))[0].props.onPress());
  expect(input()).toHaveLength(0);
  // The query clears once the field has slid shut.
  await waitFor(() => dates().length === 3);
  expect(dates()).toEqual(['2026-09-01', '2026-09-02', '2026-09-03']);
  expect(texts(screen)).not.toContain(t('history.noResults.title'));
  expect(button(t('history.search'))).toHaveLength(1);
});
