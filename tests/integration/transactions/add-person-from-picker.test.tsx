// Improvement 7: someone new can be added from the person picker without leaving the transaction, and
// the person form says when the name or the phone number is already in the notebook.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { KeyboardAvoidingView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import NewPersonScreen from '@/app/(app)/person/new';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import { AppScrollView } from '@/components/AppScrollView';
import { Card } from '@/components/Card';
import { FormScreen } from '@/components/FormScreen';
import { AddPersonSheet } from '@/features/persons/AddPersonSheet';
import { PersonSearchRow } from '@/features/transactions/PersonSearchRow';
import i18n from '@/i18n';
import { colorsLight, radius, spacing } from '@/theme/tokens';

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
let client: QueryClient;
let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  local = await openLocalHarness();
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  client.clear();
  local.close();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show(screen: React.ReactElement) {
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{screen}</QueryClientProvider>);
  });
  await settle();
}

const input = (match: (props: Record<string, unknown>) => boolean) =>
  tree!.root.findAll((n) => typeof n.props?.onChangeText === 'function' && match(n.props))[0].props;
const type = async (match: (props: Record<string, unknown>) => boolean, value: string) => {
  await act(async () => input(match).onChangeText(value));
  await settle();
};
const tap = async (label: string) => {
  await act(async () =>
    tree!.root
      .findAll((n) => n.props?.label === label && typeof n.props.onPress === 'function')[0]
      .props.onPress(),
  );
  await settle();
};
const texts = () => tree!.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const NAME = (p: Record<string, unknown>) => p.label === i18n.t('persons:form.name');
const PHONE = (p: Record<string, unknown>) =>
  p.label === i18n.t('persons:form.phone') && p.country === undefined;

/** The round button beside the search (Zaki's design, Dec 24). */
const addButton = () =>
  tree!.root.find((n) => n.props?.testID === 'add-person' && typeof n.props.onPress === 'function');

test('add a person from the picker: the name searched for is filled in, and the amount stays', async () => {
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  await type((p) => p.keyboardType === 'decimal-pad', '250');
  await tap(i18n.t('transactions:form.person'));
  await type((p) => p.placeholder === i18n.t('transactions:form.personSearch'), 'سلمى');
  expect(texts()).toContain(i18n.t('persons:noResults.title'));
  expect(addButton().props.accessibilityLabel).toBe('ضيف "سلمى"');
  await act(async () => addButton().props.onPress());
  await settle();
  expect(input(NAME).value).toBe('سلمى');

  const saves = () =>
    tree!.root.findAll(
      (n) => n.props?.saveLabel === undefined && n.props?.label === i18n.t('persons:form.save'),
    );
  // The person form's save sits above the transaction's own.
  await act(async () => saves().at(-1)!.props.onPress?.());
  await settle();
  const people = await local.store.list('person');
  const salma = people.find((p) => p.name === 'سلمى');
  expect(salma).toBeDefined();

  await tap(i18n.t('transactions:form.save'));
  const [tx] = await local.store.list('transaction');
  expect(tx).toMatchObject({ person_id: salma!.id, amount_minor: 25000 });
});

test('the add button sits after the search, round, as tall as the field, in the primary colours', async () => {
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  await tap(i18n.t('transactions:form.person'));
  expect(addButton().props.accessibilityLabel).toBe(i18n.t('persons:form.addTitle'));
  // The full-width button at the bottom is gone.
  expect(tree!.root.findAll((n) => n.props?.label === i18n.t('persons:form.addTitle'))).toEqual([]);

  const row = tree!.root.findByType(PersonSearchRow);
  const style = () => StyleSheet.flatten(addButton().props.style({ pressed: false }));
  const field = row.find(
    (n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function',
  );
  // A large text size makes the field taller: the button follows it and stays a circle.
  await act(async () => field.props.onLayout({ nativeEvent: { layout: { height: 57 } } }));
  expect(style()).toMatchObject({ width: 57, height: 57, borderRadius: 28.5 });
  expect(style().backgroundColor).toBe(colorsLight.primary);
  expect(row.findByProps({ name: 'userPlus' }).props.color).toBe(colorsLight.primaryText);

  // Search first, button second: end edge in both languages, through the row's direction.
  const order = row
    .findAll((n) => typeof n.type === 'string')
    .flatMap((n) => [n.props.onLayout && 'search', n.props.testID === 'add-person' && 'add'])
    .filter(Boolean);
  expect(order).toEqual(['search', 'add']);
});

// Zaki, Dec 24: from inside a transaction the sheet is the fields and the save button only.
test('the add-person sheet has no icon, no caption and no balance note; the pages keep them', async () => {
  const extras = [i18n.t('persons:form.identityCaption'), i18n.t('persons:form.balanceNote')];
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  await tap(i18n.t('transactions:form.person'));
  await act(async () => addButton().props.onPress());
  await settle();
  const sheet = tree!.root.findAllByType(AddPersonSheet).find((n) => n.props.visible)!;
  const shown = sheet.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  // Zaki: the title is "إضافة شخص" here; the page keeps "إضافة شخص جديد".
  expect(shown).toContain('إضافة شخص');
  expect(shown).not.toContain(i18n.t('persons:form.addTitle'));
  for (const extra of extras) expect(shown).not.toContain(extra);
  expect(sheet.findByType(FormScreen).props.identityIcon).toBeUndefined();

  // Only as tall as the form, up to the 90% it always took, and it is the sheet that gives way to
  // the keyboard, not the form inside it.
  const styles = sheet
    .findAllByType(View)
    .map((n) => StyleSheet.flatten(n.props.style) as Record<string, unknown>);
  const capped = styles.filter((st) => st?.maxHeight === '90%');
  expect(capped.length).toBeGreaterThan(0);
  expect(capped.every((st) => st.height === undefined)).toBe(true);
  const form = sheet.findByType(FormScreen).findByType(KeyboardAvoidingView);
  expect(form.props.enabled).toBe(false);
  expect(StyleSheet.flatten(form.props.style)).toEqual({ flexShrink: 1 });

  // A name that is refused still says so there.
  await type(NAME, 'م');
  const save = sheet.findAll((n) => n.props?.label === i18n.t('persons:form.save')).at(-1)!;
  await act(async () => save.props.onPress());
  await settle();
  expect(texts()).toContain(i18n.t('persons:form.nameTooShort'));

  await act(async () => tree?.unmount());
  await show(<NewPersonScreen />);
  for (const extra of extras) expect(texts()).toContain(extra);
  expect(tree!.root.findByType(FormScreen).props.identityIcon).toBe('user');
});

// Zaki, Dec 24: one card (the fields), with the save button on the sheet under it.
test('the add-person sheet is one card on the sheet; the page keeps its own bottom bar', async () => {
  const flat = (n: ReactTestInstance) => StyleSheet.flatten(n.props.style) as ViewStyle;
  /** The bar the save button sits in: the nearest view around it with side padding. */
  const saveBar = (form: ReactTestInstance) => {
    let node = form.findByProps({ label: i18n.t('persons:form.save') }).parent!;
    while (node.type !== View || !flat(node)?.paddingHorizontal) node = node.parent!;
    return flat(node);
  };
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  await tap(i18n.t('transactions:form.person'));
  await act(async () => addButton().props.onPress());
  await settle();
  const form = tree!.root
    .findAllByType(AddPersonSheet)
    .find((n) => n.props.visible)!
    .findByType(FormScreen);
  // The fields' own card, with the sheet card's fill, and no card around it.
  const [card, ...others] = form.findAllByType(Card);
  expect(others).toEqual([]);
  expect(flat(card.findAllByType(View)[0])).toMatchObject({
    backgroundColor: colorsLight.sheetCard,
    borderRadius: radius.lg,
  });
  for (let node = form.parent; node; node = node.parent) expect(node.type).not.toBe(Card);
  // Card and button share the sheet's side margin; the bar has no fill and no line of its own.
  const content = StyleSheet.flatten(
    form.findByType(AppScrollView).props.contentContainerStyle,
  ) as ViewStyle;
  const bar = saveBar(form);
  expect(content.padding).toBe(spacing.space4);
  expect(bar.paddingHorizontal).toBe(spacing.space4);
  expect(bar.backgroundColor).toBeUndefined();
  expect(bar.borderTopWidth).toBeUndefined();

  await act(async () => tree?.unmount());
  await show(<NewPersonScreen />);
  const page = saveBar(tree!.root.findByType(FormScreen));
  expect(page.backgroundColor).toBe(colorsLight.background);
  expect(page.borderTopWidth).toBeGreaterThan(0);
  expect(texts()).toContain(i18n.t('persons:form.addTitle'));
});

test('a name or a phone number that is already there gets a hint, and still saves', async () => {
  await local.seedPerson({ name: 'أحمد', phone: '+201012345678' });
  await show(<NewPersonScreen />);
  await type(NAME, 'احمد');
  expect(texts()).toContain(i18n.t('persons:form.nameExists'));
  await type(NAME, 'احمد علي');
  expect(texts()).not.toContain(i18n.t('persons:form.nameExists'));

  await type(PHONE, '+20 10 12345678');
  expect(texts()).toContain('الرقم ده متسجل عندك باسم أحمد.');
  await tap(i18n.t('persons:form.save'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(await local.store.list('person')).toHaveLength(2);
});

test('editing a person never points at the person themself', async () => {
  mockParams.id = (await local.seedPerson({ name: 'أحمد', phone: '+201012345678' })).id;
  await show(<EditPersonScreen />);
  expect(texts()).not.toContain(i18n.t('persons:form.nameExists'));
  expect(texts().some((s) => s.includes('متسجل عندك'))).toBe(false);
});
