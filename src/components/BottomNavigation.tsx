import { createRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  Pressable,
  View,
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type BoldIconName } from './Icon';
import {
  createStyles,
  elevation,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/**
 * Canonical BottomNavigation (DESIGN.md §19, Stitch `persons_list_canonical`). The order and
 * icons are fixed here. A `comingSoon` tab (feature not built, DA6) is dimmed, announced as
 * disabled with a hint, and only calls its `onPress` (the caller shows a toast) — it never
 * navigates. Active state is the capsule with its label + Bold icon + `selected`, never color
 * alone; every other tab, coming-soon included, draws Broken with no label (spec 009 FR-004/FR-009).
 *
 * Floating pill (owner, 2026-12-23): the bar floats 16dp above the screen's bottom edge (and the
 * system navigation area), 16dp from each side. The active tab is a capsule with its icon and
 * label; the others show their icon only. The capsule's width and its label animate over 220ms.
 * The row follows the app direction, so Home sits on the right in Arabic.
 */
export type BottomTabName = 'home' | 'persons' | 'transactions' | 'occasions' | 'settings';

const CANONICAL: { name: BottomTabName; icon: BoldIconName }[] = [
  { name: 'home', icon: 'home' },
  { name: 'persons', icon: 'users' },
  { name: 'transactions', icon: 'bill' },
  { name: 'occasions', icon: 'confetti' },
  { name: 'settings', icon: 'settings' },
];

/** Height of the floating bar. */
export const TAB_BAR_HEIGHT = 64;
/** Gap between the bar and the screen's bottom edge (above the system navigation area). */
const TAB_BAR_OFFSET = spacing.space4;
const BAR_SIDE_INSET = spacing.space4;
const BAR_PADDING = spacing.space2;
const BAR_BORDER = 1;
const TAB_SIZE = 44;
const ICON_SIZE = 22;
const CAPSULE_PADDING = spacing.space4;
const ICON_LABEL_GAP = spacing.space2;
const ANIMATION_MS = 220;
const LABEL_MAX_FONT_SCALE = 1.3;
/** The bar's own surface (owner, 2026-12-23): not the cards' surface. */
const BAR_SURFACE = { light: '#FFFFFF', dark: '#0B1119' } as const;

/** The bar, for the app tour's last step: there is one bar in the app. */
export const tabBarRef = createRef<ViewInstance>();

/**
 * Space the floating bar takes at the bottom of a tab screen: the system navigation area, the gap
 * under the bar and the bar itself. Content padding and the FAB start above it.
 */
export function useTabBarClearance(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + TAB_BAR_OFFSET + TAB_BAR_HEIGHT;
}

export interface BottomNavigationTab {
  name: BottomTabName;
  selected: boolean;
  onPress: () => void;
  comingSoon?: boolean;
}

export function BottomNavigation({ tabs }: { tabs: BottomNavigationTab[] }) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const shown = CANONICAL.filter(({ name }) => tabs.some((tab) => tab.name === name));
  // The widest the active label may be: what is left of the bar once the other tabs and the
  // capsule's own padding and icon have their room. Past it the label ends with an ellipsis.
  const labelMaxWidth =
    barWidth > 0
      ? Math.max(
          0,
          barWidth -
            2 * BAR_PADDING -
            2 * BAR_BORDER -
            (shown.length - 1) * TAB_SIZE -
            2 * CAPSULE_PADDING -
            ICON_SIZE -
            ICON_LABEL_GAP,
        )
      : undefined;

  return (
    <View
      ref={tabBarRef}
      collapsable={false}
      accessibilityRole="tablist"
      onLayout={(event: LayoutChangeEvent) => setBarWidth(event.nativeEvent.layout.width)}
      style={[
        styles.bar,
        elevation.elevation1[scheme],
        {
          bottom: insets.bottom + TAB_BAR_OFFSET,
          backgroundColor: BAR_SURFACE[scheme],
          borderColor: colors.borderDefault,
        },
      ]}
    >
      {shown.map(({ name, icon }) => {
        const tab = tabs.find((candidate) => candidate.name === name)!;
        return <TabButton key={name} tab={tab} icon={icon} labelMaxWidth={labelMaxWidth} />;
      })}
    </View>
  );
}

function TabButton({
  tab,
  icon,
  labelMaxWidth,
}: {
  tab: BottomNavigationTab;
  icon: BoldIconName;
  labelMaxWidth: number | undefined;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('common');
  const [progress] = useState(() => new Animated.Value(tab.selected ? 1 : 0));
  const [labelWidth, setLabelWidth] = useState(0);
  // The label stays mounted while it fades out, then leaves: an inactive tab has no label.
  const [wasSelected, setWasSelected] = useState(tab.selected);
  const [fadingOut, setFadingOut] = useState(false);
  if (wasSelected !== tab.selected) {
    setWasSelected(tab.selected);
    setFadingOut(!tab.selected);
  }
  const labelShown = tab.selected || fadingOut;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: tab.selected ? 1 : 0,
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      // Width and padding are layout properties, which the native driver can't animate.
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished && !tab.selected) setFadingOut(false);
    });
    return () => animation.stop();
  }, [tab.selected, progress]);

  const color = tab.selected
    ? colors.textPrimary
    : tab.comingSoon
      ? colors.textDisabled
      : colors.textMuted;
  const label = t(`nav.${tab.name}`);
  const expandedWidth = 2 * CAPSULE_PADDING + ICON_SIZE + ICON_LABEL_GAP + labelWidth;

  return (
    <Pressable
      onPress={tab.onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityHint={tab.comingSoon ? t('nav.comingSoon') : undefined}
      accessibilityState={{ selected: tab.selected, disabled: tab.comingSoon }}
    >
      <Animated.View
        style={[
          styles.tab,
          {
            width: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [TAB_SIZE, Math.max(TAB_SIZE, expandedWidth)],
            }),
            paddingHorizontal: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [(TAB_SIZE - ICON_SIZE) / 2, CAPSULE_PADDING],
            }),
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.capsule, { backgroundColor: colors.surfaceSubtle, opacity: progress }]}
        />
        <Icon
          name={icon}
          size={ICON_SIZE}
          variant={tab.selected ? 'bold' : 'broken'}
          color={color}
        />
        {labelShown ? (
          <Animated.Text
            // Keeps one line in the capsule; past 1.3× the five tabs no longer fit one row
            // (010 T016). Screen content still scales fully.
            maxFontSizeMultiplier={LABEL_MAX_FONT_SCALE}
            numberOfLines={1}
            onLayout={(event: LayoutChangeEvent) =>
              setLabelWidth(Math.ceil(event.nativeEvent.layout.width))
            }
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={[
              styles.label,
              { color: colors.textPrimary, opacity: progress, maxWidth: labelMaxWidth },
            ]}
          >
            {label}
          </Animated.Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  bar: {
    position: 'absolute',
    start: BAR_SIDE_INSET,
    end: BAR_SIDE_INSET,
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BAR_PADDING,
    borderRadius: radius.md,
    borderWidth: BAR_BORDER,
  },
  tab: {
    height: TAB_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ICON_LABEL_GAP,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  capsule: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: '700',
    lineHeight: t.typography.secondary.lineHeight,
    flexShrink: 0,
  },
}));
