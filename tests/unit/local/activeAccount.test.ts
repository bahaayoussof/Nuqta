// T036 (testing-plan "Current local account", ADR-026): the app opens the store named by
// `nuqta.activeLocalAccount` without a session; a file whose owner differs is never opened; a
// missing or corrupt key means Welcome with every file untouched; the sync gate stays closed
// unless the server accepts the owner's own session and no pause reason is set.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthApiError } from '@supabase/supabase-js';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { getSession } from '@/services/auth/authRepository';
import { OPEN_PRAGMAS } from '@/services/local/db';
import { supabase } from '@/services/auth/supabaseClient';
import {
  closeAccountStore,
  createAccountStore,
  openAccountStore,
  type SyncPausedReason,
  setActiveLocalAccount,
} from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-active-'));

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb: open } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = open(path.join(mockDir, name));
      return { ...db, closeAsync: async () => db.close() };
    },
    deleteDatabaseAsync: jest.fn(),
  };
});
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() },
    from: jest.fn(),
  },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const authGetSession = supabase.auth.getSession as jest.Mock;
const from = supabase.from as jest.Mock;
const profile = { id: A, email: 'a@x', displayName: 'A' };
const fileOf = (id: string) => join(mockDir, `nuqta-${id}.db`);
const rejected = () => ({
  data: { session: null },
  error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
});

/** A's store initialized with one queued change, closed; optionally paused. */
async function provisionA(paused: SyncPausedReason | null = null) {
  const { store } = await openAccountStore(A);
  await store.initialize({ person: [], occasion: [] }, profile);
  await store.writeChange('person', 'create', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', {
    name: 'Ali',
    phone: null,
    relationship: null,
    notes: null,
  });
  if (paused) await store.pauseSync(paused);
  await closeAccountStore(A);
}

async function statusOfA() {
  const { store } = await openAccountStore(A);
  const status = await store.status();
  await closeAccountStore(A);
  return status;
}

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  for (const mock of [authGetSession, from]) mock.mockReset();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
});

afterEach(() => closeAccountStore(A));

test.each([
  ['no session', () => ({ data: { session: null }, error: null })],
  ['expired / rejected session', rejected],
])('%s → the current local account opens without a session', async (_c, answer) => {
  await setActiveLocalAccount(A);
  await provisionA();
  authGetSession.mockResolvedValue(answer());
  expect(await getSession()).toEqual({ session: null, profile });
  expect((await statusOfA()).unsynchronized).toBe(1);
  expect(from).not.toHaveBeenCalled();
});

test('a rejected session at open never replaces an uncertain deletion (deletion_pending stays)', async () => {
  await setActiveLocalAccount(A);
  await provisionA('deletion_pending');
  authGetSession.mockResolvedValue(rejected());
  expect(await getSession()).toEqual({ session: null, profile });
  expect(await statusOfA()).toMatchObject({ paused: 'deletion_pending', unsynchronized: 1 });
});

test('file owned by another account → not opened, file byte-identical, Welcome', async () => {
  const foreign = openNodeSqliteDb(fileOf(A)); // named for A, owned by C
  await foreign.execAsync(OPEN_PRAGMAS); // as every store file is created (WAL)
  await createAccountStore(foreign, C);
  foreign.close();
  const bytes = readFileSync(fileOf(A));
  await setActiveLocalAccount(A);
  authGetSession.mockResolvedValue({ data: { session: null }, error: null });

  expect(await getSession()).toBeNull();
  await expect(openAccountStore(A)).rejects.toMatchObject({ category: 'owner_mismatch' });
  expect(readFileSync(fileOf(A)).equals(bytes)).toBe(true);
});

test.each([
  ['missing', async () => undefined],
  ['corrupt', () => AsyncStorage.setItem('nuqta.activeLocalAccount', 'not-a-uuid')],
])('%s current-account key → Welcome; no store opened, files untouched', async (_c, arrange) => {
  await provisionA();
  const bytes = readFileSync(fileOf(A));
  await AsyncStorage.removeItem('nuqta.activeLocalAccount');
  await arrange();
  authGetSession.mockResolvedValue({ data: { session: null }, error: null });

  expect(await getSession()).toBeNull();
  expect(readdirSync(mockDir)).toEqual([`nuqta-${A}.db`]);
  expect(readFileSync(fileOf(A)).equals(bytes)).toBe(true);
});

test.each([
  ['no session', null, null, false],
  ["another account's session", B, null, false],
  ["owner's session, paused auth_required", A, 'auth_required', false],
  ["owner's session, paused deletion_pending", A, 'deletion_pending', false],
  ["owner's session, paused account_deleted", A, 'account_deleted', false],
  ["owner's session, no pause", A, null, true],
] as const)('sync gate: %s → request sent: %s', async (_c, sessionUser, paused, sends) => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, A);
  await store.writeChange('person', 'create', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', {
    name: 'Ali',
    phone: null,
    relationship: null,
    notes: null,
  });
  if (paused === 'account_deleted') await store.markAccountDeleted();
  else if (paused) await store.pauseSync(paused);
  authGetSession.mockResolvedValue({
    data: { session: sessionUser ? { user: { id: sessionUser } } : null },
    error: null,
  });
  from.mockImplementation(() => {
    throw new Error('request'); // any request is enough: the gate was open
  });
  const engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle().catch(() => undefined);
  engine.stop();

  expect(from.mock.calls.length > 0).toBe(sends);
  expect((await store.status()).unsynchronized).toBe(1);
  db.close();
});
