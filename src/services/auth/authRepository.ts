import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';

import type { Profile } from '@/types/auth';

import { supabase } from './supabaseClient';

/**
 * The only module permitted to call `supabase.auth.*` or touch `profiles` directly
 * (contracts/auth-service.md, Constitution Principle VIII). Feature hooks and UI never import
 * `supabaseClient` themselves.
 *
 * This phase implements `getSession()` and `signOut()` only — the method-agnostic session check
 * (FR-008) and local-only sign-out (FR-009/FR-010) needed by the Foundational route guard.
 * `signInWithGoogle`, `signUpWithPassword`, `signInWithPassword`, password-reset, and
 * `deleteAccount` are added by their respective user-story phases (US1–US4, US7).
 */

/**
 * Subset of the closed error-category set in contracts/auth-service.md §Error handling contract
 * that this phase can actually produce. Later phases extend the union as their methods land.
 */
export type AuthErrorCategory = 'network' | 'invalid_session' | 'server_error';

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
