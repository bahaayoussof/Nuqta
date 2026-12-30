import { BlurTargetView } from 'expo-blur';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View, type ViewInstance } from 'react-native';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
import { screenTransition } from '@/components/screenTransition';
import { useAfterHome } from '@/features/startup/afterHome';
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

/**
 * The navigator's state, for the bar outside it. A store, not the layout's state: the navigator
 * must not be drawn again when a tab is chosen, or it starts its transition over, and the screen
 * being left vanishes at once instead of fading (Zaki, Dec 29: the flicker).
 */
function createNavigationStore() {
  let value: Navigation | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: Navigation) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

type NavigationStore = ReturnType<typeof createNavigationStore>;

/** Draws nothing: hands the navigator's state to the bar. */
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

/** The bar, drawn again on its own when the tab changes. */
function DockedBar({
  store,
  blurTarget,
}: {
  store: NavigationStore;
  blurTarget: RefObject<ViewInstance | null>;
}) {
  const navigation = useSyncExternalStore(store.subscribe, store.get);
  if (!navigation) return null;
  const tabs = navigation.state.routes.flatMap((route, index) => {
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
  return <BottomNavigation tabs={tabs} blurTarget={blurTarget} />;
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
 * not): every tab is drawn once and is not detached from the window when it is left
 * (`detachInactiveScreens`). The others are drawn only after Home shows its data (`useAfterHome`):
 * drawing them with the launch made the app open slowly (Zaki, Dec 30). One tapped before that is
 * drawn on the tap.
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
  const [store] = useState(createNavigationStore);
  const afterHome = useAfterHome();
  // The app's own colour behind the screens: while two of them cross-fade, the navigator's light
  // default would flash white in the dark theme.
  const background = { backgroundColor: colors.background };

  return (
    <View style={[{ flex: 1 }, background]}>
      <BlurTargetView ref={screens} style={[{ flex: 1 }, background]}>
        <View style={[{ flex: 1 }, background]}>
          <Tabs
            detachInactiveScreens={false}
            screenOptions={{
              headerShown: false,
              lazy: !afterHome,
              freezeOnBlur: true,
              sceneStyle: background,
              ...screenTransition(reduceMotion, i18n.dir() === 'rtl', width),
            }}
            tabBar={(props) => <ReportTabs {...props} onChange={store.set} />}
          >
            <Tabs.Screen name="index" />
            <Tabs.Screen name="persons" />
            {/* In the bar's order: a screen slides in from the side its tab is on. */}
            <Tabs.Screen name="transactions" />
            <Tabs.Screen name="occasions" />
            <Tabs.Screen name="settings" />
          </Tabs>
        </View>
      </BlurTargetView>
      <DockedBar store={store} blurTarget={screens} />
    </View>
  );
}
