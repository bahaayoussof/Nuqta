import type { QueryClient } from '@tanstack/react-query';

import { AuthRepositoryError } from '@/services/auth/authRepository';

import { signOutAndClearCache } from './useAuth';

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
 * handler in `src/app/_layout.tsx`, so any repository call the backend answers with
 * `invalid_session` signs this device out and the guards return the user to Welcome. Checks run
 * only on app open and on such calls — there is no real-time listener.
 */
export function handleBackendError(queryClient: QueryClient, error: unknown) {
  if (error instanceof AuthRepositoryError && error.category === 'invalid_session') {
    return signOutAndClearCache(queryClient);
  }
}
