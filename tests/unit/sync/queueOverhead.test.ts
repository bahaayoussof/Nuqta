// Offline queue catch-up cost: ops are still sent one at a time in queue order (sync-protocol "one
// op in flight"), but each send no longer re-reads the whole status twice for the pause check, and
// the status shown on screen is re-read at most every 250 ms during a run (plus once at its end).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { createAccountStore, type StoreStatus } from '@/services/local/accountStore';
import type { Db } from '@/services/local/db';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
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
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const QUEUED = 40;
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;

let db: NodeSqliteDb;
let statements: string[] = [];

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  await AsyncStorage.clear();
  fakePersons.reset();
  fakeOccasions.reset();
  db = openNodeSqliteDb();
  statements = [];
});

afterEach(() => db.close());

/** Every statement the store runs, inside its transactions or not. */
function counted(inner: Db): Db {
  const wrap = (target: Db): Db => ({
    ...target,
    getAllAsync: (sql, params) => {
      statements.push(sql);
      return target.getAllAsync(sql, params);
    },
    runAsync: (sql, params) => {
      statements.push(sql);
      return target.runAsync(sql, params);
    },
    withExclusiveTransactionAsync: (fn) =>
      target.withExclusiveTransactionAsync((tx) => fn(wrap(tx))),
  });
  return wrap(inner);
}

test(`${QUEUED} queued creates: sent in order, with fewer reads per send and few status reads`, async () => {
  const store = await createAccountStore(counted(db), 'user-a');
  for (let n = 1; n <= QUEUED; n += 1) {
    await store.writeChange('person', 'create', id(n), { name: `P${n}` });
  }
  const onStatus = jest.fn<void, [StoreStatus]>();
  const engine = createSyncEngine();
  statements = [];
  engine.start(store, { onStatus });
  await engine.syncUntilIdle();
  engine.stop();

  expect([...fakePersons.rows.keys()]).toEqual(Array.from({ length: QUEUED }, (_, i) => id(i + 1)));
  expect(onStatus.mock.calls.at(-1)![0]).toMatchObject({ pending: 0, inFlight: 0, blocked: 0 });

  const perSend = statements.length / QUEUED;
  const statusReads = statements.filter((s) => /GROUP BY state/.test(s)).length;
  // Measured for 40 sends. Before: 20.35 statements per send, 134 full status reads, 44 status
  // updates. After: 12.95, 6 and 4.
  expect(perSend).toBeLessThan(14);
  expect(statusReads).toBeLessThan(10);
  expect(onStatus.mock.calls.length).toBeLessThan(10);
});
