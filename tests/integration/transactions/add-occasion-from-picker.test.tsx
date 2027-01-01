// An occasion is added from the transaction's occasion picker by name alone (Zaki, Jan 1).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import NewTransactionScreen from '@/app/(app)/transaction/new';
import { OccasionPickerSheet } from '@/features/transactions/OccasionPickerSheet';
import i18n from '@/i18n';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { personId?: string } = {};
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
  delete mockParams.personId;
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

const type = async (match: (props: Record<string, unknown>) => boolean, value: string) => {
  await act(async () =>
    tree!.root
      .findAll((n) => typeof n.props?.onChangeText === 'function' && match(n.props))[0]
      .props.onChangeText(value),
  );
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

/** The picker's last row, which saves the typed name. */
const addRow = () =>
  tree!.root.findAll(
    (n) =>
      String(n.props?.accessibilityLabel).startsWith('ضيف "') &&
      typeof n.props.onPress === 'function',
  )[0];
const search = (value: string) =>
  type((p) => p.placeholder === i18n.t('transactions:form.occasionSearch'), value);
const openPicker = () => tap(i18n.t('transactions:form.occasion'));

test('a typed name is added, picked and saved with the transaction', async () => {
  const person = await local.seedPerson({ name: 'منى' });
  mockParams.personId = person.id;
  await show(<NewTransactionScreen />);
  await type((p) => p.keyboardType === 'decimal-pad', '250');
  await openPicker();
  expect(addRow()).toBeUndefined();

  await search('  سبوع ياسين ');
  expect(addRow()!.props.accessibilityLabel).toBe('ضيف "سبوع ياسين"');
  await act(async () => addRow()!.props.onPress());
  await settle();
  const [occasion] = await local.store.list('occasion');
  expect(occasion).toMatchObject({
    title: 'سبوع ياسين',
    type: 'other',
    occasion_date: null,
    notes: null,
  });
  // Picked: the sheet is gone and the form shows the name.
  expect(tree!.root.findByType(OccasionPickerSheet).props.visible).toBe(false);
  expect(texts()).toContain('سبوع ياسين');

  await tap(i18n.t('transactions:form.save'));
  const [tx] = await local.store.list('transaction');
  expect(tx).toMatchObject({ occasion_id: occasion!.id, amount_minor: 25000 });
});

test('two quick taps on the row add one occasion', async () => {
  await show(<NewTransactionScreen />);
  await openPicker();
  await search('سبوع');
  const { onPress } = addRow()!.props;
  await act(async () => {
    onPress();
    onPress();
  });
  await settle();
  expect(await local.store.list('occasion')).toHaveLength(1);
});

test('a second one can be added after the first', async () => {
  await show(<NewTransactionScreen />);
  for (const name of ['سبوع', 'خطوبة']) {
    await openPicker();
    await search(name);
    await act(async () => addRow()!.props.onPress());
    await settle();
  }
  expect(await local.store.list('occasion')).toHaveLength(2);
});

test('a name like an existing one shows it and offers to add; the same name does not', async () => {
  await local.seedOccasion({ title: 'فرح أحمد' });
  await show(<NewTransactionScreen />);
  await openPicker();
  expect(texts()).toContain(i18n.t('transactions:form.noOccasion'));

  await search('احمد');
  expect(texts()).toContain('فرح أحمد');
  expect(addRow()!.props.accessibilityLabel).toBe('ضيف "احمد"');

  await search('فرح احمد');
  expect(texts()).toContain('فرح أحمد');
  expect(addRow()).toBeUndefined();
});

test('a name over the limit says why and offers nothing', async () => {
  await show(<NewTransactionScreen />);
  await openPicker();
  await search('ا'.repeat(101));
  expect(texts()).toContain(i18n.t('occasions:form.titleTooLong'));
  expect(addRow()).toBeUndefined();
});
