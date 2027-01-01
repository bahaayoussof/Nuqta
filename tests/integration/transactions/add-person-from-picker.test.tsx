// Someone new is added from the transaction's person picker by name alone (Zaki, Jan 1), and the
// person form says when the name or the phone number is already in the notebook.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import NewPersonScreen from '@/app/(app)/person/new';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import { FormHero } from '@/components/FormHero';
import { ReceiptAmountInput } from '@/components/ReceiptCard';
import { PersonPickerSheet } from '@/features/transactions/PersonPickerSheet';
import i18n from '@/i18n';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string } = {};
/** The screen's own listeners, so a test can say that it has arrived. */
const mockListeners: ((event: { data: { closing: boolean } }) => void)[] = [];
const mockNavigation = {
  addListener: (_: string, listener: (typeof mockListeners)[number]) => {
    mockListeners.push(listener);
    return () => undefined;
  },
};
const mockRouter = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
  useNavigation: () => mockNavigation,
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

/** The picker's last row, which saves the typed name. */
const addRow = () =>
  tree!.root.findAll(
    (n) =>
      String(n.props?.accessibilityLabel).startsWith('ضيف "') &&
      typeof n.props.onPress === 'function',
  )[0];
const search = (value: string) =>
  type((p) => p.placeholder === i18n.t('transactions:form.personSearch'), value);
const openPicker = () => tap(i18n.t('transactions:form.person'));

test('no people: the form opens, and a typed name is added, picked and saved with the amount', async () => {
  await show(<NewTransactionScreen />);
  await type((p) => p.keyboardType === 'decimal-pad', '250');
  await openPicker();
  expect(texts()).toContain(i18n.t('transactions:form.personNew'));
  expect(addRow()).toBeUndefined();

  await search('  سلمى ');
  expect(addRow()!.props.accessibilityLabel).toBe('ضيف "سلمى"');
  await act(async () => addRow()!.props.onPress());
  await settle();
  const [salma] = await local.store.list('person');
  expect(salma).toMatchObject({ name: 'سلمى', phone: null, relationship: null, notes: null });
  // Picked: the sheet is gone and the form shows the name.
  expect(tree!.root.findByType(PersonPickerSheet).props.visible).toBe(false);
  expect(texts()).toContain('سلمى');

  await tap(i18n.t('transactions:form.save'));
  const [tx] = await local.store.list('transaction');
  expect(tx).toMatchObject({ person_id: salma!.id, amount_minor: 25000 });
});

test('two quick taps on the row add one person', async () => {
  await show(<NewTransactionScreen />);
  await openPicker();
  await search('سلمى');
  const { onPress } = addRow()!.props;
  await act(async () => {
    onPress();
    onPress();
  });
  await settle();
  expect(await local.store.list('person')).toHaveLength(1);
});

test('a name like an existing one shows them and offers to add; the same name does not', async () => {
  await local.seedPerson({ name: 'أحمد علي' });
  await show(<NewTransactionScreen />);
  await openPicker();
  expect(addRow()).toBeUndefined();

  await search('احمد');
  expect(texts()).toContain('أحمد علي');
  expect(addRow()!.props.accessibilityLabel).toBe('ضيف "احمد"');

  // The same name, typed without the hamza.
  await search('احمد علي');
  expect(texts()).toContain('أحمد علي');
  expect(addRow()).toBeUndefined();
});

test.each([
  ['م', 'persons:form.nameTooShort'],
  ['$$', 'persons:form.nameSymbols'],
])('a name that can’t be saved (%s) says why and offers nothing', async (typed, why) => {
  await show(<NewTransactionScreen />);
  await openPicker();
  await search(typed);
  expect(texts()).toContain(i18n.t(why));
  expect(addRow()).toBeUndefined();
});

test('the keyboard opens on the amount once the screen has arrived, not before', async () => {
  mockListeners.length = 0;
  await show(<NewTransactionScreen />);
  const amount = () => tree!.root.findByType(ReceiptAmountInput).props.focusNow;
  expect(amount()).toBe(false);
  // Leaving is a transition too.
  await act(async () => mockListeners.forEach((hear) => hear({ data: { closing: true } })));
  expect(amount()).toBe(false);
  await act(async () => mockListeners.forEach((hear) => hear({ data: { closing: false } })));
  expect(amount()).toBe(true);
});

test('there is no add button beside the search', async () => {
  await show(<NewTransactionScreen />);
  await openPicker();
  expect(tree!.root.findAll((n) => n.props?.testID === 'add-person')).toEqual([]);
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

test('the person page keeps its hero', async () => {
  await show(<NewPersonScreen />);
  expect(texts()).toContain(i18n.t('persons:form.heroCaption'));
  expect(tree!.root.findAllByType(FormHero)).toHaveLength(1);
});

test('editing a person never points at the person themself', async () => {
  mockParams.id = (await local.seedPerson({ name: 'أحمد', phone: '+201012345678' })).id;
  await show(<EditPersonScreen />);
  expect(texts()).not.toContain(i18n.t('persons:form.nameExists'));
  expect(texts().some((s) => s.includes('متسجل عندك'))).toBe(false);
});
