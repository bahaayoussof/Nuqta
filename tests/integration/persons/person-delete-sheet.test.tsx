// Real deletion: Person Details' delete sheet. One delete, always with the person's transactions;
// a card (no radio) says how many go. There is no "delete the person only" choice.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import { Button } from '@/components/Button';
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
  const radios = () => sheet.findAll((n) => n.props.accessibilityRole === 'radio');
  const shown = () => sheet.findAllByType(Text).map((n) => String(n.props.children));
  return { sheet, buttons, confirm, radios, shown };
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

test('with transactions: no choice; a card says they go too, and the delete removes all of them', async () => {
  const person = await local.seedPerson({ name: 'محمد', phone: '0100' });
  const a = await seedTransaction(person.id);
  const b = await seedTransaction(person.id);
  const { buttons, confirm, radios, shown } = await openDelete(person.id);
  const v = vars('محمد', 2);

  expect(radios()).toHaveLength(0);
  expect(shown()).toEqual(
    expect.arrayContaining([
      t('delete.title', v),
      t('delete.body'),
      'احذف ⁨محمد⁩ ومعاملتين',
      t('delete.withTransactionsHint'),
    ]),
  );
  // The removed choice is gone from the copy too.
  expect(i18n.exists('persons:delete.personOnly')).toBe(false);
  expect(shown()).not.toEqual(expect.arrayContaining([expect.stringContaining('المعاملات هتفضل')]));
  expect(t('delete.title', v)).toBe('حذف ⁨محمد⁩');
  expect(buttons().map((btn) => [btn.props.label, btn.props.variant])).toEqual([
    [t('delete.cancel'), 'outline'],
    ['حذف', 'destructive'],
  ]);

  await act(async () => confirm().props.onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
  expect(await local.store.get('transaction', a.id)).toBeNull();
  expect(await local.store.get('transaction', b.id)).toBeNull();
  const deleted = await local.db.getAllAsync<{ id: string }>('SELECT id FROM deleted_records');
  expect(deleted.map((r) => r.id).sort()).toEqual([person.id, a.id, b.id].sort());
});

test('without transactions: one plain delete, no card about transactions', async () => {
  const person = await local.seedPerson({ name: 'محمد' });
  const { confirm, radios, shown } = await openDelete(person.id);

  expect(radios()).toHaveLength(0);
  expect(shown()).not.toContain(t('delete.withTransactionsHint'));
  expect(shown().some((s) => s.includes('معامل'))).toBe(false);
  expect(confirm().props.label).toBe(t('delete.confirm'));
  await act(async () => confirm().props.onPress());
  await waitFor(() => mockRouter.dismissTo.mock.calls.length > 0);
  expect(await local.store.get('person', person.id)).toBeNull();
});

test('English: the card names how many transactions go', async () => {
  // English loads on demand; a test that reads it without switching must load it first.
  await i18n.loadLanguages('en');
  const en = i18n.getFixedT('en', 'persons');
  const label = (n: number) => en(`delete.withTransactions.${countForm(n)}`, { name: 'Ali', n });
  expect([1, 2, 5].map(label)).toEqual([
    'Delete Ali and 1 transaction',
    'Delete Ali and 2 transactions',
    'Delete Ali and 5 transactions',
  ]);
  expect(en('delete.withTransactionsHint')).toBe("They'll be removed for good");
});

// Audit Dec 24, #24: the warning about their transactions was missing when the list did not load.
test('transactions that could not be read: no Delete until they are counted', async () => {
  const { id } = await local.seedPerson({ name: 'محمد' });
  await transactionsRepository.createTransaction({
    direction: 'PAID',
    amountMinor: 1000,
    personId: id,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  });
  const read = jest
    .spyOn(transactionsRepository, 'listTransactionsFor')
    .mockRejectedValue(new Error('disk'));
  const { buttons, shown } = await openDelete(id);
  const labels = () => buttons().map((b) => b.props.label);
  expect(shown()).toContain(t('delete.countFailed'));
  expect(labels()).not.toContain(t('delete.confirm'));

  read.mockRestore();
  await act(async () =>
    buttons()
      .find((b) => b.props.label === t('retry'))!
      .props.onPress(),
  );
  await waitFor(() => labels().includes(t('delete.confirm')));
  expect(shown()).toContain(t('delete.withTransactions.one', vars('محمد', 1)));
});
