// ADR-025/026 regression (pre-T047): once the deletion request was sent, no failure proves the
// account still exists — a lost response may follow a completed deletion, and `401` also answers a
// user that is already gone. Sync therefore stays `deletion_pending` (never resumed, never
// downgraded to `auth_required`, never treated as deleted); local data, queue and session stay.
// Only a refusal before any request (no usable session) leaves the pause untouched.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { handleBackendError } from '@/features/auth/routeGuard';
import { acceptSignIn, authSessionQueryOptions } from '@/features/auth/useAuth';
import { deleteAccountMutationOptions } from '@/features/auth/useDeleteAccount';
import { loadAccountStore } from '@/features/sync/useAccountStore';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';
import { type AccountStore, closeAccountStore } from '@/services/local/accountStore';
import { createPerson, listActivePersons } from '@/services/persons/personsRepository';
import { syncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-deletion-'));
let mockSessionUser: string | null = null;
let mockWrites = 0;
const mockInvoke = jest.fn();
const mockSignOut = jest.fn();

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = openNodeSqliteDb(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
    deleteDatabaseAsync: jest.fn(),
  };
});
jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        const builder = (table === 'persons' ? persons : occasions).supabase.from(table);
        const count = (fn: (p: object) => unknown) => (p: object) => {
          mockWrites += 1;
          return fn(p);
        };
        return { ...builder, insert: count(builder.insert), update: count(builder.update) };
      },
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
          error: null,
        }),
        refreshSession: async () => ({ data: {}, error: { message: 'rejected' } }),
        signOut: (...args: unknown[]) => {
          mockSignOut(...args);
          mockSessionUser = null;
          return Promise.resolve({ error: null });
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
const profile = { id: A, email: 'a@x', displayName: 'A' };

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

let qc: QueryClient;
let store: AccountStore;

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  syncEngine.stop();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  fakePersons.reset();
  mockInvoke.mockReset();
  mockSignOut.mockClear();
  mockSessionUser = A;
  fakePersons.signInAs(A);
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  acceptSignIn(qc, { session: { user: { id: A } }, profile } as never);
  const loaded = await loadAccountStore(A, profile);
  store = loaded.store!;
  syncEngine.start(store, syncEngineOptions(qc, store));
  await settle();
  await createPerson({ name: 'Queued', phone: null, relationship: null, notes: null });
  syncEngine.stop(); // keep it queued
  mockWrites = 0;
});

afterEach(async () => {
  syncEngine.stop();
  await settle();
  await closeAccountStore(A);
});

const deleteAccount = () =>
  new MutationObserver(qc, deleteAccountMutationOptions(qc)).mutate().catch((e: unknown) => e);

/** Data, queue and session stay; sync stays `deletion_pending`; nothing is sent afterwards. */
async function expectUncertain() {
  expect(await store.status()).toMatchObject({ paused: 'deletion_pending', unsynchronized: 1 });
  expect((await listActivePersons()).map((p) => p.name)).toEqual(['Queued']);
  expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
  expect(mockSignOut).not.toHaveBeenCalled();
  syncEngine.start(store, syncEngineOptions(qc, store));
  await syncEngine.syncUntilIdle();
  expect(mockWrites).toBe(0);
}

test.each([
  [
    'lost response after the server deleted the account',
    () => new FunctionsFetchError(new TypeError('Network request failed')),
    'network',
  ],
  [
    'server failure (5xx)',
    () => new FunctionsHttpError(new Response('{}', { status: 500 })),
    'server_error',
  ],
])('%s → stays deletion_pending', async (_c, error, category) => {
  mockInvoke.mockResolvedValue({ data: null, error: error() });
  expect(await deleteAccount()).toMatchObject({ category });
  await expectUncertain();
});

test('401 (bad token, or a user already gone) → stays deletion_pending, never downgraded by the auth handler', async () => {
  mockInvoke.mockResolvedValue({
    data: null,
    error: new FunctionsHttpError(new Response('{}', { status: 401 })),
  });
  const error = await deleteAccount();
  expect(error).toMatchObject({ category: 'invalid_session' });
  await handleBackendError(qc, error); // the global handler runs on this error too
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({
    session: null,
    profile,
  });
  await expectUncertain();
});

test('sync already paused auth_required → escalates to deletion_pending and stays there', async () => {
  await store.pauseSync('auth_required');
  mockInvoke.mockResolvedValue({
    data: null,
    error: new FunctionsFetchError(new TypeError('Network request failed')),
  });
  await deleteAccount();
  await expectUncertain();
});

test('refused before any request (no usable session) → nothing sent, pause untouched', async () => {
  qc.setQueryData(authSessionQueryOptions.queryKey, { session: null, profile } as never);
  expect(await deleteAccount()).toMatchObject({ category: 'network' });
  expect(mockInvoke).not.toHaveBeenCalled();
  expect((await store.status()).paused).toBeNull();
});
