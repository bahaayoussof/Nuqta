// Audit Dec 24, #18: editing a person on the real screen over a real local store.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import i18n from '@/i18n';

import { openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string } = {};
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, dismissTo: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });

test('the form opens with the stored name, saves the new one, and closes', async () => {
  const local = await openLocalHarness();
  const { id } = await local.seedPerson({ name: 'محمد', notes: 'جار' });
  mockParams.id = id;
  const qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <EditPersonScreen />
      </QueryClientProvider>,
    );
  });
  await settle();
  const name = () =>
    tree.root.findAll(
      (n) => n.props?.label === i18n.t('persons:form.name') && n.props.onChangeText,
    )[0];
  expect(name().props.value).toBe('محمد');
  await act(async () => name().props.onChangeText('محمد علي'));
  const save = tree.root.findAll(
    (n) => n.props?.label === i18n.t('persons:form.save') && n.props.onPress,
  )[0];
  await act(async () => save.props.onPress());
  await settle();

  const rows = await local.store.list('person');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ id, name: 'محمد علي', notes: 'جار' });
  expect(mockBack).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
  local.close();
});
