import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';
import { AuthRepositoryError, getSession, signOut } from '@/services/auth/authRepository';
import { supabase } from '@/services/auth/supabaseClient';

/**
 * T019/T020 corrections. Fully mocked — nothing here reaches a Supabase project.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() },
    from: jest.fn(),
  },
}));

const authGetSession = supabase.auth.getSession as jest.Mock;
const authRefreshSession = supabase.auth.refreshSession as jest.Mock;
const authSignOut = supabase.auth.signOut as jest.Mock;
const from = supabase.from as jest.Mock;

const storedSession = { user: { id: 'user-1' }, access_token: 'token' };
const refreshedSession = { user: { id: 'user-1' }, access_token: 'refreshed-token' };
const profileRow = {
  id: 'user-1',
  email: 'a@example.com',
  display_name: 'A',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function mockStoredSession() {
  authGetSession.mockResolvedValue({ data: { session: storedSession }, error: null });
}

interface ProfileResponse {
  data: unknown;
  error: unknown;
  status: number;
}

const profileQuery = (response: ProfileResponse) => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => response }) }),
});

function mockProfileResponse(response: ProfileResponse) {
  from.mockReturnValue(profileQuery(response));
}

/** One response per profile request, in order. */
function mockProfileResponses(...responses: ProfileResponse[]) {
  responses.forEach((response) => from.mockReturnValueOnce(profileQuery(response)));
}

const profileOk: ProfileResponse = { data: profileRow, error: null, status: 200 };
const profileUnauthorized: ProfileResponse = { data: null, error: { message: 'JWT expired' }, status: 401 };
const profileOffline: ProfileResponse = {
  data: null,
  error: { message: 'TypeError: Network request failed' },
  status: 0,
};

beforeEach(() => {
  jest.resetAllMocks();
  authSignOut.mockResolvedValue({ error: null });
});

describe('authRepository.signOut', () => {
  it('ends only the local session (FR-009)', async () => {
    await expect(signOut()).resolves.toEqual({ success: true });
    expect(authSignOut).toHaveBeenCalledTimes(1);
    expect(authSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('reports failure without throwing', async () => {
    authSignOut.mockResolvedValue({ error: new Error('offline') });
    await expect(signOut()).resolves.toEqual({ success: false });
  });
});

describe('authRepository.getSession', () => {
  it('returns the session and mapped profile when both are valid', async () => {
    mockStoredSession();
    mockProfileResponse({ data: profileRow, error: null, status: 200 });

    const result = await getSession();

    expect(result?.session).toBe(storedSession);
    expect(result?.profile).toMatchObject({ id: 'user-1', displayName: 'A', locale: 'ar' });
  });

  it('returns null when no session is stored', async () => {
    authGetSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(getSession()).resolves.toBeNull();
    expect(from).not.toHaveBeenCalled();
  });

  it('returns null when Supabase reports the stored session invalid', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new Error('Invalid Refresh Token'),
    });

    await expect(getSession()).resolves.toBeNull();
  });

  it('returns null when the session has no profile row', async () => {
    mockStoredSession();
    mockProfileResponse({ data: null, error: null, status: 200 });

    await expect(getSession()).resolves.toBeNull();
  });

  it('throws `network` — not signed-out — when the session refresh cannot reach the backend', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });

    await expect(getSession()).rejects.toMatchObject({ category: 'network' });
  });

  it('throws `network` — not signed-out — when the profile fetch cannot reach the backend', async () => {
    mockStoredSession();
    mockProfileResponse({ data: null, error: { message: 'TypeError: Network request failed' }, status: 0 });

    await expect(getSession()).rejects.toBeInstanceOf(AuthRepositoryError);
    await expect(getSession()).rejects.toMatchObject({ category: 'network' });
    expect(authSignOut).not.toHaveBeenCalled();
  });

  it('throws `server_error` — not signed-out — when the backend fails the profile fetch', async () => {
    mockStoredSession();
    mockProfileResponse({ data: null, error: { message: 'relation does not exist' }, status: 404 });

    await expect(getSession()).rejects.toMatchObject({ category: 'server_error' });
    expect(authSignOut).not.toHaveBeenCalled();
  });

  it('throws `server_error` — not signed-out, not `network` — when the auth server fails the refresh', async () => {
    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Service Unavailable', 503),
    });
    await expect(getSession()).rejects.toMatchObject({ category: 'server_error' });

    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError('Internal Server Error', 500, undefined),
    });
    await expect(getSession()).rejects.toMatchObject({ category: 'server_error' });
  });

  describe('when the profile request answers 401', () => {
    it('refreshes once and keeps the session when the refreshed token is accepted', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized, profileOk);
      authRefreshSession.mockResolvedValue({ data: { session: refreshedSession }, error: null });

      const result = await getSession();

      expect(result?.session).toBe(refreshedSession);
      expect(result?.profile).toMatchObject({ id: 'user-1' });
      expect(authRefreshSession).toHaveBeenCalledTimes(1);
      expect(authSignOut).not.toHaveBeenCalled();
    });

    it('returns null and drops the local session only when the auth server rejects the refresh', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized);
      authRefreshSession.mockResolvedValue({
        data: { session: null },
        error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
      });

      await expect(getSession()).resolves.toBeNull();
      expect(authSignOut).toHaveBeenCalledWith({ scope: 'local' });
    });

    it('still resolves to signed-out when dropping the local session reports failure', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized);
      authRefreshSession.mockResolvedValue({
        data: { session: null },
        error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
      });
      authSignOut.mockResolvedValue({ error: new Error('offline') });

      await expect(getSession()).resolves.toBeNull();
    });

    it('throws `network` and keeps the stored session when the refresh cannot reach the backend', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized);
      authRefreshSession.mockResolvedValue({
        data: { session: null },
        error: new AuthRetryableFetchError('Network request failed', 0),
      });

      await expect(getSession()).rejects.toMatchObject({ category: 'network' });
      expect(authSignOut).not.toHaveBeenCalled();
    });

    it('throws `server_error` and keeps the stored session when the auth server fails the refresh', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized);
      authRefreshSession.mockResolvedValue({
        data: { session: null },
        error: new AuthApiError('Internal Server Error', 500, undefined),
      });

      await expect(getSession()).rejects.toMatchObject({ category: 'server_error' });
      expect(authSignOut).not.toHaveBeenCalled();
    });

    it('throws `server_error` and keeps the stored session when a refreshed token is rejected too', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized, profileUnauthorized);
      authRefreshSession.mockResolvedValue({ data: { session: refreshedSession }, error: null });

      await expect(getSession()).rejects.toMatchObject({ category: 'server_error' });
      expect(authRefreshSession).toHaveBeenCalledTimes(1);
      expect(authSignOut).not.toHaveBeenCalled();
    });

    it('throws `network` and keeps the stored session when the repeated request cannot reach the backend', async () => {
      mockStoredSession();
      mockProfileResponses(profileUnauthorized, profileOffline);
      authRefreshSession.mockResolvedValue({ data: { session: refreshedSession }, error: null });

      await expect(getSession()).rejects.toMatchObject({ category: 'network' });
      expect(authSignOut).not.toHaveBeenCalled();
    });
  });
});

describe('shared auth session state', () => {
  // Two observers stand in for the `(auth)` and `(app)` layouts, which each call `useAuth()`.
  function observeTwice() {
    // `gcTime: Infinity` — no garbage-collection timer, so nothing outlives the test run.
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    // Created and subscribed one after the other, the way the layouts mount.
    const createObserver = () => new QueryObserver(client, authSessionQueryOptions);
    const observers: ReturnType<typeof createObserver>[] = [];
    const unsubscribe: (() => void)[] = [];
    for (let i = 0; i < 2; i += 1) {
      const observer = createObserver();
      unsubscribe.push(observer.subscribe(() => undefined));
      observers.push(observer);
    }
    const states = () => observers.map((observer) => selectAuthState(observer.getCurrentResult()));
    const settle = async () => {
      await Promise.all(observers.map((observer) => observer.refetch({ cancelRefetch: false })));
    };
    const cleanup = () => {
      unsubscribe.forEach((stop) => stop());
      client.clear();
    };
    return { observers, states, settle, cleanup };
  }

  it('starts in loading, not signed-out', () => {
    authGetSession.mockReturnValue(new Promise(() => undefined));
    const { states, cleanup } = observeTwice();

    for (const state of states()) {
      expect(state).toMatchObject({ loading: true, session: null, error: null });
    }
    cleanup();
  });

  it('gives every consumer the same session from a single check', async () => {
    mockStoredSession();
    mockProfileResponse({ data: profileRow, error: null, status: 200 });
    const { states, settle, cleanup } = observeTwice();

    await settle();

    const [first, second] = states();
    expect(first).toMatchObject({ loading: false, error: null, session: storedSession });
    expect(second).toEqual(first);
    expect(authGetSession).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('leaves loading with an error — no retry, no signed-out — when the check fails', async () => {
    mockStoredSession();
    mockProfileResponse({ data: null, error: { message: 'TypeError: Network request failed' }, status: 0 });
    const { states, settle, cleanup } = observeTwice();

    await settle();

    for (const state of states()) {
      expect(state.loading).toBe(false);
      expect(state.session).toBeNull();
      expect(state.error).toMatchObject({ category: 'network' });
      expect(resolveRouteGuardDestination(state.loading, Boolean(state.session), Boolean(state.error))).toBe('error');
    }
    expect(authGetSession).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('recovers for every consumer when a retry succeeds', async () => {
    mockStoredSession();
    mockProfileResponse({ data: null, error: { message: 'TypeError: Network request failed' }, status: 0 });
    const { observers, states, settle, cleanup } = observeTwice();
    await settle();

    mockProfileResponse({ data: profileRow, error: null, status: 200 });
    const retry = observers[0].refetch();
    for (const state of states()) {
      expect(state).toMatchObject({ loading: true, error: null });
    }
    await retry;

    for (const state of states()) {
      expect(state).toMatchObject({ loading: false, error: null, session: storedSession });
    }
    cleanup();
  });

  it('keeps the last known session when a later refresh fails', async () => {
    mockStoredSession();
    mockProfileResponse({ data: profileRow, error: null, status: 200 });
    const { observers, states, settle, cleanup } = observeTwice();
    await settle();

    mockProfileResponse({ data: null, error: { message: 'TypeError: Network request failed' }, status: 0 });
    await observers[0].refetch();

    for (const state of states()) {
      expect(state).toMatchObject({ loading: false, error: null, session: storedSession });
    }
    cleanup();
  });
});

describe('session transitions after a resolved check', () => {
  function observe() {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const observer = new QueryObserver(client, authSessionQueryOptions);
    const unsubscribe = observer.subscribe(() => undefined);
    const state = () => selectAuthState(observer.getCurrentResult());
    const destination = () => {
      const { loading, session, error } = state();
      return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
    };
    const cleanup = () => {
      unsubscribe();
      client.clear();
    };
    return { observer, state, destination, cleanup };
  }

  it('moves a signed-in user to signed-out when a later check finds the session invalid (FR-008)', async () => {
    mockStoredSession();
    mockProfileResponse(profileOk);
    const { observer, destination, cleanup } = observe();
    await observer.refetch({ cancelRefetch: false });
    expect(destination()).toBe('app');

    authGetSession.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });
    await observer.refetch();

    expect(destination()).toBe('auth');
    cleanup();
  });

  it('keeps a signed-in user in the app when a later check hits a refreshable 401 (FR-007)', async () => {
    mockStoredSession();
    mockProfileResponse(profileOk);
    const { observer, state, destination, cleanup } = observe();
    await observer.refetch({ cancelRefetch: false });

    from.mockReset();
    mockProfileResponses(profileUnauthorized, profileOk);
    authRefreshSession.mockResolvedValue({ data: { session: refreshedSession }, error: null });
    await observer.refetch();

    expect(destination()).toBe('app');
    // `toEqual`: the query cache structurally shares replaced data, so identity is not kept.
    expect(state().session).toEqual(refreshedSession);
    expect(authSignOut).not.toHaveBeenCalled();
    cleanup();
  });

  it('moves from the retry state to signed-out when the retry finds no valid session', async () => {
    mockStoredSession();
    mockProfileResponse(profileOffline);
    const { observer, destination, cleanup } = observe();
    await observer.refetch({ cancelRefetch: false });
    expect(destination()).toBe('error');

    authGetSession.mockResolvedValue({ data: { session: null }, error: null });
    await observer.refetch();

    expect(destination()).toBe('auth');
    cleanup();
  });
});

describe('resolveRouteGuardDestination', () => {
  it.each([
    [true, false, false, 'loading'],
    [true, true, true, 'loading'],
    [false, true, false, 'app'],
    [false, true, true, 'app'],
    [false, false, true, 'error'],
    [false, false, false, 'auth'],
  ] as const)('loading=%s session=%s failed=%s → %s', (loading, hasSession, failed, expected) => {
    expect(resolveRouteGuardDestination(loading, hasSession, failed)).toBe(expected);
  });
});
