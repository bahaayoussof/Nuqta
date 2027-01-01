// Zaki, Dec 30: opening Add transaction flickered. A sheet with a spinner rose while the people
// and occasions were read, and fell again a moment later.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import NewTransactionScreen from '@/app/(app)/transaction/new';
import { BottomSheet } from '@/components/BottomSheet';
import { TransactionForm } from '@/features/transactions/TransactionForm';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }),
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;
beforeEach(async () => {
  local = await openLocalHarness();
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  local.close();
});

const emptySheetUp = () =>
  tree!.root.findAllByType(BottomSheet).some((s) => s.props.visible === true);

test('no sheet at any moment on the way to the form', async () => {
  await local.seedPerson({ name: 'محمد' });
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <NewTransactionScreen />
      </QueryClientProvider>,
    );
  });
  expect(emptySheetUp()).toBe(false);
  await act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });
  expect(emptySheetUp()).toBe(false);
  expect(tree!.root.findAllByType(TransactionForm)).toHaveLength(1);
});
