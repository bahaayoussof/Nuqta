// T049 (US7): testing-plan "Keep mine regressions" 1–8 — Keep mine never sends a stale or
// net-unchanged field. (4) re-read failure → nothing changes: sync-issues.test.ts.
import { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { listSyncIssues, runSyncIssueAction } from '@/features/sync/useSyncIssues';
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
const PHONE_A = '01000000001';
const PHONE_B = '01000000002';
const PHONE_C = '01000000003';

let db: NodeSqliteDb;
let store: AccountStore;
let qc: QueryClient;

const keepMine = () => runSyncIssueAction(qc, store, 'keepMine', X);
const server = () => fakePersons.rows.get(X)!;
const local = () => store.get('person', X);
const edit = (fields: Record<string, string | null>) =>
  store.writeChange('person', 'update', X, fields);
/** Data columns of every update request sent after index `from` (`last_op_id` is bookkeeping). */
const sentSince = (from: number) =>
  fakePersons.updates.slice(from).map((u) => u.columns.filter((c) => c !== 'last_op_id'));

/** Edits queued while another device changes the row → head op blocked `conflict`. */
async function conflict(
  remote: Record<string, string | null>,
  ...edits: Record<string, string | null>[]
) {
  fakePersons.bumpBehind(X, remote);
  for (const fields of edits) await edit(fields);
  await syncEngine.syncUntilIdle();
  expect((await store.ops(X))[0]?.last_error).toBe('conflict');
  return fakePersons.updates.length;
}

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
    phone: PHONE_A,
    relationship: 'R1',
    notes: null,
  });
  syncEngine.start(store);
  await syncEngine.syncUntilIdle();
});

afterEach(() => {
  syncEngine.stop();
  db.close();
});

test('(1) queued edit after the conflicting one never reverts server fields', async () => {
  const from = await conflict({ notes: 'N' }, { phone: PHONE_B }, { relationship: 'R2' });
  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(server()).toMatchObject({ phone: PHONE_B, relationship: 'R2', notes: 'N' });
  expect(sentSince(from)).toEqual([['phone'], ['relationship']]);
  expect(await local()).toMatchObject({ notes: 'N', sync_state: 'synced' });
});

test('(2) second conflict + second Keep mine keeps the newest server values', async () => {
  await conflict({ notes: 'N1' }, { phone: PHONE_B });
  syncEngine.stop();
  await keepMine();
  fakePersons.bumpBehind(X, { notes: 'N2' }); // before the write lands
  syncEngine.start(store);
  await syncEngine.syncUntilIdle();
  expect((await store.ops(X))[0]?.last_error).toBe('conflict');

  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(server()).toMatchObject({ phone: PHONE_B, notes: 'N2' });
  expect(await local()).toMatchObject({ phone: PHONE_B, notes: 'N2', sync_state: 'synced' });
});

test('(3) archive conflict: Keep mine archives at the new version', async () => {
  fakePersons.bumpBehind(X, { notes: 'N' });
  await store.writeChange('person', 'archive', X, {});
  await syncEngine.syncUntilIdle();
  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(server()).toMatchObject({ notes: 'N' });
  expect(server().archived_at).not.toBeNull();
  expect(await store.ops(X)).toEqual([]);
});

test('(5) edit with no changed field → no op', async () => {
  await edit({ phone: PHONE_A });
  expect(await store.ops(X)).toEqual([]);
});

test('(6) edit-then-undo: the undone field is never sent, server keeps the other value', async () => {
  const from = await conflict(
    { phone: PHONE_C, notes: 'N' },
    { phone: PHONE_B },
    { phone: PHONE_A },
    {
      relationship: 'R2',
    },
  );
  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(server()).toMatchObject({ phone: PHONE_C, notes: 'N', relationship: 'R2' });
  expect(sentSince(from).flat()).not.toContain('phone');
  expect(await local()).toMatchObject({ phone: PHONE_C, sync_state: 'synced' });
});

test('(7) undo mixed with other fields + later archive: only relationship, then archive', async () => {
  const from = await conflict(
    { phone: PHONE_C },
    { phone: PHONE_B },
    { relationship: 'R2' },
    { phone: PHONE_A },
  );
  await store.writeChange('person', 'archive', X, {});
  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(sentSince(from)).toEqual([['relationship'], ['archived_at']]);
  expect(server()).toMatchObject({ phone: PHONE_C, relationship: 'R2' });
  expect(server().archived_at).not.toBeNull();
  expect(await store.ops(X)).toEqual([]);
});

// --- 006 T032b: transactions — Keep mine re-applies absolute values (no doubled amount) ---------

test('006: transaction conflict → Keep mine sends the absolute amount once, server keeps its note', async () => {
  const { fakeTransactions } = jest.requireActual('../../helpers/fakeTransactionsBackend');
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await store.writeChange('transaction', 'create', T, {
    person_id: X,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
  });
  await syncEngine.syncUntilIdle();
  fakeTransactions.bumpBehind(T, { note: 'remote' });
  await store.writeChange('transaction', 'update', T, { amount_minor: 1500 });
  await syncEngine.syncUntilIdle();
  expect((await store.ops(T))[0]?.last_error).toBe('conflict');
  const from = fakeTransactions.updates.length;

  await runSyncIssueAction(qc, store, 'keepMine', T);
  await syncEngine.syncUntilIdle();
  expect(fakeTransactions.rows.get(T)).toMatchObject({ amount_minor: 1500, note: 'remote', version: 3 });
  expect(fakeTransactions.updates.slice(from).map((u: { columns: string[] }) => u.columns)).toEqual([
    ['amount_minor', 'last_op_id'],
  ]);
  expect(await store.get('transaction', T)).toMatchObject({ amount_minor: 1500, note: 'remote', sync_state: 'synced' });
});

test('(8) all queued fields net-unchanged → resolved with no request, local = server', async () => {
  const from = await conflict({ notes: 'N' }, { phone: PHONE_B }, { phone: PHONE_A });
  await keepMine();
  await syncEngine.syncUntilIdle();
  expect(sentSince(from)).toEqual([]);
  expect(await store.ops(X)).toEqual([]);
  expect(await local()).toMatchObject({ phone: PHONE_A, notes: 'N', sync_state: 'synced' });
  expect(await listSyncIssues(store)).toEqual([]);
});
