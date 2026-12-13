// T028 (FR-004, FR-037, ADR-026): app open with an initialized current local account never blocks
// on the server session check. Offline / server failure → the cached profile; expired or rejected
// session → the same local account opens with sync paused (`auth_required`); nothing is removed.
// Uninitialized → the 001 behavior (error screen / Welcome).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { selectAuthState, signOutAndClearCache } from '@/features/auth/useAuth';
import { QueryClient } from '@tanstack/react-query';
import { getSession } from '@/services/auth/authRepository';
import { supabase } from '@/services/auth/supabaseClient';
import {
  closeAccountStore,
  getActiveLocalAccount,
  listInactiveStores,
  openAccountStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';

/** No garbage-collection timer: a default client's 5-minute timer kept Jest from exiting. */
const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-offline-'));

jest.mock('expo-sqlite', () => {
  const { openNodeSqliteDb } = jest.requireActual('../../helpers/nodeSqliteDb');
  const path = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      const db = openNodeSqliteDb(path.join(mockDir, name));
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
const authGetSession = supabase.auth.getSession as jest.Mock;
const authRefreshSession = supabase.auth.refreshSession as jest.Mock;
const authSignOut = supabase.auth.signOut as jest.Mock;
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
const profileQuery = (response: object) => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => response }) }),
});

/** A's store, initialized with one record and the cached profile, as the current local account. */
async function initializedAccount() {
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  await store.initialize(
    {
      person: [{ id: 'p1', name: 'Ali', phone: null, relationship: null, notes: null, archived_at: null, created_at: 'x', updated_at: 'x', version: 1 }],
      occasion: [],
    },
    cachedProfile,
  );
  await store.writeChange('person', 'update', 'p1', { phone: '01012345678' }); // unsynced
  await closeAccountStore(A);
}

async function localState() {
  const { store } = await openAccountStore(A);
  const state = { status: await store.status(), persons: (await store.list('person')).length };
  await closeAccountStore(A);
  return state;
}

beforeEach(async () => {
  // Not resetAllMocks: that would also wipe the AsyncStorage mock's implementations.
  for (const mock of [authGetSession, authRefreshSession, authSignOut, from]) mock.mockReset();
  authSignOut.mockResolvedValue({ error: null });
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
});

afterEach(() => closeAccountStore(A));

describe('initialized current local account', () => {
  beforeEach(initializedAccount);

  test('offline (refresh unreachable) → opens with the cached profile, sync not paused', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });
    const result = await getSession();
    expect(result).toEqual({ session: null, profile: cachedProfile });
    expect(selectAuthState({ data: result, error: null })).toMatchObject({ userId: A, loading: false });
    expect((await localState()).status.paused).toBeNull();
  });

  test('profile fetch offline or failing (5xx) → cached profile instead of the error screen', async () => {
    authGetSession.mockResolvedValue({ data: { session: stored }, error: null });
    from.mockReturnValue(profileQuery({ data: null, error: { message: 'offline' }, status: 0 }));
    expect(await getSession()).toEqual({ session: null, profile: cachedProfile });
    from.mockReturnValue(profileQuery({ data: null, error: { message: 'boom' }, status: 503 }));
    expect(await getSession()).toEqual({ session: null, profile: cachedProfile });
    expect(authSignOut).not.toHaveBeenCalled();
  });

  test.each([
    [
      'refresh token rejected at getSession',
      () =>
        authGetSession.mockResolvedValue({
          data: { session: null },
          error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
        }),
    ],
    [
      'profile 401 and refresh rejected',
      () => {
        authGetSession.mockResolvedValue({ data: { session: stored }, error: null });
        from.mockReturnValue(profileQuery({ data: null, error: { message: 'JWT' }, status: 401 }));
        authRefreshSession.mockResolvedValue({
          data: { session: null },
          error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
        });
      },
    ],
    [
      'session already dropped (next open after a rejection)',
      () => authGetSession.mockResolvedValue({ data: { session: null }, error: null }),
    ],
  ])('%s → same account opens, sync paused auth_required, nothing removed', async (_c, arrange) => {
    arrange();
    expect(await getSession()).toEqual({ session: null, profile: cachedProfile });
    const state = await localState();
    expect(state.status.paused).toBe('auth_required'); // never deletion_pending / account_deleted
    expect(state.status.unsynchronized).toBe(1);
    expect(state.persons).toBe(1);
    expect(await getActiveLocalAccount()).toBe(A);
    expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
  });

  test('an online check refreshes the session normally and never pauses sync', async () => {
    authGetSession.mockResolvedValue({ data: { session: stored }, error: null });
    from.mockReturnValue(
      profileQuery({
        data: { id: A, email: 'a@example.com', display_name: 'New', locale: 'ar', theme: 'system', currency: 'EGP', created_at: 'c', updated_at: 'u' },
        error: null,
        status: 200,
      }),
    );
    const result = await getSession();
    expect(result?.session).toBe(stored);
    expect(result?.profile.displayName).toBe('New');
    expect((await localState()).status.paused).toBeNull();
  });

  test('user sign-out keeps the data (store inactive) and the next open goes to Welcome', async () => {
    authGetSession.mockResolvedValue({ data: { session: stored }, error: null });
    const client = newQueryClient();
    client.setQueryData(['auth', 'session'], { session: stored, profile: cachedProfile });
    await signOutAndClearCache(client);

    expect(await getActiveLocalAccount()).toBeNull();
    expect(await listInactiveStores()).toEqual([{ userId: A, inactiveSince: expect.any(Number) }]);
    expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
    expect((await localState()).persons).toBe(1);

    authGetSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await getSession()).toBeNull();
  });
});

describe('never initialized → 001 behavior', () => {
  test('offline → network error (retry screen); rejected → signed out', async () => {
    await setActiveLocalAccount(A);
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });
    await expect(getSession()).rejects.toMatchObject({ category: 'network' });

    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });
    await expect(getSession()).resolves.toBeNull();
  });

  test('no current local account → offline is an error, no session is signed out', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });
    await expect(getSession()).rejects.toMatchObject({ category: 'network' });
    expect(readdirSync(mockDir)).toEqual([]); // nothing opened or created
  });
});
