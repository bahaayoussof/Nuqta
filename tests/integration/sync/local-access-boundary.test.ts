// Security boundary (ADR-026): opening a provisioned account's local data without a valid session
// is local access only. It never authorizes a remote operation: no sync send/pull, no first-time
// pull, no account deletion — until the owner's own server-accepted session exists (and, after a
// rejection, sync stays paused until re-authentication resumes it, T037).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';
import {
  deleteAccountErrorKey,
  deleteAccountMutationOptions,
} from '@/features/auth/useDeleteAccount';
import { loadAccountStore } from '@/features/sync/useAccountStore';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';
import { getSession } from '@/services/auth/authRepository';
import { supabase } from '@/services/auth/supabaseClient';
import {
  closeAccountStore,
  createAccountStore,
  openAccountStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';
import { createPerson, listActivePersons } from '@/services/persons/personsRepository';
import { initializeStore, syncEngine } from '@/services/sync/syncEngine';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-boundary-'));

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb: open } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = open(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
  };
});
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() },
    from: jest.fn(() => {
      throw new Error('remote request');
    }),
    functions: { invoke: jest.fn() },
  },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const authGetSession = supabase.auth.getSession as jest.Mock;
const from = supabase.from as jest.Mock;
const invoke = supabase.functions.invoke as jest.Mock;
const profile = { id: A, email: 'a@x', displayName: 'A' };

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });

/** The app-open flow for A while the server cannot authorize anything. */
async function openAppLocally() {
  const result = await getSession();
  const qc = newClient();
  qc.setQueryData(authSessionQueryOptions.queryKey, result);
  const auth = selectAuthState({ data: result, error: null });
  // Both guards decide on `userId`: the local account enters `(app)`, `(auth)` redirects there.
  expect(resolveRouteGuardDestination(auth.loading, Boolean(auth.userId), false)).toBe('app');
  const loaded = await loadAccountStore(auth.userId!, auth.profile);
  expect(loaded.state).toBe('ready');
  syncEngine.start(loaded.store!, syncEngineOptions(qc, loaded.store!));
  await settle();
  return { qc, store: loaded.store! };
}

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  syncEngine.stop();
  for (const mock of [authGetSession, invoke]) mock.mockReset();
  from.mockClear();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  // A was provisioned earlier on this device.
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  await store.initialize({ person: [], occasion: [] }, profile);
  await closeAccountStore(A);
});

afterEach(async () => {
  syncEngine.stop();
  await closeAccountStore(A);
});

test.each([
  ['offline (token cannot refresh)', () => new AuthRetryableFetchError('Network request failed', 0)],
  ['session rejected', () => new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found')],
])('%s: local reads/writes work; no sync request, no deletion call', async (_case, error) => {
  authGetSession.mockResolvedValue({ data: { session: null }, error: error() });
  const { qc } = await openAppLocally();

  await createPerson({ name: 'Offline', phone: null, relationship: null, notes: null });
  expect((await listActivePersons()).map((p) => p.name)).toEqual(['Offline']);
  syncEngine.trigger();
  await settle();
  await syncEngine.syncUntilIdle();
  expect(from).not.toHaveBeenCalled(); // no send, no pull

  const deletion = await new MutationObserver(qc, deleteAccountMutationOptions(qc))
    .mutate()
    .catch((e: unknown) => e);
  expect(deleteAccountErrorKey(deletion)).toBe('sync:errors.needsConnection');
  expect(invoke).not.toHaveBeenCalled();
});

test('rejected session: even when a session for the same account reappears, sync stays paused (re-authentication resumes it, T037)', async () => {
  authGetSession.mockResolvedValue({
    data: { session: null },
    error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
  });
  const { store } = await openAppLocally();
  await createPerson({ name: 'Queued', phone: null, relationship: null, notes: null });

  authGetSession.mockResolvedValue({ data: { session: { user: { id: A } } }, error: null });
  await syncEngine.syncUntilIdle();
  expect(from).not.toHaveBeenCalled();
  expect((await store.status()).paused).toBe('auth_required');
  expect((await store.status()).unsynchronized).toBe(1); // kept
});

test("another account's session never authorizes this account's sync", async () => {
  authGetSession.mockResolvedValue({
    data: { session: null },
    error: new AuthRetryableFetchError('Network request failed', 0),
  });
  await openAppLocally();
  await createPerson({ name: 'A only', phone: null, relationship: null, notes: null });

  authGetSession.mockResolvedValue({ data: { session: { user: { id: B } } }, error: null });
  await syncEngine.syncUntilIdle();
  expect(from).not.toHaveBeenCalled();
});

test('first-time setup sends no request without the owner’s own session', async () => {
  const db = openNodeSqliteDb();
  const fresh = await createAccountStore(db, B);
  authGetSession.mockResolvedValue({ data: { session: null }, error: null });
  expect(await initializeStore(fresh, { id: B })).toBe('init_needs_connection');
  authGetSession.mockResolvedValue({ data: { session: { user: { id: A } } }, error: null });
  expect(await initializeStore(fresh, { id: B })).toBe('init_failed');
  expect(from).not.toHaveBeenCalled();
  db.close();
});

// --- 005 T032a (SC-005 locally): transactions under local access ---------------------------------

test.each([
  ['offline', () => new AuthRetryableFetchError('Network request failed', 0)],
  ['session rejected', () => new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found')],
])('005 %s: a transaction is recorded locally; no request, held queued', async (_case, error) => {
  authGetSession.mockResolvedValue({ data: { session: null }, error: error() });
  const { store } = await openAppLocally();
  await store.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', {
    person_id: 'p1',
    occasion_id: null,
    direction: 'PAID',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
  });
  expect(await store.list('transaction')).toHaveLength(1);
  await syncEngine.syncUntilIdle();
  expect(from).not.toHaveBeenCalled();
  expect((await store.status()).unsynchronized).toBe(1); // held, counted (sending: holdRule.test)
});

test("005: another account's session never sends this account's transactions", async () => {
  authGetSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('x', 0) });
  const { store } = await openAppLocally();
  await store.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', {
    person_id: 'p1',
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1,
    transaction_date: '2026-12-01',
    note: null,
  });
  authGetSession.mockResolvedValue({ data: { session: { user: { id: B } } }, error: null });
  await syncEngine.syncUntilIdle();
  expect(from).not.toHaveBeenCalled();
});
