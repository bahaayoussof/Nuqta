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
import { LocalStoreError } from '@/services/db/db';
import {
  archiveTransaction,
  createTransaction,
  getTransaction,
  listActiveTransactions,
  listRecentTransactions,
  updateTransaction,
} from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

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

test('create writes the record once', async () => {
  const t = await createTransaction(input({ occasionId, note: 'n' }));
  expect(t).toMatchObject({
    personId,
    occasionId,
    amountMinor: 100000,
    note: 'n',
  });
  const ops = await local.writes();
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
  const ops = await local.writes();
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

test('recent = the newest page only, same order and names as the full list', async () => {
  const a = await createTransaction(input({ date: '2026-11-01' }));
  await createTransaction(input({ date: '2026-12-05' }));
  await createTransaction(input({ date: '2026-12-05' }));
  const newest = await createTransaction(input({ date: '2026-12-31' }));
  const full = await listActiveTransactions();
  expect(full).toHaveLength(4);
  const recent = await listRecentTransactions(2);
  expect(recent).toHaveLength(2);
  expect(recent.map((t) => t.id)).toEqual(full.slice(0, 2).map((t) => t.id));
  expect(recent[0].id).toBe(newest.id);
  expect(recent[0]).toMatchObject({ personName: 'محمد', occasionTitle: null });
  expect(recent.map((t) => t.id)).not.toContain(a.id);
});

test('record with a deleted person → errors.personArchived, nothing written', async () => {
  await local.store.remove('person', personId);
  const before = (await local.writes()).length;
  expect(await errorOf(createTransaction(input()))).toBe('errors.personArchived');
  expect(await errorOf(createTransaction(input({ personId: 'missing' })))).toBe(
    'errors.personArchived',
  );
  expect(await local.writes()).toHaveLength(before);
});

test('record with a deleted occasion → errors.occasionArchived', async () => {
  await local.store.remove('occasion', occasionId);
  expect(await errorOf(createTransaction(input({ occasionId })))).toBe('errors.occasionArchived');
});

test('edit amount of a transaction whose person was deleted (kept by name) and occasion deleted → saved, no ref fields in payload', async () => {
  const t = await createTransaction(input({ occasionId }));
  await local.store.remove('person', personId, { keepTransactions: true });
  await local.store.remove('occasion', occasionId);
  // The deleted occasion is gone from the transaction; the person stays by name.
  expect(await getTransaction(t.id)).toMatchObject({ personId, occasionId: null });
  await updateTransaction(t.id, input({ amountMinor: 777 }));
  const ops = (await local.writes()).filter((o) => o.entity === 'transaction');
  expect(JSON.parse(ops.at(-1)!.payload)).toEqual({ amount_minor: 777 });
  expect((await listActiveTransactions())[0]).toMatchObject({
    personName: 'محمد',
    occasionTitle: null,
  });
});

test('edit selecting a different archived person / occasion is refused; occasion → null allowed', async () => {
  const t = await createTransaction(input({ occasionId }));
  const other = (await local.seedPerson({ name: 'سارة' })).id;
  const otherOcc = (await local.seedOccasion({ title: 'عيد' })).id;
  await local.store.remove('person', other); // deleted while the form is open
  await local.store.remove('occasion', otherOcc);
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
  expect(await local.writes()).toHaveLength(0);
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

test('a save never invalidates the store gate query (it would reopen the store)', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const gate = jest.fn(async () => ({ started: true }));
  await qc.fetchQuery({ queryKey: ['store', 'gate'], queryFn: gate });
  await new MutationObserver(qc, saveTransactionMutationOptions(qc)).mutate({ input: input() });
  expect(qc.getQueryState(['store', 'gate'])?.isInvalidated).toBe(false);
});

test('deleting an occasion unlinks all its transactions, each with a newer stamp', async () => {
  const other = (await local.seedOccasion({ title: 'عيد' })).id;
  const a = await createTransaction(input({ occasionId }));
  const b = await createTransaction(input({ occasionId }));
  const kept = await createTransaction(input({ occasionId: other }));
  // One stamped ahead of this phone's clock (made on another device): its stamp never goes back.
  const ahead = '2999-01-01T00:00:00.000Z';
  await local.db.runAsync('UPDATE transactions SET updated_at = ? WHERE id = ?', [ahead, b.id]);
  const rows = () =>
    local.db.getAllAsync<{ id: string; occasion_id: string | null; updated_at: string }>(
      'SELECT id, occasion_id, updated_at FROM transactions',
    );
  const before = new Map((await rows()).map((r) => [r.id, r.updated_at]));

  await local.store.remove('occasion', occasionId);

  const after = new Map((await rows()).map((r) => [r.id, r]));
  expect(after.get(a.id)!.occasion_id).toBeNull();
  expect(after.get(a.id)!.updated_at > before.get(a.id)!).toBe(true);
  expect(after.get(b.id)).toMatchObject({
    occasion_id: null,
    updated_at: '2999-01-01T00:00:00.001Z',
  });
  expect(after.get(kept.id)).toMatchObject({
    occasion_id: other,
    updated_at: before.get(kept.id),
  });
});
