// 007 T014 (FR-025k, J6, J7): a store whose version cannot be determined shows the recovery
// screen with Retry and the double-confirmed file-level removal only — never rebuild. Rebuild is
// offered only when detection proves a supported version and the queue reads empty; a
// `newer_schema` / `unreadable` error never reaches the rebuild action.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { guardView, loadAccountStore } from '@/features/sync/useAccountStore';
import {
  OTHER_DATA_CONFIRMATION,
  removalConfirmations,
  UNKNOWN_COUNT_CONFIRMATIONS,
} from '@/features/sync/useSignOutFlow';
import {
  closeAccountStore,
  openAccountStore,
  rebuildAccountStore,
  removeAccountStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';
import { SCHEMA_VERSION } from '@/services/local/schema';

import { sha256Files } from '../../helpers/walFixtures';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-unreadable-'));
const mockOpened: string[] = [];

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      mockOpened.push(name);
      const db = openNodeSqliteDb(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
  };
});
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      signOut: async () => ({ error: null }),
    },
  },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const base = join(mockDir, `nuqta-${A}.db`);
const profile = { id: A };
const ownFiles = () => readdirSync(mockDir).filter((f) => f.includes(A));

async function initializedStore() {
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  await store.initialize({ person: [], occasion: [] }, profile);
  await closeAccountStore(A);
}

/** Schema 0 (supported) whose migration 1 fails; `queued` ops in a pre-existing outbox. */
function failingUpgrade(queued: number) {
  const db = new DatabaseSync(base);
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE persons (x); CREATE TABLE outbox (seq INTEGER PRIMARY KEY);');
  for (let i = 0; i < queued; i++) db.exec('INSERT INTO outbox DEFAULT VALUES;');
  db.close();
}

beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockOpened.length = 0;
});
afterEach(() => closeAccountStore(A));
afterAll(() => rmSync(mockDir, { recursive: true, force: true }));

test('unreadable screen: init.upgradeFailed + Retry + Remove, never rebuild', () => {
  expect(guardView('unreadable', false)).toEqual({
    title: null,
    body: 'init.upgradeFailed',
    actions: ['retry', 'remove'],
  });
  expect(guardView('unreadable', true).actions).not.toContain('rebuild');
});

test('removal of a store this version cannot read: two unknown-count confirmations, Cancel in both', () => {
  expect(UNKNOWN_COUNT_CONFIRMATIONS).toEqual([
    { title: 'unreadable.confirmTitle', body: 'unreadable.confirmBody', confirm: 'unreadable.continue', cancel: 'unreadable.cancel' },
    { title: 'unreadable.confirmTitle', body: 'unreadable.finalBody', confirm: 'unreadable.finalConfirm', cancel: 'unreadable.cancel' },
  ]);
  expect(removalConfirmations(false)).toBe(UNKNOWN_COUNT_CONFIRMATIONS);
  expect(removalConfirmations(true)).toEqual([OTHER_DATA_CONFIRMATION]); // OtherAccountData, readable
});

test('J6 Retry re-detects: still unreadable with the journal, opens once it is removed externally', async () => {
  await initializedStore();
  writeFileSync(`${base}-journal`, '');
  const before = sha256Files(base);
  mockOpened.length = 0;

  expect(await loadAccountStore(A, profile)).toEqual({ store: null, state: 'unreadable', canRebuild: false });
  expect(await loadAccountStore(A, profile)).toEqual({ store: null, state: 'unreadable', canRebuild: false });
  expect(mockOpened).toEqual([]);
  expect(sha256Files(base)).toEqual(before);

  rmSync(`${base}-journal`);
  expect(await loadAccountStore(A, profile)).toMatchObject({ state: 'ready' });
});

test('J7 removal of a journal store deletes all four files, database never opened', async () => {
  await initializedStore();
  writeFileSync(`${base}-journal`, '');
  writeFileSync(`${base}-wal`, '');
  writeFileSync(`${base}-shm`, '');
  mockOpened.length = 0;
  await removeAccountStore(A, { signOut: true });
  expect(ownFiles()).toEqual([]);
  expect(mockOpened).toEqual([]);
});

test('rebuild offered for a supported store whose upgrade failed with an empty queue', async () => {
  failingUpgrade(0);
  await setActiveLocalAccount(A);
  expect(await loadAccountStore(A, profile)).toEqual({ store: null, state: 'upgrade_failed', canRebuild: true });
  expect(guardView('upgrade_failed', true).actions).toEqual(['retry', 'rebuild']);
});

test('no rebuild with queued changes', async () => {
  failingUpgrade(2);
  await setActiveLocalAccount(A);
  expect(await loadAccountStore(A, profile)).toEqual({ store: null, state: 'upgrade_failed', canRebuild: false });
  expect(guardView('upgrade_failed', false).actions).toEqual(['retry']);
});

test.each([
  ['unreadable', () => writeFileSync(`${base}-journal`, '')],
  ['newer', () => {
    const db = new DatabaseSync(base);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1};`);
    db.close();
  }],
])('%s store: rebuildAccountStore refuses, files untouched, never opened', async (_l, prepare) => {
  await initializedStore();
  prepare();
  const before = sha256Files(base);
  mockOpened.length = 0;
  await expect(rebuildAccountStore(A)).rejects.toThrow();
  expect(sha256Files(base)).toEqual(before);
  expect(mockOpened).toEqual([]);
});
