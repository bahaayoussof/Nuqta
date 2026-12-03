import type { QueryClient } from '@tanstack/react-query';

import { AuthRepositoryError } from '@/services/auth/authRepository';
import { currentStoreOrNull } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

import { authSessionQueryOptions, signOutAndClearCache } from './useAuth';

/**
 * Centralizes FR-008/FR-011 redirect logic (research.md §Auth route guards) so the two route
 * groups' layouts don't each reimplement it (Constitution Principle VIII).
 */
export type RouteGuardDestination = 'loading' | 'error' | 'auth' | 'app';

export function resolveRouteGuardDestination(
  loading: boolean,
  hasValidSession: boolean,
  checkFailed = false,
): RouteGuardDestination {
  if (loading) {
    return 'loading';
  }
  if (hasValidSession) {
    return 'app';
  }
  // A check that could not complete is neither signed-in nor signed-out: offer a retry rather
  // than sending a possibly signed-in user to Welcome.
  return checkFailed ? 'error' : 'auth';
}

/**
 * The validity check on backend calls (FR-008): installed as the global query/mutation error
 * handler in `src/app/_layout.tsx`. Checks run only on app open and on such calls — there is no
 * real-time listener. On `invalid_session`, with the current account's store ready (004 T037,
 * ADR-026): sync pauses (`auth_required`, never over a deletion pause), the engine stops, the
 * store and every cached query stay, and the session entry becomes session-less — the user stays
 * in `(app)` until they sign in again. Without a ready store: the 001 sign-out to Welcome.
 */
export async function handleBackendError(queryClient: QueryClient, error: unknown) {
  if (!(error instanceof AuthRepositoryError && error.category === 'invalid_session')) return;
  const store = currentStoreOrNull();
  if (!store) return signOutAndClearCache(queryClient);
  syncEngine.stop();
  await store.pauseSync('auth_required');
  queryClient.setQueryData(authSessionQueryOptions.queryKey, (data) => data && { ...data, session: null });
}
