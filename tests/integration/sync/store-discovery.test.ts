// T068 (A13 #7–#10, IR-1): store discovery after lost device-state keys is read-only — candidates
// are file names held in memory, never opened, attributed, synced, listed for removal or deleted.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  closeAccountStore,
  discoverUnindexedStores,
  getActiveLocalAccount,
  hasLockedStores,
  listInactiveStores,
  openAccountStore,
  setActiveLocalAccount,
  showLockedDataNotice,
} from '@/services/local/accountStore';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-discovery-'));
const mockOpened: string[] = [];

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const fs = jest.requireActual('node:fs');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      mockOpened.push(name);
      const db = openNodeSqliteDb(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
    deleteDatabaseAsync: async (name: string) => fs.rmSync(path.join(mockDir, name)),
  };
});
// The SQLite directory of the real API, backed by the test directory (listing only).
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual('node:fs');
  class Directory {
    get exists() {
      return fs.existsSync(mockDir);
    }
    list() {
      return fs.readdirSync(mockDir).map((name: string) => ({ name }));
    }
  }
  return { Directory, Paths: { document: {} } };
});
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const R = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RECORD = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const person = { name: 'A only', phone: null, relationship: null, notes: null };
const file = (id: string) => `nuqta-${id}.db`;

/** Every file in the directory with its content hash. */
const snapshot = () =>
  Object.fromEntries(
    readdirSync(mockDir).map((f) => [
      f,
      createHash('md5').update(readFileSync(join(mockDir, f))).digest('hex'),
    ]),
  );

/** A real store for `id` with one queued change, closed (already in WAL mode). */
async function makeStore(id: string) {
  const { store } = await openAccountStore(id);
  await store.writeChange('person', 'create', RECORD, person);
  await closeAccountStore(id);
}

beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockOpened.length = 0;
});

afterEach(async () => {
  for (const id of [A, B, C]) await closeAccountStore(id);
});

test('#7 lost / corrupt keys: nothing opened, listed or deleted; A signs in → registered again', async () => {
  await makeStore(A);
  await AsyncStorage.setItem('nuqta.lockedStores', '{not json');
  await AsyncStorage.setItem('nuqta.activeLocalAccount', 'not-a-uuid');
  const before = snapshot();
  mockOpened.length = 0;

  expect(await getActiveLocalAccount()).toBeNull();
  expect(await listInactiveStores()).toEqual([]);
  expect(await showLockedDataNotice()).toBe(true); // generic notice via the candidate
  expect(mockOpened).toEqual([]);
  expect(snapshot()).toEqual(before);

  // Ownership is established only by sign-in + a matching owner id.
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  expect(await store.get('person', RECORD)).not.toBeNull();
  expect(await getActiveLocalAccount()).toBe(A);
  expect(await discoverUnindexedStores()).toEqual([]);
});

test('#8 discovery scan: candidates = {A} only, read-only, never removable', async () => {
  await makeStore(A);
  writeFileSync(join(mockDir, `${file(A)}-wal`), 'wal');
  await makeStore(B);
  await setActiveLocalAccount(B);
  await closeAccountStore(B);
  writeFileSync(join(mockDir, file(R)), 'being removed');
  await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([R]));
  writeFileSync(join(mockDir, 'nuqta-notauuid.db'), 'x');
  writeFileSync(join(mockDir, 'other.db'), 'x');
  writeFileSync(join(mockDir, `nuqta-${A.toUpperCase().replace(/1/g, 'F')}.db`), 'x');
  const before = snapshot();
  mockOpened.length = 0;
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  setItem.mockClear();

  expect(await discoverUnindexedStores()).toEqual([file(A)]);
  expect(await hasLockedStores()).toBe(true);
  expect(await listInactiveStores()).toEqual([]);

  expect(mockOpened).toEqual([]);
  expect(setItem).not.toHaveBeenCalled();
  expect(snapshot()).toEqual(before);
  expect(await getActiveLocalAccount()).toBe(B);
  const { store: b } = await openAccountStore(B);
  expect((await b.status()).unsynchronized).toBe(1); // B's own queue, unchanged
});

test('#9 a name is not ownership: A signs in on a file owned by C → refused, untouched', async () => {
  await makeStore(C);
  renameSync(join(mockDir, file(C)), join(mockDir, file(A)));
  for (const f of readdirSync(mockDir)) if (f !== file(A)) rmSync(join(mockDir, f));
  const before = snapshot();

  await expect(openAccountStore(A)).rejects.toMatchObject({ category: 'owner_mismatch' });

  expect(snapshot()[file(A)]).toBe(before[file(A)]);
  expect(await listInactiveStores()).toEqual([]);
  expect(await discoverUnindexedStores()).toEqual([file(A)]); // still only an unverified candidate
});

test('#10 repeatable; malformed lockedStores entries read without crash or file access', async () => {
  await makeStore(A);
  await makeStore(C);
  const before = snapshot();
  mockOpened.length = 0;

  const first = await discoverUnindexedStores();
  const second = await discoverUnindexedStores();
  expect(second).toEqual(first);
  expect([...first].sort()).toEqual([file(A), file(C)].sort());

  for (const raw of ['{not json', '"text"', '{"userId":"x"}', '42']) {
    await AsyncStorage.setItem('nuqta.lockedStores', raw);
    expect(await listInactiveStores()).toEqual([]);
    expect(await discoverUnindexedStores()).toEqual(first);
  }
  // An entry without `inactiveSince` is kept (date unknown); duplicates do not crash.
  await AsyncStorage.setItem(
    'nuqta.lockedStores',
    JSON.stringify([{ userId: A }, { userId: A, inactiveSince: 5 }, 'junk']),
  );
  expect((await listInactiveStores())[0]).toEqual({ userId: A, inactiveSince: null });
  expect(await discoverUnindexedStores()).toEqual([file(C)]);

  expect(mockOpened).toEqual([]);
  expect(snapshot()).toEqual(before);
});
