import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';

import { BottomNavigation, type BottomTabName } from '@/design-system/BottomNavigation';

/** Route name → canonical tab. Only built features are registered (DA6): Home and Persons. */
const tabNames: Record<string, BottomTabName> = { index: 'home', persons: 'persons' };

function TabBar({ state, navigation }: BottomTabBarProps) {
  return (
    <BottomNavigation
      tabs={state.routes.flatMap((route, index) => {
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
      })}
    />
  );
}

/**
 * Root tabs of the signed-in area (reserved by 001-authentication/plan.md). Pushed screens
 * (Person Details, Add/Edit Person, Account) live on the parent `(app)` stack, so the bar is
 * hidden on them (DESIGN.md §19).
 */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="persons" />
    </Tabs>
  );
}
