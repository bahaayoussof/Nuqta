// FR-004: the first session check of an app open answers from the initialized current local
// account at once; the online check settles in the cache when it arrives, and never undoes a
// sign-in or sign-out that happened in between. A later refresh() is the full check, as before.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { QueryClient } from '@tanstack/react-query';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  authSessionQueryOptions,
  forgetSignedInUser,
  settleSessionCheck,
} from '@/features/auth/useAuth';
import { openLocalFirst } from '@/services/auth/authRepository';
import { supabase } from '@/services/auth/supabaseClient';
import { loadAccountStore } from '@/features/sync/useAccountStore';
import {
  closeAccountStore,
  currentStoreOrNull,
  getActiveLocalAccount,
  openAccountStore,
  setActiveLocalAccount,
} from '@/services/local/accountStore';

/** No garbage-collection timer: a default client's 5-minute timer kept Jest from exiting. */
const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-local-first-'));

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
const B = '22222222-2222-4222-8222-222222222222';
const authGetSession = supabase.auth.getSession as jest.Mock;
const authRefreshSession = supabase.auth.refreshSession as jest.Mock;
const authSignOut = supabase.auth.signOut as jest.Mock;
const from = supabase.from as jest.Mock;
const key = authSessionQueryOptions.queryKey;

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
const profileRow = (id: string, name: string) => ({
  id,
  email: `${name}@example.com`,
  display_name: name,
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: 'c',
  updated_at: 'u',
});
const stored = (id: string) => ({ user: { id }, access_token: 't' });
const profileQuery = (response: object) => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => response }) }),
});

/** A server session check that answers only when the test says so. */
function pendingSessionCheck() {
  let answer!: (value: object) => void;
  authGetSession.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  return answer;
}

/** Lets the queued promise callbacks (store writes, cache updates) run. */
const settle = async () => {
  for (let i = 0; i < 30; i++) await new Promise((resolve) => setImmediate(resolve));
};

async function initializedAccount() {
  await setActiveLocalAccount(A);
  const { store } = await openAccountStore(A);
  await store.initialize({ person: [], occasion: [] }, cachedProfile);
  await closeAccountStore(A);
}

async function storedState() {
  const { store } = await openAccountStore(A);
  const state = { paused: (await store.status()).paused, profile: await store.profile() };
  await closeAccountStore(A);
  return state;
}

beforeEach(async () => {
  for (const mock of [authGetSession, authRefreshSession, authSignOut, from]) mock.mockReset();
  authSignOut.mockResolvedValue({ error: null });
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
});

afterEach(() => closeAccountStore(A));

describe('openLocalFirst', () => {
  test('no initialized current local account → null, so the caller runs the full check', async () => {
    expect(await openLocalFirst()).toBeNull();
    await setActiveLocalAccount(A); // current, never initialized
    expect(await openLocalFirst()).toBeNull();
    expect(authGetSession).not.toHaveBeenCalled();
  });

  describe('initialized current local account', () => {
    beforeEach(initializedAccount);

    test('opens from the device before the server answers; the answer refreshes the profile', async () => {
      const answer = pendingSessionCheck();
      from.mockReturnValue(profileQuery({ data: profileRow(A, 'New'), error: null, status: 200 }));

      const local = await openLocalFirst();
      expect(local?.opened).toEqual({ session: null, profile: cachedProfile });

      answer({ data: { session: stored(A) }, error: null });
      const checked = await local?.checked;
      expect(checked).toMatchObject({ session: stored(A), profile: { id: A, displayName: 'New' } });
      expect(await storedState()).toMatchObject({ paused: null, profile: { displayName: 'New' } });
    });

    test('offline → the check has no answer and sync is not paused', async () => {
      authGetSession.mockResolvedValue({
        data: { session: null },
        error: new AuthRetryableFetchError('Network request failed', 0),
      });
      const local = await openLocalFirst();
      expect(await local?.checked).toBeUndefined();
      expect((await storedState()).paused).toBeNull();
    });

    test('rejected session → the same account, sync paused auth_required', async () => {
      authGetSession.mockResolvedValue({
        data: { session: null },
        error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
      });
      const local = await openLocalFirst();
      expect(await local?.checked).toEqual({ session: null, profile: cachedProfile });
      expect((await storedState()).paused).toBe('auth_required');
    });
  });
});

describe('the session query at app open', () => {
  beforeEach(initializedAccount);

  test('answers from the device, then holds the online answer once it arrives', async () => {
    const answer = pendingSessionCheck();
    from.mockReturnValue(profileQuery({ data: profileRow(A, 'A'), error: null, status: 200 }));
    const client = newQueryClient();

    expect(await client.fetchQuery(authSessionQueryOptions)).toEqual({
      session: null,
      profile: cachedProfile,
    });

    answer({ data: { session: stored(A) }, error: null });
    await settle();
    expect(client.getQueryData(key)).toMatchObject({ session: stored(A), profile: { id: A } });
  });

  test('offline keeps the local answer', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });
    const client = newQueryClient();
    await client.fetchQuery(authSessionQueryOptions);
    await settle();
    expect(client.getQueryData(key)).toEqual({ session: null, profile: cachedProfile });
  });

  test('a sign-out before the answer arrives is not undone by it', async () => {
    const answer = pendingSessionCheck();
    from.mockReturnValue(profileQuery({ data: profileRow(A, 'A'), error: null, status: 200 }));
    const client = newQueryClient();
    await client.fetchQuery(authSessionQueryOptions);

    forgetSignedInUser(client);
    answer({ data: { session: stored(A) }, error: null });
    await settle();
    expect(client.getQueryData(key)).toBeNull();
  });

  test('a refresh is the full check and waits for the server', async () => {
    const client = newQueryClient();
    client.setQueryData(key, { session: null, profile: cachedProfile });
    const answer = pendingSessionCheck();
    from.mockReturnValue(profileQuery({ data: profileRow(A, 'A'), error: null, status: 200 }));

    let done = false;
    // What refresh() does: run the query function again over the cached answer.
    const refreshed = client
      .fetchQuery({ ...authSessionQueryOptions, staleTime: 0 })
      .then(() => (done = true));
    await settle();
    expect(done).toBe(false); // still waiting for the server

    answer({ data: { session: stored(A) }, error: null });
    await refreshed;
    expect(client.getQueryData(key)).toMatchObject({ session: stored(A) });
  });
});

describe('settleSessionCheck', () => {
  const opened = { session: null, profile: cachedProfile };

  test('another account than the one opened → nothing of the first stays cached', () => {
    const client = newQueryClient();
    client.setQueryData(key, opened);
    client.setQueryData(['persons', A], ['p1']);
    const other = { session: null, profile: { ...cachedProfile, id: B } };

    settleSessionCheck(client, opened, other as never);
    expect(client.getQueryData(key)).toBe(other);
    expect(client.getQueryData(['persons', A])).toBeUndefined();
  });

  test('the same account keeps every cached query', () => {
    const client = newQueryClient();
    client.setQueryData(key, opened);
    client.setQueryData(['persons', A], ['p1']);
    const confirmed = { session: stored(A), profile: cachedProfile };

    settleSessionCheck(client, opened, confirmed as never);
    expect(client.getQueryData(key)).toEqual(confirmed);
    expect(client.getQueryData(['persons', A])).toEqual(['p1']);
  });
});

describe('a store load overtaken by another account', () => {
  test('only the newest load publishes its store and stays the current local account', async () => {
    for (const id of [B, A]) {
      await setActiveLocalAccount(id);
      const { store } = await openAccountStore(id);
      await store.initialize({ person: [], occasion: [] }, { ...cachedProfile, id });
      await closeAccountStore(id);
    }

    // A's load starts (the device answer), then the session check settles on B before it ends.
    const first = loadAccountStore(A, cachedProfile);
    const second = loadAccountStore(B, { ...cachedProfile, id: B });
    const [loadedA, loadedB] = await Promise.all([first, second]);

    expect(loadedA.state).not.toBe('ready');
    expect(loadedB.state).toBe('ready');
    expect(currentStoreOrNull()?.userId).toBe(B);
    expect(await getActiveLocalAccount()).toBe(B);
    await closeAccountStore(B);
  });
});

describe('the profile a store load writes', () => {
  beforeEach(initializedAccount);

  test('an older profile does not replace a newer one the session check already saved', async () => {
    const confirmed = { ...cachedProfile, displayName: 'New', updatedAt: '2026-06-01T00:00:00Z' };
    const { store } = await openAccountStore(A);
    await store.setProfile(confirmed);

    await loadAccountStore(A, cachedProfile); // the device answer the app opened with
    expect(await store.profile()).toMatchObject({ displayName: 'New' });

    await loadAccountStore(A, {
      ...confirmed,
      displayName: 'Newer',
      updatedAt: '2026-07-01T00:00:00Z',
    });
    expect(await store.profile()).toMatchObject({ displayName: 'Newer' });
    await closeAccountStore(A);
  });

  test('a newer profile saved while the write is under way is kept', async () => {
    const { store } = await openAccountStore(A);
    await store.setProfile(cachedProfile);
    const newer = { ...cachedProfile, displayName: 'New', updatedAt: '2026-06-01T00:00:00Z' };
    // The online check saves between the comparison and the write of the older profile.
    await Promise.all([store.setProfileUnlessNewer(cachedProfile), store.setProfile(newer)]);
    expect(await store.profile()).toMatchObject({ displayName: 'New' });
    await closeAccountStore(A);
  });

  test('the comparison keeps the microseconds the server sends', async () => {
    const { store } = await openAccountStore(A);
    const saved = (displayName: string, updatedAt: string) => ({
      ...cachedProfile,
      displayName,
      updatedAt,
    });
    await store.setProfile(saved('Saved', '2026-06-01T10:00:00.123999+00:00'));
    await store.setProfileUnlessNewer(saved('Older', '2026-06-01T10:00:00.123456+00:00'));
    expect(await store.profile()).toMatchObject({ displayName: 'Saved' });
    await store.setProfileUnlessNewer(saved('Later', '2026-06-01T10:00:00.124+00:00'));
    expect(await store.profile()).toMatchObject({ displayName: 'Later' });
    await closeAccountStore(A);
  });

  test('the check and the write compare the times the server sends', async () => {
    const { store } = await openAccountStore(A);
    const saved = (displayName: string, at: string | undefined) => ({
      ...cachedProfile,
      displayName,
      updatedAt: at,
    });

    // Server format: microseconds and an offset. 12:00+02:00 is 10:00Z, later than 09:30Z.
    await store.setProfile(saved('Saved', '2026-06-01T12:00:00.123456+02:00'));
    await store.setProfileUnlessNewer(saved('Older', '2026-06-01T09:30:00Z'));
    expect(await store.profile()).toMatchObject({ displayName: 'Saved' });

    await store.setProfileUnlessNewer(saved('Same', '2026-06-01T12:00:00.123456+02:00'));
    expect(await store.profile()).toMatchObject({ displayName: 'Same' });

    await store.setProfileUnlessNewer(saved('Later', '2026-06-01T10:00:01Z'));
    expect(await store.profile()).toMatchObject({ displayName: 'Later' });

    // No readable time on either side: written, as before.
    await store.setProfileUnlessNewer(saved('NoTime', undefined));
    expect(await store.profile()).toMatchObject({ displayName: 'NoTime' });
    await store.setProfileUnlessNewer(saved('Unreadable', 'u'));
    expect(await store.profile()).toMatchObject({ displayName: 'Unreadable' });
    await closeAccountStore(A);
  });
});
