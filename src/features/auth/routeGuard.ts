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
