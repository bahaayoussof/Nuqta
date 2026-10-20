import {
  AuthApiError,
  AuthPKCECodeVerifierMissingError,
  AuthRetryableFetchError,
  AuthWeakPasswordError,
} from '@supabase/supabase-js';
import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import {
  authSessionQueryOptions,
  emailLinkErrorKey,
  emailLinkMutationOptions,
  resendErrorKey,
  selectAuthState,
  signUpErrorKey,
} from '@/features/auth/useAuth';
import {
  AuthRepositoryError,
  completeSignUpConfirmation,
  exchangeEmailLinkCode,
  resendConfirmationEmail,
  signUpWithPassword,
  type SessionResult,
} from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T031 — email/password sign-up happy path (spec.md US2 scenarios 1–2, FR-005/FR-026), against
 * Jest mocks per ADR-020: no real project, no rendered screen. The confirmation link's code
 * exchange belongs to the callback route (T041); here the session it establishes is simulated.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const form = { email: 'new@example.com', password: 'secret1', displayName: 'Form Name' };

function guardDestinationFor(data: SessionResult | null) {
  const { loading, session, error } = selectAuthState({ data, error: null });
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

/** What Supabase holds once the confirmation link has been opened on this device. */
function confirmedSession(user = emailUser()) {
  fake.auth.getSession.mockResolvedValue({
    data: { session: { access_token: 'access', user } },
    error: null,
  });
}

beforeEach(() => {
  fake.reset();
});

describe('sign-up happy path (T031)', () => {
  it('submit → pending, no session/profile → confirm → profile from the form → authenticated', async () => {
    const pending = await signUpWithPassword(form);

    expect(pending).toEqual({ status: 'pending_confirmation' });
    expect(fake.auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'secret1',
      options: { emailRedirectTo: 'nuqta://callback', data: { display_name: 'Form Name' } },
    });
    // Unconfirmed: nothing to sign in with yet, and no profile row (FR-026).
    expect(fake.rows.size).toBe(0);
    expect(guardDestinationFor(null)).toBe('auth');

    confirmedSession();
    const result = await completeSignUpConfirmation();

    // Only id/email/display_name are sent: locale/theme/currency come from the database defaults.
    expect(fake.upsert).toHaveBeenCalledWith(
      { id: 'user-2', email: 'new@example.com', display_name: 'Form Name' },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    expect(result.profile).toMatchObject({
      id: 'user-2',
      email: 'new@example.com',
      displayName: 'Form Name',
      locale: 'ar',
      theme: 'system',
      currency: 'EGP',
    });
    expect(guardDestinationFor(result)).toBe('app');
  });

  it('confirming twice keeps one profile (create-if-missing)', async () => {
    confirmedSession();
    await completeSignUpConfirmation();
    await completeSignUpConfirmation();

    expect(fake.rows.size).toBe(1);
  });
});

describe('sign-up failures (contracts/auth-service.md)', () => {
  async function signUpFailure(): Promise<AuthRepositoryError> {
    const error = await signUpWithPassword(form).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthRepositoryError);
    return error as AuthRepositoryError;
  }

  it('password rejected by the provider → weak_password', async () => {
    fake.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthWeakPasswordError('Password should be at least 6 characters.', 422, [
        'length',
      ]),
    });

    expect((await signUpFailure()).category).toBe('weak_password');
  });

  it('backend unreachable → network', async () => {
    fake.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });

    expect((await signUpFailure()).category).toBe('network');
  });

  it('backend failing → server_error', async () => {
    fake.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('Internal error', 500, 'unexpected_failure'),
    });

    expect((await signUpFailure()).category).toBe('server_error');
  });
});

describe('confirmation failures (contracts/auth-service.md)', () => {
  async function confirmFailure(): Promise<AuthRepositoryError> {
    const error = await completeSignUpConfirmation().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthRepositoryError);
    return error as AuthRepositoryError;
  }

  it('no session established by the link → link_expired_or_used, no profile', async () => {
    fake.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    expect((await confirmFailure()).category).toBe('link_expired_or_used');
    expect(fake.rows.size).toBe(0);
  });

  it('session check unreachable → network', async () => {
    fake.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError('Network request failed', 0),
    });

    expect((await confirmFailure()).category).toBe('network');
  });

  it('profile bootstrap fails → typed error and the new session is dropped locally', async () => {
    confirmedSession();
    fake.upsert.mockResolvedValueOnce({ error: { message: 'boom' }, status: 500 } as never);

    expect((await confirmFailure()).category).toBe('server_error');
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(fake.rows.size).toBe(0);
  });
});

describe('resend confirmation email (FR-027)', () => {
  it('re-sends the signup email with the app redirect', async () => {
    await resendConfirmationEmail({ email: 'new@example.com' });

    expect(fake.auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'new@example.com',
      options: { emailRedirectTo: 'nuqta://callback' },
    });
  });

  it('provider rate limit → rate_limited', async () => {
    fake.auth.resend.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError(
        'For security purposes, you can only request this after 60 seconds.',
        429,
        'over_email_send_rate_limit',
      ),
    });

    const error = await resendConfirmationEmail({ email: 'new@example.com' }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AuthRepositoryError);
    expect((error as AuthRepositoryError).category).toBe('rate_limited');
  });
});

describe('email link callback (T041/T059, contracts/auth-service.md exchangeEmailLinkCode)', () => {
  function queryClient() {
    return new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
  }

  function linkSession(user = emailUser(), redirectType: 'recovery' | null = null) {
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'access', user }, user, redirectType },
      error: null,
    });
    confirmedSession(user);
  }

  it('sign-up link: code exchanged once → profile → session entry set → guard goes to app', async () => {
    linkSession();
    const client = queryClient();

    const type = await new MutationObserver(client, emailLinkMutationOptions(client)).mutate('c1');

    expect(type).toBe('signup');
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('c1');
    expect(fake.rows.size).toBe(1);
    const entry = client.getQueryData<SessionResult>(authSessionQueryOptions.queryKey);
    expect(entry?.profile.displayName).toBe('Form Name');
    expect(guardDestinationFor(entry ?? null)).toBe('app');
  });

  it('recovery link: reports recovery, creates no profile and leaves the session entry alone', async () => {
    linkSession(emailUser(), 'recovery');
    const client = queryClient();

    const type = await new MutationObserver(client, emailLinkMutationOptions(client)).mutate('c2');

    expect(type).toBe('recovery');
    expect(fake.rows.size).toBe(0);
    expect(client.getQueryData(authSessionQueryOptions.queryKey)).toBeUndefined();
  });

  async function exchangeFailure(error: unknown): Promise<AuthRepositoryError> {
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null, redirectType: null },
      error,
    });
    const caught = await exchangeEmailLinkCode({ code: 'c3' }).catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(AuthRepositoryError);
    return caught as AuthRepositoryError;
  }

  it('opened on another device (no PKCE verifier) → link_expired_or_used', async () => {
    expect((await exchangeFailure(new AuthPKCECodeVerifierMissingError())).category).toBe(
      'link_expired_or_used',
    );
  });

  it('expired or used code refused by the server → link_expired_or_used', async () => {
    expect(
      (await exchangeFailure(new AuthApiError('invalid flow state', 404, 'flow_state_not_found')))
        .category,
    ).toBe('link_expired_or_used');
  });

  it('backend unreachable → network', async () => {
    expect((await exchangeFailure(new AuthRetryableFetchError('Network request failed', 0))).category).toBe(
      'network',
    );
  });

  it.each([
    ['link_expired_or_used', 'callback.errors.linkExpired'],
    ['network', 'callback.errors.network'],
    ['server_error', 'callback.errors.generic'],
  ] as const)('link %s → %s', (category, key) => {
    expect(emailLinkErrorKey(new AuthRepositoryError(category))).toBe(key);
  });
});

describe('localized error keys', () => {
  it.each([
    ['weak_password', 'signUp.errors.weakPassword'],
    ['network', 'signUp.errors.network'],
    ['server_error', 'signUp.errors.generic'],
  ] as const)('sign-up %s → %s', (category, key) => {
    expect(signUpErrorKey(new AuthRepositoryError(category))).toBe(key);
  });

  it.each([
    ['rate_limited', 'signUp.pending.errors.rateLimited'],
    ['network', 'signUp.errors.network'],
    ['server_error', 'signUp.pending.errors.generic'],
  ] as const)('resend %s → %s', (category, key) => {
    expect(resendErrorKey(new AuthRepositoryError(category))).toBe(key);
  });
});
