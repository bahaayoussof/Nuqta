import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { selectAuthState } from '@/features/auth/useAuth';
import { AuthRepositoryError, signInWithGoogle } from '@/services/auth/authRepository';

import { AUTHORIZE_URL, fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T025 — Google sign-in happy path (spec.md US1 scenarios 1–2, FR-001/FR-005/FR-006), against
 * Jest mocks per ADR-020: no real project, no browser, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const openAuthSession = WebBrowser.openAuthSessionAsync as jest.Mock;

function guardDestinationFor(data: Awaited<ReturnType<typeof signInWithGoogle>> | null) {
  const { loading, session, error } = selectAuthState({ data, error: null });
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

beforeEach(() => {
  fake.reset();
  openAuthSession.mockResolvedValue({ type: 'success', url: 'nuqta://callback?code=auth-code' });
});

describe('Google sign-in (T025)', () => {
  it('fresh account: creates the profile from Google email/name and ends authenticated', async () => {
    const result = await signInWithGoogle();

    expect(fake.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'nuqta://callback', skipBrowserRedirect: true },
    });
    expect(openAuthSession).toHaveBeenCalledWith(AUTHORIZE_URL, 'nuqta://callback');
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('auth-code');

    // Only id/email/display_name are sent: locale/theme/currency come from the database defaults.
    expect(fake.upsert).toHaveBeenCalledWith(
      { id: 'user-1', email: 'person@example.com', display_name: 'Google Person' },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    expect(result.profile).toMatchObject({
      id: 'user-1',
      email: 'person@example.com',
      displayName: 'Google Person',
      locale: 'ar',
      theme: 'system',
      currency: 'EGP',
    });
    expect(result.session.user.id).toBe('user-1');
    expect(guardDestinationFor(result)).toBe('app');
  });

  it('existing account: signs into the same profile, no duplicate, name not overwritten', async () => {
    // The profile already exists, and Google now reports a different name.
    fake.rows.set('user-1', {
      id: 'user-1',
      email: 'person@example.com',
      display_name: 'Original Name',
      locale: 'en',
      theme: 'dark',
      currency: 'EGP',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'access', user: googleUser({ name: 'Renamed At Google' }) } },
      error: null,
    });

    const result = await signInWithGoogle();

    expect(fake.rows.size).toBe(1);
    expect(result.profile).toMatchObject({ displayName: 'Original Name', locale: 'en', theme: 'dark' });
    expect(guardDestinationFor(result)).toBe('app');
  });

  it('uses the Google email as display name when Google provides no name', async () => {
    fake.reset(googleUser({ name: null }));

    const result = await signInWithGoogle();

    expect(result.profile.displayName).toBe('person@example.com');
  });

  it('never calls a session-revocation API (FR-009)', async () => {
    await signInWithGoogle();

    expect(fake.auth.signOut).not.toHaveBeenCalled();
  });
});

describe('Google sign-in failures (contracts/auth-service.md)', () => {
  async function failure(): Promise<AuthRepositoryError> {
    const error = await signInWithGoogle().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthRepositoryError);
    return error as AuthRepositoryError;
  }

  it('provider error in the redirect → provider_error, nothing exchanged, no profile', async () => {
    openAuthSession.mockResolvedValue({ type: 'success', url: 'nuqta://callback?error=server_error' });

    expect((await failure()).category).toBe('provider_error');
    expect(fake.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(fake.rows.size).toBe(0);
  });

  it('exchange refused by the auth server (4xx) → provider_error', async () => {
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError('invalid flow state', 400, 'flow_state_not_found'),
    });

    expect((await failure()).category).toBe('provider_error');
    expect(fake.rows.size).toBe(0);
  });

  it('exchange cannot reach the backend → network', async () => {
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });

    expect((await failure()).category).toBe('network');
  });

  it('profile bootstrap fails → typed error and the new session is dropped locally', async () => {
    fake.upsert.mockResolvedValueOnce({ error: { message: 'boom' }, status: 500 } as never);

    expect((await failure()).category).toBe('server_error');
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(fake.rows.size).toBe(0);
  });

  it('is safe to retry after a failure', async () => {
    fake.upsert.mockResolvedValueOnce({ error: { message: 'boom' }, status: 0 } as never);
    expect((await failure()).category).toBe('network');

    const result = await signInWithGoogle();

    expect(result.profile.id).toBe('user-1');
    expect(fake.rows.size).toBe(1);
  });
});
