import { Redirect, Stack } from 'expo-router';

import { useAuth, useReauthentication } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { SessionCheckView } from '@/features/auth/SessionCheckView';

/**
 * Signed-out route group. Valid session → redirect into `(app)` (research.md §Auth route guards).
 * The current local account without a session also goes to `(app)` (FR-004), unless the user
 * asked to sign in again (T037).
 */
export default function AuthLayout() {
  const { session, userId, loading, error, refresh } = useAuth();
  const reauthenticating = useReauthentication((s) => s.requested) && session === null;
  const destination = resolveRouteGuardDestination(loading, Boolean(userId), Boolean(error));

  if (destination === 'loading' || destination === 'error') {
    return <SessionCheckView failed={destination === 'error'} onRetry={() => void refresh()} />;
  }

  if (destination === 'app' && !reauthenticating) {
    return <Redirect href="/(app)/(tabs)" />;
  }

  // A stack (headers hidden — DESIGN.md §37–41 show none) so back returns to the previous screen.
  return <Stack screenOptions={{ headerShown: false }} />;
}
