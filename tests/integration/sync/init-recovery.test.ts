// T018 (US6): first-time setup is online and all-or-nothing. expo-sqlite is replaced by node:sqlite
// files in a temp directory (as in storeFiles.test.ts); the server is the fake backends.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadAccountStore } from '@/features/sync/useAccountStore';
import {
  closeAccountStore,
  createAccountStore,
  getActiveLocalAccount,
  openAccountStore,
  requireCurrentStore,
} from '@/services/local/accountStore';
import type { Db } from '@/services/local/db';
import { initializeStore } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-init-'));
let mockSessionUser: string | null = null;
let mockOnRequest: (() => void) | null = null;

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
jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        mockOnRequest?.();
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

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const profile = { id: A, displayName: 'Ali' };

/** Server state of A: one active + one archived of each entity. */
function seedServer() {
  fakePersons.signInAs(A);
  fakeOccasions.signInAs(A);
  fakePersons.seed({ name: 'Active person' });
  fakePersons.seed({ name: 'Archived person', archived_at: '2026-10-01T00:00:00Z' });
  fakeOccasions.seed({ title: 'Active occasion' });
  fakeOccasions.seed({ title: 'Archived occasion', archived_at: '2026-10-01T00:00:00Z' });
}

async function localState(userId: string) {
  const { store, initialized } = await openAccountStore(userId);
  const persons = (await store.list('person')).length;
  const occasions = (await store.list('occasion')).length;
  const profileJson = await store.profile();
  await closeAccountStore(userId);
  return { initialized, persons, occasions, profile: profileJson };
}

beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  fakePersons.reset();
  fakeOccasions.reset();
  mockSessionUser = A;
  mockOnRequest = null;
  seedServer();
});

afterEach(async () => {
  await closeAccountStore(A);
  await closeAccountStore(B);
});

test('pull fails (server) → init_failed, nothing marked initialized, no rows, no current store', async () => {
  fakeOccasions.failNext('server_error'); // persons already fetched, occasions fail
  const loaded = await loadAccountStore(A, profile);
  expect(loaded).toEqual({ store: null, state: 'init_failed', canRebuild: false });
  expect(() => requireCurrentStore()).toThrow();
  await closeAccountStore(A);
  expect(await localState(A)).toEqual({ initialized: false, persons: 0, occasions: 0, profile: null });
});

test('offline and never initialized → init_needs_connection; local store stays empty', async () => {
  fakePersons.failNext('network');
  expect((await loadAccountStore(A, profile)).state).toBe('init_needs_connection');
  fakePersons.failNext('timeout');
  expect((await loadAccountStore(A, profile)).state).toBe('init_needs_connection');
  await closeAccountStore(A);
  expect((await localState(A)).initialized).toBe(false);
});

test('crash inside the init transaction → nothing committed', async () => {
  const raw = openNodeSqliteDb();
  const crashing: Db = {
    ...raw,
    withExclusiveTransactionAsync: (fn) =>
      raw.withExclusiveTransactionAsync((tx) =>
        fn({
          ...tx,
          runAsync: (sql, params) => {
            if (sql.includes('initialized_at')) throw new Error('process killed');
            return tx.runAsync(sql, params);
          },
        }),
      ),
  };
  const store = await createAccountStore(crashing, A);
  await expect(initializeStore(store, profile)).rejects.toThrow('process killed');
  expect(await store.isInitialized()).toBe(false);
  expect(await raw.getAllAsync('SELECT id FROM persons')).toEqual([]);
  expect(await raw.getAllAsync('SELECT id FROM occasions')).toEqual([]);
  expect(await store.profile()).toBeNull();
  raw.close();
});

test('retry after a failure completes with every active and archived row and the profile', async () => {
  fakePersons.failNext('network');
  expect((await loadAccountStore(A, profile)).state).toBe('init_needs_connection');

  const loaded = await loadAccountStore(A, profile);
  expect(loaded.state).toBe('ready');
  expect(requireCurrentStore()).toBe(loaded.store);
  expect(await getActiveLocalAccount()).toBe(A);
  const store = loaded.store!;
  for (const row of fakePersons.rows.values()) {
    expect(await store.get('person', row.id)).toMatchObject({ name: row.name, sync_state: 'synced' });
  }
  for (const row of fakeOccasions.rows.values()) {
    expect(await store.get('occasion', row.id)).toMatchObject({ title: row.title });
  }
  expect(await store.list('person')).toHaveLength(1); // archived kept locally, not listed
  expect(await store.profile()).toEqual(profile);
});

test('already initialized → opens without any request (offline app open)', async () => {
  expect((await loadAccountStore(A, profile)).state).toBe('ready');
  await closeAccountStore(A);
  fakePersons.failNext('network');
  fakePersons.supabase.from.mockClear();
  expect((await loadAccountStore(A, profile)).state).toBe('ready');
  expect(fakePersons.supabase.from).not.toHaveBeenCalled();
});

test('session changed to another account during the pull → nothing written', async () => {
  const store = await createAccountStore(openNodeSqliteDb(), A);
  mockOnRequest = () => {
    mockSessionUser = B; // the answer arrives after the switch
  };
  expect(await initializeStore(store, profile)).toBe('init_failed');
  expect(await store.isInitialized()).toBe(false);
  expect(await store.list('person')).toEqual([]);
});

test('signing in with another account opens its own store; the previous one becomes inactive', async () => {
  expect((await loadAccountStore(A, profile)).state).toBe('ready');
  fakePersons.signInAs(B);
  fakeOccasions.signInAs(B);
  mockSessionUser = B;
  const loadedB = await loadAccountStore(B, { id: B });
  expect(loadedB.state).toBe('ready');
  expect(await loadedB.store!.list('person')).toEqual([]); // nothing of A
  expect(requireCurrentStore().userId).toBe(B);
  expect(JSON.parse((await AsyncStorage.getItem('nuqta.lockedStores'))!)).toEqual([
    { userId: A, inactiveSince: expect.any(Number) },
  ]);
  expect(readdirSync(mockDir)).toEqual(expect.arrayContaining([`nuqta-${A}.db`])); // kept
});
