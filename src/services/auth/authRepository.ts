import { isAuthRetryableFetchError, type AuthError, type User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import type { Profile } from '@/types/auth';

import { supabase } from './supabaseClient';

/**
 * The only module permitted to call `supabase.auth.*` or touch `profiles` directly
 * (contracts/auth-service.md, Constitution Principle VIII). Feature hooks and UI never import
 * `supabaseClient` themselves.
 *
 * Implemented so far: `getSession()` and `signOut()` — the method-agnostic session check
 * (FR-008) and local-only sign-out (FR-009/FR-010) — and `signInWithGoogle()` (US1).
 * `signUpWithPassword`, `signInWithPassword`, password-reset, and `deleteAccount` are added by
 * their respective user-story phases (US2–US4, US7).
 */

/**
 * Subset of the closed error-category set in contracts/auth-service.md §Error handling contract
 * that this phase can actually produce. Later phases extend the union as their methods land.
 */
export type AuthErrorCategory =
  | 'network'
  | 'invalid_session'
  | 'server_error'
  | 'cancelled'
  | 'provider_error';

/** Typed failure surfaced to feature hooks instead of a raw provider exception. */
export class AuthRepositoryError extends Error {
  readonly category: AuthErrorCategory;

  constructor(category: AuthErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'AuthRepositoryError';
    this.category = category;
  }
}

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  locale: Profile['locale'];
  theme: Profile['theme'];
  currency: string;
  created_at: string;
  updated_at: string;
}

function mapProfileRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    locale: row.locale,
    theme: row.theme,
    currency: row.currency,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Classifies a `supabase.auth.*` failure. Only an answer from the auth server that rejects the
 * session itself (a 4xx, or no session to refresh) counts as `invalid_session`; an unreachable
 * backend is `network` and a failing one (5xx) is `server_error`.
 */
function classifyAuthError(error: AuthError): AuthErrorCategory {
  if (isAuthRetryableFetchError(error)) {
    // auth-js uses status 0 for "no response at all" and the real status for 502/503/504.
    return error.status ? 'server_error' : 'network';
  }
  return error.status !== undefined && error.status >= 500 ? 'server_error' : 'invalid_session';
}

/**
 * `unauthorized` is the backend answering 401 for the access token it was sent. That alone does
 * not prove the session is invalid (the token may only need a refresh), so the caller decides.
 */
async function fetchProfile(userId: string): Promise<{ profile: Profile | null; unauthorized: boolean }> {
  const { data, error, status } = await supabase
    .from('profiles')
    .select('id, email, display_name, locale, theme, currency, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    if (status === 401) {
      return { profile: null, unauthorized: true };
    }
    // postgrest-js reports a request that never reached the backend as `status: 0`; anything
    // else is the backend failing.
    throw new AuthRepositoryError(status === 0 ? 'network' : 'server_error', error);
  }

  return { profile: data ? mapProfileRow(data as ProfileRow) : null, unauthorized: false };
}

export interface SessionResult {
  session: NonNullable<Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']>;
  profile: Profile;
}

/**
 * App-open validity check (FR-008): returns the locally-persisted session if Supabase still
 * considers it valid, together with the caller's profile, or `null` for signed-out/invalid.
 * Method-agnostic — works the same whether the session came from Google or email/password.
 *
 * `null` means only "signed out, or a session the backend confirmed invalid". A check that could
 * not be completed (offline, backend failure) throws `AuthRepositoryError` (`network` /
 * `server_error`) instead, so a stored session is never mistaken for signed-out because of a
 * transient failure (FR-007).
 *
 * A 401 on the profile request is not such a confirmation: the session is refreshed once and the
 * request repeated. Only the auth server rejecting that refresh ends the session.
 */
export async function getSession(): Promise<SessionResult | null> {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    // An expired session whose refresh could not be completed is still stored locally.
    const category = classifyAuthError(error);
    if (category === 'invalid_session') {
      return null;
    }
    throw new AuthRepositoryError(category, error);
  }

  if (!data.session) {
    return null;
  }

  let session = data.session;
  let { profile, unauthorized } = await fetchProfile(session.user.id);

  if (unauthorized) {
    const refreshed = await supabase.auth.refreshSession();

    if (refreshed.error || !refreshed.data.session) {
      const category = refreshed.error ? classifyAuthError(refreshed.error) : 'invalid_session';
      if (category !== 'invalid_session') {
        throw new AuthRepositoryError(category, refreshed.error);
      }
      // The auth server rejected the refresh: drop the session locally so the next app open
      // starts signed out.
      await signOut();
      return null;
    }

    session = refreshed.data.session;
    ({ profile, unauthorized } = await fetchProfile(session.user.id));

    if (unauthorized) {
      // A freshly issued token was rejected too, so the session is not what is wrong.
      throw new AuthRepositoryError('server_error');
    }
  }

  if (!profile) {
    // A session without a profile row is not a valid authenticated state for this app
    // (every user story creates the profile as part of establishing the session).
    return null;
  }

  return { session, profile };
}

/**
 * Ends this device's session only — other devices' sessions are untouched (FR-009).
 * `scope: 'local'` is required: supabase-js defaults to `global`, which revokes every session.
 */
export async function signOut(): Promise<{ success: boolean }> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return { success: !error };
}

/** Redirect URL of the OAuth browser session (research.md §Deep-link scheme and redirect URLs). */
const OAUTH_REDIRECT_URL = 'nuqta://callback';

/**
 * Create-if-missing profile bootstrap (FR-005/FR-006). `ignoreDuplicates` makes it an
 * `ON CONFLICT DO NOTHING` insert: safe to retry, and an existing row — including its display
 * name — is never modified. `locale`/`theme`/`currency` are omitted on purpose so the database
 * defaults apply (tasks.md U1).
 */
async function ensureProfile(user: User): Promise<Profile> {
  if (!user.email) {
    throw new AuthRepositoryError('provider_error');
  }

  const metadata = user.user_metadata as Record<string, unknown>;
  const googleName = [metadata.full_name, metadata.name].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );

  const { error, status } = await supabase
    .from('profiles')
    .upsert(
      { id: user.id, email: user.email, display_name: googleName ?? user.email },
      { onConflict: 'id', ignoreDuplicates: true },
    );

  if (error) {
    throw new AuthRepositoryError(status === 0 ? 'network' : 'server_error', error);
  }

  const { profile } = await fetchProfile(user.id);
  if (!profile) {
    throw new AuthRepositoryError('server_error');
  }
  return profile;
}

/**
 * Google sign-in (FR-001) per contracts/auth-service.md: PKCE with S256, consent in the in-app
 * browser session (ADR-019), one code exchange, then the profile bootstrap. Fails with a typed
 * `cancelled` / `network` / `provider_error` / `server_error`; a failed or cancelled attempt
 * leaves no session and no profile row, so it is safe to call again.
 */
export async function signInWithGoogle(): Promise<SessionResult> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: OAUTH_REDIRECT_URL, skipBrowserRedirect: true },
  });

  if (error || !data.url) {
    throw new AuthRepositoryError('provider_error', error);
  }

  // ADR-021, fail closed: never start a sign-in whose PKCE challenge is not S256.
  if (new URL(data.url).searchParams.get('code_challenge_method') !== 's256') {
    throw new AuthRepositoryError('server_error');
  }

  let result: WebBrowser.WebBrowserAuthSessionResult;
  try {
    result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URL);
  } catch (cause) {
    throw new AuthRepositoryError('provider_error', cause);
  }

  // Anything but a redirect back to the app is the user closing the browser session.
  if (result.type !== 'success') {
    throw new AuthRepositoryError('cancelled');
  }

  const params = new URL(result.url).searchParams;
  const code = params.get('code');
  if (!code) {
    // Denying consent comes back as an OAuth `access_denied` error.
    throw new AuthRepositoryError(
      params.get('error') === 'access_denied' ? 'cancelled' : 'provider_error',
    );
  }

  const exchanged = await supabase.auth.exchangeCodeForSession(code);
  if (exchanged.error || !exchanged.data.session) {
    const category = exchanged.error ? classifyAuthError(exchanged.error) : 'provider_error';
    // A 4xx here is the exchange itself being refused, not an existing session going invalid.
    throw new AuthRepositoryError(
      category === 'invalid_session' ? 'provider_error' : category,
      exchanged.error,
    );
  }

  const { session } = exchanged.data;
  try {
    return { session, profile: await ensureProfile(session.user) };
  } catch (cause) {
    // No half-signed-in state: without a profile the session must not stay on the device.
    await signOut();
    throw cause;
  }
}
