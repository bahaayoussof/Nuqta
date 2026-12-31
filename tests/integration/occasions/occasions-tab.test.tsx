// The Occasions tab (Zaki's drawing 8, Dec 25): one occasion on a card on top, the others in rows.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import OccasionsScreen from '@/app/(app)/(tabs)/occasions';
import { Fab } from '@/components/Fab';
import { SearchInput } from '@/components/SearchInput';
import { OccasionListHero } from '@/features/occasions/OccasionListHero';
import { OccasionRow } from '@/features/occasions/OccasionRow';
import { AddOrImportSheet } from '@/features/sheetImport/AddOrImportSheet';
import i18n from '@/i18n';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/dates', () => ({
  ...jest.requireActual('@/lib/dates'),
  todayIso: () => '2026-12-25',
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;
let qc: QueryClient;
beforeEach(async () => {
  local = await openLocalHarness();
  mockPush.mockClear();
});
afterEach(async () => {
  act(() => tree?.unmount());
  qc.clear();
  await act(async () => void (await i18n.changeLanguage('ar')));
  local.close();
});

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
async function open() {
  qc = new QueryClient();
  act(() => {
    tree = create(
      <QueryClientProvider client={qc}>
        <OccasionsScreen />
      </QueryClientProvider>,
    );
  });
  await settle();
  return tree!;
}
const words = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((n) => n.props.children);
/** The heading over the rows, only under a card on top. */
const heading = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .filter((n) => n.props.testID === 'occasions-heading')
    .map((n) => n.props.children);
const rows = (r: ReactTestRenderer) => r.root.findAllByType(OccasionRow).map((n) => n.props.title);
const hero = (r: ReactTestRenderer) => r.root.findAllByType(OccasionListHero)[0]?.props;

test('the next occasion on top, not again in the rows; then the latest when none is to come', async () => {
  await local.seedOccasion({ title: 'قديمة', occasion_date: '2026-05-01' });
  const next = await local.seedOccasion({ title: 'النهارده', occasion_date: '2026-12-25' });
  await local.seedOccasion({ title: 'بعيدة', occasion_date: '2027-03-01' });
  await local.seedOccasion({ title: 'بدون تاريخ' });
  let r = await open();
  expect(hero(r)).toMatchObject({ title: 'النهارده', label: 'المناسبة الجاية' });
  expect(rows(r)).toEqual(['بعيدة', 'قديمة', 'بدون تاريخ']);
  expect(heading(r)).toEqual(['المناسبات']); // Zaki, Dec 25: not "باقي المناسبات"
  // The screen opens once its reads land (`useOpenScreen`).
  await act(async () => {
    hero(r).onPress();
    await new Promise((resolve) => setTimeout(resolve, 150));
  });
  expect(mockPush).toHaveBeenCalledWith(`/occasion/${next.id}`);

  act(() => r.unmount());
  await local.store.remove('occasion', next.id as string);
  const [far] = (await local.store.list('occasion')).filter((o) => o.title === 'بعيدة');
  await local.store.remove('occasion', far.id);
  r = await open();
  expect(hero(r)).toMatchObject({ title: 'قديمة', label: 'آخر مناسبة' });
});

test('one occasion: the card alone, with its total and count in Arabic forms', async () => {
  const o = await local.seedOccasion({ title: 'فرح', occasion_date: '2026-12-15' });
  const person = await local.seedPerson({ name: 'محمد' });
  for (const [n, amount] of [10050, 20000].entries())
    await local.store.writeChange('transaction', 'create', `t${n}`, {
      person_id: person.id,
      occasion_id: o.id,
      direction: n ? 'PAID' : 'RECEIVED',
      amount_minor: amount,
      transaction_date: '2026-12-01',
      note: null,
    });
  const r = await open();
  expect(rows(r)).toEqual([]);
  expect(words(r)).toEqual(expect.arrayContaining(['300.50', 'معاملتين']));
  expect(heading(r)).toEqual([]);
  expect(words(r)).not.toContain('مفيش مناسبات لسه');
  await act(async () => void (await i18n.changeLanguage('en')));
  expect(words(r)).toEqual(expect.arrayContaining(['Latest occasion', '2 transactions']));
});

test('no occasion has a date: the last one added on top, with no date', async () => {
  await local.seedOccasion({ title: 'أولى' });
  // A later moment than the first: the order is by when each was added.
  await new Promise((resolve) => setTimeout(resolve, 5));
  await local.seedOccasion({ title: 'تانية' });
  const r = await open();
  expect(hero(r)).toMatchObject({ title: 'تانية', label: 'آخر مناسبة', date: null });
  expect(rows(r)).toEqual(['أولى']);
  expect(heading(r)).toEqual(['المناسبات']);
});

test('a search shows its results as rows only, the one on top among them', async () => {
  await local.seedOccasion({ title: 'فرح أحمد', occasion_date: '2026-12-26' });
  await local.seedOccasion({ title: 'خطوبة منى', occasion_date: '2026-05-01' });
  const r = await open();
  expect(hero(r)?.title).toBe('فرح أحمد');
  act(() => r.root.findByType(SearchInput).props.onChangeText('احمد'));
  await settle();
  expect(hero(r)).toBeUndefined();
  expect(rows(r)).toEqual(['فرح أحمد']);
  expect(heading(r)).toEqual([]);
  act(() => r.root.findByType(SearchInput).props.onChangeText('مفيش حاجة زي كده'));
  await settle();
  expect(words(r)).toContain('مفيش نتايج');
});

test('no occasions: the empty page, with rings on the add button until its first tap', async () => {
  await AsyncStorage.clear();
  let r = await open();
  expect(hero(r)).toBeUndefined();
  expect(words(r)).toContain('مفيش مناسبات لسه');
  expect(r.root.findByType(Fab).props.halo).toBe(true);
  act(() => r.root.findByType(Fab).props.onPress());
  expect(r.root.findByType(AddOrImportSheet).props.visible).toBe(true);
  await settle();
  expect(r.root.findByType(Fab).props.halo).toBe(false);
  act(() => r.unmount());
  r = await open();
  expect(r.root.findByType(Fab).props.halo).toBe(false);
});

test('no rings on the add button once there is an occasion', async () => {
  await AsyncStorage.clear();
  await local.seedOccasion({ title: 'فرح' });
  const r = await open();
  expect(r.root.findByType(Fab).props.halo).toBe(false);
});
