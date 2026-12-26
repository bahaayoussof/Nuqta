// The add and edit person pages have the occasion form's live hero (Zaki, Dec 25; DESIGN.md §32).
// What the two share (note, keyboard, scrolling) is in occasion-form-hero.test.tsx.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import NewPersonScreen from '@/app/(app)/person/new';
import { AppHeader } from '@/components/AppHeader';
import { FormHero } from '@/components/FormHero';
import { Icon } from '@/components/Icon';
import { personSubtitle } from '@/features/persons/subtitle';
import i18n from '@/i18n';
import { stripBidi } from '@/lib/bidi';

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
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 400, height: 900, scale: 2, fontScale: 1 }),
}));

let local: LocalHarness;
let client: QueryClient;
let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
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
    .filter((n) => n.props.testID !== 'hero-note-measure')
    .map((n) => stripBidi([n.props.children].flat().join('')));
const icon = () => hero().findAllByType(Icon)[0];
const iconFaded = () =>
  (StyleSheet.flatten(icon().parent!.props.style as object) as { opacity?: number }).opacity !==
  undefined;
/** The page ends at its fields: no info line under them (Zaki, Dec 25). */
const infoLines = () => tree!.root.findAllByType(Icon).filter((n) => n.props.name === 'info');
const type = (field: 'name' | 'phone' | 'relationship' | 'notes', text: string) =>
  act(async () =>
    tree!.root
      .findAll(
        (n) =>
          n.props?.label === i18n.t(`persons:form.${field}`) &&
          typeof n.props.onChangeText === 'function',
      )
      .at(-1)!
      .props.onChangeText(text),
  );

test.each([
  ['ar', 'إضافة شخص', 'الاسم'],
  ['en', 'Add person', 'Name'],
] as const)('%s: it fills as the form does', async (language, heading, name) => {
  await act(() => i18n.changeLanguage(language));
  await show(<NewPersonScreen />);
  const header = tree!.root.findByType(AppHeader);
  expect(header.findAllByType(Text).map((n) => n.props.children)).toEqual([heading]);
  const caption = i18n.t('persons:form.heroCaption');
  expect(words()).toEqual([name, caption]);
  expect(icon().props.name).toBe('user');
  expect(iconFaded()).toBe(true);
  expect(infoLines()).toEqual([]);

  await type('name', 'ح');
  expect(words()).toEqual(['ح', caption]);
  expect(iconFaded()).toBe(false);
  await type('phone', '+201012345678');
  expect(words()).toEqual(['ح', '+20 10 12345678']);
  // The country's code picks the country, and the hero follows.
  await type('phone', '966501234567');
  expect(words()).toEqual(['ح', '+966 50 123 4567']);
  await type('phone', '');
  await type('phone', '+201012345678');
  await type('relationship', 'ابن عمي');
  expect(words()).toEqual(['ح', 'ابن عمي • +20 10 12345678']);
  await type('phone', '');
  expect(words()).toEqual(['ح', 'ابن عمي']);
  await type('notes', 'ساكن في المعادي');
  expect(words()).toEqual(['ح', 'ابن عمي', 'ساكن في المعادي']);

  // It stays over the fields.
  expect(tree!.root.findAllByType(ScrollView)[0].findAllByType(FormHero)).toEqual([]);
});

test('editing starts with the hero filled, as the page of the person shows them', async () => {
  const person = await local.seedPerson({
    name: 'حسام السيد',
    phone: '+201012345678',
    relationship: 'Cousin',
    notes: 'Maadi',
  });
  mockParams.id = person.id;
  await show(<EditPersonScreen />);
  expect(words()).toEqual(['حسام السيد', 'Cousin • +20 10 12345678', 'Maadi']);
  expect(infoLines()).toEqual([]);
  const header = tree!.root.findByType(AppHeader);
  expect(header.findAllByType(Text).map((n) => n.props.children)).toEqual([
    i18n.t('persons:form.editTitle'),
  ]);
});

test.each([
  ['+', ''],
  ['+20', ''],
  ['+966', ''],
  ['  ', ''],
  ['0101', '0101'], // not whole yet: as it is typed
  ['01012345678', '+20 10 12345678'],
])('the phone "%s" shows as "%s"', (phone, shown) => {
  expect(stripBidi(personSubtitle({ phone }, 'rtl', 'EG'))).toBe(shown);
});
