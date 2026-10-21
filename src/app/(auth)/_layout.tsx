import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { SessionCheckView } from '@/features/auth/SessionCheckView';

/** Signed-out route group. Valid session → redirect into `(app)` (research.md §Auth route guards). */
export default function AuthLayout() {
  const { session, loading, error, refresh } = useAuth();
  const destination = resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));

  if (destination === 'loading' || destination === 'error') {
    return <SessionCheckView failed={destination === 'error'} onRetry={() => void refresh()} />;
  }

  if (destination === 'app') {
    return <Redirect href="/(app)/(tabs)" />;
  }

  // A stack (headers hidden — DESIGN.md §37–41 show none) so back returns to the previous screen.
  return <Stack screenOptions={{ headerShown: false }} />;
}
