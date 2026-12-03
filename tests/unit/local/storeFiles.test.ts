// T012 (file level): open by account, owner check, removal marker sequence, inactive removal,
// Sign out and keep. expo-sqlite is replaced by node:sqlite files in a temp directory; its delete
// removes only the main file and throws when the file is missing, like the Android module.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  completePendingRemovals,
  deactivateCurrentStore,
  getActiveLocalAccount,
  listInactiveStores,
  markLocked,
  openAccountStore,
  removeAccountStore,
  removeInactiveStore,
  setActiveLocalAccount,
  closeAccountStore,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-files-'));
const mockSignOut = jest.fn(async () => ({ error: null }));
let mockSessionUser: string | null = null;

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const fs = jest.requireActual('node:fs');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = openNodeSqliteDb(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
    deleteDatabaseAsync: async (name: string) => {
      fs.rmSync(path.join(mockDir, name)); // throws if missing; side files untouched
    },
  };
});
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
      }),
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
const B = '22222222-2222-4222-8222-222222222222';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const files = () => readdirSync(mockDir).sort();

beforeEach(async () => {
  for (const f of files()) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockSignOut.mockClear();
  mockSessionUser = null;
});
afterEach(async () => {
  await closeAccountStore(A);
  await closeAccountStore(B);
});
afterAll(() => rmSync(mockDir, { recursive: true, force: true }));

test('opens nuqta-<userId>.db without a session and reopens it', async () => {
  const { store, initialized, syncPausedReason } = await openAccountStore(A);
  expect({ initialized, syncPausedReason }).toEqual({ initialized: false, syncPausedReason: null });
  await store.writeChange('person', 'create', P, person);
  await closeAccountStore(A);
  const again = await openAccountStore(A);
  expect(await again.store.get('person', P)).toMatchObject({ name: 'Ali' });
  expect(files()).toContain(`nuqta-${A}.db`);
});

test("another account's file under this name → owner_mismatch, file untouched", async () => {
  await (await openAccountStore(A)).store.writeChange('person', 'create', P, person);
  await closeAccountStore(A);
  copyFileSync(join(mockDir, `nuqta-${A}.db`), join(mockDir, `nuqta-${B}.db`));
  const before = readFileSync(join(mockDir, `nuqta-${B}.db`));
  const error = await openAccountStore(B).catch((e: unknown) => e);
  expect((error as LocalStoreError).category).toBe('owner_mismatch');
  expect(readFileSync(join(mockDir, `nuqta-${B}.db`)).equals(before)).toBe(true);
});

test('a non-uuid id never becomes a file name', async () => {
  const error = await openAccountStore('../x').catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect(files()).toEqual([]);
});

test('removeAccountStore deletes db, -wal and -shm, clears lists and marker, signs out own session', async () => {
  mockSessionUser = A;
  await setActiveLocalAccount(A);
  await (await openAccountStore(A)).store.writeChange('person', 'create', P, person);
  expect(files().some((f) => f.endsWith('-wal'))).toBe(true); // WAL side file exists while open
  await removeAccountStore(A, { signOut: true });
  expect(files()).toEqual([]);
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(await getActiveLocalAccount()).toBeNull();
  expect(await AsyncStorage.getItem('nuqta.pendingStoreRemoval')).toBe('[]');
});

test("signOut never touches another account's session", async () => {
  mockSessionUser = B;
  await openAccountStore(A);
  await removeAccountStore(A, { signOut: true });
  expect(mockSignOut).not.toHaveBeenCalled();
});

test('crash after the marker: next start completes the removal, idempotently', async () => {
  mockSessionUser = A;
  await (await openAccountStore(A)).store.writeChange('person', 'create', P, person);
  await closeAccountStore(A);
  await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([A]));
  await completePendingRemovals();
  expect(files()).toEqual([]);
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  await completePendingRemovals(); // nothing left to do
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

test('crash before the marker: nothing is deleted', async () => {
  await openAccountStore(A);
  await closeAccountStore(A);
  await completePendingRemovals();
  expect(files()).toContain(`nuqta-${A}.db`);
});

test('removeInactiveStore refuses the current account; removes another without sign-out', async () => {
  mockSessionUser = A;
  await openAccountStore(B);
  await closeAccountStore(B);
  await setActiveLocalAccount(A);
  await markLocked(B);
  await expect(removeInactiveStore(A)).rejects.toThrow();
  await removeInactiveStore(B);
  expect(existsSync(join(mockDir, `nuqta-${B}.db`))).toBe(false);
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(await getActiveLocalAccount()).toBe(A);
  expect(await listInactiveStores()).toEqual([]);
});

test('Sign out and keep: file byte-identical, inactive, current cleared, signed out', async () => {
  mockSessionUser = A;
  await setActiveLocalAccount(A);
  await (await openAccountStore(A)).store.writeChange('person', 'create', P, person);
  await closeAccountStore(A);
  const before = readFileSync(join(mockDir, `nuqta-${A}.db`));
  await openAccountStore(A);
  await deactivateCurrentStore(A);
  expect(readFileSync(join(mockDir, `nuqta-${A}.db`)).equals(before)).toBe(true);
  expect(await getActiveLocalAccount()).toBeNull();
  expect((await listInactiveStores()).map((e) => e.userId)).toEqual([A]);
  expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
});

test('removal never deletes the main file while WAL cannot be left: marker kept, retried later', async () => {
  mockSessionUser = A;
  await (await openAccountStore(A)).store.writeChange('person', 'create', P, person);
  await closeAccountStore(A);
  // Another connection still holds the file, so the journal switch cannot happen.
  const { DatabaseSync } = jest.requireActual('node:sqlite');
  const other = new DatabaseSync(join(mockDir, `nuqta-${A}.db`));
  other.prepare('BEGIN').run();
  other.prepare('SELECT count(*) FROM persons').get();

  await expect(removeAccountStore(A, { signOut: true })).rejects.toThrow();
  expect(files()).toContain(`nuqta-${A}.db`);
  expect(JSON.parse((await AsyncStorage.getItem('nuqta.pendingStoreRemoval')) ?? '[]')).toEqual([A]);

  other.prepare('COMMIT').run();
  other.close();
  await completePendingRemovals();
  expect(files().filter((f) => f.includes(A))).toEqual([]);
});
