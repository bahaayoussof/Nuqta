// The sheet import screen end to end over a real local store (audit Dec 24, #18), with the file
// checks and the date in each row (#31) and one import per double tap (#6).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlatList, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import SheetImportScreen from '@/app/(app)/sheet-import';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/Button';
import { GroupedRow } from '@/components/GroupedRow';
import { Icon } from '@/components/Icon';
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
  await press(String(i18n.t('settings:sheetImport.pick.button')));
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

// Zaki's screenshot, Dec 24: in English the arrows on "Name" and "Paid" pointed back.
test.each([
  ['ar', 'chevronLeft'],
  ['en', 'chevronRight'],
])('%s: the arrow beside a column’s meaning is %s', async (language, name) => {
  await act(async () => void (await i18n.changeLanguage(language)));
  try {
    await choose('الاسم,دفعت\nسامي,100');
    await press(String(i18n.t('settings:sheetImport.pick.next')));
    const arrows = tree!.root
      .findAllByType(Icon)
      .map((n) => n.props.name as string)
      .filter((n) => n.startsWith('chevron'));
    expect(arrows).toEqual([name, name]);
  } finally {
    await act(async () => void (await i18n.changeLanguage('ar')));
  }
});

// Zaki's design, Dec 24: the result is a table, one row per item, and the counts are its rows.
describe('the import summary', () => {
  const MONEY = 'ج.م';
  const summaryRows = () =>
    tree!.root
      .findAll((n) => typeof n.type === 'string' && n.props.accessible === true)
      .map((n) => String(n.props.accessibilityLabel))
      .filter((s) => /, (اتضاف|متخطي|فشل|Added|Skipped|Failed)$/.test(s));
  const styleOf = (value: string) =>
    StyleSheet.flatten(
      tree!.root.findAllByType(Text).find((n) => [n.props.children].flat().includes(value))!.props
        .style,
    );
  const run = async () => {
    await local.seedPerson({ name: 'هدى' });
    await choose('الاسم,دفعت\nسامي,40\nشيماء,25\nهدى,60\nمنى,10\nأحمد,$30');
    await press(label('pick.next'));
    await press(label('columns.next'));
    const mona = tree!.root.findAllByType(ReviewRow).find((r) => r.props.item.name === 'منى')!;
    await act(async () => mona.props.onToggle()); // the user takes her out by hand
    await press(label('review.add'));
  };

  test('says what happened to each row, in the sheet’s order, and the counts agree', async () => {
    await run();
    expect(texts()).toContain('ملخص الاستيراد');
    // Still right after the save refreshed the people: سامي is not taken for someone already there.
    expect(summaryRows()).toEqual([
      `سامي, 40 ${MONEY}, اتضاف`,
      `شيماء, 25 ${MONEY}, اتضاف`,
      `هدى, 60 ${MONEY}, متخطي`,
      `منى, 10 ${MONEY}, متخطي`,
      'أحمد, $30, فشل',
    ]);
    expect(texts()).toEqual(expect.arrayContaining(['2 اتضافوا', '2 متخطي', '1 فشل']));
    expect(await local.store.list('transaction')).toHaveLength(2);
  });

  test('a skipped row is struck through, name and amount; the others are not', async () => {
    await run();
    expect(styleOf('هدى').textDecorationLine).toBe('line-through');
    expect(styleOf('\u206660\u2069').textDecorationLine).toBe('line-through');
    expect(styleOf('سامي').textDecorationLine).toBeUndefined();
    expect(styleOf('أحمد').textDecorationLine).toBeUndefined();
  });

  // Zaki, Dec 25: the counts are above the table, not in the header.
  test('the header has the title only, and the counts come right before the table', async () => {
    await run();
    const header = tree!.root.findByType(AppHeader);
    expect(header.findAllByType(Text)).toHaveLength(1);
    const all = texts();
    const at = all.indexOf('2 اتضافوا');
    expect(all.slice(at - 1, at + 4)).toEqual([
      label('done.title'),
      '2 اتضافوا',
      '2 متخطي',
      '1 فشل',
      label('done.column.name'),
    ]);
  });

  test('the two buttons are on one row, the same height, and work', async () => {
    await run();
    const buttons = tree!.root.findAllByType(Button);
    expect(buttons.map((b) => [b.props.label, b.props.variant, b.props.height])).toEqual([
      ['تم', undefined, 54],
      ['استيراد ملف تاني', 'outline', 54],
    ]);
    mockBack.mockClear();
    await press('تم');
    expect(mockBack).toHaveBeenCalledTimes(1);
    await press('استيراد ملف تاني');
    expect(button(label('pick.button'))).toBeDefined();
  });

  test('hundreds of rows: all of them counted, only the first ones drawn', async () => {
    const letters = 'ابتثجحخدذرزسشصضطظعغف';
    const lines = Array.from(
      { length: 400 },
      (_, i) => `شخص ${letters[i % 20]} ${letters[Math.floor(i / 20)]},${i + 1}`,
    );
    await choose(`الاسم,دفعت\n${lines.join('\n')}`);
    await press(label('pick.next'));
    await press(label('columns.next'));
    await press(label('review.add'));
    expect(texts()).toContain('400 اتضافوا');
    expect(tree!.root.findByType(FlatList).props.data).toHaveLength(400);
    expect(summaryRows().length).toBeGreaterThan(0);
    expect(summaryRows().length).toBeLessThan(60);
  });

  test('English', async () => {
    const en = (key: string) => String(i18n.t(`settings:sheetImport.${key}`, { lng: 'en' }));
    await act(async () => void (await i18n.changeLanguage('en')));
    try {
      await choose('Name,Paid\nSami,40\nAhmed,$30');
      await press(en('pick.next'));
      await press(en('columns.next'));
      await press(en('review.add'));
      expect(texts()).toEqual(
        expect.arrayContaining(['Import summary', '1 added', '0 skipped', '1 failed', 'Status']),
      );
      expect(summaryRows()).toEqual(['Sami, 40 EGP, Added', 'Ahmed, $30, Failed']);
    } finally {
      await act(async () => void (await i18n.changeLanguage('ar')));
    }
  });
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
