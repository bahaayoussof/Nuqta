import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';
import {
  deleteAccountMutationOptions,
  useAccountDeletedNotice,
} from '@/features/auth/useDeleteAccount';

import { fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T073 — a failed deletion leaves the account, its data and the session fully intact: no partial
 * local cleanup (spec.md US7 edge case, contracts/auth-service.md `deleteAccount()`). Jest mocks per
 * ADR-020; the Edge Function deletes all-or-nothing on the server, so a failure there leaves the
 * server untouched too.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = googleUser();

function signedInClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  client.setQueryData(authSessionQueryOptions.queryKey, {
    session: { access_token: 'access', user },
    profile: { id: user.id, email: user.email, displayName: 'Google Person' },
  } as never);
  client.setQueryData(['persons'], ['someone']);
  return client;
}

function guardDestination(client: QueryClient) {
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  fake.reset(user);
  useAccountDeletedNotice.getState().setVisible(false);
});

describe('deletion failure (T073)', () => {
  it.each([
    ['server failure', new FunctionsHttpError(new Response('{}', { status: 500 })), 'server_error'],
    ['network failure', new FunctionsFetchError(new TypeError('Network request failed')), 'network'],
  ])('%s → typed error, still signed in, nothing cleared', async (_case, functionError, category) => {
    fake.functions.invoke.mockResolvedValue({ data: null, error: functionError });
    const client = signedInClient();
    const observer = new MutationObserver(client, deleteAccountMutationOptions(client));

    await expect(observer.mutate()).rejects.toMatchObject({ category });

    expect(fake.auth.signOut).not.toHaveBeenCalled();
    expect(guardDestination(client)).toBe('app');
    expect(client.getQueryData(['persons'])).toEqual(['someone']);
    expect(useAccountDeletedNotice.getState().visible).toBe(false);
    expect(observer.getCurrentResult().isError).toBe(true);
  });
});
