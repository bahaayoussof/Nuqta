// The hero that shows an occasion as it is written (Zaki's drawing, Dec 25; DESIGN.md §34).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditOccasionScreen from '@/app/(app)/occasion/[id]/edit';
import NewOccasionScreen from '@/app/(app)/occasion/new';
import { AppHeader } from '@/components/AppHeader';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormSelector } from '@/components/FormSelector';
import { Icon } from '@/components/Icon';
import { OptionList } from '@/components/OptionList';
import { OccasionFormHero } from '@/features/occasions/OccasionFormHero';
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
  for (let i = 0; i < 100 && tree!.root.findAllByType(OccasionFormHero).length === 0; i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
}

const hero = () => tree!.root.findByType(OccasionFormHero);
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
const title = () => tree!.root.findAllByType(TextInput)[0];
const type = (text: string) => act(async () => title().props.onChangeText(text));
const pickType = async (value: string) => {
  await act(async () => tree!.root.findAllByType(FormSelector)[0].props.onPress());
  await act(async () => tree!.root.findByType(OptionList).props.onSelect(value));
};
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

  // A date alone, a type alone, then both.
  const day = formatCalendarDate('2027-01-20', language);
  await act(async () => date().onSelect('2027-01-20'));
  expect(words()).toEqual(['فرح أحمد', day]);
  expect(faded()).toEqual([]);
  expect(icon()).toBe('calendarMark');
  await pickType('wedding');
  expect(words()).toEqual(['فرح أحمد', t('types.wedding'), day]);
  expect(icon()).toBe('cake');
  await act(async () => date().clear.onPress());
  expect(words()).toEqual(['فرح أحمد', t('types.wedding')]);

  // Emptied again: the stand-in is back, also for spaces alone.
  await type('  ');
  expect(words()[0]).toBe(name);
  expect(title().props.value).toBe('  ');
});

test('the add header says only what the screen is', async () => {
  await show(<NewOccasionScreen />);
  const { title: heading, trailingCaption } = tree!.root.findByType(AppHeader).props;
  expect(heading).toBe('إضافة مناسبة');
  expect(trailingCaption).toBeUndefined();
});

test('editing starts with the hero filled', async () => {
  const occasion = await local.seedOccasion({
    title: 'سبوع يوسف',
    type: 'newborn',
    occasion_date: '2026-12-20',
  });
  mockParams.id = occasion.id;
  await show(<EditOccasionScreen />);
  expect(words()).toEqual(['سبوع يوسف', i18n.t('occasions:types.newborn'), '20 ديسمبر 2026']);
  expect(icon()).toBe('userHeart');
  expect(tree!.root.findByType(AppHeader).props.title).toBe('تعديل المناسبة');
});

test('a screen reader passes over it, and a long name keeps to two lines at the same height', async () => {
  await show(<NewOccasionScreen />);
  const shell = () => hero().children[0] as import('react-test-renderer').ReactTestInstance;
  expect(shell().props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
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
  expect(tree!.root.findAllByType(OccasionFormHero)).toHaveLength(1);
  expect(tree!.root.findAllByType(ScrollView)[0].findAllByType(OccasionFormHero).length === 1).toBe(
    scrolls,
  );
});

// Zaki, Dec 25: a strip of the screen showed between the header's line and the hero.
test("an occasion's own page has its hero right under the header", async () => {
  await act(async () => {
    tree = create(
      <OccasionHeroCard title="فرح" type="wedding" totalMinor={0n} currencyLabel="ج.م" />,
    );
  });
  const shell = tree!.toJSON() as { props: { style: unknown } };
  expect(StyleSheet.flatten(shell.props.style as object)).not.toHaveProperty('marginTop');
});
