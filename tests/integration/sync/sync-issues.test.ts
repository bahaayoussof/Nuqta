// T039 (US4, FR-016a/016b, Clarification Q4): the Needs Attention list and its actions. Keep mine
// and Use saved version re-read the server row first; a failed re-read changes nothing.
import { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import {
  issueTitle,
  listSyncIssues,
  NeedsConnectionError,
  planDiscard,
  RecordMissingError,
  runSyncIssueAction,
  syncIssueErrorKey,
  syncIssueView,
} from '@/features/sync/useSyncIssues';
import { formatAmount } from '@/lib/money';
import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) =>
        table === 'persons' ? persons.supabase.from(table) : occasions.supabase.from(table),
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

const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

let db: NodeSqliteDb;
let store: AccountStore;
let qc: QueryClient;

const act = (action: 'retry' | 'discard' | 'keepMine' | 'useSaved') =>
  runSyncIssueAction(qc, store, action, X);

/** X synced, then changed on another device while a local edit is queued → blocked conflict. */
async function conflict(local: Record<string, string | null>) {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  for (const [k, v] of Object.entries(local))
    await store.writeChange('person', 'update', X, { [k]: v });
  await syncEngine.syncUntilIdle();
  expect((await store.get('person', X))?.sync_state).toBe('blocked');
}

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  fakePersons.reset();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await store.writeChange('person', 'create', X, person('X'));
  syncEngine.start(store);
  await syncEngine.syncUntilIdle();
});

afterEach(() => {
  syncEngine.stop();
  db.close();
});

test('list: record, reason, op kind and only the net-changed fields', async () => {
  await conflict({ phone: '01012345678', name: 'X2' });
  await store.writeChange('person', 'update', X, { name: 'X' }); // changed back
  const [issue, ...rest] = await listSyncIssues(store);
  expect(rest).toEqual([]);
  expect(issue).toMatchObject({
    entityId: X,
    entity: 'person',
    kind: 'update',
    reason: 'conflict',
  });
  expect(issue!.record).toMatchObject({ name: 'X', phone: '01012345678' });
  expect(issue!.changedFields).toEqual(['phone']);
});

test.each(['keepMine', 'useSaved'] as const)(
  '%s with a failed re-read → needs connection, nothing changed',
  async (action) => {
    await conflict({ phone: '01012345678' });
    const before = await store.ops(X);
    fakePersons.failNext('network');
    await expect(act(action)).rejects.toBeInstanceOf(NeedsConnectionError);
    expect(await store.ops(X)).toEqual(before);
    expect((await store.get('person', X))?.sync_state).toBe('blocked');
  },
);

test.each(['keepMine', 'useSaved'] as const)(
  '%s with the server row gone → record missing (own copy), nothing changed',
  async (action) => {
    await conflict({ phone: '01012345678' });
    const before = await store.ops(X);
    fakePersons.rows.delete(X);
    await expect(act(action)).rejects.toBeInstanceOf(RecordMissingError);
    expect(syncIssueErrorKey(new RecordMissingError())).toBe('sync:errors.recordMissing');
    expect(await store.ops(X)).toEqual(before);
    expect(await store.get('person', X)).toMatchObject({
      phone: '01012345678',
      sync_state: 'blocked',
    });
  },
);

test('keep mine: only my changed fields on top of the re-read row, sent and confirmed', async () => {
  await conflict({ phone: '01012345678' });
  await act('keepMine');
  await syncEngine.syncUntilIdle();
  expect(await store.get('person', X)).toMatchObject({
    phone: '01012345678',
    notes: 'remote',
    sync_state: 'synced',
  });
  expect(fakePersons.rows.get(X)).toMatchObject({ phone: '01012345678', notes: 'remote' });
  expect(await listSyncIssues(store)).toEqual([]);
});

test('use saved version: the re-read row replaces the local change', async () => {
  await conflict({ phone: '01012345678' });
  await act('useSaved');
  await syncEngine.syncUntilIdle();
  expect(await store.get('person', X)).toMatchObject({
    phone: null,
    notes: 'remote',
    sync_state: 'synced',
  });
  expect(await store.ops(X)).toEqual([]);
  expect(fakePersons.rows.get(X)?.phone).toBeNull();
});

test('archive conflict is listed with its kind', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  await store.writeChange('person', 'archive', X, {});
  await syncEngine.syncUntilIdle();
  expect(await listSyncIssues(store)).toMatchObject([{ kind: 'archive', reason: 'conflict' }]);
});

test('retry: a generic block is sent again with a fresh backoff and confirmed', async () => {
  syncEngine.stop();
  await store.writeChange('person', 'update', X, { phone: '01012345678' });
  const [op] = await store.nextOps();
  await store.markBlocked(op!, 'unknown_error');
  expect(await listSyncIssues(store)).toMatchObject([{ reason: 'unknown_error' }]);

  syncEngine.start(store);
  await act('retry');
  await syncEngine.syncUntilIdle();
  expect(await store.get('person', X)).toMatchObject({
    phone: '01012345678',
    sync_state: 'synced',
  });
  expect(await listSyncIssues(store)).toEqual([]);
});

// --- 006 T055b: transactions and cascade discard in Needs Attention ------------------------------

describe('transactions (006)', () => {
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const Y = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const tx = (over: Record<string, unknown> = {}) => ({
    person_id: X,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
    ...over,
  });
  const invalidated = () => {
    const spy = jest.spyOn(qc, 'invalidateQueries');
    return () => spy.mock.calls.map(([f]) => JSON.stringify(f?.queryKey));
  };

  test('waiting and blocked transaction changes count in the sync indicator (FR-023)', async () => {
    syncEngine.stop();
    await store.writeChange('transaction', 'create', T, tx());
    expect(await store.status()).toMatchObject({ pending: 1, unsynchronized: 1 });
  });

  test('dependency_missing: listed with person name, Edit / Discard; discard refreshes lists', async () => {
    await store.writeChange('transaction', 'create', T, tx({ person_id: 'missing-id' }));
    await syncEngine.syncUntilIdle();
    const [issue] = await listSyncIssues(store);
    expect(issue).toMatchObject({ entity: 'transaction', reason: 'dependency_missing', personName: null });
    expect(syncIssueView(issue!)).toMatchObject({ reasonKey: 'reason.dependencyMissing', actions: ['edit', 'discard'] });

    const keys = invalidated();
    await runSyncIssueAction(qc, store, 'discard', T);
    expect(await store.get('transaction', T)).toBeNull();
    expect(keys()).toEqual(expect.arrayContaining(['["transactions"]', '["persons"]', '["occasions"]']));
  });

  test('id_collision: Discard only (no Retry); card title is person name + amount', async () => {
    fakePersons.signInAs('user-b');
    const { fakeTransactions } = jest.requireActual('../../helpers/fakeTransactionsBackend');
    fakeTransactions.seed({ id: T, person_id: 'theirs' });
    fakePersons.signInAs('user-a');
    await store.writeChange('transaction', 'create', T, tx({ amount_minor: 2500 }));
    await syncEngine.syncUntilIdle();
    const [issue] = await listSyncIssues(store);
    expect(issue).toMatchObject({ reason: 'id_collision', personName: 'X' });
    expect(syncIssueView(issue!).actions).toEqual(['discard']);
    expect(issueTitle(issue!, 'en')).toBe(`X · ${formatAmount(2500, 'en')}`);
  });

  describe('discard of a never-confirmed person', () => {
    beforeEach(async () => {
      await store.writeChange('person', 'create', Y, person(' bad ')); // blocked validation
      await syncEngine.syncUntilIdle();
    });

    test('no dependents → simple (existing discard dialog)', async () => {
      expect(await planDiscard(store, Y)).toEqual({ kind: 'simple' });
      await runSyncIssueAction(qc, store, 'discard', Y, { kind: 'simple' });
      expect(await store.get('person', Y)).toBeNull();
    });

    test('cascade → removes dependents; transactions, persons, occasions refresh (FR-022f)', async () => {
      await store.writeChange('transaction', 'create', T, tx({ person_id: Y }));
      const plan = await planDiscard(store, Y);
      expect(plan).toEqual({ kind: 'cascade', ids: [T], n: 1 });
      const keys = invalidated();
      await runSyncIssueAction(qc, store, 'discard', Y, plan);
      expect(await store.get('transaction', T)).toBeNull();
      expect(await store.status()).toMatchObject({ unsynchronized: 0 });
      expect(keys()).toEqual(expect.arrayContaining(['["transactions"]', '["persons"]', '["occasions"]']));
    });

    test('refused → cascade.refused; changed → cascade.changed; failure → cascade.failed', async () => {
      await store.applyPull('transaction', [
        { id: T, ...tx(), archived_at: null, created_at: 'x', updated_at: 'x', version: 1, last_op_id: null },
      ]);
      await store.writeChange('transaction', 'update', T, { person_id: Y });
      expect(await planDiscard(store, Y)).toEqual({ kind: 'refused', n: 1 });

      const err = await runSyncIssueAction(qc, store, 'discard', Y, { kind: 'simple' }).catch((e: unknown) => e);
      expect(syncIssueErrorKey(err)).toBe('sync:cascade.changed');

      jest.spyOn(store, 'discard').mockRejectedValueOnce(new Error('disk'));
      const failed = await runSyncIssueAction(qc, store, 'discard', Y, { kind: 'simple' }).catch((e: unknown) => e);
      expect(syncIssueErrorKey(failed)).toBe('sync:cascade.failed');
      expect(await store.get('person', Y)).not.toBeNull();
    });
  });
});

test('discard: the blocked change is removed, the confirmed values come back', async () => {
  await store.writeChange('person', 'update', X, { notes: ' bad ' });
  await syncEngine.syncUntilIdle();
  await act('discard');
  expect(await store.get('person', X)).toMatchObject({ notes: null, sync_state: 'synced' });
  expect(await listSyncIssues(store)).toEqual([]);
});
