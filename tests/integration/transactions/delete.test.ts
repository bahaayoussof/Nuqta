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
jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => (table === 'occasions' ? occasions : persons).supabase.from(table),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
        refreshSession: async () => ({ data: {}, error: { message: 'rejected' } }),
      },
    },
  };
});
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

/** A transaction the server already confirmed (no queued op), as a pull would store it. */
async function seedConfirmed(): Promise<string> {
  const id = randomUUID();
  await local.store.applyPull('transaction', [
    {
      id,
      person_id: personId,
      occasion_id: occasionId,
      direction: 'RECEIVED',
      amount_minor: 70000,
      transaction_date: '2026-11-30',
      note: 'نقطة',
      archived_at: null,
      created_at: '2026-11-30T00:00:00Z',
      updated_at: '2026-11-30T00:00:00Z',
      version: 1,
    },
  ]);
  return id;
}

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => transactionsErrorKey(e));

async function expectGoneEverywhere(id: string) {
  const list = await listActiveTransactions();
  expect(list.map((t) => t.id)).not.toContain(id);
  expect(filterTransactions(list, 'نقطة', NO_FILTERS)).toHaveLength(0);
  expect((await personBalances()).get(personId)).toBeUndefined();
  expect((await occasionTransactionCounts()).get(occasionId)).toBeUndefined();
  // Never physically removed.
  const row = await local.store.get('transaction', id);
  expect(row?.archived_at).toEqual(expect.any(String));
  // Can't be opened, edited or deleted again.
  expect(await errorOf(getTransaction(id))).toBe('errors.notFound');
  expect(await errorOf(updateTransaction(id, input()))).toBe('errors.notFound');
  expect(await errorOf(archiveTransaction(id))).toBe('errors.notFound');
}

test('deleting a confirmed transaction: one archive op, gone everywhere, row kept', async () => {
  const id = await seedConfirmed();
  expect((await personBalances()).get(personId)?.balanceMinor).toBe(70000n);
  await archiveTransaction(id);
  const ops = (await local.outbox()).filter((o) => o.entity_id === id);
  expect(ops.map((o) => o.kind)).toEqual(['archive']);
  await expectGoneEverywhere(id);
});

test('deleting an unconfirmed transaction: create + exactly one archive op (004 projection)', async () => {
  const { id } = await createTransaction(input());
  await archiveTransaction(id);
  const ops = (await local.outbox()).filter((o) => o.entity_id === id);
  expect(ops.map((o) => o.kind)).toEqual(['create', 'archive']);
  await expectGoneEverywhere(id);
});

// --- 006 T058b (SC-010(a-server)): the delete reaches the server as an archived row, once --------

describe('sync (006)', () => {
  const { fakePersons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  const { fakeTransactions } = jest.requireActual('../../helpers/fakeTransactionsBackend');
  const { createSyncEngine } = jest.requireActual('@/services/sync/syncEngine');
  const { AppState } = jest.requireActual('react-native');

  beforeAll(() => {
    Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
  });

  beforeEach(() => {
    fakePersons.reset();
    fakeOccasions.reset();
    fakePersons.seed({ id: personId, name: 'محمد' });
    fakeOccasions.seed({ id: occasionId, title: 'فرح' });
  });

  async function sync() {
    const engine = createSyncEngine();
    engine.start(local.store);
    await engine.syncUntilIdle();
    await engine.syncUntilIdle();
    engine.stop();
  }
  const archiveUpdates = (id: string) =>
    fakeTransactions.updates.filter(
      (u: { id?: string; columns: string[] }) => u.id === id && u.columns.includes('archived_at'),
    );

  test('confirmed transaction deleted → archived on the server exactly once', async () => {
    const id = await seedConfirmed();
    fakeTransactions.seed({ id, person_id: personId, occasion_id: occasionId, amount_minor: 70000 });
    await archiveTransaction(id);
    await sync();
    expect(fakeTransactions.rows.get(id)?.archived_at).toEqual(expect.any(String));
    expect(archiveUpdates(id)).toHaveLength(1);
    expect(await local.outbox()).toEqual([]);
    expect(await local.store.get('transaction', id)).toMatchObject({ sync_state: 'synced' });
  });

  test('unconfirmed transaction created and deleted → created, then archived exactly once', async () => {
    const { id } = await createTransaction(input());
    await archiveTransaction(id);
    await sync();
    expect(fakeTransactions.rows.get(id)).toMatchObject({ amount_minor: 70000, version: 2 });
    expect(fakeTransactions.rows.get(id)?.archived_at).toEqual(expect.any(String));
    expect(archiveUpdates(id)).toHaveLength(1);
    expect(await local.outbox()).toEqual([]);
  });
});
