import { AuthApiError } from '@supabase/supabase-js';
import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { handleBackendError, resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';
import { AuthRepositoryError } from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T064 — a validity check that finds the session invalid moves the app to signed-out, on app open
 * and on a backend call, with no real-time listener involved (FR-008).
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = emailUser();

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
}

function guardDestination(client: QueryClient) {
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

function signedIn(client: QueryClient) {
  client.setQueryData(authSessionQueryOptions.queryKey, {
    session: { access_token: 'access', user },
    profile: { id: user.id },
  } as never);
}

beforeEach(() => {
  fake.reset();
});

afterEach(() => {
  expect(fake.auth.onAuthStateChange).not.toHaveBeenCalled();
});

describe('session validity (T064)', () => {
  it('app open: a stored session whose refresh the auth server rejects → signed out', async () => {
    fake.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'revoked', user } },
      error: null,
    });
    // Profile request answered 401, then the refresh is refused.
    fake.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: { message: 'JWT expired' }, status: 401 }),
        }),
      }),
    } as never);
    fake.auth.refreshSession.mockResolvedValue({
      data: { session: null, user: null },
      error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'),
    });
    const client = newClient();

    await client.fetchQuery(authSessionQueryOptions);

    expect(guardDestination(client)).toBe('auth');
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('backend call answered invalid_session → signed out, other data dropped', async () => {
    const client = newClient();
    signedIn(client);
    client.setQueryData(['persons'], ['someone']);

    await handleBackendError(client, new AuthRepositoryError('invalid_session'));

    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(guardDestination(client)).toBe('auth');
    expect(client.getQueryData(['persons'])).toBeUndefined();
  });

  it.each(['network', 'server_error'] as const)(
    'backend call failing with %s keeps the session',
    (category) => {
      const client = newClient();
      signedIn(client);

      handleBackendError(client, new AuthRepositoryError(category));
      handleBackendError(client, new Error('unrelated'));

      expect(fake.auth.signOut).not.toHaveBeenCalled();
      expect(guardDestination(client)).toBe('app');
    },
  );
});
