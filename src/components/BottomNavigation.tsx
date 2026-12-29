import { createRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type BoldIconName } from './Icon';
import { useCentredLabel } from './opticalCentring';
import {
  createStyles,
  hairlineWidth,
  icon as iconTokens,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Canonical BottomNavigation (DESIGN.md §19, Stitch `persons_list_canonical`). The order and
 * icons are fixed here. Only the selected tab shows its name, beside its icon in a pill; the others
 * are icons (Zaki, Dec 29: five names made the bar crowded). A `comingSoon` tab (feature not built, DA6) is dimmed, announced as
 * disabled with a hint, and only calls its `onPress` (the caller shows a toast) — it never
 * navigates. Active state is the name, the pill, the Bold icon and `selected`, never color alone;
 * every other tab, coming-soon included, draws Broken (spec 009 FR-004/FR-009). Screen readers get
 * every tab's name from `accessibilityLabel`, shown or not.
 */
export type BottomTabName = 'home' | 'persons' | 'transactions' | 'occasions' | 'settings';

const CANONICAL: { name: BottomTabName; icon: BoldIconName }[] = [
  { name: 'home', icon: 'home' },
  { name: 'persons', icon: 'users' },
  { name: 'transactions', icon: 'bill' },
  { name: 'occasions', icon: 'confetti' },
  { name: 'settings', icon: 'settings' },
];

/** The bar's tabs, for the app tour's last step: there is one bar in the app. */
export const tabBarRef = createRef<ViewInstance>();
/** In from the screen's sides, so that the tour's ring around the bar is drawn whole. */
const TOUR_INSET = 8;

const LABEL_MAX_FONT_SCALE = 1.3;
/** The widest name of the five as a share of the font size, with some to spare. */
const WIDEST_EM = { ar: 4.5, other: 6.2 };
/** The least width of a tab that shows only its icon. */
const ICON_TAB = 40;
/** The icon of a tab without its name is a bit larger than the one in the pill. */
const ICON_ALONE = iconTokens.size + 2;
const BAR_PADDING = spacing.space3;
const PILL_PADDING = spacing.space3;
const PILL_GAP = spacing.space2 - 2;
/** Room in which the name is laid out at its own width while the pill around it is narrower. */
const MEASURE_ROOM = 240;
const SLIDE_MS = 200;

export interface BottomNavigationTab {
  name: BottomTabName;
  selected: boolean;
  onPress: () => void;
  comingSoon?: boolean;
}

/** The phone's "remove animations" setting. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (!gone) setReduce(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      gone = true;
      subscription.remove();
    };
  }, []);
  return reduce;
}

export function BottomNavigation({ tabs }: { tabs: BottomNavigationTab[] }) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isArabic, typography } = useLanguageTokens();
  const { fontScale, width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  // One size for all five, so the name does not change size from tab to tab. It grows with the
  // phone's text size up to 1.3×, and only as far as "Transactions" still leaves the other four
  // their room on a narrow phone (010 T016; phone reports, Dec 24 and 25).
  const room =
    width -
    2 * BAR_PADDING -
    (CANONICAL.length - 1) * ICON_TAB -
    2 * PILL_PADDING -
    iconTokens.size -
    PILL_GAP;
  const labelSize = Math.min(
    typography.bodyStrong.fontSize * Math.min(fontScale, LABEL_MAX_FONT_SCALE),
    room / (isArabic ? WIDEST_EM.ar : WIDEST_EM.other),
  );

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.divider,
          paddingBottom: insets.bottom + spacing.space1,
        },
      ]}
    >
      {/* What the tour rings: the tabs, without the phone's own gesture area under them. */}
      <View
        ref={tabBarRef}
        collapsable={false}
        pointerEvents="none"
        style={[styles.tourTarget, { bottom: insets.bottom }]}
      />
      {CANONICAL.map(({ name, icon }) => {
        const tab = tabs.find((candidate) => candidate.name === name);
        if (!tab) return null;
        return (
          <Tab key={name} tab={tab} icon={icon} labelSize={labelSize} reduceMotion={reduceMotion} />
        );
      })}
    </View>
  );
}

/**
 * One tab. `open` runs from 0 (the icon alone, sharing the free room) to 1 (the pill with the name,
 * as wide as its content), so the pill grows in one tab as it shrinks in the other.
 */
function Tab({
  tab,
  icon,
  labelSize,
  reduceMotion,
}: {
  tab: BottomNavigationTab;
  icon: BoldIconName;
  labelSize: number;
  reduceMotion: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const { t } = useTranslation('common');
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(labelSize, false);
  const [open] = useState(() => new Animated.Value(tab.selected ? 1 : 0));
  const [labelWidth, setLabelWidth] = useState(0);

  useEffect(() => {
    const toValue = tab.selected ? 1 : 0;
    if (reduceMotion) {
      open.setValue(toValue);
      return;
    }
    // Widths cannot be animated by the native driver.
    const animation = Animated.timing(open, {
      toValue,
      duration: SLIDE_MS,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [open, reduceMotion, tab.selected]);

  const color = tab.selected
    ? colors.textPrimary
    : tab.comingSoon
      ? colors.textDisabled
      : colors.textMuted;
  const label = t(`nav.${tab.name}`);
  const to = (value: number, from = 0) =>
    open.interpolate({ inputRange: [0, 1], outputRange: [from, value] });

  return (
    <Animated.View style={[styles.slot, { flexGrow: to(0, 1) }]}>
      <Pressable
        onPress={tab.onPress}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityHint={tab.comingSoon ? t('nav.comingSoon') : undefined}
        accessibilityState={{ selected: tab.selected, disabled: tab.comingSoon }}
        style={styles.tab}
      >
        <Animated.View style={[styles.pill, { paddingHorizontal: to(PILL_PADDING) }]}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              styles.pillFill,
              {
                backgroundColor: scheme === 'dark' ? colors.surfaceElevated : colors.surfaceSubtle,
                opacity: open,
              },
            ]}
          />
          <Icon
            name={icon}
            variant={tab.selected ? 'bold' : 'broken'}
            color={color}
            size={tab.selected ? iconTokens.size : ICON_ALONE}
          />
          <Animated.View
            style={[styles.labelClip, { width: to(labelWidth + PILL_GAP), opacity: open }]}
          >
            <View style={styles.labelRoom}>
              <Animated.Text
                allowFontScaling={false}
                numberOfLines={1}
                onLayout={(event) => setLabelWidth(Math.ceil(event.nativeEvent.layout.width))}
                style={[
                  styles.label,
                  centred,
                  {
                    fontSize: labelSize,
                    lineHeight:
                      (typography.bodyStrong.lineHeight * labelSize) /
                      typography.bodyStrong.fontSize,
                    color,
                  },
                ]}
              >
                {label}
              </Animated.Text>
            </View>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  bar: {
    flexDirection: 'row',
    borderTopWidth: hairlineWidth,
    paddingTop: spacing.space2,
    paddingHorizontal: BAR_PADDING,
  },
  tourTarget: { position: 'absolute', top: 6, left: TOUR_INSET, right: TOUR_INSET },
  // The tabs fill the bar: a tap between two icons opens the nearer tab (audit Dec 24, #29).
  slot: {
    flexBasis: 'auto',
    minWidth: ICON_TAB,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
  },
  pillFill: {
    borderRadius: radius.full,
  },
  labelClip: {
    overflow: 'hidden',
  },
  labelRoom: {
    width: MEASURE_ROOM,
    flexDirection: 'row',
  },
  label: {
    marginStart: PILL_GAP,
    fontFamily: t.fontFamily,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
