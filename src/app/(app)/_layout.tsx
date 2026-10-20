import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { SessionCheckView } from '@/features/auth/SessionCheckView';

/** Signed-in route group. No/invalid session → redirect into `(auth)` at `welcome`. */
export default function AppLayout() {
  const { session, loading, error, refresh } = useAuth();
  const destination = resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));

  if (destination === 'loading' || destination === 'error') {
    return <SessionCheckView failed={destination === 'error'} onRetry={() => void refresh()} />;
  }

  if (destination === 'auth') {
    return <Redirect href="/(auth)/welcome" />;
  }

  // A stack so Account/Profile's AppHeader back action returns to the previous screen.
  return <Stack screenOptions={{ headerShown: false }} />;
}
