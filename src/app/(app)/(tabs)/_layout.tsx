import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { View } from 'react-native';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
import { screenTransition } from '@/components/screenTransition';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useColors } from '@/theme/tokens';

/** Route name → canonical tab. All five canonical tabs have a route (010). */
const tabNames: Record<string, BottomTabName> = {
  index: 'home',
  persons: 'persons',
  occasions: 'occasions',
  transactions: 'transactions',
  settings: 'settings',
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const routed = state.routes.flatMap((route, index) => {
    const name = tabNames[route.name];
    if (!name) return [];
    return [
      {
        name,
        selected: state.index === index,
        onPress: () => {
          if (state.index !== index) navigateToTab(route.key);
        },
      },
    ];
  });

  return <BottomNavigation tabs={routed} />;
}

/**
 * Root tabs of the signed-in area (reserved by 001-authentication/plan.md). Pushed screens
 * (Person/Occasion Details, Add/Edit Person/Occasion, Account) live on the parent `(app)` stack,
 * so the bar is hidden on them (DESIGN.md §19).
 *
 * `freezeOnBlur`: a tab that is not shown does not re-render. A sync or a save refreshes the
 * persons, occasions and transactions queries; without it every tab opened before re-rendered its
 * whole list in the background. A frozen tab catches up with the latest data when shown again.
 */
export default function TabsLayout() {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  // The app's own colour behind the screens: while two of them cross-fade, the navigator's light
  // default would flash white in the dark theme.
  const background = { backgroundColor: colors.background };
  return (
    <View style={[{ flex: 1 }, background]}>
      <Tabs
        screenOptions={{
          headerShown: false,
          freezeOnBlur: true,
          sceneStyle: background,
          ...screenTransition(reduceMotion),
        }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="persons" />
        <Tabs.Screen name="occasions" />
        <Tabs.Screen name="transactions" />
        <Tabs.Screen name="settings" />
      </Tabs>
    </View>
  );
}
