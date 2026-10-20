import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { authSessionQueryOptions, selectAuthState } from '@/features/auth/useAuth';

import { emailUser, fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T062 — a session persists across a simulated app restart with no re-prompt (spec.md US5
 * scenario 1, FR-007), for either sign-in method. A restart is a fresh QueryClient over the same
 * stored session; Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

/** One app open: a new cache whose first session check reads the stored session. */
async function openApp() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await client.fetchQuery(authSessionQueryOptions);
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  fake.reset();
});

describe('session persistence (T062)', () => {
  it.each([
    ['Google', googleUser()],
    ['email/password', emailUser()],
  ])('%s session survives two restarts without signing in again', async (_method, user) => {
    fake.rows.set(user.id, {
      id: user.id,
      email: user.email,
      display_name: 'Someone',
      locale: 'ar',
      theme: 'system',
      currency: 'EGP',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    fake.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'stored', user } },
      error: null,
    });

    expect(await openApp()).toBe('app');
    expect(await openApp()).toBe('app');

    expect(fake.auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(fake.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(fake.auth.signOut).not.toHaveBeenCalled();
  });
});
