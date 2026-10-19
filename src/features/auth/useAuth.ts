import {
  queryOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import * as authRepository from '@/services/auth/authRepository';

/**
 * The session check is remote state, so TanStack Query owns it (Constitution Principle VIII):
 * every `useAuth()` caller reads the same cache entry, which keeps both route-group guards and
 * any screen in agreement. `staleTime: Infinity` keeps it to one check per app open (FR-008)
 * unless `refresh()` is called; `retry: false` surfaces a failure immediately instead of
 * holding the loading state through backoff — retrying is the user's explicit action.
 */
export const authSessionQueryOptions = queryOptions({
  queryKey: ['auth', 'session'] as const,
  queryFn: () => authRepository.getSession(),
  staleTime: Infinity,
  retry: false,
});

interface AuthSessionQueryState {
  data: authRepository.SessionResult | null | undefined;
  error: Error | null;
}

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
 * Google sign-in use case. On success the result becomes the shared session entry, so the route
 * guards move the user into `(app)` without a second backend check. `onSuccess` lives here, not
 * on the caller, so it still runs if the screen that started the sign-in is gone by then.
 */
export function googleSignInMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: ['auth', 'googleSignIn'] as const,
    mutationFn: () => authRepository.signInWithGoogle(),
    onSuccess: (result: authRepository.SessionResult) => {
      queryClient.setQueryData(authSessionQueryOptions.queryKey, result);
    },
  };
}

/**
 * Wraps `getSession()`; exposes `session`/`profile`/`loading`/`error` to the route guard and
 * screens, plus the Google sign-in action with its pending state and localized error key.
 */
export function useAuth() {
  const query = useQuery(authSessionQueryOptions);
  const { refetch } = query;

  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const googleSignInOptions = googleSignInMutationOptions(useQueryClient());
  const { mutate } = useMutation(googleSignInOptions);
  const signInWithGoogle = useCallback(() => mutate(), [mutate]);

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
  };
}

export default useAuth;
