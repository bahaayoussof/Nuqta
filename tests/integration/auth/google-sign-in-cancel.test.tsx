import * as WebBrowser from 'expo-web-browser';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { selectAuthState } from '@/features/auth/useAuth';
import { AuthRepositoryError, signInWithGoogle } from '@/services/auth/authRepository';

import { fake } from '../../helpers/fakeAuthBackend';

/**
 * T026 — cancelling or denying Google consent (spec.md US1 scenario 3, SC-006): the user stays
 * signed out, the guard still resolves to the `(auth)` group (Welcome), and no profile exists.
 * Jest mocks per ADR-020.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const openAuthSession = WebBrowser.openAuthSessionAsync as jest.Mock;

beforeEach(() => {
  fake.reset();
});

describe('Google sign-in cancelled or denied (T026)', () => {
  it.each([
    ['browser session closed (iOS)', { type: 'cancel' }],
    ['browser session closed (Android)', { type: 'dismiss' }],
    [
      'consent denied at Google',
      { type: 'success', url: 'nuqta://callback?error=access_denied&error_description=denied' },
    ],
  ])('%s → cancelled, signed out at Welcome, no partial profile', async (_name, browserResult) => {
    openAuthSession.mockResolvedValue(browserResult);

    const error = await signInWithGoogle().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AuthRepositoryError);
    expect((error as AuthRepositoryError).category).toBe('cancelled');

    // No session was established and nothing touched `profiles`.
    expect(fake.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();
    expect(fake.rows.size).toBe(0);

    // The session check still answers "signed out", so the guard keeps the user in `(auth)`.
    const { loading, session, error: checkError } = selectAuthState({ data: null, error: null });
    expect(resolveRouteGuardDestination(loading, Boolean(session), Boolean(checkError))).toBe('auth');
  });

  it('can be retried successfully after a cancel', async () => {
    openAuthSession.mockResolvedValueOnce({ type: 'cancel' });
    await expect(signInWithGoogle()).rejects.toMatchObject({ category: 'cancelled' });

    openAuthSession.mockResolvedValueOnce({ type: 'success', url: 'nuqta://callback?code=auth-code' });
    const result = await signInWithGoogle();

    expect(result.profile.id).toBe('user-1');
    expect(fake.rows.size).toBe(1);
  });
});
