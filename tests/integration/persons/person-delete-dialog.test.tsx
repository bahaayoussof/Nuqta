// Real deletion: Person Details' delete dialog. With transactions it offers two choices (delete
// them too, or keep them under the name); without any, one plain delete.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import { Button } from '@/design-system/Button';
import { countForm, DeletePersonSheet } from '@/features/persons/DeletePersonSheet';
import i18n from '@/i18n';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

// Rendered screens over a real local store: 5 s timed out under full-suite load.
jest.setTimeout(15_000);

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
let tree: ReactTestRenderer | undefined;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(async () => {
  mockRouter.dismissTo.mockClear();
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  local.close();
});

async function render(screen: React.ReactElement, qc: QueryClient) {
  await act(async () => {
    tree = create(<QueryClientProvider client={qc}>{screen}</QueryClientProvider>);
  });
  return tree!;
}

/** Waits up to 3 s (full-suite load) for a condition on the rendered tree. */
async function waitFor(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(check()).toBe(true);
}

const texts = (t: ReactTestRenderer) =>
  t.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

const t = i18n.getFixedT('ar', 'persons');

async function openDelete(personId: string) {
  mockParams.id = personId;
  const screen = await render(<PersonDetailsScreen />, newClient());
  await waitFor(() => texts(screen).includes(t('details.delete')));
  const del = screen.root.find((n) => n.type === Button && n.props.label === t('details.delete'));
  await act(async () => del.props.onPress());
  await waitFor(() => screen.root.findAllByType(DeletePersonSheet).length === 1);
  const sheet = screen.root.findByType(DeletePersonSheet);
  // Footer row: cancel at the start, the filled «حذف» at the end.
  const buttons = () => sheet.findAllByType(Button);
  const confirm = () => buttons().find((b) => b.props.variant === 'destructive')!;
  const radios = () =>
    // Outermost match only: Pressable's wrapper layers each carry the same props.
    sheet.findAll(
      (n) => n.props.accessibilityRole === 'radio' && n.parent?.props.accessibilityRole !== 'radio',
    );
  return { sheet, buttons, confirm, radios };
}

const vars = (name: string, n: number) => ({ name: `⁨${name}⁩`, n });

test('Arabic count forms: 1, 2, 3–10, 11+', () => {
  const label = (n: number) => t(`delete.withTransactions.${countForm(n)}`, { name: 'محمد', n });
  expect([1, 2, 3, 10, 11, 25].map(label)).toEqual([
    'احذف محمد ومعاملة واحدة',
    'احذف محمد ومعاملتين',
    'احذف محمد و3 معاملات',
    'احذف محمد و10 معاملات',
    'احذف محمد و11 معاملة',
    'احذف محمد و25 معاملة',
  ]);
});

async function seedTransaction(personId: string) {
  return transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 5000,
    personId,
    occasionId: null,
    date: '2026-11-02',
    note: null,
  });
}

test('with transactions: two choices; "delete the person only" keeps them under the name', async () => {
  const person = await local.seedPerson({ name: 'محمد', phone: '0100' });
  const a = await seedTransaction(person.id);
  await seedTransaction(person.id);
  const { sheet, buttons, confirm, radios } = await openDelete(person.id);
  const v = vars('محمد', 2);

  const shown = sheet.findAllByType(Text).map((n) => String(n.props.children));
  expect(shown).toEqual(
    expect.arrayContaining([
      t('delete.title', v),
      t('delete.body'),
      'احذف ⁨محمد⁩ ومعاملتين',
      t('delete.personOnly', v),
    ]),
  );
  expect(t('delete.title', v)).toBe('حذف ⁨محمد⁩');
  // First row selected by default; one filled red «حذف», whatever the choice.
  expect(radios().map((r) => r.props.accessibilityState.checked)).toEqual([true, false]);
  expect(buttons().map((b) => [b.props.label, b.props.variant])).toEqual([
    [t('delete.cancel'), 'outline'],
    ['حذف', 'destructive'],
  ]);

  await act(async () => radios()[1].props.onPress());
  expect(radios().map((r) => r.props.accessibilityState.checked)).toEqual([false, true]);
  expect(confirm().props.label).toBe('حذف');

  await act(async () => confirm().props.onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toMatchObject({ name: 'محمد', phone: null });
  expect(await local.store.get('transaction', a.id)).not.toBeNull();
});

test('with transactions: "delete with transactions" removes the person and all of them', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const a = await seedTransaction(person.id);
  const { confirm } = await openDelete(person.id);

  await act(async () => confirm().props.onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
  expect(await local.store.get('transaction', a.id)).toBeNull();
});

test('without transactions: one plain delete', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const { confirm, radios } = await openDelete(person.id);

  expect(radios()).toHaveLength(0);
  expect(confirm().props.label).toBe(t('delete.confirm'));
  await act(async () => confirm().props.onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
});
