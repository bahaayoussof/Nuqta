// Audit Dec 24, #6: a save button tapped twice saves once, on the real screens over a real local
// store — both when the taps come together and when the second one comes after a fast save finished
// but before the screen closed (`isPending` missed both).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import NewOccasionScreen from '@/app/(app)/occasion/new';
import NewPersonScreen from '@/app/(app)/person/new';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import i18n from '@/i18n';
import { LocalStoreError } from '@/services/db/db';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { personId?: string } = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined }),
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

const type = (label: string, value: string) =>
  act(async () =>
    tree!.root
      .findAll((n) => n.props?.label === label && typeof n.props.onChangeText === 'function')[0]
      .props.onChangeText(value),
  );

const button = (label: string) =>
  tree!.root.findAll((n) => n.props?.label === label && typeof n.props.onPress === 'function')[0]
    .props as { onPress: () => void };

const tapRow = (label: string) => button(label).onPress();

/** Two taps on the button as drawn: both reach the same handler, as two quick touches do. */
async function doubleTap(label: string) {
  const { onPress } = button(label);
  await act(async () => {
    onPress();
    onPress();
  });
  await settle();
}

async function openTransaction() {
  mockParams.personId = (await local.seedPerson({ name: 'محمد' })).id;
  await show(<NewTransactionScreen />);
  const amount = tree!.root.findAll(
    (n) => n.props?.keyboardType === 'decimal-pad' && typeof n.props.onChangeText === 'function',
  )[0];
  await act(async () => amount.props.onChangeText('250'));
}
const SAVE_TRANSACTION = () => i18n.t('transactions:form.save');

test('recording a transaction from the screen stores it once and closes, even on a double tap', async () => {
  await openTransaction();
  await doubleTap(SAVE_TRANSACTION());
  const rows = await local.store.list('transaction');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ amount_minor: 25000, person_id: mockParams.personId });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

test('a second tap after the save finished, before the screen closed, saves nothing more', async () => {
  await openTransaction();
  await act(async () => button(SAVE_TRANSACTION()).onPress());
  await settle();
  await act(async () => button(SAVE_TRANSACTION()).onPress());
  await settle();
  expect(await local.store.list('transaction')).toHaveLength(1);
});

test('a failed save can be tapped again, and saves once', async () => {
  await openTransaction();
  const spy = jest
    .spyOn(local.store, 'writeChange')
    .mockRejectedValueOnce(new LocalStoreError('storage_full'));
  await doubleTap(SAVE_TRANSACTION());
  expect(spy).toHaveBeenCalledTimes(1);
  expect(await local.store.list('transaction')).toHaveLength(0);
  expect(mockRouter.back).not.toHaveBeenCalled();

  await doubleTap(SAVE_TRANSACTION());
  expect(await local.store.list('transaction')).toHaveLength(1);
});

test('a new person is saved once on a double tap', async () => {
  await show(<NewPersonScreen />);
  await type(i18n.t('persons:form.name'), 'محمد');
  await doubleTap(i18n.t('persons:form.save'));
  expect(await local.store.list('person')).toHaveLength(1);
});

test('a new occasion is saved once on a double tap', async () => {
  await show(<NewOccasionScreen />);
  await type(i18n.t('occasions:form.title'), 'فرح أحمد');
  await act(async () => tapRow(i18n.t('occasions:form.type')));
  await act(async () =>
    tree!.root
      .findAll((n) => Array.isArray(n.props?.options) && typeof n.props.onSelect === 'function')[0]
      .props.onSelect('wedding'),
  );
  await doubleTap(i18n.t('occasions:form.save'));
  expect(await local.store.list('occasion')).toHaveLength(1);
});
