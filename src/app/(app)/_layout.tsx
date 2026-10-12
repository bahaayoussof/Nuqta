import { Redirect, Slot } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { useColors } from '@/design-system/tokens';

/** Signed-in route group. No/invalid session → redirect into `(auth)` at `welcome`. */
export default function AppLayout() {
  const { session, loading } = useAuth();
  const colors = useColors();
  const destination = resolveRouteGuardDestination(loading, Boolean(session));

  if (destination === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.textPrimary} />
      </View>
    );
  }

  if (destination === 'auth') {
    return <Redirect href="/(auth)/welcome" />;
  }

  return <Slot />;
}
