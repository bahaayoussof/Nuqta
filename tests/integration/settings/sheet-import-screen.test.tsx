// The sheet import screen end to end over a real local store (audit Dec 24, #18), with the file
// checks and the date in each row (#31) and one import per double tap (#6).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { FlatList, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import SheetImportScreen from '@/app/(app)/sheet-import';
import { AppHeader } from '@/components/AppHeader';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { DiscardSheet } from '@/components/DiscardSheet';
import { FilterSheet } from '@/components/FilterSheet';
import { GroupedRow } from '@/components/GroupedRow';
import { Icon } from '@/components/Icon';
import { OptionList } from '@/components/OptionList';
import { TextInput } from '@/components/TextInput';
import i18n from '@/i18n';
import { ChooseTabsSheet } from '@/features/sheetImport/ChooseTabsSheet';
import { ChooseOccasionsSheet } from '@/features/sheetImport/ChooseOccasionsSheet';
import { OccasionChoiceSheet } from '@/features/sheetImport/OccasionChoiceSheet';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import { GroupHeading, ReviewFooter, ReviewRow } from '@/features/sheetImport/ReviewStep';
import { buildNotebook, type ExportPerson } from '@/features/sheetExport/notebookExport';
import { buildWorkbook, excelSerial } from '@/features/sheetExport/xlsxWriter';
import { readXlsx } from '@/features/sheetImport/xlsxReader';
import { exportNotebook } from '@/services/sheetExport/sheetExportService';
import { stripBidi } from '@/lib/bidi';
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
jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: () => mockPick() },
  // A folder for the real export to save into; the tests take the file's bytes from its result.
  Directory: class {
    static pickDirectoryAsync = async () => ({ uri: 'content://test/tree/Documents' });
    createFile = () => ({ uri: 'content://test/saved.xlsx', write: async () => undefined });
  },
}));

/** What the test renderer knows a memoized row by. */
const Row = (ReviewRow as unknown as { type: React.ComponentType<Record<string, never>> }).type;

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
/** The summary's three cards: added, skipped and failed. */
const cards = () =>
  tree!.root
    .findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button')
    .map((n) => n.props)
    .filter((p) =>
      /^\d+ (اتضافوا|اتضاف|متخطي|محتاجين تعديل|added|skipped|need fixing)$/.test(
        p.accessibilityLabel,
      ),
    );
const counts = () => cards().map((c) => c.accessibilityLabel);
const button = (name: string) =>
  tree!.root.findAllByType(Button).find((b) => b.props.label.startsWith(name))!;
const press = async (name: string, times = 1) => {
  const { onPress } = button(name).props;
  await act(async () => {
    for (let i = 0; i < times; i++) onPress();
  });
  await settle();
};

async function choose(
  text: string | Uint8Array,
  size = text.length,
  where: { name: string; uri?: string } = { name: 'sheet.csv' },
) {
  const bytes = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  mockPick.mockResolvedValueOnce({
    canceled: false,
    result: {
      ...where,
      size,
      text: async () => (typeof text === 'string' ? text : ''),
      bytes: async () => bytes,
    },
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

// Phone test on edb2931 (Dec 25): a file from the Downloads app showed as "document:2247".
test('the picked file shows by its name, or as "the file you picked" when the phone only numbers it', async () => {
  const csv = 'الاسم,دفعت\nسامي,100';
  await choose(csv, csv.length, {
    name: 'document:2247',
    uri: 'content://com.android.providers.downloads.documents/document/msf%3A2247',
  });
  expect(texts()).toContain(label('pick.pickedFile'));
  expect(texts().some((s) => s.includes('2247'))).toBe(false);
  await act(async () => tree.unmount());
  const name = 'دفتر النقطة 2026-12-25.xlsx';
  await choose(csv, csv.length, {
    name: 'x',
    uri: `content://com.android.externalstorage.documents/document/primary%3ADocuments%2F${encodeURIComponent(name.replace('.xlsx', '.csv'))}`,
  });
  expect(texts()).toContain('دفتر النقطة \u20662026-12-25.csv\u2069');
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

// Zaki, Dec 28: a filter with nothing in it is faded and can't be pressed.
test('review: the filter with no rows cannot be pressed', async () => {
  await choose('الاسم,استلمت\nسامي,100\nمنى,50');
  await press(label('pick.next'));
  await press(label('columns.next'));
  const { options } = tree!.root.findByType(FilterSheet).props;
  expect(options.map((o: { disabled?: boolean }) => Boolean(o.disabled))).toEqual([
    false,
    true,
    false,
  ]);
});

// Zaki's design, Dec 24: the result is a table, one row per item, and the counts are its rows.
describe('the import summary', () => {
  const MONEY = 'ج.م';
  const summaryRows = () =>
    tree!.root
      .findAll((n) => typeof n.type === 'string' && n.props.accessible === true)
      .map((n) => String(n.props.accessibilityLabel))
      .filter((s) => /, (اتضاف|متخطي|محتاج تعديل|Added|Skipped|Needs fixing)$/.test(s));
  const styleOf = (value: string) =>
    StyleSheet.flatten(
      tree!.root.findAllByType(Text).find((n) => [n.props.children].flat().includes(value))!.props
        .style,
    );
  const run = async () => {
    // Two of them, so nobody can tell whose the row is: it stays out.
    await local.seedPerson({ name: 'هدى' });
    await local.seedPerson({ name: 'هدى' });
    await choose('الاسم,دفعت\nسامي,40\nشيماء,25\nهدى,60\nمنى,10\nأحمد,$30');
    await press(label('pick.next'));
    await press(label('columns.next'));
    const mona = tree!.root.findAllByType(Row).find((r) => r.props.item.name === 'منى')!;
    await act(async () => mona.props.onTick(mona.props.item.id, false)); // the user takes her out by hand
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
      'أحمد, $30, محتاج تعديل',
    ]);
    expect(counts()).toEqual(['2 اتضافوا', '2 متخطي', '1 محتاجين تعديل']);
    expect(await local.store.list('transaction')).toHaveLength(2);
  });

  test('a skipped row is greyed, name and amount, with no line through it', async () => {
    await run();
    for (const [skipped, added] of [
      ['هدى', 'سامي'],
      ['\u206660\u2069', '\u206640\u2069'],
    ]) {
      expect(styleOf(skipped).textDecorationLine).toBeUndefined();
      expect(styleOf(skipped).color).not.toBe(styleOf(added).color);
    }
  });

  // Zaki's drawing, Dec 25: a card for each count above the table; the header has the title only.
  test('the counts are cards above the table, and each one filters it', async () => {
    await run();
    expect(tree!.root.findByType(AppHeader).findAllByType(Text)).toHaveLength(1);
    const all = texts();
    const at = all.indexOf('اتضاف');
    expect(all.slice(at, at + 7)).toEqual([
      ...['اتضاف', '2', 'متخطي', '2', 'محتاج تعديل', '1'],
      label('done.column.name'),
    ]);
    const names = () => summaryRows().map((s) => s.split(',')[0]);
    const every = names();
    await act(async () => cards()[1].onClick());
    expect(names()).toEqual(['هدى', 'منى']);
    expect(cards().map((c) => c.accessibilityState.selected)).toEqual([false, true, false]);
    await act(async () => cards()[2].onClick());
    expect(names()).toEqual(['أحمد']);
    await act(async () => cards()[2].onClick());
    expect(names()).toEqual(every);
  });

  test('a count of none can’t be pressed', async () => {
    await choose('الاسم,دفعت\nسامي,40');
    await press(label('pick.next'));
    await press(label('columns.next'));
    await press(label('review.add'));
    expect(cards().map((c) => c.accessibilityState.disabled)).toEqual([false, true, true]);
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
    expect(counts()[0]).toBe('400 اتضافوا');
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
        expect.arrayContaining(['Import summary', 'Added', 'Skipped', 'Needs fixing', 'Status']),
      );
      expect(counts()).toEqual(['1 added', '0 skipped', '1 need fixing']);
      expect(summaryRows()).toEqual(['Sami, 40 EGP, Added', 'Ahmed, $30, Needs fixing']);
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
  const heading = list.findByType(GroupHeading).children[0] as { props: { style: unknown } };
  const top = StyleSheet.flatten(heading.props.style as object) as Record<string, unknown>;
  expect(top.padding ?? top.paddingHorizontal).toBeUndefined();
});

// Zaki, Dec 25: the review in two groups, existing names added to by default, and a tick that means
// the row will be added (Dec 24).
describe('the review in groups', () => {
  const review = async (text: string) => {
    await choose(text);
    await press(label('pick.next'));
    await press(label('columns.next'));
  };
  const box = (name: string) =>
    tree!.root.find(
      (n) =>
        typeof n.type === 'string' &&
        n.props.accessibilityRole === 'checkbox' &&
        n.props.accessibilityLabel.split(', ')[1] === name,
    ).props;
  /** Every heading, and every name under it with its tick. */
  const shown = () =>
    tree!.root
      .findAll((n) => n.type === GroupHeading || n.type === Row)
      .map((n) =>
        n.type === GroupHeading
          ? `${n.props.group} ${n.props.count}`
          : `${n.props.item.name} ${n.props.ticked ? '✓' : '-'}`,
      );
  const toAdd = () => {
    const { summary } = tree!.root.findByType(ReviewFooter).props;
    return summary.toAdd.map((i: { name: string }) => i.name);
  };
  const pickMode = async (mode: 'add' | 'create') => {
    const heading = tree!.root
      .findAllByType(GroupHeading)
      .find((g) => g.props.group === 'existing')!;
    await act(async () =>
      heading.findAll((n) => n.props.accessibilityRole === 'button')[0].props.onPress(),
    );
    await act(async () => tree!.root.findByType(OptionList).props.onSelect(mode));
    await settle();
  };

  test('existing names are added to; one choice makes all of them new people', async () => {
    await local.seedPerson({ name: 'سامي' });
    await local.seedPerson({ name: 'هدى' });
    await local.seedPerson({ name: 'هدى' });
    await review('الاسم,دفعت,استلمت\nسامي,40,\nهدى,60,\nشيماء,,25\nمنى,10,\nكريم,abc,');
    // Two people are called هدى: nobody can tell whose it is.
    expect(shown()).toEqual([
      ...['fix 1', 'كريم -'],
      ...['existing 2', 'سامي ✓', 'هدى -'],
      ...['new 2', 'شيماء ✓', 'منى ✓'],
    ]);
    expect(box('هدى').accessibilityState.disabled).toBe(true);
    expect(texts()).toContain(label('review.sharedName'));
    expect(toAdd()).toEqual(['سامي', 'شيماء', 'منى']);
    expect(button(label('review.add')).props.label).toBe(label('review.add'));

    // One taken out by hand stays out through every choice.
    await act(async () => box('منى').onClick());
    expect(button(label('review.add')).props.label).toBe(label('review.add'));
    await pickMode('create');
    expect(toAdd()).toEqual(['سامي', 'هدى', 'شيماء']);
    expect(texts()).not.toContain(label('review.sharedName'));
    await pickMode('add');
    expect(toAdd()).toEqual(['سامي', 'شيماء']);

    await press(label('review.add'));
    expect(counts()).toEqual(['2 اتضافوا', '2 متخطي', '1 محتاجين تعديل']);
    const rows = await local.store.list('transaction');
    expect(rows.map((r) => r.amount_minor).sort()).toEqual([2500, 4000]);
    expect(await local.store.list('person')).toHaveLength(4);
  });

  test('the same file twice: nothing is added again unless ticked', async () => {
    const file = 'الاسم,دفعت,التاريخ\nسامي,40,2026-01-05\nسامي,40,2026-01-05\nمنى,10,2026-01-06';
    await review(file);
    // Two equal rows in the sheet are not repeats of anything in the app.
    expect(shown()).toEqual(['new 2', 'سامي ✓', 'سامي ✓', 'منى ✓']);
    await press(label('review.add'));
    await press(label('done.again'));
    mockPick.mockResolvedValueOnce({
      canceled: false,
      result: {
        name: 'sheet.csv',
        size: 9,
        text: async () => file,
        bytes: async () => new TextEncoder().encode(file),
      },
    });
    await press(label('pick.button'));
    await press(label('pick.next'));
    await press(label('columns.next'));
    expect(shown()).toEqual(['existing 2', 'سامي -', 'سامي -', 'منى -']);
    expect(texts().filter((s) => s === label('review.recorded'))).toHaveLength(3);
    expect(button(label('review.add')).props.disabled).toBe(true);

    await act(async () => box('منى').onClick());
    expect(toAdd()).toEqual(['منى']);
    await act(async () => box('منى').onClick());
    // As new people they are not repeats.
    await pickMode('create');
    expect(toAdd()).toEqual(['سامي', 'سامي']);
  });

  test('no date in the file: an older transaction with the same amount leaves the row unticked', async () => {
    const sami = await local.seedPerson({ name: 'سامي' });
    await local.store.writeChange('transaction', 'create', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', {
      person_id: sami.id,
      occasion_id: null,
      direction: 'PAID',
      amount_minor: 4000,
      transaction_date: '2020-01-05',
      note: null,
    });
    await review('الاسم,دفعت,استلمت\nسامي,40,40');
    expect(shown()).toEqual(['existing 1', 'سامي -', 'سامي ✓']);
    expect(texts()).toContain(label('review.recordedAmount'));
    expect(texts()).not.toContain(label('review.recorded'));
  });

  test('a filter works across the groups, and an edited name moves its row', async () => {
    await local.seedPerson({ name: 'سامي' });
    await review('الاسم,دفعت,استلمت\nسامي,40,5\nمنى,,10');
    const pick = (value: 'all' | 'PAID') =>
      tree!.root.findByType(FilterSheet).props.onSelect(value);
    await act(async () => pick('PAID'));
    expect(shown()).toEqual(['existing 1', 'سامي ✓']);
    expect(button(label('review.add')).props.label).toBe(label('review.add'));
    await act(async () => pick('all'));

    const mona = tree!.root.findAllByType(Row).find((r) => r.props.item.name === 'منى')!;
    await act(async () => mona.props.onEdit(mona.props.item.id));
    const sheet = tree!.root.findByType(EditItemSheet);
    await act(async () => sheet.props.onSave({ ...sheet.props.item, name: 'سامى' }));
    expect(shown()).toEqual(['existing 1', 'سامي ✓', 'سامي ✓', 'سامى ✓']);
  });

  test('the header opens the columns, and only a total that differs is said above the button', async () => {
    const said = () =>
      tree!.root
        .findByType(ReviewFooter)
        .findAllByType(Text)
        .map((n) => [n.props.children].flat(9).join(''));
    await review('الاسم,دفعت,استلمت\nسامي,40,\nمنى,,5.25\nالاجمالي,40,5.25');
    expect(said()).toEqual([label('review.add')]);
    await act(async () => box('سامي').onClick());
    expect(said()).toEqual([label('review.totalsMismatch'), label('review.add')]);
    const columns = tree!.root.findAll(
      (n) => n.props.accessibilityLabel === label('review.columns') && n.props.onPress,
    )[0];
    await act(async () => columns.props.onPress());
    expect(texts()).toContain(label('columns.title'));
  });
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

// Zaki, Dec 25: Nuqta's own file brings back its people with no transactions too.
describe("Nuqta's own file", () => {
  const person = (id: string, name: string, phone: string | null = null): ExportPerson => ({
    id,
    name,
    phone,
    relationship: null,
    notes: null,
  });
  const file = (persons: ExportPerson[], withTransaction: boolean) => {
    const notebook = buildNotebook(
      persons,
      withTransaction
        ? [
            {
              id: 't1',
              person_id: persons[0].id,
              person_name: persons[0].name,
              occasion_id: null,
              occasion_title: null,
              direction: 'RECEIVED',
              amount_minor: 50000,
              transaction_date: '2026-06-01',
              note: null,
              created_at: '2026-06-01T10:00:00Z',
            },
          ]
        : [],
      'ar',
    );
    return buildWorkbook(notebook.sheets, notebook.options);
  };

  test('says before saving that the people with no transactions come too, and lists them after', async () => {
    const bytes = file(
      [person('p1', 'هدى'), person('p2', 'سامي', '+201012345678'), person('p3', 'منى')],
      true,
    );
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
    expect(texts()).toContain(t('sheetImport.review.group.noAmount', { n: 2 }));
    expect(texts().filter((s) => s === label('review.newSettled'))).toHaveLength(2);
    await press(label('review.add'));
    const people = await local.store.list('person');
    expect(people.map((p) => p.name).sort()).toEqual(['سامي', 'منى', 'هدى']);
    expect(people.find((p) => p.name === 'سامي')!.phone).toBe('+201012345678');
    expect(await local.store.list('transaction')).toHaveLength(1);
    // The summary counts them with the row: three added.
    expect(counts()).toContain('3 اتضافوا');
  });

  test('a file of only people goes through and adds them', async () => {
    const bytes = file([person('p1', 'هدى'), person('p2', 'سامي')], false);
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    expect(texts()).not.toContain(label('noRows'));
    await press(label('pick.next'));
    await press(label('columns.next'));
    expect(texts()).toContain(t('sheetImport.review.group.noAmount', { n: 2 }));
    await press(label('review.add'));
    expect((await local.store.list('person')).map((p) => p.name).sort()).toEqual(['سامي', 'هدى']);
  });

  test('someone already here is not added again', async () => {
    await local.store.writeChange('person', 'create', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000009', {
      name: 'سامي',
      phone: null,
      relationship: 'زميلي',
      notes: null,
    });
    const bytes = file([person('p1', 'هدى'), person('p2', 'سامي', '+201012345678')], true);
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
    expect(texts()).toContain(label('review.known'));
    expect(texts()).not.toContain(label('review.newSettled'));
    await press(label('review.add'));
    const people = await local.store.list('person');
    expect(people.map((p) => p.name).sort()).toEqual(['سامي', 'هدى']);
    expect(people.find((p) => p.name === 'سامي')!.phone).toBeNull();
  });
});

// Zaki, Dec 27: the occasions of Nuqta's own file are picked on a sheet after the columns.
describe('a file with occasions', () => {
  const bytes = () => {
    const tx = (id: string, person: string, occasion: string | null, minor: number) => ({
      id,
      person_id: person,
      person_name: person,
      occasion_id: occasion,
      occasion_title: occasion === 'o1' ? 'فرح أحمد' : occasion === 'o2' ? 'سبوع' : null,
      direction: 'RECEIVED' as const,
      amount_minor: minor,
      transaction_date: '2026-05-02',
      note: null,
      created_at: '2026-05-02T10:00:00Z',
    });
    const occasion = (id: string, title: string, date: string) => ({
      id,
      title,
      date,
      notes: null,
      created_at: '2026-01-01T00:00:00Z',
    });
    const notebook = buildNotebook(
      [
        { id: 'منى', name: 'منى', phone: null, relationship: null, notes: null },
        { id: 'هدى', name: 'هدى', phone: null, relationship: null, notes: null },
      ],
      [tx('t1', 'منى', 'o1', 200000), tx('t2', 'هدى', 'o2', 100000), tx('t3', 'هدى', null, 500)],
      'ar',
      [occasion('o1', 'فرح أحمد', '2026-05-02'), occasion('o2', 'سبوع', '2026-01-10')],
    );
    return buildWorkbook(notebook.sheets, notebook.options);
  };
  const chooser = () => tree!.root.findByType(ChooseOccasionsSheet);
  const sheet = () => chooser().findAllByType(BottomSheet)[0];
  const pressable = (name: string) =>
    tree!.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith(name),
    )[0];
  const tap = async (name: string) => {
    await act(async () => pressable(name).props.onPress());
    await settle();
  };
  const open = async () => {
    const file = bytes();
    await choose(file, file.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
  };
  const continueToReview = async () => {
    await act(async () => sheet().props.primaryAction.onPress());
    await settle();
  };
  const linked = async () => {
    const store = local.store;
    const occasions = await store.list('occasion');
    const title = new Map(occasions.map((o) => [o.id, o.title]));
    const rows = await store.listTransactionsWithNames();
    return {
      occasions: occasions.map((o) => o.title).sort(),
      rows: rows.map((r) => `${r.person_name}:${title.get(r.occasion_id as string) ?? '-'}`).sort(),
    };
  };

  test('asks which to bring, then saves them with their transactions linked', async () => {
    await open();
    expect(sheet().props.visible).toBe(true);
    expect(texts()).toEqual(expect.arrayContaining(['فرح أحمد', 'سبوع', 'من غير مناسبة']));
    await continueToReview();
    await press(label('review.add'));
    expect(await linked()).toEqual({
      occasions: ['سبوع', 'فرح أحمد'],
      rows: ['منى:فرح أحمد', 'هدى:-', 'هدى:سبوع'],
    });
    expect(texts()).toContain('اتعملت مناسبتين.');
  });

  test('an open occasion is one card, with the gap after its last row', async () => {
    await open();
    await tap(`${label('occasions.showRows')}, فرح أحمد`);
    const cells = chooser()
      .findAllByType(GroupedRow)
      .map((row) => ({
        last: row.props.last as boolean,
        gap: StyleSheet.flatten(row.parent!.props.style as object)?.paddingBottom,
      }));
    expect(cells.slice(0, 3)).toEqual([
      { last: false, gap: undefined },
      { last: true, gap: spacing.space3 },
      { last: true, gap: spacing.space3 },
    ]);
  });

  test('brings only the ticked one', async () => {
    await open();
    await tap(`${label('occasions.include')}, سبوع`);
    await tap(`${label('occasions.include')}, ${label('occasions.none')}`);
    await continueToReview();
    await press(label('review.add'));
    expect(await linked()).toEqual({ occasions: ['فرح أحمد'], rows: ['منى:فرح أحمد'] });
  });

  test('adds into the occasion that is there, or makes another when asked', async () => {
    const existing = {
      title: 'فرح أحمد',
      occasion_date: '2026-05-02',
      notes: null,
    };
    await local.store.writeChange('occasion', 'create', 'o-existing', existing);
    await open();
    expect(texts()).toContain(label('occasions.existing'));
    await tap(`فرح أحمد, ${label('occasions.addInto')}`);
    const choice = () => chooser().findByType(OccasionChoiceSheet).findByType(BottomSheet);
    await act(async () =>
      choice()
        .findAll((n) => n.props.accessibilityRole === 'radio' && n.props.onPress)[1]
        .props.onPress(),
    );
    await act(async () => choice().findByType(TextInput).props.onChangeText('فرح أحمد ٢'));
    await act(async () => choice().props.primaryAction.onPress());
    await continueToReview();
    await press(label('review.add'));
    expect(await linked()).toEqual({
      occasions: ['سبوع', 'فرح أحمد', 'فرح أحمد ٢'],
      rows: ['منى:فرح أحمد ٢', 'هدى:-', 'هدى:سبوع'],
    });
  });

  test('two there with the same name and date: asks which, and adds into that one', async () => {
    const same = { title: 'فرح أحمد', occasion_date: '2026-05-02', notes: null };
    await local.store.writeChange('occasion', 'create', 'o-first', same);
    await local.store.writeChange('occasion', 'create', 'o-second', same);
    await local.db.runAsync('UPDATE occasions SET created_at = ? WHERE id = ?', [
      '2020-01-01T00:00:00.000Z',
      'o-first',
    ]);
    await open();
    await tap(`فرح أحمد, ${label('occasions.addInto')}`);
    const choice = () => chooser().findByType(OccasionChoiceSheet).findByType(BottomSheet);
    expect(choice().props.title).toBe(label('occasions.severalTitle'));
    const radios = () =>
      choice().findAll(
        (n) => n.props.accessibilityRole === 'radio' && !!n.props.onPress && !!n.type,
      );
    expect(radios().map((n) => n.props.accessibilityState.checked)).toEqual([true, false, false]);
    await act(async () => radios()[1].props.onPress());
    await act(async () => choice().props.primaryAction.onPress());
    await continueToReview();
    await press(label('review.add'));
    const rows = await local.db.getAllAsync<{ occasion_id: string }>(
      `SELECT t.occasion_id FROM transactions t JOIN persons p ON p.id = t.person_id
        WHERE p.name = 'منى'`,
    );
    expect(rows).toEqual([{ occasion_id: 'o-second' }]);
  });

  // The whole way round (Zaki, Dec 28): Nuqta's own export, a change, and the import of that file.
  const exported = async () => {
    const saved = await exportNotebook('ar', '2026-12-28');
    if (saved.status !== 'saved') throw new Error('not saved');
    return saved.bytes;
  };
  const record = (id: string, person: string, occasion: string, minor: number) =>
    local.store.writeChange('transaction', 'create', id, {
      person_id: person,
      occasion_id: occasion,
      direction: 'RECEIVED',
      amount_minor: minor,
      transaction_date: '2026-05-02',
      note: null,
    });
  const importBack = async (file: Uint8Array) => {
    await choose(file, file.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
  };
  const occasionsOf = async (minor: number) =>
    (await local.store.list('transaction'))
      .filter((row) => row.amount_minor === minor)
      .map((row) => row.occasion_id);
  /** Retypes number cells on the transactions tab, as changing them in Excel would. */
  const retype = (bytes: Uint8Array, cells: Record<string, number>) => {
    const sheet = 'xl/worksheets/sheet1.xml';
    const files = unzipSync(bytes);
    let xml = strFromU8(files[sheet]);
    for (const [ref, value] of Object.entries(cells)) {
      const cell = new RegExp(`(<c r="${ref}"[^>]*><v>)[^<]*(</v>)`);
      expect(xml).toMatch(cell);
      xml = xml.replace(cell, `$1${value}$2`);
    }
    return zipSync({ ...files, [sheet]: strToU8(xml) });
  };

  test('export, change a row’s occasion date and amount, import: warns it is unclear', async () => {
    const mona = await local.seedPerson({ name: 'منى' });
    const huda = await local.seedPerson({ name: 'هدى' });
    const older = await local.seedOccasion({ title: 'فرح', occasion_date: '2025-01-01' });
    const newer = await local.seedOccasion({ title: 'فرح', occasion_date: '2026-05-02' });
    await record('t1', mona.id, older.id, 10000);
    await record('t2', huda.id, newer.id, 20000);
    const file = await exported();
    const [rows] = readXlsx(file);
    expect([rows.rows[0][2], rows.rows[0][5], rows.rows[1][0]]).toEqual([
      'استلمت',
      'تاريخ المناسبة',
      'منى',
    ]);

    await importBack(retype(file, { C2: 150, F2: excelSerial('2024-03-03') }));
    await continueToReview();
    expect(texts()).toContain(String(t('sheetImport.occasions.unclear', { name: 'فرح' })));
    await press(label('review.add'));
    expect(await occasionsOf(15000)).toEqual([null]);
  });

  test('export, delete a twin’s transaction, import into the other twin', async () => {
    const mona = await local.seedPerson({ name: 'منى' });
    const huda = await local.seedPerson({ name: 'هدى' });
    const first = await local.seedOccasion({ title: 'فرح', occasion_date: '2026-05-02' });
    const second = await local.seedOccasion({ title: 'فرح', occasion_date: '2026-05-02' });
    await record('t1', mona.id, first.id, 10000);
    await record('t2', huda.id, second.id, 20000);
    const file = await exported();
    await local.store.remove('transaction', 't1');
    expect(await occasionsOf(10000)).toEqual([]);

    await importBack(file);
    // Both twins offer it; the newest is listed first, so the one for the first twin is the last.
    const into = chooser().findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityLabel === `فرح, ${label('occasions.addInto')}`,
    );
    await act(async () => into[into.length - 1].props.onPress());
    await settle();
    const choice = () => chooser().findByType(OccasionChoiceSheet).findByType(BottomSheet);
    const radios = () =>
      choice().findAll(
        (n) => n.props.accessibilityRole === 'radio' && !!n.props.onPress && !!n.type,
      );
    expect(radios().map((n) => n.props.accessibilityState.checked)).toEqual([true, false, false]);
    await act(async () => radios()[1].props.onPress());
    await act(async () => choice().props.primaryAction.onPress());
    await continueToReview();
    await press(label('review.add'));
    expect(await occasionsOf(10000)).toEqual([second.id]);
    expect(await occasionsOf(20000)).toEqual([second.id]);
    expect(await local.store.list('occasion')).toHaveLength(2);
  });

  test('says so when a row’s occasion can’t be told, before adding it without one', async () => {
    const tx = {
      id: 't1',
      person_id: 'منى',
      person_name: 'منى',
      occasion_id: null,
      occasion_title: 'فرح',
      direction: 'RECEIVED' as const,
      amount_minor: 100,
      transaction_date: '2026-05-02',
      note: null,
      created_at: '2026-05-02T10:00:00Z',
    };
    // Two of that name, and the row's date is neither: edited by hand in the sheet.
    const twins = ['2025-01-01', '2024-01-01'].map((date, i) => ({
      id: `o${i}`,
      title: 'فرح',
      date,
      notes: null,
      created_at: '2026-01-01T00:00:00Z',
    }));
    const notebook = buildNotebook(
      [{ id: 'منى', name: 'منى', phone: null, relationship: null, notes: null }],
      [tx],
      'ar',
      twins,
    );
    const file = buildWorkbook(notebook.sheets, notebook.options);
    await choose(file, file.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
    await continueToReview();
    expect(texts()).toContain(String(t('sheetImport.occasions.unclear', { name: 'فرح' })));
  });
});

// Spec 019 (Zaki, Jan 2): every tab can be brought, and people with no amount come in settled.
describe('a file with several tabs', () => {
  const file = (...tabs: [name: string, csv: string][]) =>
    buildWorkbook(
      tabs.map(([name, csv]) => {
        const [head, ...rows] = csv.split('\n').map((row) => row.split(','));
        return {
          name,
          columns: head.map((header) => ({ header, kind: 'text' as const })),
          rows: rows.map((row) => row.map((value) => ({ kind: 'text' as const, value }))),
        };
      }),
      { rtl: true, dateFormat: 'dd/mm/yyyy' },
    );
  const COVER: [string, string] = ['الغلاف', 'نقطة العيلة,\nسنة,كل سنة في تاب'];
  const Y2024: [string, string] = ['2024', 'الاسم,دفعت,استلمت\nسامي,500,\nمنى,,300\nسارة,,'];
  const Y2025: [string, string] = ['2025', 'الاسم,المدفوع,المستلم\nسامي,,750\nليلى,200,'];
  const SUMMARY: [string, string] = ['ملخص', 'الاسم,دفعت\nسامي,500\nليلى,200'];
  const open = async (...tabs: [string, string][]) => {
    const bytes = file(...tabs);
    await choose(bytes, bytes.length, { name: 'نقطة العيلة.xlsx' });
    await press(label('pick.next'));
  };
  const sheet = () => tree!.root.findByType(ChooseTabsSheet);
  const shown = () => sheet().findByType(BottomSheet).props.visible;
  const cards = () =>
    sheet()
      .findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'checkbox')
      .map((n) => n.props);
  const ticked = () => cards().map((c) => c.accessibilityState.checked);
  const all = () => {
    const words = [label('occasions.clearAll'), label('occasions.selectAll')];
    const at = (n: ReactTestInstance) =>
      n.props.onPress && n.findAllByType(Text).some((x) => words.includes(x.props.children));
    return act(async () => sheet().findAll(at).at(-1)!.props.onPress());
  };
  const go = async () => {
    await act(async () => sheet().findByType(BottomSheet).props.primaryAction.onPress());
    await settle();
  };

  test('asks which to bring: the years ticked, the summary not, the cover not there', async () => {
    await open(COVER, Y2024, Y2025, SUMMARY);
    expect(shown()).toBe(true);
    expect(cards().map((c) => c.accessibilityLabel)).toEqual([
      '2024, دفعت 500, استلمت 300, 3 صفوف',
      '2025, دفعت 200, استلمت 750, صفين',
      `ملخص, ${label('tabs.summary')}, صفين`,
    ]);
    expect(texts()).toContain(t('sheetImport.tabs.inFile.few', { n: 3 }));
    expect(ticked()).toEqual([true, true, false]);

    await all();
    expect(ticked()).toEqual([false, false, false]);
    expect(sheet().findByType(BottomSheet).props.primaryAction.disabled).toBe(true);
    // The summary's money is in the years already.
    await all();
    expect(ticked()).toEqual([true, true, false]);
    await act(async () => cards()[2].onClick());
    expect(ticked()).toEqual([true, true, true]);
  });

  test('each set of headers has its own columns; all the rows are added together', async () => {
    await open(COVER, Y2024, Y2025, SUMMARY);
    await go();
    expect(texts().map(stripBidi)).toEqual(expect.arrayContaining(['تاب 2024', 'تاب 2025']));
    expect(texts()).not.toContain(label('columns.needed'));
    await press(label('columns.next'));
    await press(label('review.add'));
    const people = await local.store.list('person');
    expect(people.map((p) => p.name).sort()).toEqual(['سارة', 'سامي', 'ليلى', 'منى']);
    const rows = await local.store.list('transaction');
    expect(rows.map((r) => [r.direction, r.amount_minor]).sort()).toEqual([
      ['PAID', 20000],
      ['PAID', 50000],
      ['RECEIVED', 30000],
      ['RECEIVED', 75000],
    ]);
    const sara = people.find((p) => p.name === 'سارة')!;
    expect(rows.some((r) => r.person_id === sara.id)).toBe(false);
    expect(counts()).toEqual(['5 اتضافوا', '0 متخطي', '0 محتاجين تعديل']);
  });

  test('the same headers: one list, with no tab’s name', async () => {
    await open(Y2024, ['2025', 'الاسم,دفعت,استلمت\nليلى,200,']);
    await go();
    expect(texts().some((s) => s.startsWith('تاب'))).toBe(false);
  });

  test('a tab whose headers aren’t known says so, and its columns are needed once ticked', async () => {
    await open(Y2024, ['قديم', 'المعزوم,القيمة\nهاني,70']);
    expect(ticked()).toEqual([true, false]);
    expect(texts()).toContain(label('tabs.unmatched'));
    await act(async () => cards()[1].onClick());
    await go();
    expect(button(label('columns.next')).props.disabled).toBe(true);
    expect(texts().map(stripBidi)).toContain(
      stripBidi(t('sheetImport.columns.neededIn', { tab: 'تاب قديم' })),
    );
  });

  test('one tab to read behind a cover: no question', async () => {
    await open(COVER, Y2024);
    expect(shown()).toBe(false);
    expect(texts()).toContain(label('columns.title'));
  });

  test('back and on again keeps the ticks and the edits; other ticks read the rows again', async () => {
    await open(Y2024, Y2025);
    await go();
    await press(label('columns.next'));
    const names = () => tree!.root.findAllByType(Row).map((r) => r.props.item.name);
    const row = tree!.root.findAllByType(Row)[0].props;
    await act(async () => row.onEdit(row.item.id));
    const edit = tree!.root.findByType(EditItemSheet);
    await act(async () => edit.props.onSave({ ...edit.props.item, name: 'سامي حسن' }));
    expect(names()).toContain('سامي حسن');

    const back = () => act(async () => tree!.root.findByType(AppHeader).props.onBack());
    await back();
    await back();
    await press(label('pick.next'));
    expect(ticked()).toEqual([true, true]);
    await go();
    await press(label('columns.next'));
    expect(names()).toContain('سامي حسن');

    await back();
    await back();
    await press(label('pick.next'));
    await act(async () => cards()[1].onClick());
    await go();
    await press(label('columns.next'));
    expect(names()).toEqual(['سامي', 'منى', 'سارة']);
  });
});

// Spec 015, the findings that need the screen.
describe('the findings of spec 015', () => {
  const toReview = async () => {
    await press(label('pick.next'));
    const tabs = tree!.root.findByType(ChooseTabsSheet).findByType(BottomSheet);
    if (tabs.props.visible) await act(async () => tabs.props.primaryAction.onPress());
    await settle();
    await press(label('columns.next'));
    const occasions = tree!.root.findByType(ChooseOccasionsSheet).findAllByType(BottomSheet)[0];
    if (occasions.props.visible) await act(async () => occasions.props.primaryAction.onPress());
    await settle();
  };
  const open = async (bytes: Uint8Array) => {
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    await toReview();
  };
  const rows = () => tree!.root.findAllByType(Row).map((r) => r.props.item);
  const edit = async (name: string, patch: object) => {
    const row = tree!.root.findAllByType(Row).find((r) => r.props.item.name === name)!;
    await act(async () => row.props.onEdit(row.props.item.id));
    const sheet = tree!.root.findByType(EditItemSheet);
    await act(async () => sheet.props.onSave({ ...sheet.props.item, ...patch }));
  };
  const person = (id: string, name: string, phone: string | null = null): ExportPerson => ({
    id,
    name,
    phone,
    relationship: null,
    notes: null,
  });
  const gift = (id: string, who: string, minor: number, occasion: string | null = null) => ({
    id,
    person_id: who,
    person_name: who,
    occasion_id: occasion,
    occasion_title: occasion,
    direction: 'RECEIVED' as const,
    amount_minor: minor,
    transaction_date: '2026-05-02',
    note: null,
    created_at: '2026-05-02T10:00:00Z',
  });
  const occasion = (title: string) => ({
    id: title,
    title,
    date: null,
    notes: null,
    created_at: '2026-01-01T00:00:00Z',
  });
  const MINE = {
    name: 'شيت بتاعي',
    columns: ['الاسم', 'دفعت'].map((header) => ({ header, kind: 'text' as const })),
    rows: [['كريم', '70'].map((value) => ({ kind: 'text' as const, value }))],
  };
  const notebook = (
    people: ExportPerson[],
    gifts: ReturnType<typeof gift>[],
    occasions: ReturnType<typeof occasion>[] = [],
    mine = false,
  ) => {
    const { sheets, options } = buildNotebook(people, gifts, 'ar', occasions);
    return buildWorkbook(mine ? [...sheets, MINE] : sheets, options);
  };
  const names = async (entity: 'person' | 'occasion') =>
    (await local.store.list(entity)).map((r) => (entity === 'person' ? r.name : r.title)).sort();

  // Finding 3 (Zaki, Jan 2).
  test('under a filter, "Add" only brings back the rows it hid; the next press adds', async () => {
    await choose('الاسم,دفعت,استلمت\nسامي,40,\nمنى,,10');
    await toReview();
    await act(async () => tree!.root.findByType(FilterSheet).props.onSelect('PAID'));
    expect(rows().map((i) => i.name)).toEqual(['سامي']);
    const tap = () => act(async () => button(label('review.add')).props.onPress());
    await tap();
    expect(rows().map((i) => i.name)).toEqual(['سامي', 'منى']);
    // The second half of a double tap, after the screen was drawn again, is not the next press.
    await tap();
    await act(async () => new Promise((r) => setTimeout(r, 600)));
    expect(await local.store.list('transaction')).toHaveLength(0);
    await press(label('review.add'));
    expect(await local.store.list('transaction')).toHaveLength(2);
  });

  // Finding 6.
  test('with Nuqta’s own transactions left out, its people and occasions stay out', async () => {
    const bytes = notebook(
      [person('منى', 'منى'), person('هدى', 'هدى')],
      [gift('t1', 'منى', 200000, 'فرح')],
      [occasion('فرح')],
      true,
    );
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    const tabs = tree!.root.findByType(ChooseTabsSheet);
    const [transactions] = tabs.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'checkbox',
    );
    await act(async () => transactions.props.onClick());
    await toReview();
    expect(rows().map((i) => i.name)).toEqual(['كريم']);
    await press(label('review.add'));
    expect(await names('person')).toEqual(['كريم']);
    expect(await names('occasion')).toEqual([]);
  });

  test('with them ticked, the people with no transactions still come', async () => {
    await open(
      notebook([person('منى', 'منى'), person('هدى', 'هدى')], [gift('t1', 'منى', 100)], [], true),
    );
    expect(rows().map((i) => i.name)).toEqual(['منى', 'كريم', 'هدى']);
  });

  // Finding 9.
  test('a name corrected in the review keeps the person’s details from the file', async () => {
    await open(
      notebook(
        [person('منى', 'منى', '+201012345678'), person('هدى', 'هدى', '+201112345678')],
        [gift('t1', 'منى', 100), gift('t2', 'هدى', 100), gift('t3', 'هدى', 200)],
      ),
    );
    await edit('منى', { name: 'منى خالد' });
    // Only one of هدى's two rows: that is somebody else, not هدى corrected.
    await edit('هدى', { name: 'ليلى' });
    await press(label('review.add'));
    const phones = (await local.store.list('person')).map((p) => [p.name, p.phone]);
    expect(new Map(phones as [string, string | null][])).toEqual(
      new Map([
        ['منى خالد', '+201012345678'],
        ['هدى', '+201112345678'],
        ['ليلى', null],
      ]),
    );
  });

  // Finding 10.
  test('an occasion whose transactions aren’t added isn’t made; an empty one of the file is', async () => {
    const mona = await local.seedPerson({ name: 'منى' });
    await local.store.writeChange('transaction', 'create', 't-old', {
      person_id: mona.id,
      occasion_id: null,
      direction: 'RECEIVED',
      amount_minor: 200000,
      transaction_date: '2026-05-02',
      note: null,
    });
    const people = [person('منى', 'منى')];
    const gifts = [gift('t1', 'منى', 200000, 'فرح')];
    await open(notebook(people, gifts, [occasion('فرح')]));
    expect(button(label('review.add')).props.disabled).toBe(true);
    await act(async () => tree!.unmount());

    await open(notebook(people, gifts, [occasion('فرح'), occasion('سبوع')]));
    await press(label('review.add'));
    expect(await names('occasion')).toEqual(['سبوع']);
    expect(await local.store.list('transaction')).toHaveLength(1);
  });

  // Finding 11.
  describe('leaving with edited rows', () => {
    const discard = () => tree!.root.findByType(DiscardSheet).props;
    const back = () => act(async () => tree!.root.findByType(AppHeader).props.onBack());
    const atFirstStep = async (edited: boolean) => {
      await choose('الاسم,دفعت\nسامي,40');
      await toReview();
      if (edited) await edit('سامي', { name: 'سامي حسن' });
      await back();
      await back();
      mockBack.mockClear();
      mockPick.mockClear();
    };

    test('asks before going back, and leaves only when told to', async () => {
      await atFirstStep(true);
      await back();
      expect(mockBack).not.toHaveBeenCalled();
      expect(discard().visible).toBe(true);
      await act(async () => discard().onStay());
      expect(discard().visible).toBe(false);
      await toReview();
      expect(rows().map((i) => i.name)).toEqual(['سامي حسن']);
      await back();
      await back();
      await back();
      await act(async () => discard().onDiscard());
      expect(mockBack).toHaveBeenCalledTimes(1);
    });

    test('asks before another file, and picks it after', async () => {
      await atFirstStep(true);
      await press(label('pick.another'));
      expect(mockPick).not.toHaveBeenCalled();
      mockPick.mockResolvedValueOnce({ canceled: true });
      await act(async () => discard().onDiscard());
      await settle();
      expect(mockPick).toHaveBeenCalledTimes(1);
      expect(mockBack).not.toHaveBeenCalled();
    });

    test('with nothing edited it leaves at once', async () => {
      await atFirstStep(false);
      await back();
      expect(mockBack).toHaveBeenCalledTimes(1);
    });
  });

  // Finding 17.
  test('the first step counts the rows as "Choose tabs" does, without the total', async () => {
    await choose('الاسم,دفعت\nسامي,40\nمنى,10\nالإجمالي,50');
    expect(texts()).toContain('صفين');
  });

  test('a column with no header is called by its number, also on its sheet', async () => {
    await choose('الاسم,دفعت,\nسامي,40,س');
    await press(label('pick.next'));
    const third = tree!.root.findAll(
      (n) => n.props.onPress && n.props.accessibilityLabel === `3, ${label('targets.ignore')}`,
    )[0];
    await act(async () => third.props.onPress());
    const titles = tree!.root
      .findAllByType(BottomSheet)
      .map((s) => s.props.visible && s.props.title);
    expect(titles).toContain('3');
  });
});

// Spec 015, findings 13, 14, 15 and 17: what the file has and the app can't keep is said (the
// owner's words, Jan 2).
describe('the sentences of spec 015', () => {
  const LONG = 'م'.repeat(501);
  const column = (header: string) => ({ header, kind: 'text' as const });
  const tab = (name: string, headers: string[], ...rows: string[][]) => ({
    name,
    columns: headers.map(column),
    rows: rows.map((row) => row.map((value) => ({ kind: 'text' as const, value }))),
  });
  const TRANSACTIONS = ['الاسم', 'التاريخ', 'استلمت', 'المناسبة', 'القرابة', 'الموبايل'];
  const PEOPLE = ['الاسم', 'القرابة', 'الموبايل', 'عدد المعاملات', 'إجمالي استلمت', 'إجمالي دفعت'];
  const OCCASIONS = ['المناسبة', 'التاريخ', 'عدد المعاملات', 'إجمالي استلمت', 'إجمالي دفعت'];
  const open = async (...tabs: ReturnType<typeof tab>[]) => {
    const bytes = buildWorkbook(tabs, { rtl: true, dateFormat: 'dd/mm/yyyy' });
    await choose(bytes, bytes.length, { name: 'دفتر النقطة.xlsx' });
    await press(label('pick.next'));
    await press(label('columns.next'));
  };
  const said = (words: string) => texts().filter((s) => s === words).length;

  test('an occasion added without its date or notes says so, and not one that is there', async () => {
    const DATE = 'التاريخ متقراش، هتتضاف من غير تاريخ';
    const NOTES = 'ملاحظات المناسبة أطول من 500 حرف، هتتضاف من غيرها';
    await local.seedOccasion({ title: 'خطوبة' });
    await open(
      tab('المعاملات', TRANSACTIONS, ['منى', '2026-05-02', '100', 'فرح', '', '']),
      tab(
        'المناسبات',
        [...OCCASIONS, 'ملاحظات عن المناسبة'],
        ['فرح', 'بعد العيد', '1', '100', '0', LONG],
        ['سبوع', '', '0', '0', '0', 'ملاحظة'],
        ['خطوبة', 'بعد العيد', '0', '0', '0', LONG],
      ),
    );
    expect([said(DATE), said(NOTES)]).toEqual([1, 1]);
    // Left unticked, it isn't added at all.
    const box = tree!.root.findAll(
      (n) => n.props.onPress && n.props.accessibilityLabel === `${label('occasions.include')}, فرح`,
    )[0];
    await act(async () => box.props.onPress());
    expect([said(DATE), said(NOTES)]).toEqual([0, 0]);
  });

  test('a new person added without a detail says so once, on their first ticked row', async () => {
    const PHONE = 'الموبايل مش رقم صحيح، هيتضاف من غيره';
    const RELATIONSHIP = 'القرابة أطول من 50 حرف، هيتضاف من غيرها';
    const NOTES = 'ملاحظات الشخص أطول من 500 حرف، هيتضاف من غيرها';
    await local.seedPerson({ name: 'هدى' });
    const long = 'ق'.repeat(51);
    await open(
      tab(
        'المعاملات',
        TRANSACTIONS,
        ['منى', '2026-05-02', '100', '', long, '12'],
        ['منى', '2026-05-03', '200', '', long, '12'],
        ['هدى', '2026-05-02', '100', '', long, '12'],
      ),
      tab(
        'الأشخاص',
        [...PEOPLE, 'ملاحظات عن الشخص'],
        ['منى', long, '12', '2', '300', '0', LONG],
        ['هدى', long, '12', '1', '100', '0', LONG],
        ['سامي', '', '12', '0', '0', '0', 'جارنا'],
        ['كريم', '', '01012345678', '0', '0', '0', ''],
      ),
    );
    const on = () =>
      tree!.root
        .findAllByType(Row)
        .filter((r) => r.props.dropped)
        .map((r) => [r.props.item.name, r.props.item.amountMinor, r.props.dropped]);
    expect(on()).toEqual([
      ['منى', 10000, ['phone', 'relationship', 'notes']],
      ['سامي', null, ['phone']],
    ]);
    expect([said(PHONE), said(RELATIONSHIP), said(NOTES)]).toEqual([2, 1, 1]);
    const first = tree!.root.findAllByType(Row).find((r) => r.props.dropped)!;
    await act(async () => first.props.onTick(first.props.item.id, false));
    expect(on()[0].slice(0, 2)).toEqual(['منى', 20000]);
    // A corrected name keeps its details, and so what is wrong with them.
    const sami = tree!.root.findAllByType(Row).find((r) => r.props.item.name === 'سامي')!;
    await act(async () => sami.props.onEdit(sami.props.item.id));
    const sheet = tree!.root.findByType(EditItemSheet);
    await act(async () => sheet.props.onSave({ ...sheet.props.item, name: 'سامي حسن' }));
    expect(on()[1]).toEqual(['سامي حسن', null, ['phone']]);

    await press(label('review.add'));
    const people = await local.store.list('person');
    expect(people.find((p) => p.name === 'منى')).toMatchObject({
      phone: null,
      relationship: null,
      notes: null,
    });
    expect(people.find((p) => p.name === 'سامي حسن')).toMatchObject({
      phone: null,
      notes: 'جارنا',
    });
  });

  test('when the occasions can’t be read, it doesn’t blame the people', async () => {
    const read = jest
      .spyOn(local.store, 'listOccasionsWithSums')
      .mockRejectedValue(new Error('unreadable'));
    try {
      await choose('الاسم,دفعت\nسامي,40');
      await press(label('pick.next'));
      await press(label('columns.next'));
      expect(texts()).toContain('مقدرناش نقرا اللي متسجل عندك، فمش هنقدر نضيف. جرّب تاني.');
      expect(button(label('review.add')).props.disabled).toBe(true);
    } finally {
      read.mockRestore();
    }
  });
});

describe('people with no amount', () => {
  const review = async (csv: string) => {
    await choose(csv);
    await press(label('pick.next'));
    await press(label('columns.next'));
  };
  const box = (name: string) =>
    tree!.root.findAll(
      (n) =>
        typeof n.type === 'string' &&
        n.props.accessibilityRole === 'checkbox' &&
        n.props.accessibilityLabel.split(', ')[1] === name,
    )[0].props;

  test('their own group, settled; an unticked one is skipped, and one in Nuqta can’t be ticked', async () => {
    await local.seedPerson({ name: 'نادية' });
    await review('الاسم,دفعت\nسامي,500\nسارة,\nمحمود,0\nنادية,');
    expect(texts()).toContain(t('sheetImport.review.group.noAmount', { n: 3 }));
    expect(texts().filter((s) => s === i18n.t('common:balance.row.settled'))).toHaveLength(2);
    expect(box('نادية').accessibilityState).toEqual({ checked: false, disabled: true });
    expect(box('نادية').accessibilityLabel).toContain(label('review.known'));

    await act(async () => box('محمود').onClick());
    await press(label('review.add'));
    expect((await local.store.list('person')).map((p) => p.name).sort()).toEqual([
      'سارة',
      'سامي',
      'نادية',
    ]);
    expect(await local.store.list('transaction')).toHaveLength(1);
    expect(counts()).toEqual(['2 اتضافوا', '2 متخطي', '0 محتاجين تعديل']);
  });

  test('a list of names alone can be added, and the button waits for a tick', async () => {
    await review('الاسم,دفعت\nسارة,');
    expect(button(label('review.add')).props.disabled).toBe(false);
    await act(async () => box('سارة').onClick());
    expect(button(label('review.add')).props.disabled).toBe(true);
  });

  test('a type filter leaves them out', async () => {
    await review('الاسم,دفعت\nسامي,500\nسارة,');
    await act(async () => tree!.root.findByType(FilterSheet).props.onSelect('PAID'));
    expect(tree!.root.findAllByType(Row).map((r) => r.props.item.name)).toEqual(['سامي']);
  });
});
