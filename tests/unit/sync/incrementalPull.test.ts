// Incremental pull: the first pull of each store after the app starts reads every row; later
// pulls ask only for rows the server changed since the newest one seen (less a 5-minute margin for
// writes that commit late). A discarded change makes the next pull a full one again.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import * as remote from '@/services/sync/remote';
import { createSyncEngine, PULL_OVERLAP_MS } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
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
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OCC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
// Postgres sends microseconds and an offset; the newest of the three rows below.
const NEWEST = '2026-12-01T12:00:00.123456+00:00';
const NEWEST_MS = Date.parse('2026-12-01T12:00:00.123Z');

let db: NodeSqliteDb;
let store: AccountStore;
let engine: ReturnType<typeof createSyncEngine>;
let pullAll: jest.SpyInstance;

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  await AsyncStorage.clear();
  fakePersons.reset();
  fakeOccasions.reset();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
  pullAll = jest.spyOn(remote, 'pullAll');
  fakePersons.seed({ id: P, name: 'Ali', updated_at: '2026-12-01T10:00:00Z' });
  fakeOccasions.seed({ id: OCC, title: 'Wedding', updated_at: NEWEST });
  fakeTransactions.seed({ id: T, person_id: P, updated_at: '2026-12-01T11:00:00Z' });
});

afterEach(() => {
  engine.stop();
  pullAll.mockRestore();
  db.close();
});

const pulledRows = async (call: number) => {
  const result = (await pullAll.mock.results[call]!.value) as remote.PullResult;
  if (result.outcome !== 'ok') throw new Error(result.outcome);
  return result.rows;
};

test('the first pull reads every row and keeps the newest change time', async () => {
  engine.start(store);
  await engine.syncUntilIdle(); // the start's own run, then one more
  expect(pullAll.mock.calls.map(([since]) => since)).toEqual([
    null,
    new Date(NEWEST_MS - PULL_OVERLAP_MS).toISOString(),
  ]);
  expect(await store.pullCursor()).toBe(NEWEST_MS);
  expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([{ id: T }]);
});

test('a later pull asks only for rows changed since then, and gets another device’s edit', async () => {
  engine.start(store);
  await engine.syncUntilIdle();
  fakePersons.bumpBehind(P, { name: 'Ali 2', updated_at: '2026-12-01T13:00:00Z' });

  await engine.syncUntilIdle();
  const since = new Date(NEWEST_MS - PULL_OVERLAP_MS).toISOString();
  expect(pullAll).toHaveBeenLastCalledWith(since);
  expect(fakeTransactions.requests.filter((r) => r.op === 'select').at(-1)?.gte).toBe(since);
  const rows = await pulledRows(pullAll.mock.calls.length - 1);
  // The person changed; the transaction (11:00) is older than the margin, so it is not re-read.
  expect(rows.person.map((r) => r.name)).toEqual(['Ali 2']);
  expect(rows.transaction).toEqual([]);
  expect(await db.getAllAsync('SELECT name FROM persons')).toEqual([{ name: 'Ali 2' }]);
  expect(await store.pullCursor()).toBe(Date.parse('2026-12-01T13:00:00Z'));
});

test('discarding a queued change makes the next pull read every row again', async () => {
  engine.start(store);
  await engine.syncUntilIdle();
  await store.writeChange('person', 'update', P, { notes: 'local' });
  await store.discard(P);
  expect(await store.pullCursor()).toBeNull();

  await engine.syncUntilIdle();
  expect(pullAll).toHaveBeenLastCalledWith(null);
  expect(await store.pullCursor()).toBe(NEWEST_MS);
});

test('after an app restart the first pull is full again, and the cursor never moves back', async () => {
  engine.start(store);
  await engine.syncUntilIdle();
  const later = NEWEST_MS + 60_000;
  await store.setPullCursor(later);
  engine.stop();

  const before = pullAll.mock.calls.length;
  const restarted = createSyncEngine();
  restarted.start(store);
  await restarted.syncUntilIdle();
  restarted.stop();
  expect(pullAll.mock.calls[before]).toEqual([null]);
  expect(await store.pullCursor()).toBe(later);
});
