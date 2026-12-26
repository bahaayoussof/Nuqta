// Audit Dec 24, #18: editing a person on the real screen over a real local store.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import { AppHeader } from '@/components/AppHeader';
import i18n from '@/i18n';
import { stripBidi } from '@/lib/bidi';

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

// Zaki, Dec 25: the country's code showed twice, beside the field and in it.
test('a stored phone shows its code once, is no change by itself, and is saved as it was', async () => {
  mockBack.mockClear();
  const local = await openLocalHarness();
  const { id } = await local.seedPerson({ name: 'محمد', phone: '+201012345678' });
  await local.seedPerson({ name: 'علي', phone: '+201112345678' });
  mockParams.id = id;
  const qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  let tree!: ReactTestRenderer;
  const open = async () => {
    await act(async () => {
      tree = create(
        <QueryClientProvider client={qc}>
          <EditPersonScreen />
        </QueryClientProvider>,
      );
    });
    await settle();
  };
  const input = (field: 'name' | 'phone') =>
    tree.root
      .findAll((n) => n.props?.label === i18n.t(`persons:form.${field}`) && n.props.onChangeText)
      .at(-1)!;
  await open();
  const phone = input('phone');
  expect(phone.props.value).toBe('010 12345678');
  const shown = tree.root
    .findAllByType(Text)
    .map((n) => stripBidi([n.props.children].flat().join('')));
  // Beside the field, and in the hero's whole number.
  expect(shown.filter((text) => text.includes('+20'))).toEqual([
    '+20 10 12345678',
    expect.stringMatching(/ \+20$/),
  ]);

  // Closing asks nothing.
  await act(async () => tree.root.findByType(AppHeader).props.onClose());
  expect(mockBack).toHaveBeenCalledTimes(1);

  // Someone else's number typed the short way still gets its hint.
  await act(async () => phone.props.onChangeText('01112345678'));
  expect(input('phone').props.helperText).toBe(i18n.t('persons:form.phoneExists', { name: 'علي' }));
  // Typed with its code: the hint and the country are the same number's.
  await act(async () => phone.props.onChangeText('00201112345678'));
  expect(input('phone').props.value).toBe('011 12345678');
  expect(input('phone').props.helperText).toBe(i18n.t('persons:form.phoneExists', { name: 'علي' }));
  await act(async () => phone.props.onChangeText('010 12345678'));

  await act(async () => input('name').props.onChangeText('محمد علي'));
  const save = tree.root.findAll(
    (n) => n.props?.label === i18n.t('persons:form.save') && n.props.onPress,
  )[0];
  await act(async () => save.props.onPress());
  await settle();
  expect(await local.store.get('person', id)).toMatchObject({
    name: 'محمد علي',
    phone: '+201012345678',
  });
  await act(async () => tree.unmount());
  local.close();
});
