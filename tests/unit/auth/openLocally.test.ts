// 007 T013 (U3, research R11, FR-025g/k): offline, a current local account whose store is newer or
// unreadable reaches the update-required / unreadable guard state instead of Welcome; its files
// stay byte-identical (no sync pause is written). A supported store keeps the 004 local mode;
// online paths are unchanged.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { selectAuthState } from '@/features/auth/useAuth';
import { loadAccountStore } from '@/features/sync/useAccountStore';
import { getSession } from '@/services/auth/authRepository';
import { supabase } from '@/services/auth/supabaseClient';
import { closeAccountStore, openAccountStore, setActiveLocalAccount } from '@/services/local/accountStore';
import { SCHEMA_VERSION } from '@/services/local/schema';

import { sha256Files } from '../../helpers/walFixtures';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-open-locally-'));

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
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
    auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() },
    from: jest.fn(),
  },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const A = '11111111-1111-4111-8111-111111111111';
const base = join(mockDir, `nuqta-${A}.db`);
const authGetSession = supabase.auth.getSession as jest.Mock;
const from = supabase.from as jest.Mock;
const cachedProfile = {
  id: A,
  email: 'a@example.com',
  displayName: 'A',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const stored = { user: { id: A }, access_token: 't' };

async function initializedAccount() {
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  await store.initialize({ person: [], occasion: [] }, cachedProfile);
  await closeAccountStore(A);
}
const makeNewer = () => {
  const db = new DatabaseSync(base);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1};`);
  db.close();
};
const makeUnreadable = () => writeFileSync(`${base}-journal`, '');

const offline: [string, () => void][] = [
  ['no session', () => authGetSession.mockResolvedValue({ data: { session: null }, error: null })],
  [
    'network error',
    () =>
      authGetSession.mockResolvedValue({
        data: { session: null },
        error: new AuthRetryableFetchError('Network request failed', 0),
      }),
  ],
];

beforeEach(async () => {
  authGetSession.mockReset();
  from.mockReset();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  await initializedAccount();
});
afterEach(() => closeAccountStore(A));
afterAll(() => rmSync(mockDir, { recursive: true, force: true }));

describe.each([
  ['newer store', makeNewer, 'update_required'],
  ['unreadable store', makeUnreadable, 'unreadable'],
] as const)('%s', (_label, prepare, state) => {
  beforeEach(prepare);

  test.each(offline)(`offline (%s) → blockedStore ${state}, guard enters (app), not Welcome`, async (_c, arrange) => {
    arrange();
    const before = sha256Files(base);
    const result = await getSession();
    expect(result).toEqual({ session: null, profile: null, userId: A, blockedStore: state });
    const auth = selectAuthState({ data: result, error: null });
    expect(auth.userId).toBe(A);
    expect(resolveRouteGuardDestination(auth.loading, Boolean(auth.userId), Boolean(auth.error))).toBe('app');
    expect(await loadAccountStore(A, auth.profile)).toEqual({ store: null, state, canRebuild: false });
    expect(sha256Files(base)).toEqual(before);
  });

  test('online with a valid session: unchanged result, guard then shows the state', async () => {
    authGetSession.mockResolvedValue({ data: { session: stored }, error: null });
    from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { id: A, email: 'a@example.com', display_name: 'A', locale: 'ar', theme: 'system', currency: 'EGP', created_at: 'c', updated_at: 'u' },
            error: null,
            status: 200,
          }),
        }),
      }),
    });
    const before = sha256Files(base);
    const result = await getSession();
    expect(result?.session).toBe(stored);
    expect(await loadAccountStore(A, result?.profile ?? null)).toEqual({ store: null, state, canRebuild: false });
    expect(sha256Files(base)).toEqual(before);
  });
});

test.each(offline)('offline (%s) with a supported store → unchanged 004 local mode', async (_c, arrange) => {
  arrange();
  expect(await getSession()).toEqual({ session: null, profile: cachedProfile });
});
