import { FunctionsFetchError } from '@supabase/supabase-js';
import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { authSessionQueryOptions } from '@/features/auth/useAuth';
import {
  deleteAccountErrorKey,
  deleteAccountMutationOptions,
} from '@/features/auth/useDeleteAccount';

import { fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * 004 T029 (FR-025): account deletion is online-only. Opened offline (no usable session — the
 * current local account was opened from its store), it explains that a connection is needed
 * without calling the function; a request that cannot reach the backend says the same.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = googleUser();
const profile = { id: user.id, email: user.email, displayName: 'Google Person' };

function clientWith(session: object | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  client.setQueryData(authSessionQueryOptions.queryKey, { session, profile } as never);
  return client;
}

beforeEach(() => {
  fake.reset(user);
});

test('opened offline → errors.needsConnection, the function is never called, nothing changes', async () => {
  const client = clientWith(null);
  const observer = new MutationObserver(client, deleteAccountMutationOptions(client));
  const error = await observer.mutate().catch((caught: unknown) => caught);

  expect(deleteAccountErrorKey(error)).toBe('sync:errors.needsConnection');
  expect(fake.functions.invoke).not.toHaveBeenCalled();
  expect(fake.auth.signOut).not.toHaveBeenCalled();
  expect(client.getQueryData(authSessionQueryOptions.queryKey)).toMatchObject({ profile });
});

test('request cannot reach the backend → errors.needsConnection; any other failure reads as pending, never as failed (ADR-025)', async () => {
  fake.functions.invoke.mockResolvedValue({
    data: null,
    error: new FunctionsFetchError(new TypeError('Network request failed')),
  });
  const client = clientWith({ access_token: 'access', user });
  const observer = new MutationObserver(client, deleteAccountMutationOptions(client));
  const error = await observer.mutate().catch((caught: unknown) => caught);

  expect(fake.functions.invoke).toHaveBeenCalledTimes(1);
  expect(deleteAccountErrorKey(error)).toBe('sync:errors.needsConnection');
  expect(deleteAccountErrorKey(new Error('anything else'))).toBe('sync:deletion.pending');
});
