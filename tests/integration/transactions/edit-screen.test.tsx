// 005 T075 (US4): Edit / Details — pre-fill with every field, archived references kept with
// `form.archivedSuffix` and never offered as new choices (US4 #3), delete Cancel changes nothing
// (US4 #4: rendered Transaction Details, real BottomSheet, real local store).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createFormControl } from 'react-hook-form';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import TransactionDetailsScreen from '@/app/(app)/transaction/[id]/index';
import { Button } from '@/design-system/Button';
import { BottomSheet } from '@/design-system/BottomSheet';
import i18n from '@/i18n';

import {
  transactionFormValues,
  transactionResolver,
  type TransactionFormValues,
} from '@/features/transactions/schemas';
import {
  occasionPickerOptions,
  personPickerOptions,
  selectorLabel,
} from '@/features/transactions/TransactionForm';
import { archiveOccasion } from '@/services/occasions/occasionsRepository';
import * as personsRepository from '@/services/persons/personsRepository';
import {
  createTransaction,
  getTransaction,
  listActiveTransactions,
  updateTransaction,
} from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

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
let personId: string;
let occasionId: string;

beforeEach(async () => {
  local = await openLocalHarness();
  personId = (await local.seedPerson({ name: 'محمد' })).id;
  occasionId = (await local.seedOccasion({ title: 'فرح' })).id;
});

afterEach(() => local.close());

const input = (): TransactionInput => ({
  direction: 'PAID',
  amountMinor: 12550,
  personId,
  occasionId,
  date: '2026-11-02',
  note: 'سطر',
});

test('edit form is pre-filled with every stored field', async () => {
  const { id } = await createTransaction(input());
  const values = transactionFormValues(await getTransaction(id));
  expect(values).toEqual({
    direction: 'PAID',
    amount: '125.50',
    personId,
    occasionId,
    date: '2026-11-02',
    note: 'سطر',
  });
  expect(
    transactionFormValues({ ...input(), amountMinor: 70000, occasionId: null, note: null }),
  ).toMatchObject({
    amount: '700',
    occasionId: '',
    note: '',
  });
});

test('pre-filled values submit unchanged (round trip through the resolver)', async () => {
  const { id } = await createTransaction(input());
  const form = createFormControl<TransactionFormValues, unknown, TransactionInput>({
    resolver: transactionResolver,
    defaultValues: transactionFormValues(await getTransaction(id)),
  });
  const onValid = jest.fn();
  await form.handleSubmit(onValid)();
  expect(onValid.mock.calls[0][0]).toEqual(input());
});

test('a person an older build hid by name only stays selected with the suffix; a deleted occasion leaves the transaction', async () => {
  const { id } = await createTransaction(input());
  // The state an older build's «delete the person only» left; the app no longer offers it.
  await local.store.remove('person', personId, { keepTransactions: true });
  await archiveOccasion(occasionId);
  const tx = await getTransaction(id);
  expect(tx).toMatchObject({
    personArchived: true,
    occasionArchived: false,
    personName: 'محمد',
    occasionId: null,
    occasionTitle: null,
  });

  const persons = await personsRepository.listActivePersons();
  const personOptions = personPickerOptions(persons);
  const occasionOptions = occasionPickerOptions([], 'بدون مناسبة');
  expect(personOptions.map((o) => o.value)).not.toContain(personId);
  expect(occasionOptions.map((o) => o.value)).not.toContain(occasionId);
  expect(
    selectorLabel(personId, personOptions, { id: personId, label: tx.personName }, '(محذوف)'),
  ).toBe('محمد (محذوف)');

  // Field-scoped: editing only the amount keeps the deleted person's reference.
  await updateTransaction(id, { ...input(), occasionId: null, amountMinor: 999 });
  expect(await getTransaction(id)).toMatchObject({
    amountMinor: 999,
    personId,
    occasionId: null,
  });
});

test('Details → delete → Cancel: dialog shown, then closed; transaction, list and outbox unchanged', async () => {
  const { id } = await createTransaction(input());
  mockParams.id = id;
  const before = { list: await listActiveTransactions(), writes: await local.writes() };
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const t = i18n.getFixedT('ar', 'transactions');

  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <TransactionDetailsScreen />
      </QueryClientProvider>,
    );
  });
  // Wait for the detail query to resolve and the delete action to appear (up to 3 s: 500 ms was
  // flaky under full-suite load).
  const buttonByLabel = (label: string) =>
    tree.root.findAll((n) => n.type === Button && n.props.label === label);
  for (let i = 0; i < 300 && buttonByLabel(t('details.delete')).length === 0; i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  const dialog = () => tree.root.findByType(BottomSheet);
  const hasText = (text: string) =>
    tree.root.findAll((n) => n.type === Text && n.props.children === text).length > 0;

  expect(dialog().props.visible).toBe(false);
  expect(hasText(t('delete.title'))).toBe(false);

  await act(async () => buttonByLabel(t('details.delete'))[0].props.onPress());
  expect(dialog().props.visible).toBe(true);
  expect(hasText(t('delete.title'))).toBe(true);
  expect(hasText(t('delete.body'))).toBe(true);
  const dialogButtonByLabel = (label: string) =>
    dialog().findAll((n) => n.type === Button && n.props.label === label);
  expect(dialogButtonByLabel(t('delete.cancel'))).toHaveLength(1);
  expect(dialogButtonByLabel(t('delete.confirm'))).toHaveLength(1);

  await act(async () => buttonByLabel(t('delete.cancel'))[0].props.onPress());
  expect(dialog().props.visible).toBe(false);
  // The sheet slides out before it unmounts.
  for (let i = 0; i < 100 && hasText(t('delete.title')); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(hasText(t('delete.title'))).toBe(false);
  expect(mockRouter.back).not.toHaveBeenCalled();

  expect({ list: await listActiveTransactions(), writes: await local.writes() }).toEqual(before);
  expect((await getTransaction(id)).archivedAt).toBeNull();
  await act(async () => tree.unmount());
});
