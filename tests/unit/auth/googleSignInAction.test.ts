import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import {
  authSessionQueryOptions,
  googleSignInErrorKey,
  googleSignInMutationOptions,
  selectAuthState,
} from '@/features/auth/useAuth';
import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';
import { AuthRepositoryError, getSession, signInWithGoogle } from '@/services/auth/authRepository';

/**
 * T028/T029 — the Google sign-in action behind the Welcome button, and its localized error copy.
 * Hook logic is driven through TanStack Query observers (no component renderer, per ADR-020).
 */

jest.mock('@/services/auth/authRepository', () => ({
  ...jest.requireActual('@/services/auth/authRepository'),
  getSession: jest.fn(),
  signInWithGoogle: jest.fn(),
}));
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

const getSessionMock = getSession as jest.Mock;
const signInWithGoogleMock = signInWithGoogle as jest.Mock;

const signedIn = {
  session: { access_token: 'access', user: { id: 'user-1' } },
  profile: { id: 'user-1', email: 'person@example.com', displayName: 'Google Person' },
};

/** A client whose app-open session check has already answered "signed out". */
async function signedOutClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  getSessionMock.mockResolvedValue(null);
  await client.fetchQuery(authSessionQueryOptions);
  return client;
}

function guardDestination(client: QueryClient) {
  const result = new QueryObserver(client, authSessionQueryOptions).getCurrentResult();
  const { loading, session, error } = selectAuthState(result);
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Google sign-in action (T028)', () => {
  it('success becomes the shared session, so the guard moves from Welcome into the app', async () => {
    const client = await signedOutClient();
    expect(guardDestination(client)).toBe('auth');
    signInWithGoogleMock.mockResolvedValue(signedIn);

    await new MutationObserver(client, googleSignInMutationOptions(client)).mutate();

    expect(guardDestination(client)).toBe('app');
    // The sign-in result is used as-is: no second backend session check.
    expect(getSessionMock).toHaveBeenCalledTimes(1);
  });

  it.each(['cancelled', 'network', 'provider_error', 'server_error'] as const)(
    '%s keeps the user signed out at Welcome and can be retried',
    async (category) => {
      const client = await signedOutClient();
      const observer = new MutationObserver(client, googleSignInMutationOptions(client));
      signInWithGoogleMock.mockRejectedValueOnce(new AuthRepositoryError(category));

      await expect(observer.mutate()).rejects.toMatchObject({ category });

      expect(guardDestination(client)).toBe('auth');
      expect(observer.getCurrentResult().isPending).toBe(false);

      signInWithGoogleMock.mockResolvedValueOnce(signedIn);
      await observer.mutate();

      expect(observer.getCurrentResult().error).toBeNull();
      expect(guardDestination(client)).toBe('app');
    },
  );
});

describe('Google sign-in error copy (T029)', () => {
  it.each([
    ['cancelled', 'welcome.google.errors.cancelled'],
    ['network', 'welcome.google.errors.network'],
    ['provider_error', 'welcome.google.errors.provider'],
    ['server_error', 'welcome.google.errors.provider'],
  ] as const)('%s → %s', (category, key) => {
    expect(googleSignInErrorKey(new AuthRepositoryError(category))).toBe(key);
  });

  it('an unexpected error reads as the generic sign-in failure', () => {
    expect(googleSignInErrorKey(new Error('boom'))).toBe('welcome.google.errors.provider');
  });

  it('every key used by the Welcome screen has Arabic and English copy', () => {
    const keys = [
      'welcome.google.action',
      'welcome.google.errors.cancelled',
      'welcome.google.errors.network',
      'welcome.google.errors.provider',
    ];
    const lookup = (resources: unknown, key: string) =>
      key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], resources);

    for (const key of keys) {
      const ar = lookup(authAr, key);
      const en = lookup(authEn, key);
      expect(typeof ar === 'string' && ar.trim()).toBeTruthy();
      expect(typeof en === 'string' && en.trim()).toBeTruthy();
      expect(ar).not.toBe(en);
    }
  });
});
