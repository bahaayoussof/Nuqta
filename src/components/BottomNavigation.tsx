import {
  createRef,
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarGlass, GLASS_ABOVE } from './BarGlass';
import { BAR_TAB, barLayout } from './bottomBarLayout';
import { Icon, type BoldIconName } from './Icon';
import { useCentredLabel } from './opticalCentring';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  createStyles,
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
 *
 * Docked frosted glass (Zaki, Dec 29): the bar lies over the screens at the bottom, with no border;
 * what scrolls under it is blurred. Screens pad their content with `useTabBarClearance`.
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
const BAR_PADDING = spacing.space3;
// A little taller, mostly above the tabs (Zaki, Dec 29).
const BAR_PADDING_TOP = spacing.space3;
const ROW_HEIGHT = 50;
const PILL_HEIGHT = 46;
/** How far the pill stands above the screen's edge on a phone with gesture navigation. */
const PILL_GAP = 20;
/** How far above the pill the blur starts. */
const BLUR_ABOVE_PILL = 4;
/**
 * A gesture bar's inset is at most this. A taller one may be a row of system buttons, which the bar
 * has to clear; some phones draw a low one.
 */
const GESTURE_INSET = 24;
/** The selected tab's highlight (Zaki, Dec 29: 8 or 12, not fully round). */
const PILL_RADIUS = radius.md;
/** The width the pill's middle is drawn at before it is stretched. */
const MIDDLE = 100;
/** Room in which each name is laid out, centred, so that it is never cut. */
const LABEL_ROOM = 240;
/** Zaki, Dec 30: 480 felt a little slow. */
const SLIDE_MS = 350;
/** How much of its width and height the pill gives up half way across two tabs or more. */
const SHRINK_WIDTH = 0.6;
const SHRINK_HEIGHT = 0.16;
/** The share of that it gives up on the way to the tab beside. */
const SHRINK_NEAR = 0.53;
/** The old name leaves early; the new one appears in the capsule in the slide's last 30%. */
const LABEL_OUT_MS = 100;
const LABEL_DELAY_MS = Math.round(SLIDE_MS * 0.7);
const LABEL_IN_MS = SLIDE_MS - LABEL_DELAY_MS;
const LABEL_SLIDE = 10;

/** The room under the tabs. */
const bottomPadding = (inset: number) =>
  inset > GESTURE_INSET ? inset + spacing.space1 : PILL_GAP - (ROW_HEIGHT - PILL_HEIGHT) / 2;

const barHeight = (inset: number) => BAR_PADDING_TOP + ROW_HEIGHT + bottomPadding(inset);

/**
 * The room a tab screen leaves at its bottom so that its last row ends above the bar and above the
 * glass's soft start. The FAB stands on it too.
 */
export function useTabBarClearance(): number {
  return barHeight(useSafeAreaInsets().bottom) + GLASS_ABOVE;
}

/** Names' widths as measured, kept so that a bar drawn again is right from its first frame. */
const measuredNames = new Map<string, number>();

export interface BottomNavigationTab {
  name: BottomTabName;
  selected: boolean;
  onPress: () => void;
  comingSoon?: boolean;
}

/**
 * The tabs are drawn in two layers: the touch targets, laid out by the row and read by screen
 * readers, and over them the pill, icons and name, placed by transforms. Transforms run on the
 * native thread, so the slide does not stutter while the screen being opened is drawn (Zaki, Dec 29:
 * it did, when the widths themselves were animated).
 */
export function BottomNavigation({
  tabs,
  blurTarget,
}: {
  tabs: BottomNavigationTab[];
  /** What is under the bar, to be blurred. */
  blurTarget?: RefObject<ViewInstance | null>;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('common');
  const { isArabic, typography, fontFamily } = useLanguageTokens();
  const { fontScale, width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  // One size for all five, so the name does not change size from tab to tab. It grows with the
  // phone's text size up to 1.3×, and only as far as "Transactions" still leaves the other four
  // their room on a narrow phone (010 T016; phone reports, Dec 24 and 25).
  const rowWidth = width - 2 * BAR_PADDING;
  const room =
    rowWidth -
    (CANONICAL.length - 1) * ICON_TAB -
    2 * BAR_TAB.pillPadding -
    BAR_TAB.iconBox -
    BAR_TAB.gap;
  const labelSize = Math.min(
    typography.bodyStrong.fontSize * Math.min(fontScale, LABEL_MAX_FONT_SCALE),
    room / (isArabic ? WIDEST_EM.ar : WIDEST_EM.other),
  );
  const [, setMeasures] = useState(0);

  const shown = CANONICAL.flatMap(({ name, icon }) => {
    const tab = tabs.find((candidate) => candidate.name === name);
    if (!tab) return [];
    const label = t(`nav.${name}`);
    const key = `${fontFamily}|${labelSize}|${label}`;
    return [{ tab, name, icon, label, key, labelWidth: measuredNames.get(key) ?? labelSize * 4 }];
  });
  const selected = Math.max(
    shown.findIndex(({ tab }) => tab.selected),
    0,
  );
  const rtl = i18n.dir() === 'rtl';
  const layout = barLayout({
    width: rowWidth,
    labelWidths: shown.map((s) => s.labelWidth),
    selected,
    rtl,
  });

  // Each value holds a place or an opacity; they are made where the bar first stands.
  const [values] = useState(() => {
    const centre = new Animated.Value(layout.pill.x + layout.pill.width / 2);
    const full = new Animated.Value(layout.pill.width);
    // 0 is the whole pill; 1 the small capsule it is half way across the bar.
    const shrink = new Animated.Value(0);
    const width = Animated.multiply(
      full,
      Animated.subtract(1, Animated.multiply(shrink, SHRINK_WIDTH)),
    );
    const left = Animated.subtract(centre, Animated.multiply(width, 0.5));
    return {
      centre,
      full,
      shrink,
      // The pill is two rounded ends and a stretched middle: a width cannot be animated natively,
      // and stretching one rounded box would squash its corners.
      pillX: left,
      pillEnd: Animated.add(left, Animated.subtract(width, PILL_RADIUS)),
      middleX: Animated.subtract(centre, MIDDLE / 2),
      middleScale: Animated.multiply(Animated.subtract(width, 2 * PILL_RADIUS - 1), 1 / MIDDLE),
      height: Animated.subtract(1, Animated.multiply(shrink, SHRINK_HEIGHT)),
      iconX: layout.tabs.map((tab) => new Animated.Value(tab.iconX)),
      name: shown.map((_, i) => new Animated.Value(i === selected ? 1 : 0)),
    };
  });
  const redraw = useCallback(() => setMeasures((count) => count + 1), []);
  const drawn = useRef(selected);
  const places = [
    layout.pill.x + layout.pill.width / 2,
    layout.pill.width,
    ...layout.tabs.map((tab) => tab.iconX),
  ];
  const placesKey = places.join();

  useLayoutEffect(() => {
    // Only a change of tab slides; a new size or language is simply drawn.
    const jump = Math.abs(selected - drawn.current);
    const slides = jump > 0 && !reduceMotion;
    drawn.current = selected;
    const targets = [values.centre, values.full, ...values.iconX];
    if (!slides) {
      targets.forEach((value, i) => value.setValue(places[i]!));
      values.name.forEach((value, i) => value.setValue(i === selected ? 1 : 0));
      values.shrink.setValue(0);
      return;
    }
    const timing = (
      value: Animated.Value,
      toValue: number,
      duration: number,
      { delay = 0, easing = Easing.inOut(Easing.sin) } = {},
    ) => Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });
    Animated.parallel([
      ...targets.map((value, i) => timing(value, places[i]!, SLIDE_MS)),
      // Down to the small capsule and open again, from whatever size a quicker tap finds it in.
      Animated.sequence([
        timing(values.shrink, jump > 1 ? 1 : SHRINK_NEAR, SLIDE_MS / 2),
        timing(values.shrink, 0, SLIDE_MS / 2),
      ]),
      ...values.name.map((value, i) =>
        i === selected
          ? timing(value, 1, LABEL_IN_MS, { delay: LABEL_DELAY_MS, easing: Easing.in(Easing.quad) })
          : timing(value, 0, LABEL_OUT_MS),
      ),
    ]).start();
    // `places` is new on every draw; `placesKey` says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, placesKey, selected, reduceMotion]);

  const pillColor = scheme === 'dark' ? colors.surfaceElevated : colors.surfaceSubtle;

  const height = barHeight(insets.bottom);
  const paddingBottom = bottomPadding(insets.bottom);

  return (
    // The strip above the bar is only glass: a tap there reaches the screen.
    <View style={[styles.dock, { height: height + GLASS_ABOVE }]} pointerEvents="box-none">
      <BarGlass
        height={height + GLASS_ABOVE}
        blurHeight={paddingBottom + (ROW_HEIGHT - PILL_HEIGHT) / 2 + PILL_HEIGHT + BLUR_ABOVE_PILL}
        blurTarget={blurTarget}
      />
      <View accessibilityRole="tablist" style={[styles.bar, { height, paddingBottom }]}>
        {/* What the tour rings: the tabs, without the phone's own gesture area under them. */}
        <View
          ref={tabBarRef}
          collapsable={false}
          pointerEvents="none"
          style={[styles.tourTarget, { bottom: paddingBottom - spacing.space1 }]}
        />
        <View style={styles.row}>
          {shown.map(({ tab, name, label }, i) => (
            <Pressable
              key={name}
              onPress={tab.onPress}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityHint={tab.comingSoon ? t('nav.comingSoon') : undefined}
              accessibilityState={{ selected: tab.selected, disabled: tab.comingSoon }}
              style={{ width: layout.tabs[i]!.width }}
            />
          ))}
          <View
            style={styles.drawing}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Animated.View
              style={[
                styles.pillEnd,
                styles.pillLeft,
                {
                  backgroundColor: pillColor,
                  transform: [{ translateX: values.pillX }, { scaleY: values.height }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.pillMiddle,
                {
                  backgroundColor: pillColor,
                  transform: [
                    { translateX: values.middleX },
                    { scaleX: values.middleScale },
                    { scaleY: values.height },
                  ],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.pillEnd,
                styles.pillRight,
                {
                  backgroundColor: pillColor,
                  transform: [{ translateX: values.pillEnd }, { scaleY: values.height }],
                },
              ]}
            />
            {shown.map(({ tab, name, icon, label, key, labelWidth }, i) => (
              <View key={name} style={styles.layer}>
                <TabIcon
                  icon={icon}
                  selected={tab.selected}
                  color={
                    tab.selected
                      ? colors.textPrimary
                      : tab.comingSoon
                        ? colors.textDisabled
                        : colors.textMuted
                  }
                  x={values.iconX[i]!}
                />
                <TabName
                  label={label}
                  cacheKey={key}
                  width={labelWidth}
                  size={labelSize}
                  opacity={values.name[i]!}
                  iconX={values.iconX[i]!}
                  // The name keeps its place beside its icon, and comes out from there. Rounded, so
                  // that a float's last digit does not count as a change and draw the name again.
                  beside={Math.round(
                    layout.tabs[i]!.labelMiddle - layout.tabs[i]!.iconX - LABEL_ROOM / 2,
                  )}
                  rtl={rtl}
                  onMeasured={redraw}
                />
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

// The two below are memoised and hold only what changes them, so that choosing a tab does not draw
// the other tabs' icons again: they flickered (Zaki, Dec 29).

const TabIcon = memo(function TabIcon({
  icon,
  selected,
  color,
  x,
}: {
  icon: BoldIconName;
  selected: boolean;
  color: string;
  x: Animated.Value;
}) {
  const styles = useStyles();
  return (
    <Animated.View style={[styles.icon, { transform: [{ translateX: x }] }]}>
      <Icon
        name={icon}
        variant={selected ? 'bold' : 'broken'}
        color={color}
        size={selected ? iconTokens.size : BAR_TAB.iconBox}
      />
    </Animated.View>
  );
});

const TabName = memo(function TabName({
  label,
  cacheKey,
  width,
  size,
  opacity,
  iconX,
  beside,
  rtl,
  onMeasured,
}: {
  label: string;
  cacheKey: string;
  width: number;
  size: number;
  opacity: Animated.Value;
  iconX: Animated.Value;
  beside: number;
  rtl: boolean;
  onMeasured: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(size, false);
  // Beside the icon, plus a little back towards it while the name is still faint.
  const x = useMemo(
    () =>
      Animated.add(
        Animated.add(iconX, beside),
        Animated.multiply(Animated.subtract(1, opacity), rtl ? LABEL_SLIDE : -LABEL_SLIDE),
      ),
    [iconX, beside, opacity, rtl],
  );
  return (
    <Animated.View style={[styles.name, { opacity, transform: [{ translateX: x }] }]}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        onTextLayout={(event) => {
          const line = event.nativeEvent.lines[0];
          if (!line) return;
          const measured = Math.ceil(line.width);
          if (measured === width) return;
          measuredNames.set(cacheKey, measured);
          onMeasured();
        }}
        style={[
          styles.label,
          centred,
          {
            fontSize: size,
            lineHeight: (typography.bodyStrong.lineHeight * size) / typography.bodyStrong.fontSize,
            color: colors.textPrimary,
          },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
});

const useStyles = createStyles((t) => ({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: BAR_PADDING_TOP,
    paddingHorizontal: BAR_PADDING,
  },
  tourTarget: {
    position: 'absolute',
    top: spacing.space1,
    left: TOUR_INSET,
    right: TOUR_INSET,
  },
  // The targets fill the bar: a tap between two icons opens the nearer tab (audit Dec 24, #29).
  row: {
    flexDirection: 'row',
    height: ROW_HEIGHT,
  },
  // Placed from the left in both languages: transforms do not mirror.
  drawing: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    direction: 'ltr',
  },
  layer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
  pillEnd: {
    position: 'absolute',
    left: 0,
    top: (ROW_HEIGHT - PILL_HEIGHT) / 2,
    width: PILL_RADIUS,
    height: PILL_HEIGHT,
  },
  pillLeft: {
    borderTopLeftRadius: PILL_RADIUS,
    borderBottomLeftRadius: PILL_RADIUS,
  },
  pillRight: {
    borderTopRightRadius: PILL_RADIUS,
    borderBottomRightRadius: PILL_RADIUS,
  },
  pillMiddle: {
    position: 'absolute',
    left: 0,
    top: (ROW_HEIGHT - PILL_HEIGHT) / 2,
    width: MIDDLE,
    height: PILL_HEIGHT,
  },
  icon: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BAR_TAB.iconBox,
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: LABEL_ROOM,
    height: ROW_HEIGHT,
    justifyContent: 'center',
  },
  label: {
    fontFamily: t.fontFamily,
    fontWeight: t.typography.bodyStrong.fontWeight,
    textAlign: 'center',
  },
}));
