import { Text, View } from 'react-native';

import { useColors } from '@/design-system/tokens';

/**
 * Routing shell only — `(app)` needs a matchable index for the route guard's redirect target
 * (T022) before any signed-in screen exists. Replaced once a real signed-in home/tabs group is
 * built (per plan.md's `(tabs)` structure, not part of this feature).
 */
export default function AppIndex() {
  const colors = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <Text style={{ color: colors.textPrimary }}>nuqta</Text>
    </View>
  );
}
