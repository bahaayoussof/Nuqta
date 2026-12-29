import { BlurTargetView } from 'expo-blur';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View, type ViewInstance } from 'react-native';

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

type Navigation = Pick<BottomTabBarProps, 'state' | 'navigateToTab'>;

/** Draws nothing: hands the navigator's state to the bar, which lives outside the navigator. */
function ReportTabs({
  state,
  navigateToTab,
  onChange,
}: Navigation & { onChange: (navigation: Navigation) => void }) {
  const key = `${state.index} ${state.routes.map((route) => route.key).join()}`;
  const latest = useRef<Navigation>({ state, navigateToTab });
  // Before the frame is painted, so the bar is never a frame behind the screens.
  useLayoutEffect(() => {
    latest.current = { state, navigateToTab };
  });
  useLayoutEffect(() => onChange(latest.current), [key, onChange]);
  return null;
}

/**
 * Root tabs of the signed-in area (reserved by 001-authentication/plan.md). Pushed screens
 * (Person/Occasion Details, Add/Edit Person/Occasion, Account) live on the parent `(app)` stack,
 * so the bar is hidden on them (DESIGN.md §19).
 *
 * The bar lies over the screens and blurs what is under it (Zaki, Dec 29). Android can only blur
 * a view the bar is not inside, so the screens are in a `BlurTargetView` and the bar beside it. The
 * blur is drawn from the target's children alone, over the window's own background, so the app's
 * background is one of those children: without it the window's colour showed through behind the bar
 * while two screens cross-faded (Zaki, Dec 29: a flicker).
 *
 * Switching tabs is smooth only if there is nothing to build while it moves (Zaki, Dec 29: it was
 * not): every tab is drawn once, after the first (`lazy: false`), and stays attached to the window
 * (`detachInactiveScreens`).
 *
 * `freezeOnBlur`: a tab that is not shown does not re-render. A sync or a save refreshes the
 * persons, occasions and transactions queries; without it every tab opened before re-rendered its
 * whole list in the background. A frozen tab catches up with the latest data when shown again.
 */
export default function TabsLayout() {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const { i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const screens = useRef<ViewInstance>(null);
  const [navigation, setNavigation] = useState<Navigation | null>(null);
  // The app's own colour behind the screens: while two of them cross-fade, the navigator's light
  // default would flash white in the dark theme.
  const background = { backgroundColor: colors.background };

  const tabs = navigation?.state.routes.flatMap((route, index) => {
    const name = tabNames[route.name];
    if (!name) return [];
    const selected = navigation.state.index === index;
    return [
      {
        name,
        selected,
        onPress: () => {
          if (!selected) navigation.navigateToTab(route.key);
        },
      },
    ];
  });

  return (
    <View style={[{ flex: 1 }, background]}>
      <BlurTargetView ref={screens} style={[{ flex: 1 }, background]}>
        <View style={[{ flex: 1 }, background]}>
          <Tabs
            detachInactiveScreens={false}
            screenOptions={{
              headerShown: false,
              lazy: false,
              freezeOnBlur: true,
              sceneStyle: background,
              ...screenTransition(reduceMotion, i18n.dir() === 'rtl', width),
            }}
            tabBar={(props) => <ReportTabs {...props} onChange={setNavigation} />}
          >
            <Tabs.Screen name="index" />
            <Tabs.Screen name="persons" />
            <Tabs.Screen name="occasions" />
            <Tabs.Screen name="transactions" />
            <Tabs.Screen name="settings" />
          </Tabs>
        </View>
      </BlurTargetView>
      {tabs ? <BottomNavigation tabs={tabs} blurTarget={screens} /> : null}
    </View>
  );
}
