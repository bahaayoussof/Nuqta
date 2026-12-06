// T036 (US4, testing-plan A6, ADR-026): an expired or rejected session pauses sync only. Local
// reads and writes keep working, nothing is sent or removed, and the pause is never a deletion
// pause. Only an explicit, successful sign-in of the same account resumes it (T037) — a session
// that merely reappears does not; another account's sign-in leaves the old store inactive and
// never sends its queue. Real lifecycle functions over node:sqlite files and the fake backends.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { handleBackendError, resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import {
  acceptSignIn,
  authSessionQueryOptions,
  requestReauthentication,
  selectAuthState,
  useReauthentication,
} from '@/features/auth/useAuth';
import { loadAccountStore } from '@/features/sync/useAccountStore';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';
import { AuthRepositoryError } from '@/services/auth/authRepository';
import {
  type AccountStore,
  closeAccountStore,
  listInactiveStores,
  openAccountStore,
  reconcilePendingDeletions,
  removeAccountStore,
} from '@/services/local/accountStore';
import {
  archivePerson,
  createPerson,
  getPerson,
  listActivePersons,
  updatePerson,
} from '@/services/persons/personsRepository';
import { syncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-auth-expiry-'));
let mockSessionUser: string | null = null;
let mockRefreshOk = false;
/** Every write request that reached a fake table, in order. */
const mockWrites: string[] = [];
const mockSignOut = jest.fn();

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
jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        const builder = (table === 'persons' ? persons : occasions).supabase.from(table);
        return {
          ...builder,
          insert: (payload: { id: string }) => {
            mockWrites.push(`insert ${payload.id}`);
            return builder.insert(payload);
          },
          update: (payload: object) => {
            mockWrites.push('update');
            return builder.update(payload);
          },
        };
      },
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
          error: null,
        }),
        refreshSession: async () =>
          mockRefreshOk
            ? { data: { session: { user: { id: mockSessionUser } } }, error: null }
            : { data: {}, error: { message: 'Invalid Refresh Token' } },
        signOut: (...args: unknown[]) => {
          mockSignOut(...args);
          mockSessionUser = null;
          return Promise.resolve({ error: null });
        },
      },
    },
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const profileOf = (id: string) => ({ id, email: `${id}@x`, displayName: id });
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

/** The app after an explicit sign-in: cache entry, store loaded by the guard, engine started. */
async function signIn(userId: string, qc: QueryClient): Promise<AccountStore> {
  mockSessionUser = userId;
  fakePersons.signInAs(userId);
  acceptSignIn(qc, { session: { user: { id: userId } }, profile: profileOf(userId) } as never);
  return startStore(userId, qc);
}

/** What the `(app)` guard does when it (re)loads the store: no sign-in involved. */
async function startStore(userId: string, qc: QueryClient): Promise<AccountStore> {
  const loaded = await loadAccountStore(userId, profileOf(userId));
  expect(loaded.state).toBe('ready');
  syncEngine.start(loaded.store!, syncEngineOptions(qc, loaded.store!));
  await settle();
  return loaded.store!;
}

/** A send answered 401 whose refresh the auth server rejects → `auth_required`. */
async function rejectSession(store: AccountStore) {
  fakePersons.failNext('unauthorized');
  await syncEngine.syncUntilIdle();
  expect((await store.status()).paused).toBe('auth_required');
}

const fileOf = (userId: string) => join(mockDir, `nuqta-${userId}.db`);

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  syncEngine.stop();
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  await AsyncStorage.clear();
  fakePersons.reset();
  mockSessionUser = null;
  mockRefreshOk = false;
  mockWrites.length = 0;
  mockSignOut.mockClear();
  useReauthentication.getState().setRequested(false);
});

afterEach(async () => {
  syncEngine.stop();
  await settle();
  await closeAccountStore(A);
  await closeAccountStore(B);
});

test('401 with a successful refresh → retried and confirmed, sync never paused', async () => {
  const store = await signIn(A, newClient());
  mockRefreshOk = true;
  fakePersons.failNext('unauthorized');
  const x = await createPerson(person('X'));
  await syncEngine.syncUntilIdle();
  expect(await store.get('person', x.id)).toMatchObject({ sync_state: 'synced' });
  expect((await store.status()).paused).toBeNull();
});

test('rejected during sync → auth_required; local CRUD keeps working, new ops queue, nothing sent or removed', async () => {
  const store = await signIn(A, newClient());
  const x = await createPerson(person('X'));
  await syncEngine.syncUntilIdle();
  await updatePerson(x.id, person('X2'));
  await rejectSession(store);

  mockWrites.length = 0;
  const y = await createPerson(person('Y'));
  await updatePerson(y.id, { ...person('Y'), notes: 'note' });
  await archivePerson(x.id);
  expect((await listActivePersons()).map((p) => p.name)).toEqual(['Y']);
  expect((await getPerson(y.id)).notes).toBe('note');
  syncEngine.trigger();
  await syncEngine.syncUntilIdle();

  expect(mockWrites).toEqual([]); // no request while paused
  const status = await store.status();
  expect(status.paused).toBe('auth_required'); // never deletion_pending / account_deleted
  expect(status.unsynchronized).toBe(4); // X update + archive, Y create + update
  expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
  expect(mockSignOut).not.toHaveBeenCalled();
});

test.each(['network', 'server_error'] as const)(
  '%s during sync is never an auth or deletion pause',
  async (failure) => {
    const store = await signIn(A, newClient());
    fakePersons.failNext(failure);
    await createPerson(person('X'));
    await syncEngine.syncUntilIdle();
    expect((await store.status()).paused).toBeNull();
  },
);

test('backend call answered invalid_session → paused, store and cache kept, stays in (app), no sign-out', async () => {
  const qc = newClient();
  const store = await signIn(A, qc);
  await createPerson(person('X'));
  qc.setQueryData(['persons', 'list'], ['cached']);

  await handleBackendError(qc, new AuthRepositoryError('invalid_session'));

  expect((await store.status()).paused).toBe('auth_required');
  expect((await store.status()).unsynchronized).toBe(1);
  expect(qc.getQueryData(['persons', 'list'])).toEqual(['cached']);
  const auth = selectAuthState({
    data: qc.getQueryData(authSessionQueryOptions.queryKey),
    error: null,
  });
  expect(auth).toMatchObject({ session: null, userId: A });
  expect(resolveRouteGuardDestination(auth.loading, Boolean(auth.userId))).toBe('app');
  expect(mockSignOut).not.toHaveBeenCalled();
  expect((await listActivePersons()).map((p) => p.name)).toEqual(['X']); // local use continues
  mockWrites.length = 0;
  syncEngine.trigger();
  await settle();
  expect(mockWrites).toEqual([]);
});

test('a reappearing session never resumes; explicit same-account sign-in resumes from the first unconfirmed op', async () => {
  const qc = newClient();
  let store = await signIn(A, qc);
  const x = await createPerson(person('X'));
  await syncEngine.syncUntilIdle();
  await updatePerson(x.id, person('X2')); // first unconfirmed op, made before the pause
  await rejectSession(store);
  const y = await createPerson(person('Y')); // made while paused

  // The stored session for A comes back (token refresh, next app open): still paused.
  mockWrites.length = 0;
  store = await startStore(A, qc);
  await syncEngine.syncUntilIdle();
  expect(mockWrites).toEqual([]);
  expect((await store.status()).paused).toBe('auth_required');

  // Re-authentication from local mode, then an explicit sign-in of A.
  requestReauthentication(qc);
  expect(useReauthentication.getState().requested).toBe(true);
  // A cached rejected session would send the `(auth)` guard straight back to `(app)`.
  expect(qc.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({
    session: null,
    profile: { id: A },
  });
  fakePersons.applyThenDrop(); // first resumed send: applied, response lost → retried
  store = await signIn(A, qc);
  expect(useReauthentication.getState().requested).toBe(false);
  for (let i = 0; i < 3 && (await store.status()).unsynchronized > 0; i += 1) {
    await syncEngine.syncUntilIdle();
  }

  expect(mockWrites[0]).toBe('update'); // X's older op first
  expect(mockWrites).toContain(`insert ${y.id}`);
  const status = await store.status();
  expect(status).toMatchObject({ paused: null, unsynchronized: 0 });
  expect(fakePersons.rows.get(x.id)).toMatchObject({ name: 'X2', version: 2 }); // applied once
  expect(fakePersons.rows.get(y.id)).toMatchObject({ name: 'Y', user_id: A });
  expect(await store.get('person', y.id)).toMatchObject({ sync_state: 'synced' });
});

// The ADR-025 resolution of `deletion_pending` (status check / `resolveDeletionFailed`, also on a
// same-account sign-in) is T063; until then the resume path of T037 leaves it alone.
test('explicit sign-in resumes auth_required only; deletion_pending stays for the ADR-025 resolution', async () => {
  const qc = newClient();
  const store = await signIn(A, qc);
  await createPerson(person('X'));
  await store.pauseSync('deletion_pending');
  await store.pauseSync('auth_required'); // an auth failure never hides the deletion pause
  expect((await store.status()).paused).toBe('deletion_pending');

  const again = await signIn(A, qc);
  await syncEngine.syncUntilIdle();
  expect((await again.status()).paused).toBe('deletion_pending');
  expect(mockWrites).toEqual([]);
});

test("another account's sign-in: old store inactive and byte-identical, its queue never sent; back to A resumes only A", async () => {
  const qc = newClient();
  const storeA = await signIn(A, qc);
  const x = await createPerson(person('A synced'));
  await syncEngine.syncUntilIdle();
  await rejectSession(storeA);
  const y = await createPerson(person('A queued'));
  qc.setQueryData(['persons', 'list'], ['A data']);

  syncEngine.stop();
  await closeAccountStore(A);
  const bytesA = readFileSync(fileOf(A));

  // B signs in from local mode: A's cached queries go before B's session is shown.
  requestReauthentication(qc);
  const storeB = await signIn(B, qc);
  expect(qc.getQueryData(['persons', 'list'])).toBeUndefined();
  expect((await listActivePersons()).map((p) => p.name)).toEqual([]);
  const b = await createPerson(person('B only'));
  await syncEngine.syncUntilIdle();
  expect(await storeB.get('person', b.id)).toMatchObject({ sync_state: 'synced' });

  expect(await listInactiveStores()).toEqual([{ userId: A, inactiveSince: expect.any(Number) }]);
  expect(readFileSync(fileOf(A)).equals(bytesA)).toBe(true);
  expect(fakePersons.rows.has(y.id)).toBe(false);
  expect([...fakePersons.rows.values()].filter((r) => r.user_id === B).map((r) => r.id)).toEqual([
    b.id,
  ]);

  // A signs back in: only A's own store and queue come back and resume.
  const storeA2 = await signIn(A, qc);
  await syncEngine.syncUntilIdle();
  expect(await storeA2.status()).toMatchObject({ paused: null, unsynchronized: 0 });
  expect(fakePersons.rows.get(y.id)).toMatchObject({ user_id: A, name: 'A queued' });
  expect((await listActivePersons()).map((p) => p.name).sort()).toEqual(['A queued', 'A synced']);
  expect(await listInactiveStores()).toEqual([{ userId: B, inactiveSince: expect.any(Number) }]);
  expect(fakePersons.rows.get(x.id)?.user_id).toBe(A);

  syncEngine.stop();
  await closeAccountStore(B);
  const { store: b2 } = await openAccountStore(B);
  expect(await b2.status()).toMatchObject({ paused: null, unsynchronized: 0 });
  expect((await b2.list('person')).map((p) => p.name)).toEqual(['B only']);
});

// RB-1b / testing-plan A12 #9: the account was deleted elsewhere (no deletion request on this
// device). The server can only reject the session; the app must never read that as a deletion.
test('A12 #9 deleted elsewhere: auth_required only, data usable, status never asked, nothing auto-removed, user removal works', async () => {
  const qc = newClient();
  const store = await signIn(A, qc);
  const x = await createPerson(person('Kept'));
  await syncEngine.syncUntilIdle();
  await updatePerson(x.id, { ...person('Kept'), notes: 'unsent' });

  // deleteElsewhere(A): the next server contact is rejected and cannot be refreshed.
  await rejectSession(store);
  expect(await store.deletionRequest()).toBeNull();

  const check = jest.fn();
  expect(await reconcilePendingDeletions(check)).toEqual([]);
  expect(check).not.toHaveBeenCalled(); // no request on this device → no status call

  // Restart: still there, still usable, still only auth_required, queue intact and unsent.
  syncEngine.stop();
  await closeAccountStore(A);
  const again = await startStore(A, qc);
  mockWrites.length = 0;
  syncEngine.trigger();
  await syncEngine.syncUntilIdle();
  expect(mockWrites).toEqual([]);
  expect((await again.status()).paused).toBe('auth_required');
  expect((await again.status()).unsynchronized).toBe(1);
  expect((await getPerson(x.id)).notes).toBe('unsent');
  expect(readdirSync(mockDir)).toContain(`nuqta-${A}.db`);
  expect(mockSignOut).not.toHaveBeenCalled();

  // Only the user's explicit removal (sign-out → remove) deletes it.
  syncEngine.stop();
  await removeAccountStore(A, { signOut: true });
  expect(readdirSync(mockDir).some((f) => f.includes(A))).toBe(false);
});
