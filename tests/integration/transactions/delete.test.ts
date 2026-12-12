// 005 T058a (US4, SC-010(a)): delete = one-way archive, locally. A confirmed (server-known) and an
// unconfirmed transaction leave list, search, balances and counts; exactly one `archive` op; the
// row stays; an archived transaction can't be opened or edited. Reaching the server: 006 T058b.
import { randomUUID } from 'node:crypto';

import { filterTransactions, NO_FILTERS } from '@/features/transactions/search';
import { transactionsErrorKey } from '@/features/transactions/useTransactions';
import {
  archiveTransaction,
  createTransaction,
  getTransaction,
  listActiveTransactions,
  occasionTransactionCounts,
  personBalances,
  updateTransaction,
} from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

// 006 T058b: the sync cases reach the fake backends; the 005 local cases never call them.
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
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

const input: () => TransactionInput = () => ({
  direction: 'RECEIVED',
  amountMinor: 70000,
  personId,
  occasionId,
  date: '2026-12-01',
  note: 'نقطة',
});

/** A transaction saved earlier on this device (written straight to its table). */
async function seedConfirmed(): Promise<string> {
  const id = randomUUID();
  await local.db.runAsync(
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at)
     VALUES (?, ?, ?, 'RECEIVED', 70000, '2026-11-30', 'نقطة', NULL, '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z')`,
    [id, personId, occasionId],
  );
  return id;
}

const errorOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => transactionsErrorKey(e),
  );

async function expectGoneEverywhere(id: string) {
  const list = await listActiveTransactions();
  expect(list.map((t) => t.id)).not.toContain(id);
  expect(filterTransactions(list, 'نقطة', NO_FILTERS)).toHaveLength(0);
  expect((await personBalances()).get(personId)).toBeUndefined();
  expect((await occasionTransactionCounts()).get(occasionId)).toBeUndefined();
  // Removed for good: no row, only its id and time in deleted_records.
  expect(await local.store.get('transaction', id)).toBeNull();
  const marks = await local.db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM deleted_records WHERE id = ?',
    [id],
  );
  expect(marks).toEqual([{ id, record_table: 'transactions', deleted_at: expect.any(String) }]);
  // Can't be opened, edited or deleted again.
  expect(await errorOf(getTransaction(id))).toBe('errors.notFound');
  expect(await errorOf(updateTransaction(id, input()))).toBe('errors.notFound');
  expect(await errorOf(archiveTransaction(id))).toBe('errors.notFound');
}

test('deleting a saved transaction: one delete, gone everywhere, row removed', async () => {
  const id = await seedConfirmed();
  expect((await personBalances()).get(personId)?.balanceMinor).toBe(70000n);
  await archiveTransaction(id);
  const ops = (await local.writes()).filter((o) => o.entity_id === id);
  expect(ops.map((o) => o.kind)).toEqual(['delete']);
  await expectGoneEverywhere(id);
});

test('deleting a new transaction: create, then exactly one delete', async () => {
  const { id } = await createTransaction(input());
  await archiveTransaction(id);
  const ops = (await local.writes()).filter((o) => o.entity_id === id);
  expect(ops.map((o) => o.kind)).toEqual(['create', 'delete']);
  await expectGoneEverywhere(id);
});
