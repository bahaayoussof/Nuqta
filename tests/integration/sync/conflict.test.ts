// T049 (US7, A11, spec §D1): a change made on another device is never silently overwritten.
// Re-read failures / missing rows are covered in sync-issues.test.ts.
import { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { listSyncIssues, runSyncIssueAction, syncIssueView } from '@/features/sync/useSyncIssues';
import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';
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

let db: NodeSqliteDb;
let store: AccountStore;
let qc: QueryClient;

const act = (action: 'discard' | 'keepMine' | 'useSaved') =>
  runSyncIssueAction(qc, store, action, X);
const server = () => fakePersons.rows.get(X)!;
const local = () => store.get('person', X);
const reasonOf = async () => (await store.ops(X))[0]?.last_error;

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  fakePersons.reset();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await store.writeChange('person', 'create', X, {
    name: 'X',
    phone: null,
    relationship: null,
    notes: null,
  });
  syncEngine.start(store);
  await syncEngine.syncUntilIdle();
});

afterEach(() => {
  syncEngine.stop();
  db.close();
});

test('server version bumped behind the client → blocked conflict, server untouched', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  await store.writeChange('person', 'update', X, { phone: '01012345678' });
  await syncEngine.syncUntilIdle();
  expect(await local()).toMatchObject({ phone: '01012345678', sync_state: 'blocked' });
  expect(await reasonOf()).toBe('conflict');
  expect(server()).toMatchObject({ phone: null, notes: 'remote', version: 2 });
});

test('keep mine, same field changed on both → local value wins and is confirmed', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  await store.writeChange('person', 'update', X, { notes: 'mine' });
  await syncEngine.syncUntilIdle();
  await act('keepMine');
  await syncEngine.syncUntilIdle();
  expect(server().notes).toBe('mine');
  expect(await local()).toMatchObject({ notes: 'mine', sync_state: 'synced' });
});

test('server bumped again between re-read and write → conflict again, nothing overwritten', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  await store.writeChange('person', 'update', X, { phone: '01012345678' });
  await syncEngine.syncUntilIdle();
  syncEngine.stop(); // hold the write until the second bump
  await act('keepMine');
  fakePersons.bumpBehind(X, { notes: 'remote 2' });
  syncEngine.start(store);
  await syncEngine.syncUntilIdle();
  expect(await reasonOf()).toBe('conflict');
  expect(await local()).toMatchObject({ sync_state: 'blocked' });
  expect(server()).toMatchObject({ phone: null, notes: 'remote 2' });
});

test('use saved version → re-read row restored, queue empty, nothing sent', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote' });
  await store.writeChange('person', 'update', X, { phone: '01012345678' });
  await syncEngine.syncUntilIdle();
  const sent = fakePersons.updates.length;
  await act('useSaved');
  await syncEngine.syncUntilIdle();
  expect(await local()).toMatchObject({ phone: null, notes: 'remote', sync_state: 'synced' });
  expect(await store.ops(X)).toEqual([]);
  expect(fakePersons.updates.length).toBe(sent);
});

describe('archive conflict', () => {
  beforeEach(async () => {
    fakePersons.bumpBehind(X, { notes: 'remote' });
    await store.writeChange('person', 'archive', X, {});
    await syncEngine.syncUntilIdle();
    expect(await reasonOf()).toBe('conflict');
  });

  test('keep mine → archived at the new version', async () => {
    await act('keepMine');
    await syncEngine.syncUntilIdle();
    expect(server().archived_at).not.toBeNull();
    expect(server().notes).toBe('remote');
    expect(await local()).toMatchObject({ sync_state: 'synced' });
    expect((await local())?.archived_at).not.toBeNull();
  });

  test('use saved → archive discarded, re-read values shown', async () => {
    await act('useSaved');
    await syncEngine.syncUntilIdle();
    expect(server().archived_at).toBeNull();
    expect(await local()).toMatchObject({
      archived_at: null,
      notes: 'remote',
      sync_state: 'synced',
    });
  });
});

test('server archived + pending edit → archived_remotely, discard is the only action', async () => {
  fakePersons.bumpBehind(X, { archived_at: '2026-10-22T00:00:00Z' });
  await store.writeChange('person', 'update', X, { phone: '01012345678' });
  await syncEngine.syncUntilIdle();
  const [issue] = await listSyncIssues(store);
  expect(issue).toMatchObject({ reason: 'archived_remotely' });
  expect(syncIssueView(issue!).actions).toEqual(['discard']);
  expect(server().phone).toBeNull();

  await act('discard');
  await syncEngine.syncUntilIdle();
  expect(await store.ops(X)).toEqual([]);
  expect(await local()).toMatchObject({ phone: null, sync_state: 'synced' });
});

// --- 006 T032b: transactions (FR-019c/d, U9) -----------------------------------------------------

describe('transactions (006)', () => {
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const tx = {
    person_id: X,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
  };
  const tServer = () => fakeTransactions.rows.get(T)!;
  const tReason = async () => (await store.ops(T))[0]?.last_error;

  beforeEach(async () => {
    await store.writeChange('transaction', 'create', T, tx);
    await syncEngine.syncUntilIdle();
  });

  test('false conflict (same value set elsewhere) → conflict, never overwritten silently', async () => {
    fakeTransactions.bumpBehind(T, { amount_minor: 2000 });
    await store.writeChange('transaction', 'update', T, { amount_minor: 2000 });
    await syncEngine.syncUntilIdle();
    expect(await tReason()).toBe('conflict');
    expect(tServer()).toMatchObject({ amount_minor: 2000, version: 2 });
  });

  test('edit of a transaction deleted elsewhere → archived_remotely ("deleted elsewhere"), discard only', async () => {
    fakeTransactions.bumpBehind(T, { archived_at: '2026-12-02T00:00:00Z' });
    await store.writeChange('transaction', 'update', T, { note: 'mine' });
    await syncEngine.syncUntilIdle();
    const [issue] = await listSyncIssues(store);
    expect(issue).toMatchObject({ entity: 'transaction', reason: 'archived_remotely' });
    expect(syncIssueView(issue!).actions).toEqual(['discard']);
    expect(tServer().note).toBeNull();
  });

  test('delete of a transaction already deleted elsewhere → confirmed', async () => {
    fakeTransactions.bumpBehind(T, { archived_at: '2026-12-02T00:00:00Z' });
    await store.writeChange('transaction', 'archive', T, {});
    await syncEngine.syncUntilIdle();
    expect(await store.ops(T)).toEqual([]);
    expect(await store.get('transaction', T)).toMatchObject({ sync_state: 'synced' });
  });

  test('U9: id taken by another account → blocked id_collision, never re-created under another id', async () => {
    const T2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    fakeTransactions.signInAs('user-b');
    fakeTransactions.seed({ id: T2, person_id: 'theirs' });
    fakeTransactions.signInAs('user-a');
    await store.writeChange('transaction', 'create', T2, { ...tx, amount_minor: 5 });
    await syncEngine.syncUntilIdle();
    await syncEngine.syncUntilIdle();
    expect((await store.ops(T2))[0]).toMatchObject({ state: 'blocked', last_error: 'id_collision' });
    expect([...fakeTransactions.rows.values()].filter((r) => r.amount_minor === 5)).toEqual([]);
    expect(fakeTransactions.rows.size).toBe(2);
  });
});

test('server-changed record without a pending op → pull shows the server version', async () => {
  fakePersons.bumpBehind(X, { notes: 'remote', phone: '01099999999' });
  await syncEngine.syncUntilIdle();
  expect(await local()).toMatchObject({
    notes: 'remote',
    phone: '01099999999',
    sync_state: 'synced',
  });
  expect(await listSyncIssues(store)).toEqual([]);
});
