import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import {
  authSessionQueryOptions,
  selectAuthState,
  signOutAndClearCache,
} from '@/features/auth/useAuth';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T063 — sign-out clears the session and blocks access to previously visible data (spec.md US5
 * scenario 2, FR-009–FR-011). Drives the sign-out action behind `useAuth().signOut` against a
 * cache that holds the signed-in session and another feature's data; Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = emailUser();
const otherDataKey = ['persons', 'list'];

function signedInClient() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(authSessionQueryOptions.queryKey, {
    session: { access_token: 'access', user },
    profile: { id: user.id, email: user.email, displayName: 'Form Name' },
  } as never);
  client.setQueryData(otherDataKey, [{ name: 'Someone' }]);
  return client;
}

function guardDestination(client: QueryClient) {
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  fake.reset();
});

describe('sign-out (T063)', () => {
  it('ends this device only, signs out, and drops all previously cached data', async () => {
    const client = signedInClient();
    expect(guardDestination(client)).toBe('app');

    await signOutAndClearCache(client);

    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(guardDestination(client)).toBe('auth');
    expect(client.getQueryData(otherDataKey)).toBeUndefined();
    // Signed out is a resolved answer: no new backend check is needed to show Welcome.
    expect(fake.auth.getSession).not.toHaveBeenCalled();
  });

  it('a failed server call still leaves the app signed out (the local session is gone)', async () => {
    const client = signedInClient();
    fake.auth.signOut.mockResolvedValueOnce({ error: new Error('Network request failed') });

    await signOutAndClearCache(client);

    expect(guardDestination(client)).toBe('auth');
    expect(client.getQueryData(otherDataKey)).toBeUndefined();
  });
});
