// 007 T011 (FR-025f–i, FR-025k, FR-025l, SC-011, SC-012 store level): a store whose files carry a
// newer schema version (main header or only a committed WAL frame) or a rollback journal is never
// opened, migrated, written or rebuilt; it is removed only file-level, never opened, leaving the
// other account's files and index entries byte-identical.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { QueryClient } from '@tanstack/react-query';

import { signOutAndClearCache } from '@/features/auth/useAuth';
import { guardView, loadAccountStore } from '@/features/sync/useAccountStore';
import {
  BLOCKED_SIGN_OUT_CHOICES,
  removalConfirmations,
  UNKNOWN_COUNT_CONFIRMATIONS,
} from '@/features/sync/useSignOutFlow';
import {
  closeAccountStore,
  completePendingRemovals,
  countQueuedOps,
  inactiveStoreReadable,
  markLocked,
  openAccountStore,
  reconcilePendingDeletions,
  removeAccountStore,
  removeInactiveStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import { SCHEMA_VERSION } from '@/services/local/schema';

import { oracleVersion, sha256Files, u32 } from '../../helpers/walFixtures';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-newer-'));
const work = mkdtempSync(join(tmpdir(), 'nuqta-newer-work-'));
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
const B = '22222222-2222-4222-8222-222222222222';
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const file = (id: string) => `nuqta-${id}.db`;
const base = (id: string) => join(mockDir, file(id));
const mockFetch = jest.fn();

/** A real 004 store (schema 1) with one queued change, closed. */
async function makeStore(id: string) {
  const { store } = await openAccountStore(id);
  await store.writeChange('person', 'create', P, person);
  await closeAccountStore(id);
}

/** Version SCHEMA_VERSION + 1 committed into the main file (checkpointed on close). */
function newerInMain(id: string) {
  const db = new DatabaseSync(base(id));
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1};`);
  db.close();
}

/** Version SCHEMA_VERSION + 1 committed only in the -wal: files copied while the writer is still open. */
function newerInWalOnly(id: string) {
  const scratch = join(work, file(id));
  copyFileSync(base(id), scratch);
  const db = new DatabaseSync(scratch);
  db.exec(
    `PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; PRAGMA user_version = ${SCHEMA_VERSION + 1};`,
  );
  copyFileSync(scratch, base(id));
  copyFileSync(`${scratch}-wal`, `${base(id)}-wal`);
  copyFileSync(`${scratch}-shm`, `${base(id)}-shm`);
  db.close();
}

const withJournal = (id: string) => writeFileSync(`${base(id)}-journal`, '');
const ownFiles = (id: string) => readdirSync(mockDir).filter((f) => f.includes(id));
const index = async () => ({
  locked: await AsyncStorage.getItem('nuqta.lockedStores'),
  active: await AsyncStorage.getItem('nuqta.activeLocalAccount'),
});

beforeAll(() => {
  global.fetch = mockFetch;
});
beforeEach(async () => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  mockFetch.mockClear();
});
afterEach(async () => {
  await closeAccountStore(A);
  await closeAccountStore(B);
});
afterAll(() => {
  rmSync(mockDir, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true });
});

const variants: [string, (id: string) => void, string][] = [
  ['newer version in the main file', newerInMain, 'newer_schema'],
  ['newer version only in a committed WAL frame', newerInWalOnly, 'newer_schema'],
  ['J5 -journal next to the store', withJournal, 'unreadable'],
];

describe.each(variants)('%s', (_label, prepare, category) => {
  beforeEach(async () => {
    await makeStore(A);
    prepare(A);
    mockOpened.length = 0;
  });

  test('fixture: WAL-only variant keeps the main header at the current version, real SQLite recovers the newer one', () => {
    if (prepare !== newerInWalOnly) return;
    const main = new Uint8Array(readFileSync(base(A)));
    expect(u32(main, 60)).toBe(SCHEMA_VERSION);
    expect(oracleVersion(base(A))).toBe(SCHEMA_VERSION + 1);
  });

  test(`openAccountStore → LocalStoreError(${category}), files byte-identical, never opened, 0 requests`, async () => {
    const before = sha256Files(base(A));
    const error = await openAccountStore(A).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LocalStoreError);
    expect((error as LocalStoreError).category).toBe(category);
    expect(sha256Files(base(A))).toEqual(before);
    expect(mockOpened).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('countQueuedOps → null; inactiveStoreReadable → false; nothing opened', async () => {
    const before = sha256Files(base(A));
    expect(await countQueuedOps(A)).toBeNull();
    expect(await inactiveStoreReadable(A)).toBe(false);
    expect(sha256Files(base(A))).toEqual(before);
    expect(mockOpened).toEqual([]);
  });

  test('reconcilePendingDeletions skips the inactive store unopened', async () => {
    await markLocked(A);
    const before = sha256Files(base(A));
    const check = jest.fn(async () => 'completed' as const);
    expect(await reconcilePendingDeletions(check)).toEqual([]);
    expect(check).not.toHaveBeenCalled();
    expect(mockOpened).toEqual([]);
    expect(sha256Files(base(A))).toEqual(before);
  });

  test('removal as current account: all four files gone, never opened; other account untouched', async () => {
    await makeStore(B);
    await markLocked(B);
    await setActiveLocalAccount(A);
    withJournal(A); // a fourth file, so every suffix is covered
    const otherFiles = sha256Files(base(B));
    const lockedBefore = await AsyncStorage.getItem('nuqta.lockedStores');
    mockOpened.length = 0;

    await removeAccountStore(A, { signOut: true });
    expect(ownFiles(A)).toEqual([]);
    expect(mockOpened).toEqual([]);
    expect(sha256Files(base(B))).toEqual(otherFiles);
    expect(await AsyncStorage.getItem('nuqta.lockedStores')).toBe(lockedBefore);
  });

  test('removal as inactive account: all four files gone, never opened; current account untouched', async () => {
    await makeStore(B);
    await setActiveLocalAccount(B);
    await markLocked(A);
    const otherFiles = sha256Files(base(B));
    mockOpened.length = 0;

    await removeInactiveStore(A);
    expect(ownFiles(A)).toEqual([]);
    expect(mockOpened).toEqual([]);
    expect(sha256Files(base(B))).toEqual(otherFiles);
    expect(await index()).toEqual({ locked: '[]', active: B });
  });

  test('interrupted removal completes at next start without opening the store', async () => {
    await AsyncStorage.setItem('nuqta.pendingStoreRemoval', JSON.stringify([A]));
    await completePendingRemovals();
    expect(ownFiles(A)).toEqual([]);
    expect(mockOpened).toEqual([]);
    expect(await AsyncStorage.getItem('nuqta.pendingStoreRemoval')).toBe('[]');
  });
});

// T014 UI cases (FR-025g, SC-011): the update-required state.
describe('update-required state', () => {
  beforeEach(async () => {
    await setActiveLocalAccount(A);
    await makeStore(A);
    newerInWalOnly(A);
    mockOpened.length = 0;
  });

  test('guard state update_required; reachable actions = Sign out only', async () => {
    expect(await loadAccountStore(A, null)).toEqual({
      store: null,
      state: 'update_required',
      canRebuild: false,
    });
    expect(guardView('update_required', true)).toEqual({
      title: 'updateRequired.title',
      body: 'updateRequired.body',
      actions: ['signOut'],
    });
    expect(mockOpened).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('Sign out → Keep: store inactive, files byte-identical', async () => {
    const before = sha256Files(base(A));
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    client.setQueryData(['auth', 'session'], {
      session: null,
      profile: null,
      userId: A,
      blockedStore: 'update_required',
    });
    await signOutAndClearCache(client);
    expect(sha256Files(base(A))).toEqual(before);
    expect(await index()).toMatchObject({ active: null });
    expect(JSON.parse((await index()).locked ?? '[]')).toEqual([
      { userId: A, inactiveSince: expect.any(Number) },
    ]);
    expect(mockOpened).toEqual([]);
  });

  test('Sign out → Remove: two unknown-count confirmations, then file-level removal only', async () => {
    expect(BLOCKED_SIGN_OUT_CHOICES).toEqual(['keep', 'remove']);
    expect(removalConfirmations(false).map((d) => d.body)).toEqual([
      'unreadable.confirmBody',
      'unreadable.finalBody',
    ]);
    await removeAccountStore(A, { signOut: true }); // what the last confirmation runs
    expect(ownFiles(A)).toEqual([]);
    expect(mockOpened).toEqual([]);
  });

  test('OtherAccountData: a newer inactive store needs the unknown-count confirmations', async () => {
    await setActiveLocalAccount(B);
    expect(removalConfirmations(await inactiveStoreReadable(A))).toBe(UNKNOWN_COUNT_CONFIRMATIONS);
  });
});

test('supported store: inactiveStoreReadable → true, countQueuedOps counts', async () => {
  await makeStore(A);
  expect(await inactiveStoreReadable(A)).toBe(true);
  expect(await countQueuedOps(A)).toBe(1);
  expect(await inactiveStoreReadable(B)).toBe(true); // absent = nothing unknown to lose
});
