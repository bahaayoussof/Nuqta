import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomNavigation, type BottomTabName } from '@/design-system/BottomNavigation';
import { Toast } from '@/design-system/Toast';
import { spacing } from '@/design-system/tokens';
import { useTimedFlag } from '@/lib/useTimedFlag';

/** Route name → canonical tab. Only built features have a route. */
const tabNames: Record<string, BottomTabName> = {
  index: 'home',
  persons: 'persons',
  occasions: 'occasions',
  transactions: 'transactions',
};

/** Canonical tabs with no screen yet (DA6): shown in the coming-soon state, never navigating. */
const comingSoonTabs: BottomTabName[] = ['settings'];

function TabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation('common');
  const [comingSoonVisible, showComingSoon] = useTimedFlag();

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
  const comingSoon = comingSoonTabs.map((name) => ({
    name,
    selected: false,
    comingSoon: true,
    onPress: showComingSoon,
  }));

  return (
    <View style={styles.bar}>
      <View style={styles.toast} pointerEvents="none">
        <Toast visible={comingSoonVisible} message={t('nav.comingSoonToast')} />
      </View>
      <BottomNavigation tabs={[...routed, ...comingSoon]} />
    </View>
  );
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
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // Draw above the screen container so the toast can overhang it.
  bar: {
    zIndex: 1,
    elevation: 8,
    overflow: 'visible',
  },
  // Just above the bar, over the screen content.
  toast: {
    position: 'absolute',
    bottom: '100%',
    start: spacing.space4,
    end: spacing.space4,
    marginBottom: spacing.space2,
  },
});
