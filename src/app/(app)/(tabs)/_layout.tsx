import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';

import { BottomNavigation, type BottomTabName } from '@/design-system/BottomNavigation';

/** Route name → canonical tab. All five canonical tabs have a route (010). */
const tabNames: Record<string, BottomTabName> = {
  index: 'home',
  persons: 'persons',
  occasions: 'occasions',
  transactions: 'transactions',
  settings: 'settings',
};

function TabBar({ state, navigation }: BottomTabBarProps) {
  const routed = state.routes.flatMap((route, index) => {
    const name = tabNames[route.name];
    if (!name) return [];
    return [
      {
        name,
        selected: state.index === index,
        onPress: () => {
          if (state.index !== index) navigation.navigate(route.name);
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
 */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="persons" />
      <Tabs.Screen name="occasions" />
      <Tabs.Screen name="transactions" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
