/**
 * Centralizes FR-008/FR-011 redirect logic (research.md §Auth route guards) so the two route
 * groups' layouts don't each reimplement it (Constitution Principle VIII).
 */
export type RouteGuardDestination = 'loading' | 'auth' | 'app';

export function resolveRouteGuardDestination(
  loading: boolean,
  hasValidSession: boolean,
): RouteGuardDestination {
  if (loading) {
    return 'loading';
  }
  return hasValidSession ? 'app' : 'auth';
}
