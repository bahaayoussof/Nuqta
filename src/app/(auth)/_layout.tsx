import { Redirect, Slot } from 'expo-router';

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
    return <Redirect href="/(app)" />;
  }

  return <Slot />;
}
