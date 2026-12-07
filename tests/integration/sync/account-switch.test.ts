// T033 security boundary (user risk #2): a response delayed across sign-out and another account's
// sign-in never mutates the new account's store, never clears the wrong queue, never restarts sync
// for the old account; every sign-out / switch path stops the engine before the identity changes.
// Real lifecycle functions (signOutAndClearCache, loadAccountStore, syncEngine singleton) over
// node:sqlite files and the fake backends.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { authSessionQueryOptions, signOutAndClearCache } from '@/features/auth/useAuth';
import { deleteAccountMutationOptions } from '@/features/auth/useDeleteAccount';
import { loadAccountStore, noteExplicitSignIn } from '@/features/sync/useAccountStore';
import { checkDeletion, useDeletionNotices } from '@/features/sync/useDeletionCheck';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';
import { closeAccountStore, openAccountStore } from '@/services/local/accountStore';
import { createPerson } from '@/services/persons/personsRepository';
import { syncEngine } from '@/services/sync/syncEngine';
import { FunctionsFetchError } from '@supabase/supabase-js';
import { MutationObserver } from '@tanstack/react-query';

import { fakePersons } from '../../helpers/fakePersonsBackend';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-switch-'));
let mockSessionUser: string | null = null;
/** Inserts are held until released, to put a response "in flight" across identity changes. */
const mockHeld: (() => void)[] = [];
let mockHoldInserts = false;
let mockSends = 0;
const mockInvoke = jest.fn();

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const fs = jest.requireActual('node:fs');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = openNodeSqliteDb(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
    deleteDatabaseAsync: async (name: string) => fs.rmSync(path.join(mockDir, name)),
  };
});
jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  const hold = (query: object): object => {
    const proxy: object = new Proxy(query, {
      get(target: Record<string | symbol, unknown>, key) {
        if (key === 'then') {
          return (ok: never, fail: never) =>
            new Promise<void>((resolve) => mockHeld.push(resolve)).then(() =>
              (target as unknown as PromiseLike<unknown>).then(ok, fail),
            );
        }
        const value = target[key];
        return typeof value === 'function'
          ? (...args: unknown[]) => {
              (value as (...a: unknown[]) => unknown).apply(target, args);
              return proxy;
            }
          : value;
      },
    });
    return proxy;
  };
  return {
    supabase: {
      from: (table: string) => {
        const builder = (table === 'persons' ? persons : occasions).supabase.from(table);
        return {
          ...builder,
          insert: (payload: object) => {
            mockSends += 1;
            return mockHoldInserts ? hold(builder.insert(payload)) : builder.insert(payload);
          },
        };
      },
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
          error: null,
        }),
        refreshSession: async () => ({ data: {}, error: { message: 'rejected' } }),
        signOut: async () => {
          mockSessionUser = null;
          return { error: null };
        },
      },
      functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    },
  };
});
jest.mock('expo-crypto', () => {
  const crypto = jest.requireActual('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    getRandomBytes: (n: number) => crypto.randomBytes(n),
    digestStringAsync: async (_: string, s: string) =>
      crypto.createHash('sha256').update(s).digest('hex'),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  };
});
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const profileOf = (id: string) => ({ id, email: `${id}@x`, displayName: id });
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

// gcTime Infinity: no garbage-collection timers left running after the suite.
const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

/** Sign-in of `userId` as the app does it: session, cache entry, store ready, engine started. */
async function signIn(userId: string, qc: QueryClient) {
  mockSessionUser = userId;
  fakePersons.signInAs(userId);
  qc.setQueryData(authSessionQueryOptions.queryKey, {
    session: { user: { id: userId } },
    profile: profileOf(userId),
  } as never);
  const loaded = await loadAccountStore(userId, profileOf(userId));
  expect(loaded.state).toBe('ready');
  syncEngine.start(loaded.store!, syncEngineOptions(qc, loaded.store!));
  await settle();
  return loaded.store!;
}

async function outboxOf(userId: string) {
  const { store } = await openAccountStore(userId);
  const ops = await store.nextOps(Number.MAX_SAFE_INTEGER);
  const status = await store.status();
  const list = await store.list('person');
  await closeAccountStore(userId);
  return { ops, status, names: list.map((p) => p.name) };
}

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  syncEngine.stop();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  fakePersons.reset();
  mockHeld.length = 0;
  mockHoldInserts = false;
  mockSessionUser = null;
  mockInvoke.mockReset();
});

afterEach(async () => {
  syncEngine.stop();
  while (mockHeld.length) mockHeld.shift()!();
  await settle();
  await closeAccountStore(A);
  await closeAccountStore(B);
});

test("A's delayed response after sign-out + B's sign-in: B's store and queue untouched, A not resumed", async () => {
  const qc = newClient();
  await signIn(A, qc);

  mockHoldInserts = true;
  const a = await createPerson(person('A only'));
  syncEngine.trigger();
  await settle();
  expect(mockHeld).toHaveLength(1); // A's create is in flight

  await signOutAndClearCache(qc); // stops the engine, A's store becomes inactive
  const storeB = await signIn(B, qc);
  const b = await createPerson(person('B only'));
  syncEngine.trigger();
  await settle();
  expect(mockHeld).toHaveLength(1); // B's run waits for the old run; nothing of B sent yet

  mockHeld.shift()!(); // A's response finally arrives
  await settle();

  // B: its record and its queued op (same seq 1 as A's op) are intact.
  expect(await storeB.get('person', a.id)).toBeNull();
  const bOps = await storeB.nextOps(Number.MAX_SAFE_INTEGER);
  expect((await storeB.status()).unsynchronized).toBe(1);
  expect(await storeB.get('person', b.id)).toMatchObject({ name: 'B only' });
  expect(bOps.length + (await storeB.status()).inFlight).toBe(1);
  expect(mockHeld).toHaveLength(1); // the new run is B's, sending B's op

  mockHeld.shift()!();
  await settle();
  expect(await storeB.get('person', b.id)).toMatchObject({ sync_state: 'synced' });
  expect(fakePersons.rows.get(b.id)?.user_id).toBe(B);

  // A: nothing of A was sent under B, and A's op is still queued in A's own store.
  expect([...fakePersons.rows.values()].some((r) => r.user_id === B && r.id === a.id)).toBe(false);
  syncEngine.stop();
  const aState = await outboxOf(A);
  expect(aState.names).toEqual(['A only']);
  expect(aState.status.unsynchronized).toBe(1);
  expect(aState.status.paused).toBeNull();
});

test('every sign-out / switch / deletion path stops the engine before the identity changes', async () => {
  const qc = newClient();
  await signIn(A, qc);
  const stop = jest.spyOn(syncEngine, 'stop');
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  const removeItem = jest.spyOn(AsyncStorage, 'removeItem');
  // The AsyncStorage mock's methods are already jest.fn: drop calls made before this point.
  for (const spy of [stop, setItem, removeItem]) spy.mockClear();

  // Sign-out: stop happens before the current-account key is cleared and the session ends.
  await signOutAndClearCache(qc);
  const clearedActive = removeItem.mock.invocationCallOrder[0]!;
  expect(stop.mock.invocationCallOrder[0]!).toBeLessThan(clearedActive);
  expect(mockSessionUser).toBeNull();

  // Account switch (sign-in of B): stop before the current local account changes.
  stop.mockClear();
  setItem.mockClear();
  mockSessionUser = B;
  fakePersons.signInAs(B);
  await loadAccountStore(B, profileOf(B));
  const activeWrite = setItem.mock.calls.findIndex(([key]) => key === 'nuqta.activeLocalAccount');
  expect(stop.mock.invocationCallOrder[0]!).toBeLessThan(
    setItem.mock.invocationCallOrder[activeWrite]!,
  );

  // Account deletion: sync is paused before the call (which signs out inside), stopped after.
  qc.setQueryData(authSessionQueryOptions.queryKey, {
    session: { user: { id: B } },
    profile: profileOf(B),
  } as never);
  let pausedDuringCall: unknown = 'not called';
  mockInvoke.mockImplementation(async () => {
    const { store } = await openAccountStore(B);
    pausedDuringCall = (await store.status()).paused;
    mockSessionUser = null;
    return { data: {}, error: null };
  });
  stop.mockClear();
  await new MutationObserver(qc, deleteAccountMutationOptions(qc)).mutate();
  expect(pausedDuringCall).toBe('deletion_pending');
  expect(stop).toHaveBeenCalled();
  expect(readdirSync(mockDir)).toContain(`nuqta-${B}.db`); // data kept (keep/remove is T047)
});

// T062/T063 (A12): the deletion outcome through the real mutation, status check and engine.
describe('deletion reconciliation', () => {
  const realFetch = global.fetch;
  const statusAnswers = (...answers: (string | 'lost')[]) => {
    global.fetch = jest.fn(async () => {
      const answer = answers.shift();
      if (answer === 'lost' || answer === undefined) throw new TypeError('Network request failed');
      return new Response(JSON.stringify({ status: answer }), { status: 200 });
    }) as unknown as typeof fetch;
  };
  const lostDelete = () =>
    mockInvoke.mockResolvedValue({ data: null, error: new FunctionsFetchError('lost') });
  const startDeletion = (qc: QueryClient) =>
    new MutationObserver(qc, deleteAccountMutationOptions(qc)).mutate().catch(() => undefined);
  /** Kill + reopen, then every send trigger the app has. */
  const restartAndForeground = async (qc: QueryClient, userId: string) => {
    syncEngine.stop();
    await closeAccountStore(userId);
    const store = await signIn(userId, qc);
    await checkDeletion(qc);
    syncEngine.trigger();
    await settle();
    return store;
  };

  beforeEach(() => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://dev.example';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    mockSends = 0;
    useDeletionNotices.getState().set({ confirmed: false, notCompleted: false });
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  test('lost response: stays pending and sends nothing through lost/unknown answers, restart and foreground; then completed', async () => {
    const qc = newClient();
    await signIn(A, qc);
    syncEngine.stop();
    await createPerson(person('queued'));

    lostDelete();
    await startDeletion(qc);
    statusAnswers('lost', 'unknown', 'unknown');
    for (const expected of ['offline', 'unknown'] as const) {
      await expect(checkDeletion(qc)).resolves.toBe(expected);
    }

    const store = await restartAndForeground(qc, A);
    expect((await store.status()).paused).toBe('deletion_pending');
    expect((await store.status()).unsynchronized).toBe(1);
    expect(mockSends).toBe(0);

    statusAnswers('completed');
    await expect(checkDeletion(qc)).resolves.toBe('completed');
    expect((await store.status()).paused).toBe('account_deleted');
    expect(useDeletionNotices.getState().confirmed).toBe(true);
    expect(mockSends).toBe(0);
    expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
  });

  test('retry reuses the stored request; a late 200 confirms', async () => {
    const qc = newClient();
    const store = await signIn(A, qc);
    lostDelete();
    await startDeletion(qc);
    const first = await store.deletionRequest();

    mockInvoke.mockResolvedValue({ data: { deleted: true }, error: null });
    await startDeletion(qc);
    const [lost, confirmed] = mockInvoke.mock.calls.map(([, options]) => options.body);
    expect(confirmed).toEqual(lost);
    expect(lost.request_id).toBe(first?.requestId);
    expect((await store.status()).paused).toBe('account_deleted');
  });

  test('not_completed: only this resumes the queue, for the same account', async () => {
    const qc = newClient();
    const store = await signIn(A, qc);
    syncEngine.stop();
    await createPerson(person('queued'));
    lostDelete();
    await startDeletion(qc);

    statusAnswers('not_completed');
    await expect(checkDeletion(qc)).resolves.toBe('not_completed');
    expect((await store.status()).paused).toBeNull();
    expect(useDeletionNotices.getState().notCompleted).toBe(true);

    await closeAccountStore(A);
    await signIn(A, qc);
    await syncEngine.syncUntilIdle();
    expect(mockSends).toBe(1);
  });

  test('ordinary same-account sign-in never clears the pause or resumes the queue', async () => {
    const qc = newClient();
    await signIn(A, qc);
    syncEngine.stop();
    await createPerson(person('queued'));
    lostDelete();
    await startDeletion(qc);
    statusAnswers('unknown');

    noteExplicitSignIn(A);
    const store = await restartAndForeground(qc, A);
    expect((await store.status()).paused).toBe('deletion_pending');
    expect(await store.deletionRequest()).not.toBeNull();
    expect(mockSends).toBe(0);
  });

  test("a deleted account's queue is never sent to another account, kept or reconciled inactive", async () => {
    const qc = newClient();
    await signIn(A, qc);
    syncEngine.stop();
    await createPerson(person('A queued'));
    lostDelete();
    await startDeletion(qc);

    // B signs in while A is uncertain; A is reconciled as an inactive store.
    await signOutAndClearCache(qc);
    const storeB = await signIn(B, qc);
    await syncEngine.syncUntilIdle();
    statusAnswers('completed');
    await checkDeletion(qc);
    expect(mockSends).toBe(0);

    const b = await createPerson(person('B own'));
    await syncEngine.syncUntilIdle();
    expect(mockSends).toBe(1);
    expect(await storeB.get('person', b.id)).toMatchObject({ name: 'B own' });
    expect([...fakePersons.rows.values()].map((r) => r.name)).toEqual(['B own']);

    const a = await outboxOf(A);
    expect(a.status.paused).toBe('account_deleted');
    expect(a.status.unsynchronized).toBe(1);
    expect(a.names).toEqual(['A queued']);
  });
});

// --- 005 T081 (FR-026 local, US5 #5) -------------------------------------------------------------

// 006: transactions now sync, so A's transaction is sent under A's identity only (was: held).
test("005: account switch never shows or sends another account's transactions; switching back restores them", async () => {
  const { fakeTransactions } = jest.requireActual('../../helpers/fakeTransactionsBackend');
  const qc = newClient();
  const storeA = await signIn(A, qc);
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const PA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await storeA.writeChange('person', 'create', PA, person('A person'));
  await storeA.writeChange('transaction', 'create', T, {
    person_id: PA,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 700,
    transaction_date: '2026-12-01',
    note: null,
  });
  syncEngine.trigger();
  await settle();

  await signOutAndClearCache(qc);
  const storeB = await signIn(B, qc);
  syncEngine.trigger();
  await settle();
  expect(await storeB.get('transaction', T)).toBeNull();
  expect(await storeB.list('transaction')).toEqual([]);
  expect((await storeB.status()).unsynchronized).toBe(0);

  await signOutAndClearCache(qc);
  const back = await signIn(A, qc);
  expect(await back.get('transaction', T)).toMatchObject({ amount_minor: 700, sync_state: 'synced' });
  expect(await back.ops(T)).toEqual([]);
  expect([...fakeTransactions.rows.values()].map((r: { id: string; user_id: string }) => [r.id, r.user_id])).toEqual([[T, A]]);
});
