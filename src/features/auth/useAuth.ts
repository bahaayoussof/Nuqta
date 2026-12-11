import {
  queryOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { create } from 'zustand';

import { accountStoreKey, noteExplicitSignIn } from '@/features/sync/useAccountStore';
import * as authRepository from '@/services/auth/authRepository';
import { deactivateStore } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

/**
 * The session check is remote state, so TanStack Query owns it (Constitution Principle VIII):
 * every `useAuth()` caller reads the same cache entry, which keeps both route-group guards and
 * any screen in agreement. `staleTime: Infinity` keeps it to one check per app open (FR-008)
 * unless `refresh()` is called; `retry: false` surfaces a failure immediately instead of
 * holding the loading state through backoff — retrying is the user's explicit action.
 *
 * The first check of an app open does not wait for the network when the current local account
 * can open (FR-004): it answers from the device and settles the online answer in the cache when
 * it arrives (`settleSessionCheck`). A later `refresh()` is the full check, as before.
 */
export const authSessionQueryOptions = queryOptions({
  queryKey: ['auth', 'session'] as const,
  queryFn: async ({ client, queryKey }) => {
    const local =
      client.getQueryData(queryKey) === undefined ? await authRepository.openLocalFirst() : null;
    if (!local) return authRepository.getSession();
    const { opened, checked } = local;
    void checked.then(async (result) => {
      if (result === undefined) return;
      // The check can finish before the cache holds the local answer: let that fetch land first
      // (never start another one; a removed entry just drops the answer).
      if (client.getQueryState(queryKey)?.fetchStatus === 'fetching') {
        await client.ensureQueryData(authSessionQueryOptions).catch(() => undefined);
      }
      settleSessionCheck(client, opened, result);
    });
    return opened;
  },
  staleTime: Infinity,
  retry: false,
});

/**
 * The online answer to an app open that was answered from the device. It applies only while the
 * cache still holds that local answer: a sign-in, sign-out or refresh since then wins. The same
 * account keeps every cached query; another account (the stored session is not the current local
 * account's) is handled like a sign-in of another account: nothing of the first one stays shown.
 */
export function settleSessionCheck(
  queryClient: QueryClient,
  opened: AuthSessionQueryState['data'],
  checked: AuthSessionQueryState['data'],
) {
  if (queryClient.getQueryData(authSessionQueryOptions.queryKey) !== opened) return;
  if (accountOf(checked) !== accountOf(opened)) {
    syncEngine.stop();
    forgetSignedInUser(queryClient);
  }
  queryClient.setQueryData(authSessionQueryOptions.queryKey, checked);
}

interface AuthSessionQueryState {
  data: authRepository.SessionResult | authRepository.BlockedSessionResult | null | undefined;
  error: Error | null;
}

/** The session entry kept, minus its session (generic, so a blocked local result stays one). */
export const withoutSession = <T extends { session: unknown }>(data: T | null | undefined) =>
  data && { ...data, session: null };

/** 007: a blocked local store has no readable profile; its account id comes with the result. */
const accountOf = (data: AuthSessionQueryState['data']) =>
  data ? (data.profile?.id ?? (data as authRepository.BlockedSessionResult).userId) : null;

/**
 * Maps the query to what consumers need. `loading` and `error` only apply while there is no
 * resolved answer yet (`data` is `undefined` until a check succeeds; `null` is a resolved
 * "signed out"): once a check has succeeded, a later failed `refresh()` keeps the last known
 * session rather than signing the user out or blocking the app. A retry after a failed first
 * check clears `error`, so it reads as `loading` again.
 */
export function selectAuthState({ data, error }: AuthSessionQueryState) {
  const unresolved = data === undefined;
  return {
    session: data?.session ?? null,
    /** The signed-in (or, offline/sync-paused, the current local) account — what the guards use. */
    userId: accountOf(data),
    profile: data?.profile ?? null,
    loading: unresolved && !error,
    error: unresolved ? error : null,
  };
}

export type GoogleSignInErrorKey =
  | 'welcome.google.errors.cancelled'
  | 'welcome.google.errors.network'
  | 'welcome.google.errors.provider';

/**
 * Maps a failed Google sign-in to its localized copy (`auth` namespace). Anything that is not a
 * cancel or a connectivity failure reads as the generic "could not sign in" message.
 */
export function googleSignInErrorKey(error: unknown): GoogleSignInErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'cancelled') {
    return 'welcome.google.errors.cancelled';
  }
  if (category === 'network') {
    return 'welcome.google.errors.network';
  }
  return 'welcome.google.errors.provider';
}

/**
 * T037: set when the user asks to sign in again from local mode (sync paused `auth_required`), so
 * the `(auth)` guard lets them reach the sign-in screens instead of returning them to `(app)`.
 */
export const useReauthentication = create<{
  requested: boolean;
  setRequested: (requested: boolean) => void;
}>((set) => ({ requested: false, setRequested: (requested) => set({ requested }) }));

/**
 * Opens the sign-in screens from local mode; no run outlives the identity change that may follow.
 * A pause found mid-run leaves the rejected session in the cache, which would send the `(auth)`
 * guard straight back to `(app)`, so it is dropped here (the account and its store stay).
 */
export function requestReauthentication(queryClient: QueryClient) {
  syncEngine.stop();
  queryClient.setQueryData(authSessionQueryOptions.queryKey, withoutSession);
  useReauthentication.getState().setRequested(true);
}

/**
 * Every explicit, successful sign-in (T037). Another account than the one in the cache: the engine
 * stops and every cached query is forgotten first, so nothing of the previous account is shown
 * under the new one (its store turns inactive in `loadAccountStore`). The same account: its store
 * reloads, which resumes an `auth_required` pause — never a deletion pause.
 */
export function acceptSignIn(queryClient: QueryClient, result: authRepository.SessionResult) {
  const previous = accountOf(queryClient.getQueryData(authSessionQueryOptions.queryKey));
  if (previous && previous !== result.profile.id) {
    syncEngine.stop();
    forgetSignedInUser(queryClient);
  }
  noteExplicitSignIn(result.profile.id);
  useReauthentication.getState().setRequested(false);
  queryClient.setQueryData(authSessionQueryOptions.queryKey, result);
  void queryClient.invalidateQueries({ queryKey: accountStoreKey(result.profile.id) });
}

/**
 * Google sign-in use case. On success the result becomes the shared session entry, so the route
 * guards move the user into `(app)` without a second backend check. `onSuccess` lives here, not
 * on the caller, so it still runs if the screen that started the sign-in is gone by then.
 */
export function googleSignInMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: ['auth', 'googleSignIn'] as const,
    mutationFn: () => authRepository.signInWithGoogle(),
    onSuccess: (result: authRepository.SessionResult) => acceptSignIn(queryClient, result),
  };
}

/**
 * Sign-out (FR-009–FR-011): ends this device's session only, then forgets every cached query so
 * nothing of the previous user stays visible. The session entry becomes a resolved "signed out",
 * so both guards send the user to Welcome without another backend check. A failed server call
 * still counts as signed out: the local sign-out has already removed the stored session.
 */
export async function signOutAndClearCache(queryClient: QueryClient) {
  // 004 (ADR-026 "Sign out and keep"): the account's local store becomes inactive — nothing is
  // removed — so the next app open does not reopen it without a sign-in. The keep/remove dialog
  // comes with T046.
  // The engine stops before any identity change, so no run sends or applies anything after it.
  syncEngine.stop();
  const userId = accountOf(queryClient.getQueryData(authSessionQueryOptions.queryKey));
  if (userId) await deactivateStore(userId);
  await authRepository.signOut();
  forgetSignedInUser(queryClient);
}

/**
 * Resolves the session entry to "signed out" and drops every other cached query, plus earlier
 * Google sign-in attempts so Welcome does not show an old attempt's error again.
 */
export function forgetSignedInUser(queryClient: QueryClient) {
  queryClient.setQueryData(authSessionQueryOptions.queryKey, null);
  queryClient.removeQueries({
    predicate: (query) => query.queryHash !== JSON.stringify(authSessionQueryOptions.queryKey),
  });
  const mutations = queryClient.getMutationCache();
  for (const attempt of mutations.findAll({ mutationKey: ['auth', 'googleSignIn'] })) {
    mutations.remove(attempt);
  }
}

/**
 * Wraps `getSession()`; exposes `session`/`profile`/`loading`/`error` to the route guard and
 * screens, plus the Google sign-in action with its pending state and localized error key, and
 * the sign-out action.
 */
export function useAuth() {
  const query = useQuery(authSessionQueryOptions);
  const { refetch } = query;

  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const queryClient = useQueryClient();
  const googleSignInOptions = googleSignInMutationOptions(queryClient);
  const { mutate } = useMutation(googleSignInOptions);
  const signInWithGoogle = useCallback(() => mutate(), [mutate]);

  const signOutMutation = useMutation({ mutationFn: () => signOutAndClearCache(queryClient) });
  const { mutate: mutateSignOut } = signOutMutation;
  const signOut = useCallback(() => mutateSignOut(), [mutateSignOut]);

  // Read from the mutation cache, not the observer: on Android the OAuth return also navigates
  // to `callback`, so the screen that reads the attempt may not be the one that started it.
  const attempts = useMutationState({
    filters: { mutationKey: googleSignInOptions.mutationKey },
    select: (mutation) => mutation.state,
  });
  const latest = attempts.at(-1);

  return {
    ...selectAuthState(query),
    refresh,
    signInWithGoogle,
    signingIn: latest?.status === 'pending',
    signInErrorKey: latest?.status === 'error' ? googleSignInErrorKey(latest.error) : null,
    signOut,
    signingOut: signOutMutation.isPending,
  };
}

/**
 * Email/password sign-in (US3). Like Google sign-in, success becomes the shared session entry,
 * so the guards move the user into `(app)` without a second backend check.
 */
export function passwordSignInMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: authRepository.signInWithPassword,
    onSuccess: (result: authRepository.SessionResult) => acceptSignIn(queryClient, result),
  };
}

export type SignInErrorKey =
  'signIn.errors.invalidCredentials' | 'signIn.errors.network' | 'signIn.errors.generic';

/** One generic message for every credentials failure: it never says which part was wrong (FR-003). */
export function signInErrorKey(error: unknown): SignInErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'invalid_credentials') {
    return 'signIn.errors.invalidCredentials';
  }
  if (category === 'network') {
    return 'signIn.errors.network';
  }
  return 'signIn.errors.generic';
}

export function useSignIn() {
  const signIn = useMutation(passwordSignInMutationOptions(useQueryClient()));

  return {
    signIn: signIn.mutate,
    submitting: signIn.isPending,
    signInErrorKey: signIn.isError ? signInErrorKey(signIn.error) : null,
  };
}

export type SignUpErrorKey =
  'signUp.errors.weakPassword' | 'signUp.errors.network' | 'signUp.errors.generic';

/** Maps a failed sign-up to its localized copy; there is no "already registered" key (FR-029). */
export function signUpErrorKey(error: unknown): SignUpErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'weak_password') {
    return 'signUp.errors.weakPassword';
  }
  if (category === 'network') {
    return 'signUp.errors.network';
  }
  return 'signUp.errors.generic';
}

export type ResendErrorKey =
  'signUp.pending.errors.rateLimited' | 'signUp.errors.network' | 'signUp.pending.errors.generic';

export function resendErrorKey(error: unknown): ResendErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'rate_limited') {
    return 'signUp.pending.errors.rateLimited';
  }
  if (category === 'network') {
    return 'signUp.errors.network';
  }
  return 'signUp.pending.errors.generic';
}

/**
 * Email/password sign-up use case (US2): submit, then the "check your email" state with resend.
 * `pendingEmail` is the address the confirmation was sent to once sign-up succeeded.
 */
export function useSignUp() {
  const signUp = useMutation({ mutationFn: authRepository.signUpWithPassword });
  const resend = useMutation({ mutationFn: authRepository.resendConfirmationEmail });

  return {
    signUp: signUp.mutate,
    submitting: signUp.isPending,
    pendingEmail: signUp.isSuccess ? signUp.variables.email : null,
    signUpErrorKey: signUp.isError ? signUpErrorKey(signUp.error) : null,
    resend: resend.mutate,
    resending: resend.isPending,
    resent: resend.isSuccess,
    resendErrorKey: resend.isError ? resendErrorKey(resend.error) : null,
  };
}

export type EmailLinkErrorKey =
  'callback.errors.linkExpired' | 'callback.errors.network' | 'callback.errors.generic';

export function emailLinkErrorKey(error: unknown): EmailLinkErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'link_expired_or_used') {
    return 'callback.errors.linkExpired';
  }
  if (category === 'network') {
    return 'callback.errors.network';
  }
  return 'callback.errors.generic';
}

/**
 * Email link use case (T041/T059): exchanges the link's code once; a sign-up confirmation then
 * completes the sign-up and becomes the shared session entry (the guards move the user into
 * `(app)`), while a recovery link resolves to `'recovery'` and stays out of the session entry, so
 * the user remains in `(auth)` to set the new password.
 */
export function emailLinkMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: async (code: string) => {
      const { type } = await authRepository.exchangeEmailLinkCode({ code });
      if (type === 'recovery') {
        return type;
      }
      acceptSignIn(queryClient, await authRepository.completeSignUpConfirmation());
      return type;
    },
  };
}

export function useEmailLink() {
  const exchange = useMutation(emailLinkMutationOptions(useQueryClient()));

  return {
    exchange: exchange.mutate,
    exchanging: exchange.isPending,
    linkType: exchange.data ?? null,
    emailLinkErrorKey: exchange.isError ? emailLinkErrorKey(exchange.error) : null,
  };
}

export default useAuth;
