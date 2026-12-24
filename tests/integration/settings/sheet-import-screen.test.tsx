// The sheet import screen end to end over a real local store (audit Dec 24, #18), with the file
// checks and the date in each row (#31) and one import per double tap (#6).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlatList, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import SheetImportScreen from '@/app/(app)/sheet-import';
import { Button } from '@/components/Button';
import { GroupedRow } from '@/components/GroupedRow';
import { SegmentedControl } from '@/components/SegmentedControl';
import i18n from '@/i18n';
import { ReviewHeader, ReviewRow } from '@/features/sheetImport/ReviewStep';
import { spacing } from '@/theme/tokens';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockPick = jest.fn();
jest.mock('expo-file-system', () => ({ File: { pickFileAsync: () => mockPick() } }));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;
const t = i18n.getFixedT('ar', 'settings');
const label = (key: string) => String(t(`sheetImport.${key}`));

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
const texts = () =>
  tree!.root.findAllByType(Text).map((n) =>
    [n.props.children]
      .flat(9)
      .filter((c) => typeof c === 'string')
      .join(''),
  );
const button = (name: string) =>
  tree!.root.findAllByType(Button).find((b) => b.props.label.startsWith(name))!;
const press = async (name: string, times = 1) => {
  const { onPress } = button(name).props;
  await act(async () => {
    for (let i = 0; i < times; i++) onPress();
  });
  await settle();
};

async function choose(text: string, size = text.length) {
  mockPick.mockResolvedValueOnce({
    canceled: false,
    result: { name: 'sheet.csv', size, text: async () => text },
  });
  const qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <SheetImportScreen />
      </QueryClientProvider>,
    );
  });
  await settle();
  await press(label('pick.button'));
}

test('a sheet with a title line: pick, columns, review, and one import on a double tap', async () => {
  await choose(
    'نقطة الفرح,,,\nالاسم,دفعت,استلمت,التاريخ\nسامي,100,,05/06/2024\nمنى,,250.50,2024-06-07\nهدى,$20,,',
  );
  expect(texts()).toContain('3 صفوف');
  await press(label('pick.next'));
  await press(label('columns.next'));
  // The date shows with the month's name; the row in dollars waits for an edit.
  expect(texts().some((s) => s.includes('يونيو'))).toBe(true);
  expect(texts()).toContain(label('issues.badAmount'));

  await press(label('review.add'), 2);
  const people = (await local.store.list('person')).map((p) => p.name).sort();
  expect(people).toEqual(['سامي', 'منى']);
  const rows = await local.store.list('transaction');
  expect(rows.map((r) => [r.direction, r.amount_minor, r.transaction_date]).sort()).toEqual([
    ['PAID', 10000, '2024-06-05'],
    ['RECEIVED', 25050, '2024-06-07'],
  ]);
  expect(texts()).toContain(label('done.title'));
});

// Zaki's screenshot, Dec 24: the names card ran to both screen edges. A `GroupedRow` pulls its cell
// out by the list's side padding, so the list has to have that padding.
test('review: the names card has the same side margin as the cards above it', async () => {
  await choose('الاسم,دفعت\nسامي,100\nمنى,50');
  await press(label('pick.next'));
  await press(label('columns.next'));
  const list = tree!.root.findByType(FlatList);
  expect(list.findAllByType(GroupedRow)).toHaveLength(2);
  const content = StyleSheet.flatten(list.props.contentContainerStyle);
  expect(content.paddingHorizontal).toBe(spacing.space4);
  // The top of the list takes its margin from the list too, never twice.
  const header = list.findByType(ReviewHeader).children[0] as { props: { style: unknown } };
  const top = StyleSheet.flatten(header.props.style as object) as Record<string, unknown>;
  expect(top.padding ?? top.paddingHorizontal).toBeUndefined();
});

// Zaki, Dec 24: "هدى" said "هيتخطى" and still had its tick, as if it would be added.
test('review: a tick means the row will be added, in every choice for existing names', async () => {
  const person = (name: string) => local.seedPerson({ name });
  await person('سامي');
  await person('هدى');
  await person('هدى');
  await choose('الاسم,دفعت\nسامي,40\nهدى,60\nشيماء,25\nمنى,10\nكريم,abc');
  await press(label('pick.next'));
  await press(label('columns.next'));

  const box = (name: string) =>
    tree!.root.find(
      (n) =>
        typeof n.type === 'string' &&
        n.props.accessibilityRole === 'checkbox' &&
        n.props.accessibilityLabel.endsWith(`, ${name}`),
    );
  const ticks = () =>
    ['سامي', 'هدى', 'شيماء', 'منى', 'كريم'].filter(
      (name) => box(name).props.accessibilityState.checked,
    );
  const mode = async (key: string) => {
    const segment = tree!.root.findByType(SegmentedControl);
    await act(async () => segment.props.onSelect(key));
  };
  const toAdd = () => tree!.root.findByType(ReviewHeader).props.summary.toAdd;
  const agree = () => expect(toAdd().map((i: { name: string }) => i.name)).toEqual(ticks());

  // Skip the existing names (the default): both stay out, and can't be ticked.
  expect(ticks()).toEqual(['شيماء', 'منى']);
  expect(box('سامي').props.accessibilityState.disabled).toBe(true);
  agree();

  // The user takes one out by hand; it stays out through every choice.
  const row = tree!.root.findAllByType(ReviewRow).find((r) => r.props.item.name === 'منى')!;
  await act(async () => row.props.onToggle());
  expect(ticks()).toEqual(['شيماء']);

  await mode('add'); // two people are called هدى: nobody can tell whose it is
  expect(ticks()).toEqual(['سامي', 'شيماء']);
  agree();
  await mode('create');
  expect(ticks()).toEqual(['سامي', 'هدى', 'شيماء']);
  agree();
  await mode('add');
  expect(ticks()).toEqual(['سامي', 'شيماء']);

  await press(label('review.add'));
  const rows = await local.store.list('transaction');
  expect(rows.map((r) => r.amount_minor).sort()).toEqual([2500, 4000]);
});

test.each([
  ['too big', 'الاسم,دفعت\nسامي,1', 6 * 1024 * 1024, 'tooBig'],
  ['not UTF-8', '\uFFFD\uFFFD\uFFFD,\uFFFD\uFFFD\n\uFFFD,1', undefined, 'badLetters'],
  ['empty', '', undefined, 'empty'],
])('a file that is %s says so and goes no further', async (_name, text, size, key) => {
  await choose(text, size);
  expect(texts()).toContain(label(key));
  expect(button(label('pick.next'))).toBeUndefined();
});
