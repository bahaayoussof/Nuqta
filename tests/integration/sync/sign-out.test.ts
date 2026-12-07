// T045 (A8): the sign-out decisions. Dialog step + Sync now never remove anything; only the explicit
// choice runs the removal. Files on disk prove it: node:sqlite stands in for expo-sqlite.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { stepFor, syncNowStep } from '@/features/sync/useSignOutFlow';
import {
  completePendingRemovals,
  closeAccountStore,
  deactivateCurrentStore,
  getActiveLocalAccount,
  hasLockedStores,
  openAccountStore,
  removeAccountStore,
  setActiveLocalAccount,
  setCurrentStore,
  showLockedDataNotice,
} from '@/services/local/accountStore';
import { getSession } from '@/services/auth/authRepository';
import { LocalStoreError } from '@/services/local/db';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-signout-'));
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
      getSession: async () => ({
        data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
      }),
      signOut: async () => {
        mockSessionUser = null;
        return { error: null };
      },
    },
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const R = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const files = (id: string) => readdirSync(mockDir).filter((f) => f.endsWith(`${id}.db`));

async function current(userId: string) {
  mockSessionUser = userId;
  await setActiveLocalAccount(userId);
  const { store } = await openAccountStore(userId);
  setCurrentStore(store);
  return store;
}

beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockSessionUser = null;
});

afterEach(async () => {
  await closeAccountStore(A);
  await closeAccountStore(B);
});

test('A and B use different files; a foreign file is owner_mismatch and untouched', async () => {
  await current(A);
  await closeAccountStore(A);
  await current(B);
  await closeAccountStore(B);
  expect(files(A)).toHaveLength(1);
  expect(files(B)).toHaveLength(1);

  const { renameSync } = jest.requireActual('node:fs');
  rmSync(join(mockDir, `nuqta-${B}.db`));
  renameSync(join(mockDir, `nuqta-${A}.db`), join(mockDir, `nuqta-${B}.db`));
  const before = readFileSync(join(mockDir, `nuqta-${B}.db`));
  const error = await openAccountStore(B).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect(error).toMatchObject({ category: 'owner_mismatch' });
  expect(readFileSync(join(mockDir, `nuqta-${B}.db`)).equals(before)).toBe(true);
});

test('count = pending + blocked; only-blocked still asks; zero asks keep/remove', async () => {
  const store = await current(A);
  expect(stepFor(await store.status())).toEqual({ kind: 'choose' });

  await store.writeChange('person', 'create', R, person);
  expect(stepFor(await store.status())).toEqual({ kind: 'pending', n: 1, blocked: 0 });

  const [op] = await store.nextOps();
  await store.markBlocked(op, 'validation');
  expect(stepFor(await store.status())).toEqual({ kind: 'pending', n: 1, blocked: 1 });
});

test('Sync now: remainder → dialog again, file intact, repeatable; zero → asks, removes nothing', async () => {
  const store = await current(A);
  await store.writeChange('person', 'create', R, person);

  const stillFailing = jest.fn(async () => undefined);
  for (let i = 0; i < 2; i += 1) {
    const { step } = await syncNowStep(store, stillFailing);
    expect(step).toEqual({ kind: 'pending', n: 1, blocked: 0 });
    expect(files(A)).toHaveLength(1);
  }
  expect(stillFailing).toHaveBeenCalledTimes(2);

  const [op] = await store.nextOps();
  const { step } = await syncNowStep(store, async () => {
    await store.confirm(op, {
      ...person,
      id: R,
      version: 1,
      archived_at: null,
      created_at: '2026-11-02T00:00:00Z',
      updated_at: '2026-11-02T00:00:00Z',
    });
  });
  expect(step).toEqual({ kind: 'choose' });
  expect(await store.get('person', R)).not.toBeNull();
});

test('Sync now with a pause sends nothing and says why', async () => {
  const store = await current(A);
  await store.writeChange('person', 'create', R, person);
  const sync = jest.fn();
  for (const [reason, note] of [
    ['auth_required', 'status.signInRequired'],
    ['deletion_pending', 'deletion.pending'],
    ['account_deleted', 'deletion.localOnly'],
  ] as const) {
    await store.pauseSync(reason);
    expect((await syncNowStep(store, sync)).note).toBe(note);
  }
  expect(sync).not.toHaveBeenCalled();
});

test('Sign out and keep: inactive, ops kept, notice shown; same account reopens them', async () => {
  const store = await current(A);
  await store.writeChange('person', 'create', R, person);

  await deactivateCurrentStore(A);
  expect(mockSessionUser).toBeNull();
  expect(files(A)).not.toHaveLength(0);
  expect(await hasLockedStores()).toBe(true);
  expect(await getActiveLocalAccount()).toBeNull();
  expect(await showLockedDataNotice()).toBe(true);

  const again = await current(A);
  expect(await showLockedDataNotice()).toBe(false);
  expect((await again.status()).unsynchronized).toBe(1);
  expect(await again.get('person', R)).toMatchObject({ name: 'Ali' });
});

test('explicit removal: file, list and session gone', async () => {
  const store = await current(A);
  await store.writeChange('person', 'create', R, person);
  await removeAccountStore(A, { signOut: true });
  expect(files(A)).toHaveLength(0);
  expect(mockSessionUser).toBeNull();
  expect(await getActiveLocalAccount()).toBeNull();
  expect(await hasLockedStores()).toBe(false);
});

test('removal interrupted after the marker completes on next start, before any open', async () => {
  await current(A);
  await closeAccountStore(A);
  await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([A]));

  await completePendingRemovals();
  expect(files(A)).toHaveLength(0);
  expect(mockSessionUser).toBeNull();
  await completePendingRemovals(); // repeatable
});

test('kill before the marker: nothing is deleted', async () => {
  await current(A);
  await closeAccountStore(A);
  await completePendingRemovals();
  expect(files(A)).toHaveLength(1);
  expect(mockSessionUser).toBe(A);
});

test('interrupted remove-and-sign-out: app start finishes it before the session check opens a store', async () => {
  const store = await current(A); // A signed in, current local account, initialized
  await store.initialize({ person: [], occasion: [] }, { id: A, email: 'a@x', displayName: 'A' });
  await store.writeChange('person', 'create', R, person);
  await closeAccountStore(A);
  setCurrentStore(null);
  await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([A])); // killed after step 2

  await expect(getSession()).resolves.toBeNull(); // signed out → Welcome, not back into A
  expect(files(A)).toHaveLength(0);
  expect(readdirSync(mockDir).some((f) => f.includes(A))).toBe(false); // no -wal / -shm, not re-created
  expect(mockSessionUser).toBeNull();
  expect(await getActiveLocalAccount()).toBeNull();
  expect(await AsyncStorage.getItem('nuqta.pendingStoreRemoval')).toBe('[]');
});

// --- 005 T081 (FR-026 local, US5 #5): transactions and held transaction changes -----------------

const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const txValues = {
  person_id: R,
  occasion_id: null,
  direction: 'PAID',
  amount_minor: 2500,
  transaction_date: '2026-12-01',
  note: null,
};

test('005: counts before sign-out include held transaction changes', async () => {
  const store = await current(A);
  await store.writeChange('person', 'create', R, person);
  await store.writeChange('transaction', 'create', T, txValues);
  await store.writeChange('transaction', 'update', T, { amount_minor: 3000 });
  expect(stepFor(await store.status())).toEqual({ kind: 'pending', n: 3, blocked: 0 });
});

test('005: sign out and keep keeps transactions and their held queue', async () => {
  const store = await current(A);
  await store.writeChange('transaction', 'create', T, txValues);
  await deactivateCurrentStore(A);
  const again = await current(A);
  expect(await again.get('transaction', T)).toMatchObject({ amount_minor: 2500, sync_state: 'pending' });
  expect((await again.ops(T)).map((o) => [o.entity, o.state, o.attempts])).toEqual([
    ['transaction', 'pending', 0],
  ]);
});

test('005: explicit removal deletes transactions with the store (file-level)', async () => {
  const store = await current(A);
  await store.writeChange('transaction', 'create', T, txValues);
  await removeAccountStore(A, { signOut: true });
  expect(readdirSync(mockDir).some((f) => f.includes(A))).toBe(false);
  const fresh = await current(A);
  expect(await fresh.get('transaction', T)).toBeNull();
  expect((await fresh.status()).unsynchronized).toBe(0);
});
