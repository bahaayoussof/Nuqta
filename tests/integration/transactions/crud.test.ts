// 005 T035: create / update / archive through the repository over a real local store; archived
// references (US4 #3); storage full; query invalidation.
import { MutationObserver, QueryClient } from '@tanstack/react-query';

import {
  archiveTransactionMutationOptions,
  saveTransactionMutationOptions,
  transactionsErrorKey,
  transactionsKeys,
  transactionsListQueryOptions,
} from '@/features/transactions/useTransactions';
import { LocalStoreError } from '@/services/local/db';
import {
  archiveTransaction,
  createTransaction,
  getTransaction,
  listActiveTransactions,
  updateTransaction,
} from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let local: LocalHarness;
let personId: string;
let occasionId: string;

const input = (over: Partial<TransactionInput> = {}): TransactionInput => ({
  direction: 'RECEIVED',
  amountMinor: 100000,
  personId,
  occasionId: null,
  date: '2026-12-01',
  note: null,
  ...over,
});

const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => transactionsErrorKey(e),
  );

beforeEach(async () => {
  local = await openLocalHarness();
  personId = (await local.seedPerson({ name: 'محمد' })).id;
  occasionId = (await local.seedOccasion({ title: 'فرح' })).id;
});

afterEach(() => local.close());

test('create writes record + one op atomically', async () => {
  const t = await createTransaction(input({ occasionId, note: 'n' }));
  expect(t).toMatchObject({
    personId,
    occasionId,
    amountMinor: 100000,
    note: 'n',
    syncState: 'pending',
  });
  const ops = await local.outbox();
  expect(ops).toHaveLength(1);
  expect(ops[0]).toMatchObject({ entity: 'transaction', kind: 'create', entity_id: t.id });
  expect(JSON.parse(ops[0].payload)).toEqual({
    person_id: personId,
    occasion_id: occasionId,
    direction: 'RECEIVED',
    amount_minor: 100000,
    transaction_date: '2026-12-01',
    note: 'n',
  });
});

test('update payload = changed fields only', async () => {
  const t = await createTransaction(input());
  await updateTransaction(t.id, input({ amountMinor: 5000, note: 'x' }));
  const ops = await local.outbox();
  expect(JSON.parse(ops[1].payload)).toEqual({ amount_minor: 5000, note: 'x' });
  expect(await getTransaction(t.id)).toMatchObject({ amountMinor: 5000, note: 'x' });
});

test('list = active only, ordered by date desc then created desc', async () => {
  const a = await createTransaction(input({ date: '2026-11-01' }));
  const b = await createTransaction(input({ date: '2026-12-05' }));
  const c = await createTransaction(input({ date: '2026-12-05' }));
  const d = await createTransaction(input({ date: '2026-12-31' }));
  await archiveTransaction(d.id);
  const ids = (await listActiveTransactions()).map((t) => t.id);
  expect(ids[0]).not.toBe(d.id);
  expect(ids).toHaveLength(3);
  expect(ids[2]).toBe(a.id);
  expect(new Set(ids.slice(0, 2))).toEqual(new Set([b.id, c.id]));
  const list = await listActiveTransactions();
  expect(list[0]).toMatchObject({ personName: 'محمد', occasionTitle: null });
});

test('record with an archived person → errors.personArchived, nothing written', async () => {
  await local.store.writeChange('person', 'archive', personId, {});
  const before = (await local.outbox()).length;
  expect(await errorOf(createTransaction(input()))).toBe('errors.personArchived');
  expect(await errorOf(createTransaction(input({ personId: 'missing' })))).toBe(
    'errors.personArchived',
  );
  expect(await local.outbox()).toHaveLength(before);
});

test('record with an archived occasion → errors.occasionArchived', async () => {
  await local.store.writeChange('occasion', 'archive', occasionId, {});
  expect(await errorOf(createTransaction(input({ occasionId })))).toBe('errors.occasionArchived');
});

test('edit amount of a transaction whose person/occasion is archived → saved, no ref fields in payload', async () => {
  const t = await createTransaction(input({ occasionId }));
  await local.store.writeChange('person', 'archive', personId, {});
  await local.store.writeChange('occasion', 'archive', occasionId, {});
  await updateTransaction(t.id, input({ occasionId, amountMinor: 777 }));
  const ops = (await local.outbox()).filter((o) => o.entity === 'transaction');
  expect(JSON.parse(ops.at(-1)!.payload)).toEqual({ amount_minor: 777 });
  // The archived person still resolves its name in the list (FR-012).
  expect((await listActiveTransactions())[0]).toMatchObject({
    personName: 'محمد',
    occasionTitle: 'فرح',
  });
});

test('edit selecting a different archived person / occasion is refused; occasion → null allowed', async () => {
  const t = await createTransaction(input({ occasionId }));
  const other = (await local.seedPerson({ name: 'سارة' })).id;
  const otherOcc = (await local.seedOccasion({ title: 'عيد' })).id;
  await local.store.writeChange('person', 'archive', other, {}); // archived while the form is open
  await local.store.writeChange('occasion', 'archive', otherOcc, {});
  expect(await errorOf(updateTransaction(t.id, input({ personId: other, occasionId })))).toBe(
    'errors.personArchived',
  );
  expect(await errorOf(updateTransaction(t.id, input({ occasionId: otherOcc })))).toBe(
    'errors.occasionArchived',
  );
  await updateTransaction(t.id, input({ occasionId: null }));
  expect(await getTransaction(t.id)).toMatchObject({ occasionId: null, personId });
});

test('deleted (archived) or missing transaction → errors.notFound', async () => {
  const t = await createTransaction(input());
  await archiveTransaction(t.id);
  expect(await errorOf(getTransaction(t.id))).toBe('errors.notFound');
  expect(await errorOf(updateTransaction(t.id, input()))).toBe('errors.notFound');
  expect(await errorOf(archiveTransaction(t.id))).toBe('errors.notFound');
  expect(await errorOf(getTransaction('nope'))).toBe('errors.notFound');
});

test('storage full → errors.storageFull, nothing written', async () => {
  jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(new LocalStoreError('storage_full'));
  expect(await errorOf(createTransaction(input()))).toBe('errors.storageFull');
  expect(await local.outbox()).toHaveLength(0);
});

test('mutations invalidate transactions queries (balances and counts included), not persons or occasions', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const spy = jest.spyOn(qc, 'invalidateQueries');
  await qc.fetchQuery(transactionsListQueryOptions);
  const t = await new MutationObserver(qc, saveTransactionMutationOptions(qc)).mutate({
    input: input(),
  });
  const keys = () => spy.mock.calls.map(([f]) => JSON.stringify(f?.queryKey));
  expect(keys()).toEqual(expect.arrayContaining([JSON.stringify(transactionsKeys.all)]));
  // No persons or occasions query reads transactions: refetching them did no useful work.
  expect(keys()).not.toContain('["persons"]');
  expect(keys()).not.toContain('["occasions"]');
  spy.mockClear();
  await new MutationObserver(qc, archiveTransactionMutationOptions(qc)).mutate(t.id);
  expect(keys()).toEqual(expect.arrayContaining([JSON.stringify(transactionsKeys.all)]));
  // No persons or occasions query reads transactions: refetching them did no useful work.
  expect(keys()).not.toContain('["persons"]');
  expect(keys()).not.toContain('["occasions"]');
  expect(await qc.fetchQuery(transactionsListQueryOptions)).toEqual([]);
});

test('a save refreshes the sync status but never the account-store query (device D1 regression)', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const storeQuery = jest.fn(async () => 'store');
  const statusQuery = jest.fn(async () => 'status');
  await qc.fetchQuery({ queryKey: ['sync', 'store', 'user-a'], queryFn: storeQuery });
  await qc.fetchQuery({ queryKey: ['sync', 'status', 'user-a'], queryFn: statusQuery });
  await new MutationObserver(qc, saveTransactionMutationOptions(qc)).mutate({ input: input() });
  expect(qc.getQueryState(['sync', 'store', 'user-a'])?.isInvalidated).toBe(false);
  expect(qc.getQueryState(['sync', 'status', 'user-a'])?.isInvalidated).toBe(true);
});
