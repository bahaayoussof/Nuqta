import { queryOptions, useQuery } from '@tanstack/react-query';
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

/** Wraps `getSession()`; exposes `session`/`profile`/`loading`/`error` to the route guard and screens. */
export function useAuth() {
  const query = useQuery(authSessionQueryOptions);
  const { refetch } = query;

  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return { ...selectAuthState(query), refresh };
}

export default useAuth;
