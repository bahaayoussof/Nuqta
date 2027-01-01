// The hero that shows an occasion as it is written (Zaki's drawing, Dec 25; DESIGN.md §34).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import EditOccasionScreen from '@/app/(app)/occasion/[id]/edit';
import NewOccasionScreen from '@/app/(app)/occasion/new';
import { AppHeader } from '@/components/AppHeader';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormHero } from '@/components/FormHero';
import { HeroNote } from '@/components/HeroNote';
import { Icon } from '@/components/Icon';
import { OccasionHeroCard } from '@/features/occasions/OccasionHeroCard';
import i18n from '@/i18n';
import { formatCalendarDate } from '@/lib/dates';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockWindow = { width: 400, height: 900, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

let local: LocalHarness;
let client: QueryClient;
let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
  mockWindow = { width: 400, height: 900, scale: 2, fontScale: 1 };
  local = await openLocalHarness();
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});
afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  await act(() => i18n.changeLanguage('ar'));
  client.clear();
  local.close();
});

async function show(screen: React.ReactElement) {
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{screen}</QueryClientProvider>);
  });
  for (let i = 0; i < 100 && tree!.root.findAllByType(FormHero).length === 0; i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
}

const hero = () => tree!.root.findByType(FormHero);
const words = () =>
  hero()
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .filter((w) => w !== '•');
const icon = () => hero().findByType(Icon).props.name;
/** The words drawn faded. */
const faded = () =>
  hero()
    .findAllByType(Text)
    .filter((n) => (StyleSheet.flatten(n.props.style).opacity ?? 1) < 1)
    .map((n) => n.props.children);
/** Whether a screen reader passes over it. */
const skipped = (node: ReactTestInstance | null): boolean =>
  node !== null &&
  (node.props.importantForAccessibility === 'no-hide-descendants' || skipped(node.parent));
const title = () => tree!.root.findAllByType(TextInput)[0];
const type = (text: string) => act(async () => title().props.onChangeText(text));
const date = () => tree!.root.findByType(DatePickerSheet).props;

test.each(['ar', 'en'] as const)('%s: it fills as the form does', async (language) => {
  await act(() => i18n.changeLanguage(language));
  const t = i18n.getFixedT(language, 'occasions');
  await show(<NewOccasionScreen />);
  const [name, caption] = [t('form.heroTitle'), t('form.heroCaption')];
  expect(words()).toEqual([name, caption]);
  expect(faded()).toEqual([name, caption]);
  expect(icon()).toBe('calendarMark');

  await type('ف');
  expect(words()).toEqual(['ف', caption]);
  expect(faded()).toEqual([caption]);
  await type('فرح أحمد');
  expect(words()).toEqual(['فرح أحمد', caption]);

  // The date under the name, and no type anywhere (Zaki, Jan 1).
  const day = formatCalendarDate('2027-01-20', language);
  await act(async () => date().onSelect('2027-01-20'));
  expect(words()).toEqual(['فرح أحمد', day]);
  expect(faded()).toEqual([]);
  expect(icon()).toBe('calendarMark');
  await act(async () => date().clear.onPress());
  expect(words()).toEqual(['فرح أحمد', caption]);

  // Emptied again: the stand-in is back, also for spaces alone.
  await type('  ');
  expect(words()[0]).toBe(name);
  expect(title().props.value).toBe('  ');
});

test('the add header says only what the screen is', async () => {
  await show(<NewOccasionScreen />);
  const header = tree!.root.findByType(AppHeader);
  expect(header.findAllByType(Text).map((n) => n.props.children)).toEqual(['إضافة مناسبة']);
});

test('the name has a tag, and the date row is drawn as the fields around it (Zaki, Jan 1)', async () => {
  await show(<NewOccasionScreen />);
  const rows = tree!.root
    .findAllByType(Icon)
    .filter((n) => ['tag', 'calendar', 'note'].includes(n.props.name));
  expect(rows.map((n) => [n.props.name, n.props.size])).toEqual([
    ['tag', 20],
    ['calendar', 20],
    ['note', 20],
  ]);
  expect(new Set(rows.map((n) => n.props.color)).size).toBe(1);
});

test('editing starts with the hero filled', async () => {
  const occasion = await local.seedOccasion({
    title: 'سبوع يوسف',
    type: 'newborn',
    occasion_date: '2026-12-20',
  });
  mockParams.id = occasion.id;
  await show(<EditOccasionScreen />);
  expect(words()).toEqual(['سبوع يوسف', '20 ديسمبر 2026']);
  expect(icon()).toBe('calendarMark');
  expect(tree!.root.findByType(AppHeader).props.title).toBe('تعديل المناسبة');
});

test('a screen reader passes over it, and a long name keeps to two lines at the same height', async () => {
  await show(<NewOccasionScreen />);
  expect(skipped(hero().findAllByType(Text)[0])).toBe(true);
  const height = () =>
    StyleSheet.flatten(
      hero().findAll((n) => typeof n.type === 'string' && n.props.onLayout)[0].props.style,
    ).minHeight;
  const before = height();
  // Two lines of the name, the caption and the padding fit in it.
  expect(before).toBeGreaterThanOrEqual(2 * 32 + 16 + 2 * 20);
  await type('فرح أحمد ومنى في القاعة الكبيرة على النيل '.repeat(2));
  expect(hero().findAllByType(Text)[0].props.numberOfLines).toBe(2);
  expect(height()).toBe(before);
});

test.each([
  ['stays over the fields', { height: 900, fontScale: 1 }, false],
  ['scrolls with them at font 1.3', { height: 900, fontScale: 1.3 }, true],
  ['scrolls with them on a short screen', { height: 640, fontScale: 1 }, true],
])('it %s', async (_name, size, scrolls) => {
  mockWindow = { ...mockWindow, ...size };
  await show(<NewOccasionScreen />);
  expect(tree!.root.findAllByType(FormHero)).toHaveLength(1);
  expect(tree!.root.findAllByType(ScrollView)[0].findAllByType(FormHero).length === 1).toBe(
    scrolls,
  );
});

describe('the note, last in the hero (Zaki, Dec 25)', () => {
  const field = () => tree!.root.findAllByType(TextInput)[1];
  const note = async (text: string, lines: number) => {
    await act(async () => field().props.onChangeText(text));
    const measure = hero()
      .findAllByType(Text)
      .filter((n) => n.props.testID === 'hero-note-measure');
    await act(async () =>
      measure[0]?.props.onTextLayout({ nativeEvent: { lines: Array(lines).fill({}) } }),
    );
  };
  const pressable = () =>
    hero().findAll((n) => typeof n.props.onPress === 'function' && n.type !== HeroNote)[0];
  const shown = () =>
    hero()
      .findAllByType(Text)
      .filter((n) => n.props.testID !== 'hero-note-measure');
  const inScroll = () =>
    tree!.root.findAllByType(ScrollView)[0].findAllByType(FormHero).length === 1;
  const LONG = 'قاعة النيل على الكورنيش، والعيلة كلها رايحة '.repeat(6).trim();

  test('nothing without one, nor for blank spaces; then as it is typed', async () => {
    await show(<NewOccasionScreen />);
    const before = words();
    await note('  \n ', 0);
    expect(words()).toEqual(before);
    await note('قاعة', 1);
    expect(shown().at(-1)!.props.children).toBe('قاعة');
    // It is in the field too: a screen reader reads it once.
    expect(skipped(pressable())).toBe(true);
    await note('', 0);
    expect(words()).toEqual(before);
  });

  test('a long one opens and closes, and the keyboard and it close each other', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    await show(<NewOccasionScreen />);
    await note(LONG, 5);
    const more = () => shown().at(-1)!.props.children;
    const lines = () => shown().at(-2)!.props.numberOfLines;
    expect([lines(), more()]).toEqual([2, 'المزيد']);
    expect(skipped(pressable())).toBe(false);
    expect(inScroll()).toBe(false);

    // Opened, it scrolls with the fields, however long.
    const scrollTo = tree!.root.findAllByType(ScrollView)[0].instance.scrollTo as jest.Mock;
    scrollTo.mockClear();
    await act(async () => pressable().props.onPress());
    expect(dismiss).toHaveBeenCalled();
    expect(inScroll()).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    expect(shown().find((n) => n.props.children === LONG)!.props.numberOfLines).toBeUndefined();

    for (const input of [field, title]) {
      await act(async () => input().props.onFocus({}));
      expect(inScroll()).toBe(false);
      expect(shown().find((n) => n.props.children === LONG)!.props.numberOfLines).toBe(2);
      await act(async () => pressable().props.onPress());
      expect(inScroll()).toBe(true);
    }
    dismiss.mockRestore();
  });

  test.each([
    [900, false],
    [800, false],
    [760, true],
  ])('on a screen of %i a note sends the hero into the scroll: %s', async (height, scrolls) => {
    mockWindow = { ...mockWindow, height };
    await show(<NewOccasionScreen />);
    expect(inScroll()).toBe(false);
    const input = field().instance;
    await note('قاعة', 1);
    expect(inScroll()).toBe(scrolls);
    expect(field().instance).toBe(input); // the field that is typed in stays the same one
  });

  test('at font 1.3 the fields keep their place while the hero above them grows, not while it opens', async () => {
    mockWindow = { ...mockWindow, fontScale: 1.3 };
    await show(<NewOccasionScreen />);
    await note(LONG, 5);
    const kept = () => tree!.root.findAllByType(ScrollView)[0].props.maintainVisibleContentPosition;
    expect(kept()).toMatchObject({ minIndexForVisible: 1 });
    await act(async () => pressable().props.onPress());
    expect(kept()).toBeUndefined();
  });

  test('editing shows the saved note', async () => {
    const occasion = await local.seedOccasion({ title: 'فرح', notes: 'Hall 2' });
    mockParams.id = occasion.id;
    await show(<EditOccasionScreen />);
    expect(shown().at(-1)!.props.children).toBe('Hall 2');
  });
});

// Zaki, Dec 25: a strip of the screen showed between the header's line and the hero.
test("an occasion's own page has its hero right under the header", async () => {
  await act(async () => {
    tree = create(<OccasionHeroCard title="فرح" totalMinor={0n} currencyLabel="ج.م" />);
  });
  const shell = tree!.toJSON() as { props: { style: unknown } };
  expect(StyleSheet.flatten(shell.props.style as object)).not.toHaveProperty('marginTop');
});

test('editing an old occasion keeps the type it was stored with', async () => {
  const occasion = await local.seedOccasion({ title: 'فرح', type: 'wedding' });
  mockParams.id = occasion.id;
  await show(<EditOccasionScreen />);
  await type('فرح أحمد');
  await act(async () =>
    tree!.root
      .findAll((n) => n.props?.label === i18n.t('occasions:form.save') && n.props.onPress)[0]
      .props.onPress(),
  );
  await act(() => new Promise((r) => setTimeout(r, 20)));
  const [stored] = await local.store.list('occasion');
  expect(stored).toMatchObject({ title: 'فرح أحمد', type: 'wedding' });
});
