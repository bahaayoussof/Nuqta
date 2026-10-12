import { Redirect, Slot } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { useColors } from '@/design-system/tokens';

/** Signed-out route group. Valid session → redirect into `(app)` (research.md §Auth route guards). */
export default function AuthLayout() {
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

  if (destination === 'app') {
    return <Redirect href="/(app)" />;
  }

  return <Slot />;
}
