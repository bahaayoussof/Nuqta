// T066 (A13 #1–#6; #7–#10 need T068, gated): inactive data stays isolated and leaves only by an
// explicit removal, for that id only.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  closeAccountStore,
  completePendingRemovals,
  getActiveLocalAccount,
  listInactiveStores,
  openAccountStore,
  removeInactiveStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-inactive-'));
const mockSignOut = jest.fn(async () => ({ error: null }));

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
// 007: removal and schema detection reach the store files through expo-file-system.
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: mockB } } } }),
      signOut: (...args: unknown[]) => mockSignOut(...(args as [])),
    },
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const mockB = '22222222-2222-4222-8222-222222222222';
const R = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'A only', phone: null, relationship: null, notes: null };
const has = (id: string) => readdirSync(mockDir).some((f) => f.includes(id));

/** A has a queued change; B then becomes the current account. */
async function switched(pauseA?: 'account_deleted' | 'auth_required') {
  await setActiveLocalAccount(A);
  const { store: a } = await openAccountStore(A);
  await a.writeChange('person', 'create', R, person);
  if (pauseA) await a.pauseSync(pauseA);
  await closeAccountStore(A);
  await setActiveLocalAccount(mockB);
  return (await openAccountStore(mockB)).store;
}

beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockSignOut.mockClear();
});

afterEach(async () => {
  await closeAccountStore(A);
  await closeAccountStore(mockB);
});

test('#1 switch keeps A: listed with a date, B never contains A', async () => {
  const b = await switched();
  const [entry, ...rest] = await listInactiveStores();
  expect(rest).toEqual([]);
  expect(entry.userId).toBe(A);
  expect(entry.inactiveSince).toEqual(expect.any(Number));
  expect(await b.get('person', R)).toBeNull();
  expect((await b.status()).unsynchronized).toBe(0);
  expect(has(A)).toBe(true);
});

test('#3 + #4 explicit removal: A gone; B, current key and session untouched', async () => {
  const b = await switched();
  await b.writeChange('person', 'create', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', person);

  await removeInactiveStore(A);

  expect(has(A)).toBe(false);
  expect(await listInactiveStores()).toEqual([]);
  expect(await getActiveLocalAccount()).toBe(mockB);
  expect(mockSignOut).not.toHaveBeenCalled();
  expect((await b.status()).unsynchronized).toBe(1);
});

test('#4 the current account is refused and untouched', async () => {
  await switched();
  await expect(removeInactiveStore(mockB)).rejects.toThrow();
  expect(has(mockB)).toBe(true);
});

test('#5 interrupted removal completes on next start; B unaffected; repeat is a no-op', async () => {
  await switched();
  await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([A]));
  await completePendingRemovals();
  await completePendingRemovals();
  expect(has(A)).toBe(false);
  expect(has(mockB)).toBe(true);
  expect(await listInactiveStores()).toEqual([]);
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('#6 a deleted account kept on this device is removable the same way', async () => {
  await switched('account_deleted');
  expect((await listInactiveStores()).map((e) => e.userId)).toEqual([A]);
  await removeInactiveStore(A);
  expect(has(A)).toBe(false);
});

test('RB-1b: an account deleted elsewhere (auth_required), kept, is removable only by explicit removal', async () => {
  const b = await switched('auth_required');
  expect((await listInactiveStores()).map((e) => e.userId)).toEqual([A]);
  expect(has(A)).toBe(true); // nothing removed automatically
  await removeInactiveStore(A);
  expect(readdirSync(mockDir).filter((f) => f.includes(A))).toEqual([]); // .db, -wal, -shm
  expect(has(mockB)).toBe(true);
  expect(await getActiveLocalAccount()).toBe(mockB);
  expect((await b.status()).unsynchronized).toBe(0);
  expect(mockSignOut).not.toHaveBeenCalled();
});

// --- 005 T081: transactions go with their store -------------------------------------------------

test('005: inactive removal deletes A transactions and held changes with the store; B untouched', async () => {
  await setActiveLocalAccount(A);
  const { store: a } = await openAccountStore(A);
  await a.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', {
    person_id: R,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 100,
    transaction_date: '2026-12-01',
    note: null,
  });
  expect((await a.status()).unsynchronized).toBe(1); // counted before removal
  await closeAccountStore(A);
  await setActiveLocalAccount(mockB);
  const b = (await openAccountStore(mockB)).store;
  expect(await b.list('transaction')).toEqual([]);

  await removeInactiveStore(A);
  expect(has(A)).toBe(false);
  expect(await getActiveLocalAccount()).toBe(mockB);
  expect((await b.status()).unsynchronized).toBe(0);
});
