// T017: sync loop (contracts/sync-protocol.md §Sync loop) over a real local store + fake backend.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import * as remote from '@/services/sync/remote';
import { createSyncEngine, initializeStore } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

let mockSessionUser: string | null = 'user-a';
/** Runs when a request is built, i.e. after the gate let it through — "while in flight". */
let mockOnRequest: ((table: string) => void | Promise<void>) | null = null;

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        void mockOnRequest?.(table);
        return table === 'persons' ? persons.supabase.from(table) : occasions.supabase.from(table);
      },
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
          error: null,
        }),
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
const Q = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };

let db: NodeSqliteDb;
let store: AccountStore;
let engine: ReturnType<typeof createSyncEngine>;
let appState = 'active';

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => appState, configurable: true });
});

beforeEach(async () => {
  await AsyncStorage.clear();
  fakePersons.reset();
  fakeOccasions.reset();
  mockSessionUser = 'user-a';
  mockOnRequest = null;
  appState = 'active';
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
});

afterEach(() => {
  engine.stop();
  db.close();
});

const outbox = () => db.getAllAsync('SELECT * FROM outbox');

test('006: pull failure on page 3 of transactions → applyPull / initialize never called, store unchanged', async () => {
  fakePersons.seed({ id: P, name: 'Ali' });
  for (const n of [1, 2, 3, 4, 5]) fakeTransactions.seed({ id: `t-${n}`, person_id: P });
  fakeTransactions.setMaxRows(2);
  // Every pull: transactions pages 1–2 arrive, page 3 fails.
  let txRequests = 0;
  mockOnRequest = (table) => {
    if (table === 'transactions' && ++txRequests % 3 === 0) fakeTransactions.failNext('server_error');
  };
  const applyPull = jest.spyOn(store, 'applyPull');
  engine.start(store);
  await engine.syncUntilIdle();
  engine.stop();
  expect(applyPull).not.toHaveBeenCalled();
  expect(await db.getAllAsync('SELECT id FROM persons UNION ALL SELECT id FROM transactions')).toEqual([]);

  const initialize = jest.spyOn(store, 'initialize');
  expect(await initializeStore(store, { id: 'user-a' })).toBe('init_failed');
  expect(initialize).not.toHaveBeenCalled();
  expect(await store.isInitialized()).toBe(false);
});

test('006: markInFlight → false (op removed meanwhile) ⇒ 0 requests for that op', async () => {
  await store.writeChange('person', 'create', P, person);
  const send = jest.spyOn(remote, 'sendOp');
  // The op is discarded after `nextOps` returned it, before it goes in flight.
  const real = store.markInFlight;
  jest.spyOn(store, 'markInFlight').mockImplementation(async (op) => {
    await store.discard(op.entity_id);
    return real(op);
  });
  engine.start(store);
  await engine.syncUntilIdle();
  expect(store.markInFlight).toHaveBeenCalledTimes(1);
  expect(fakePersons.rows.size).toBe(0);
  expect(send).not.toHaveBeenCalled(); // 0 requests for the op (only pulls ran)
  expect(await outbox()).toEqual([]);
  send.mockRestore();
});

test('drains ops per record in order, confirms, then pulls', async () => {
  await store.writeChange('person', 'create', P, person);
  await store.writeChange('person', 'update', P, { phone: '01012345678' });
  await store.writeChange('person', 'archive', P, {});
  fakePersons.seed({ id: Q, name: 'From server' });
  const onChange = jest.fn();
  engine.start(store, { onChange });
  await engine.syncUntilIdle();

  expect(await outbox()).toEqual([]);
  expect(fakePersons.rows.get(P)).toMatchObject({ phone: '01012345678', version: 3 });
  expect(fakePersons.rows.get(P)?.archived_at).not.toBeNull();
  expect(await store.get('person', P)).toMatchObject({ server_version: 3, sync_state: 'synced' });
  expect(await store.get('person', Q)).toMatchObject({ name: 'From server' }); // pulled
  expect(onChange).toHaveBeenCalled();
});

test('a pull that writes nothing does not report a data change (no list refetch)', async () => {
  fakePersons.seed({ id: Q, name: 'From server' });
  const onChange = jest.fn();
  engine.start(store, { onChange });
  await engine.syncUntilIdle();
  expect(onChange).toHaveBeenCalledTimes(1); // first pull wrote Q

  onChange.mockClear();
  await engine.syncUntilIdle(); // same rows, same versions → nothing written
  expect(await store.get('person', Q)).toMatchObject({ name: 'From server' });
  expect(onChange).not.toHaveBeenCalled();

  fakePersons.seed({ id: P, name: 'New on server' });
  await engine.syncUntilIdle(); // a new server row → written → refetch
  expect(await store.get('person', P)).toMatchObject({ name: 'New on server' });
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('never sends while the session belongs to another account', async () => {
  await store.writeChange('person', 'create', P, person);
  mockSessionUser = 'user-b';
  engine.start(store);
  await engine.syncUntilIdle();
  expect(fakePersons.rows.size).toBe(0);
  expect(fakePersons.supabase.from).not.toHaveBeenCalled();
  expect(await outbox()).toHaveLength(1);
});

test('no session → nothing sent; paused store → nothing sent', async () => {
  await store.writeChange('person', 'create', P, person);
  mockSessionUser = null;
  engine.start(store);
  await engine.syncUntilIdle();
  mockSessionUser = 'user-a';
  await store.pauseSync('auth_required');
  await engine.syncUntilIdle();
  expect(fakePersons.supabase.from).not.toHaveBeenCalled();
  expect(await outbox()).toHaveLength(1);
});

test('rejected session during sync → auth_required pause, op kept pending, local data kept', async () => {
  await store.writeChange('person', 'create', P, person);
  await store.writeChange('person', 'create', Q, person);
  fakePersons.failNext('unauthorized');
  engine.start(store);
  await engine.syncUntilIdle();
  expect((await store.status()).paused).toBe('auth_required');
  expect(fakePersons.rows.size).toBe(0);
  expect((await store.status()).unsynchronized).toBe(2);
  expect(await store.list('person')).toHaveLength(2);
});

test('backgrounded → no run; trigger on active', async () => {
  await store.writeChange('person', 'create', P, person);
  appState = 'background';
  engine.start(store);
  await engine.syncUntilIdle();
  expect(fakePersons.rows.size).toBe(0);
  appState = 'active';
  await engine.syncUntilIdle();
  expect(fakePersons.rows.size).toBe(1);
});

test('network failure → retry scheduled, op kept; recovers on next run', async () => {
  await store.writeChange('person', 'create', P, person);
  fakePersons.failNext('network');
  engine.start(store); // first run: network failure → op kept pending with backoff
  await engine.syncUntilIdle(); // ignores the backoff → confirmed
  const log = await db.getAllAsync<{ outcome: string }>(
    "SELECT outcome FROM sync_log WHERE kind = 'create' ORDER BY id",
  );
  expect(log.map((l) => l.outcome)).toEqual(['network', 'confirmed']);
  expect(await outbox()).toEqual([]);
});

test('blocked op does not stop other records', async () => {
  await store.writeChange('person', 'create', P, { ...person, name: ' bad ' });
  await store.writeChange('person', 'create', Q, person);
  engine.start(store);
  await engine.syncUntilIdle();
  expect(fakePersons.rows.has(Q)).toBe(true);
  expect(await store.get('person', P)).toMatchObject({ sync_state: 'blocked' });
});

describe('response arriving after the identity changed (in-flight requests)', () => {
  test('sign-out while a create is in flight → result dropped, op pending, loop stops; resent once later', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('person', 'create', Q, person);
    mockOnRequest = () => {
      mockOnRequest = null;
      mockSessionUser = null; // the request already left with user-a's token
    };
    engine.start(store);
    await engine.syncUntilIdle();

    expect(fakePersons.rows.has(P)).toBe(true); // the server applied it
    expect(fakePersons.rows.has(Q)).toBe(false); // nothing else sent after sign-out
    expect(await store.get('person', P)).toMatchObject({ sync_state: 'pending', server_version: null });
    expect((await outbox()).map((o: { state: string }) => o.state)).toEqual(['pending', 'pending']);

    mockSessionUser = 'user-a'; // same account signs in again
    await engine.syncUntilIdle();
    expect(await outbox()).toEqual([]);
    expect(fakePersons.rows.size).toBe(2); // resend of P was idempotent
  });

  test('session switches to another account just before the request → no row anywhere, op not blocked', async () => {
    await store.writeChange('person', 'create', P, person);
    mockOnRequest = () => {
      mockOnRequest = null;
      mockSessionUser = 'user-b';
      fakePersons.signInAs('user-b'); // request carries user-b's token
    };
    engine.start(store);
    await engine.syncUntilIdle();

    expect(fakePersons.rows.size).toBe(0); // RLS rejected the named owner
    expect((await outbox())[0]).toMatchObject({ state: 'pending' });
    expect(await store.get('person', P)).toMatchObject({ sync_state: 'pending' });
  });

  test("pull answered under another account → rows never written into this account's store", async () => {
    fakePersons.signInAs('user-b');
    fakePersons.seed({ id: Q, name: 'B only' });
    fakePersons.signInAs('user-a');
    mockOnRequest = () => {
      mockOnRequest = null;
      mockSessionUser = 'user-b';
      fakePersons.signInAs('user-b');
    };
    const onChange = jest.fn();
    engine.start(store, { onChange });
    await engine.syncUntilIdle();

    expect(await store.get('person', Q)).toBeNull();
    expect(await store.list('person')).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('account switch (stop + start) while in flight → old result dropped, new store gets its own run', async () => {
    const dbB = openNodeSqliteDb();
    const storeB = await createAccountStore(dbB, 'user-b');
    await store.writeChange('person', 'create', P, person);
    await storeB.writeChange('person', 'create', Q, { ...person, name: 'Bea' });
    mockOnRequest = () => {
      mockOnRequest = null;
      engine.stop();
      mockSessionUser = 'user-b';
      fakePersons.signInAs('user-b');
      engine.start(storeB);
    };
    engine.start(store);
    await engine.syncUntilIdle();
    await engine.syncUntilIdle();

    expect(await store.get('person', P)).toMatchObject({ sync_state: 'pending' });
    expect(await store.get('person', Q)).toBeNull(); // nothing of B in A
    expect(await storeB.get('person', P)).toBeNull(); // nothing of A in B
    expect(await storeB.get('person', Q)).toMatchObject({ sync_state: 'synced' });
    expect(fakePersons.rows.get(Q)?.user_id).toBe('user-b');
    expect(fakePersons.rows.has(P)).toBe(false);
    dbB.close();
  });

  test('sync paused while in flight → the confirmed result is recorded, nothing more is sent, pause kept', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('person', 'create', Q, person);
    mockOnRequest = () => {
      mockOnRequest = null;
      void store.pauseSync('auth_required');
    };
    engine.start(store);
    await engine.syncUntilIdle();

    expect(await store.get('person', P)).toMatchObject({ sync_state: 'synced' });
    expect(fakePersons.rows.has(Q)).toBe(false);
    expect((await store.status()).paused).toBe('auth_required');
    expect(await store.list('person')).toHaveLength(2); // local data untouched
  });
});

test('stop() ends the loop: no request after stop', async () => {
  await store.writeChange('person', 'create', P, person);
  engine.start(store);
  engine.stop();
  await engine.syncUntilIdle();
  await new Promise((r) => setTimeout(r, 10));
  expect(fakePersons.rows.size).toBe(0);
});
