// Real deletion: Person Details' delete dialog. With transactions it offers two choices (delete
// them too, or keep them under the name); without any, one plain delete.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import i18n from '@/i18n';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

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
  const dialog = () => screen.root.findByType(Dialog);
  await waitFor(() => dialog().props.visible === true);
  return dialog;
}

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
  const dialog = await openDelete(person.id);

  expect(dialog().props.description).toBe(t('delete.bodyWithTransactions'));
  expect(dialog().props.confirmLabel).toBeUndefined();
  const labels = dialog().props.extraActions.map((x: { label: string }) => x.label);
  expect(labels).toEqual([t('delete.withTransactions', { count: 2 }), t('delete.personOnly')]);

  await act(async () => dialog().props.extraActions[1].onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toMatchObject({ name: 'محمد', phone: null });
  expect(await local.store.get('transaction', a.id)).not.toBeNull();
});

test('with transactions: "delete with transactions" removes the person and all of them', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const a = await seedTransaction(person.id);
  const dialog = await openDelete(person.id);

  await act(async () => dialog().props.extraActions[0].onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
  expect(await local.store.get('transaction', a.id)).toBeNull();
});

test('without transactions: one plain delete', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const dialog = await openDelete(person.id);

  expect(dialog().props.description).toBe(t('delete.body'));
  expect(dialog().props.extraActions).toBeUndefined();
  expect(dialog().props.confirmLabel).toBe(t('delete.confirm'));
  await act(async () => dialog().props.onConfirm());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
});
