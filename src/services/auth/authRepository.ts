import {
  FunctionsFetchError,
  FunctionsHttpError,
  isAuthRetryableFetchError,
  type AuthError,
  type User,
} from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import {
  blockedStoreState,
  type BlockedStoreState,
  completePendingRemovals,
  getActiveLocalAccount,
  openAccountStore,
} from '@/services/local/accountStore';
import type { Profile } from '@/types/auth';

import { createPasswordCheckClient, supabase } from './supabaseClient';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * The only module permitted to call `supabase.auth.*` or touch `profiles` directly
 * (contracts/auth-service.md, Constitution Principle VIII). Feature hooks and UI never import
 * `supabaseClient` themselves.
 *
 * Methods: `getSession()` and `signOut()` — the method-agnostic session check (FR-008) and
 * local-only sign-out (FR-009/FR-010) — `signInWithGoogle()` (US1),
 * `signUpWithPassword()` / `resendConfirmationEmail()` / `exchangeEmailLinkCode()` /
 * `completeSignUpConfirmation()` (US2),
 * `signInWithPassword()` (US3), `requestPasswordReset()` / `completePasswordReset()` (US4) and
 * `deleteAccount()` (US7).
 */

/** The closed error-category set of contracts/auth-service.md §Error handling contract. */
export type AuthErrorCategory =
  | 'network'
  | 'invalid_session'
  | 'invalid_credentials'
  | 'server_error'
  | 'cancelled'
  | 'provider_error'
  | 'weak_password'
  | 'link_expired_or_used'
  | 'rate_limited'
  // 012 profile edits (contracts/auth-repository.md §New error categories).
  | 'email_in_use'
  | 'email_invalid'
  | 'wrong_current_password'
  | 'same_password'
  // The account's sign-in methods do not allow this edit (FR-014, FR-021).
  | 'not_allowed';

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

/** A request the backend could not answer: unreachable is `network`, anything else `server_error`. */
function requestFailureCategory(error: AuthError): 'network' | 'server_error' {
  return isAuthRetryableFetchError(error) && !error.status ? 'network' : 'server_error';
}

/**
 * True when the backend did not answer the request itself: unreachable, failing (5xx) or rate
 * limiting (429). Any other answer is about the submitted data.
 */
function isRequestFailure(error: AuthError): boolean {
  return (
    isAuthRetryableFetchError(error) ||
    error.status === undefined ||
    error.status >= 500 ||
    error.status === 429
  );
}

/**
 * `unauthorized` is the backend answering 401 for the access token it was sent. That alone does
 * not prove the session is invalid (the token may only need a refresh), so the caller decides.
 */
async function fetchProfile(
  userId: string,
): Promise<{ profile: Profile | null; unauthorized: boolean }> {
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
  /**
   * `null` (004, ADR-026): opened from the current local account's store without a usable
   * session — offline, or expired/rejected (sync paused). `profile.id` is the account either way.
   */
  session: NonNullable<
    Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']
  > | null;
  profile: Profile;
}

/**
 * 007 (U3, research R11): the current local account's store is newer or unreadable, so nothing in
 * it (not even the cached profile) is read. The guard enters `(app)` for `userId` and shows the
 * update-required / unreadable state instead of Welcome.
 */
export interface BlockedSessionResult {
  session: null;
  profile: null;
  userId: string;
  blockedStore: BlockedStoreState;
}

/**
 * FR-004 / ADR-026: the initialized current local account opens without a server check, with its
 * cached profile (FR-037). `authRejected` pauses sync only — the store, its records and queued
 * changes are untouched; never removal, never deletion. `null` when there is no current local
 * account or it was never initialized (the 001 behavior then applies). A newer / unreadable store
 * is reported as such, untouched (no sync pause is written).
 */
// ponytail: opens the store a second time (the guard opens it again); share the handle if it shows up in profiling
async function openLocally(
  authRejected: boolean,
): Promise<SessionResult | BlockedSessionResult | null> {
  const userId = await getActiveLocalAccount();
  if (!userId) return null;
  try {
    const { store, initialized } = await openAccountStore(userId);
    const profile = initialized ? ((await store.profile()) as Profile | null) : null;
    if (!profile) return null;
    if (authRejected) await store.pauseSync('auth_required');
    return { session: null, profile };
  } catch (e) {
    const blockedStore = blockedStoreState(e);
    if (blockedStore) return { session: null, profile: null, userId, blockedStore };
    return null; // a store that cannot open → the 001 behavior; the guard reports it after sign-in
  }
}

/**
 * App-open validity check (FR-008), local-first since 004 (FR-004): the online answer when there
 * is one; otherwise the initialized current local account (`openLocally`).
 */
export async function getSession(): Promise<SessionResult | BlockedSessionResult | null> {
  await completePendingRemovals(); // before the session is read or any store opens (T055 finding)
  try {
    return (await checkSessionOnline()) ?? (await openLocally(true));
  } catch (error) {
    // Offline or backend failing: not an answer about the session, so sync is not paused.
    return (await openLocally(false)) ?? Promise.reject(error);
  }
}

/**
 * App open without waiting for the network. When the initialized current local account opens, its
 * local result (no session, cached profile) is `opened` at once, and the online check runs after:
 * `checked` is the answer `getSession()` would have given (a rejected session pauses sync as
 * there), and a confirmed profile refreshes the cached one (FR-037). `checked` is `undefined` when
 * the check could not finish (offline, backend failing): `opened` is already that answer.
 * `null` when no such account opens (signed out, never initialized, a blocked store): the caller
 * then runs `getSession()`, which waits for the online answer as before.
 */
export async function openLocalFirst(): Promise<{
  opened: SessionResult;
  checked: Promise<SessionResult | BlockedSessionResult | null | undefined>;
} | null> {
  await completePendingRemovals(); // before the session is read or any store opens (T055 finding)
  const local = await openLocally(false);
  if (!local || local.profile === null) return null;
  const checked = (async () => {
    try {
      const online = await checkSessionOnline();
      if (online && online.profile.id === local.profile.id) {
        const { store } = await openAccountStore(online.profile.id);
        await store.setProfile(online.profile);
      }
      return online ?? (await openLocally(true));
    } catch {
      return undefined;
    }
  })();
  return { opened: local, checked };
}

/**
 * The 001 check: returns the locally-persisted session if Supabase still considers it valid,
 * together with the caller's profile, or `null` for signed-out/invalid. Method-agnostic — works
 * the same whether the session came from Google or email/password.
 *
 * `null` means only "signed out, or a session the backend confirmed invalid". A check that could
 * not be completed (offline, backend failure) throws `AuthRepositoryError` (`network` /
 * `server_error`) instead, so a stored session is never mistaken for signed-out because of a
 * transient failure (FR-007).
 *
 * A 401 on the profile request is not such a confirmation: the session is refreshed once and the
 * request repeated. Only the auth server rejecting that refresh ends the session.
 */
async function checkSessionOnline(): Promise<SessionResult | null> {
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

/**
 * Redirect URL of the OAuth browser session and of the sign-up confirmation email
 * (research.md §Deep-link scheme and redirect URLs).
 */
const OAUTH_REDIRECT_URL = 'nuqta://callback';

/**
 * Create-if-missing profile bootstrap (FR-005/FR-006). `ignoreDuplicates` makes it an
 * `ON CONFLICT DO NOTHING` insert: safe to retry, and an existing row — including its display
 * name — is never modified. `locale`/`theme`/`currency` are omitted on purpose so the database
 * defaults apply (tasks.md U1).
 *
 * The display name is the one entered at email/password sign-up (`display_name`, stored in the
 * user metadata by `signUpWithPassword`), else Google's, else the email.
 */
async function ensureProfile(user: User): Promise<Profile> {
  if (!user.email) {
    throw new AuthRepositoryError('provider_error');
  }

  const metadata = user.user_metadata as Record<string, unknown>;
  const name = [metadata.display_name, metadata.full_name, metadata.name].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );

  const { error, status } = await supabase
    .from('profiles')
    .upsert(
      { id: user.id, email: user.email, display_name: name ?? user.email },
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

const PENDING_CONFIRMATION = { status: 'pending_confirmation' } as const;

/**
 * Email/password sign-up (FR-026, FR-029) per contracts/auth-service.md: creates an unconfirmed
 * identity and has Supabase send the confirmation email, which links back to
 * `nuqta://callback`. No session and no profile yet — the profile is created on confirmation by
 * `completeSignUpConfirmation()`, so the entered display name travels in the user metadata.
 *
 * The outcome is the same whether the email is new or already belongs to a verified account: an
 * "already registered" answer is reported as pending too, so it never reveals account existence.
 */
export async function signUpWithPassword({
  email,
  password,
  displayName,
}: {
  email: string;
  password: string;
  displayName: string;
}): Promise<typeof PENDING_CONFIRMATION> {
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: OAUTH_REDIRECT_URL, data: { display_name: displayName } },
  });

  if (error) {
    if (error.code === 'weak_password') {
      throw new AuthRepositoryError('weak_password', error);
    }
    if (error.code === 'user_already_exists' || error.code === 'email_exists') {
      return PENDING_CONFIRMATION;
    }
    throw new AuthRepositoryError(requestFailureCategory(error), error);
  }

  return PENDING_CONFIRMATION;
}

/**
 * Exchanges the `?code=` of a `nuqta://callback` email link (sign-up confirmation or password
 * recovery) exactly once and reports which kind it was (contracts/auth-service.md, ADR-021). A code
 * the auth server refuses — expired, already used, or opened on a device without the PKCE verifier
 * that started the flow — is `link_expired_or_used`.
 */
export async function exchangeEmailLinkCode({
  code,
}: {
  code: string;
}): Promise<{ type: 'signup' | 'recovery' }> {
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    const category = error ? classifyAuthError(error) : 'link_expired_or_used';
    throw new AuthRepositoryError(
      category === 'invalid_session' ? 'link_expired_or_used' : category,
      error,
    );
  }

  // auth-js returns `redirectType` (documented on `exchangeCodeForSession`) but its type omits it.
  const { redirectType } = data as { redirectType?: string | null };
  return { type: redirectType === 'recovery' ? 'recovery' : 'signup' };
}

/**
 * Completes an email/password sign-up once the confirmation link has established a session
 * (FR-005, FR-024). Supabase's automatic identity linking may have attached the new identity to
 * an existing verified user (e.g. one created via Google): the create-if-missing bootstrap then
 * leaves that user's profile untouched. Without a session the link did not confirm anything:
 * `link_expired_or_used`.
 */
export async function completeSignUpConfirmation(): Promise<SessionResult> {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    const category = classifyAuthError(error);
    throw new AuthRepositoryError(
      category === 'invalid_session' ? 'link_expired_or_used' : category,
      error,
    );
  }
  if (!data.session) {
    throw new AuthRepositoryError('link_expired_or_used');
  }

  const { session } = data;
  try {
    return { session, profile: await ensureProfile(session.user) };
  } catch (cause) {
    // Same rule as Google sign-in: no session stays on the device without its profile.
    await signOut();
    throw cause;
  }
}

/**
 * Sends the sign-up confirmation email again for a still-pending sign-up (FR-027). Supabase rate
 * limits it; hitting that limit is `rate_limited`. Like sign-up, the answer does not depend on
 * whether the email belongs to an account.
 */
export async function resendConfirmationEmail({ email }: { email: string }): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: OAUTH_REDIRECT_URL },
  });

  if (error) {
    throw new AuthRepositoryError(
      error.status === 429 ? 'rate_limited' : requestFailureCategory(error),
      error,
    );
  }
}

/**
 * Email/password sign-in (FR-003, FR-006). "No such account", "wrong password" and "email not
 * confirmed yet" all fail with the one generic `invalid_credentials`, so the answer never reveals
 * whether an email is registered. On success the same create-if-missing bootstrap as the other
 * paths runs: a confirmed account whose confirmation link was opened elsewhere has no profile yet,
 * and an existing profile is never modified.
 */
export async function signInWithPassword({
  email,
  password,
}: {
  email: string;
  password: string;
}): Promise<SessionResult> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    throw new AuthRepositoryError(
      isRequestFailure(error) ? requestFailureCategory(error) : 'invalid_credentials',
      error,
    );
  }
  if (!data.session) {
    throw new AuthRepositoryError('invalid_credentials');
  }

  const { session } = data;
  try {
    return { session, profile: await ensureProfile(session.user) };
  } catch (cause) {
    // Same rule as the other sign-in paths: no session stays on the device without its profile.
    await signOut();
    throw cause;
  }
}

/**
 * Requests the password-reset email (FR-004), which links back to `nuqta://callback`. The outcome
 * is the same whether or not the email belongs to an account (FR-025): only a request the backend
 * did not answer fails (`network` / `server_error`); any other answer reads as sent.
 */
export async function requestPasswordReset({ email }: { email: string }): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: OAUTH_REDIRECT_URL,
  });

  if (error && isRequestFailure(error)) {
    throw new AuthRepositoryError(requestFailureCategory(error), error);
  }
}

/**
 * Sets the new password with the recovery session the reset link established (FR-004), then ends
 * that session on this device so the user signs in with the new password. Without a recovery
 * session the link did not authorize anything: `link_expired_or_used`.
 */
export async function completePasswordReset({
  newPassword,
}: {
  newPassword: string;
}): Promise<void> {
  const { data, error: sessionError } = await supabase.auth.getSession();

  if (sessionError) {
    const category = classifyAuthError(sessionError);
    throw new AuthRepositoryError(
      category === 'invalid_session' ? 'link_expired_or_used' : category,
      sessionError,
    );
  }
  if (!data.session) {
    throw new AuthRepositoryError('link_expired_or_used');
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) {
    if (error.code === 'weak_password' || error.code === 'same_password') {
      throw new AuthRepositoryError('weak_password', error);
    }
    throw new AuthRepositoryError(
      isRequestFailure(error) ? requestFailureCategory(error) : 'link_expired_or_used',
      error,
    );
  }

  await signOut();
}

/**
 * Permanent account deletion (FR-013–FR-017) through the `delete-account` Edge Function, which
 * identifies the caller from the session's JWT and holds the privileged key server-side
 * (research.md §Account deletion architecture). The local session is dropped only after the
 * function confirmed the deletion; on any failure nothing is cleaned up locally.
 */
export async function deleteAccount(request: {
  requestId: string;
  verifier: string;
}): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
    body: { op: 'delete', request_id: request.requestId, verifier: request.verifier },
  });

  if (error) {
    if (error instanceof FunctionsFetchError) {
      throw new AuthRepositoryError('network', error);
    }
    const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
    throw new AuthRepositoryError(status === 401 ? 'invalid_session' : 'server_error', error);
  }

  await signOut();
}

/**
 * T063 status check (backend-api §B5), anon key only. Deliberately not `supabase.functions.invoke`:
 * that attaches the session JWT, which this read-only question neither needs nor should carry.
 * `null` = no answer (offline, timeout); a non-2xx answer proves nothing (`unknown`).
 */
export async function deletionStatus(
  requestId: string,
  secret: string,
): Promise<'completed' | 'not_completed' | 'unknown' | null> {
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  try {
    const response = await fetchWithTimeout(
      `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`,
      {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ op: 'status', request_id: requestId, secret }),
      },
    );
    if (!response.ok) return 'unknown';
    const { status } = (await response.json()) as { status?: unknown };
    return status === 'completed' || status === 'not_completed' ? status : 'unknown';
  } catch {
    return null;
  }
}

const PROFILE_COLUMNS = 'id, email, display_name, locale, theme, currency, created_at, updated_at';

/**
 * The signed-in user's id for an online-only edit. `getSession()` refreshes an expired access token
 * first, so a rejection after this point is the provider refusing the session itself.
 */
async function sessionUser(): Promise<User> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new AuthRepositoryError(classifyAuthError(error), error);
  if (!data.session) throw new AuthRepositoryError('invalid_session');
  return data.session.user;
}

/**
 * The provider's current view of the signed-in user. The stored session's copy can lag behind a
 * change made elsewhere (an email change confirmed from a link, PR #33 review), so checks that
 * depend on the address ask the provider. No answer is `network`, a failing backend
 * `server_error`, a rejected session `invalid_session`.
 */
async function freshUser(): Promise<User> {
  const stored = await sessionUser();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new AuthRepositoryError(classifyAuthError(error), error);
  if (!data.user || data.user.id !== stored.id) throw new AuthRepositoryError('invalid_session');
  return data.user;
}

async function sessionUserId(): Promise<string> {
  return (await sessionUser()).id;
}

/**
 * The account's sign-in providers (`identities[].provider`, falling back to
 * `app_metadata.providers`), the same source as the Account screen's `signInMethodsOf`.
 */
function providersOf(user: Pick<User, 'identities' | 'app_metadata'>): string[] {
  const fromIdentities = (user.identities ?? []).map((identity) => identity.provider);
  if (fromIdentities.length) return fromIdentities;
  const fromMetadata = user.app_metadata?.providers as unknown;
  return Array.isArray(fromMetadata)
    ? fromMetadata.filter((value): value is string => typeof value === 'string')
    : [];
}

/**
 * 012 name change (contracts/auth-repository.md `updateDisplayName`, research R9). Errors:
 * `network` (no answer), `invalid_session` (401: the JWT is rejected after supabase-js already tried
 * its refresh), `server_error` (anything else).
 */
export async function updateDisplayName(name: string): Promise<Profile> {
  const userId = await sessionUserId();
  const { data, error, status } = await supabase
    .from('profiles')
    .update({ display_name: name.trim(), updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single();
  if (error || !data) {
    const category = status === 401 ? 'invalid_session' : status === 0 ? 'network' : 'server_error';
    throw new AuthRepositoryError(category, error);
  }
  return mapProfileRow(data as ProfileRow);
}

/** Provider codes for a wrong or missing current password ("Require current password" ON, R8). */
const WRONG_CURRENT_PASSWORD_CODES = new Set([
  'current_password_mismatch',
  'current_password_required',
  'invalid_credentials',
]);
/** Provider codes that reject the session itself. */
const SESSION_REJECTED_CODES = new Set(['session_not_found', 'session_expired', 'bad_jwt']);

/**
 * Checks the current password in the app itself, whatever the provider's "Require current
 * password" setting says (Codex P1 on PR #33): a sign-in with it on a throwaway client that never
 * touches the signed-in session. A wrong password is `wrong_current_password`; no answer is
 * `network`; anything else is `server_error`. The throwaway session is always revoked afterwards.
 */
async function verifyCurrentPassword(user: User, password: string): Promise<void> {
  if (!user.email) throw new AuthRepositoryError('not_allowed');
  const checker = createPasswordCheckClient();
  const { data, error } = await checker.auth.signInWithPassword({ email: user.email, password });
  try {
    if (error) {
      if (isRequestFailure(error))
        throw new AuthRepositoryError(requestFailureCategory(error), error);
      throw new AuthRepositoryError(
        error.code === 'invalid_credentials' ? 'wrong_current_password' : 'server_error',
        error,
      );
    }
    // The address belongs to this account, so another user here means something is badly off.
    if (data.user?.id !== user.id) throw new AuthRepositoryError('server_error');
  } finally {
    if (data.session) {
      try {
        await checker.auth.signOut({ scope: 'local' });
      } catch {
        // Best effort: the throwaway session lives only in this client's memory.
      }
    }
  }
}

/**
 * 012 password change (contracts/auth-repository.md `changePassword`, research R8). Only accounts
 * with an email/password identity may change it (FR-021, `not_allowed` otherwise). The app checks
 * the current password first (`verifyCurrentPassword`), and the provider checks `current_password`
 * again when its setting is on. The session stays (no sign-out, unlike the reset flow). An unknown
 * 4xx is `server_error` ("not saved"), never `invalid_session`, so it cannot pause sync by mistake.
 */
export async function changePassword({
  currentPassword,
  newPassword,
}: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  // Fresh from the provider: the address the check signs in with must be the confirmed one now.
  const user = await freshUser();
  if (!providersOf(user).includes('email')) throw new AuthRepositoryError('not_allowed');
  await verifyCurrentPassword(user, currentPassword);

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    current_password: currentPassword,
  });
  if (!error) return;

  const code = error.code ?? '';
  let category: AuthErrorCategory;
  if (WRONG_CURRENT_PASSWORD_CODES.has(code)) category = 'wrong_current_password';
  else if (code === 'same_password') category = 'same_password';
  else if (code === 'weak_password') category = 'weak_password';
  else if (isRequestFailure(error)) category = requestFailureCategory(error);
  else if (SESSION_REJECTED_CODES.has(code) || error.status === 401 || error.status === 403) {
    category = 'invalid_session';
  } else category = 'server_error';
  throw new AuthRepositoryError(category, error);
}

const EMAIL_INVALID_CODES = new Set(['email_address_invalid', 'validation_failed']);

/**
 * 012 email change (contracts/auth-repository.md `requestEmailChange`, research R7). With "Secure
 * email change" on, the provider mails a link to the current AND the new address and changes
 * `user.email` only once both are opened; until then the address is `user.new_email`. A new request
 * replaces the pending address. Writes nothing to `profiles` (R6): `getAccountDetails` syncs the
 * confirmed address later. FR-014: only an email-only account may change it; an account with a
 * Google identity (or none known) gets `not_allowed` before anything is sent, whatever the screen.
 */
export async function requestEmailChange(newEmail: string): Promise<{ pendingEmail: string }> {
  const providers = providersOf(await sessionUser());
  if (!providers.includes('email') || providers.includes('google')) {
    throw new AuthRepositoryError('not_allowed');
  }

  const { data, error } = await supabase.auth.updateUser(
    { email: newEmail },
    { emailRedirectTo: OAUTH_REDIRECT_URL },
  );
  if (!error) return { pendingEmail: data.user?.new_email ?? newEmail };

  const code = error.code ?? '';
  let category: AuthErrorCategory;
  if (code === 'email_exists') category = 'email_in_use';
  else if (EMAIL_INVALID_CODES.has(code)) category = 'email_invalid';
  else if (code === 'over_email_send_rate_limit' || error.status === 429) category = 'rate_limited';
  else if (isRequestFailure(error)) category = requestFailureCategory(error);
  else if (SESSION_REJECTED_CODES.has(code) || error.status === 401 || error.status === 403) {
    category = 'invalid_session';
  } else category = 'server_error';
  throw new AuthRepositoryError(category, error);
}

/** 012 (data-model.md §AccountDetails): what the Account screen needs from the provider's user. */
export interface AccountDetails {
  /** The confirmed sign-in address. */
  email: string;
  /** The address of an email change waiting for confirmation; display only, never stored. */
  pendingEmail: string | null;
  /** The provider's user (identities, app_metadata) for the sign-in methods; `null` when unknown. */
  user: Pick<User, 'identities' | 'app_metadata'> | null;
  /** Set when `profiles.email` was just synced to the confirmed address. */
  profile?: Profile;
}

/**
 * 012 research R6, contracts/auth-repository.md `getAccountDetails`. Online: `auth.getUser()` (fresh,
 * includes `new_email`); offline: the stored session's user; neither: the profile's email.
 *
 * Side effect: when the confirmed `user.email` differs from `profiles.email`, the row is updated to
 * `user.email` — ONLY the confirmed address, never `user.new_email` (owner 2026-12-10). A failed
 * sync is logged and ignored (the next load retries). Never throws for offline; `invalid_session`
 * only when the provider rejects the session.
 */
export async function getAccountDetails(profile: Profile): Promise<AccountDetails> {
  // Session-less local mode (offline open, or sync paused) has no user to ask about: asking would
  // read as a rejected session and pause sync for nothing.
  const stored = (await supabase.auth.getSession()).data.session;
  if (!stored) return { email: profile.email, pendingEmail: null, user: null };

  let user: User = stored.user;
  const fresh = await supabase.auth.getUser();
  if (fresh.error) {
    if (classifyAuthError(fresh.error) === 'invalid_session') {
      throw new AuthRepositoryError('invalid_session', fresh.error);
    }
    // Offline or backend failing: the stored session's user (may lack a just-confirmed change).
  } else if (fresh.data.user) {
    user = fresh.data.user;
  }

  const confirmed = user.email ?? profile.email;
  const details: AccountDetails = { email: confirmed, pendingEmail: user.new_email ?? null, user };
  if (confirmed === profile.email) return details;

  const { data, error } = await supabase
    .from('profiles')
    .update({ email: confirmed, updated_at: new Date().toISOString() })
    .eq('id', profile.id)
    .select('id, email, display_name, locale, theme, currency, created_at, updated_at')
    .single();
  if (error || !data) {
    console.warn('profile email sync failed', error?.code);
    return details;
  }
  return { ...details, profile: mapProfileRow(data as ProfileRow) };
}
