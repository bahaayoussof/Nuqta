import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';
import {
  deleteAccountMutationOptions,
  useAccountDeletedNotice,
} from '@/features/auth/useDeleteAccount';
import { signInWithGoogle } from '@/services/auth/authRepository';

import { fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T072 — confirmed deletion removes the profile and owned data, signs the user out, and a later
 * sign-in with the same identity starts from a brand-new profile (spec.md US7 scenario 2,
 * FR-013/FR-015/FR-016). The Edge Function is faked: on success the server side is gone (the
 * `auth.users` row and, by cascade, the profile). Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-crypto', () => {
  const crypto = jest.requireActual('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    getRandomBytes: (n: number) => crypto.randomBytes(n),
    digestStringAsync: async (_: string, s: string) =>
      crypto.createHash('sha256').update(s).digest('hex'),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  };
});

const user = googleUser();

function guardDestination(client: QueryClient) {
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  fake.reset(user);
  useAccountDeletedNotice.getState().setVisible(false);
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
    type: 'success',
    url: 'nuqta://callback?code=abc',
  });
  fake.functions.invoke.mockImplementation(async () => {
    fake.rows.clear();
    return { data: { deleted: true }, error: null };
  });
});

describe('account deletion (T072)', () => {
  it('deletes server-side, then signs out, drops cached data and confirms on Welcome', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
    const signedIn = await signInWithGoogle();
    const firstProfile = signedIn.profile;
    client.setQueryData(authSessionQueryOptions.queryKey, signedIn);
    client.setQueryData(['persons'], ['someone']);
    expect(guardDestination(client)).toBe('app');

    await new MutationObserver(client, deleteAccountMutationOptions(client)).mutate();

    // The trusted function is called with the user's own session — no credential parameter.
    expect(fake.functions.invoke).toHaveBeenCalledWith('delete-account', {
      method: 'POST',
      body: { op: 'delete', request_id: expect.any(String), verifier: expect.any(String) },
    });
    expect(fake.rows.size).toBe(0);
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(guardDestination(client)).toBe('auth');
    expect(client.getQueryData(['persons'])).toBeUndefined();
    expect(useAccountDeletedNotice.getState().visible).toBe(true);

    // Signing in again with the same Google identity creates a fresh profile with the defaults.
    const again = await signInWithGoogle();
    expect(fake.upsert).toHaveBeenLastCalledWith(
      { id: user.id, email: user.email, display_name: 'Google Person' },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    expect(fake.rows.size).toBe(1);
    expect(again.profile).toMatchObject({ id: firstProfile.id, locale: 'ar', currency: 'EGP' });
  });
});
