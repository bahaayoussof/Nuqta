import { BlurView } from 'expo-blur';
import {
  createRef,
  memo,
  useCallback,
  useEffect,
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
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BAR_TAB, barLayout } from './bottomBarLayout';
import { Icon, type BoldIconName } from './Icon';
import { useCentredLabel } from './opticalCentring';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  createStyles,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Canonical BottomNavigation (DESIGN.md §19, Stitch `persons_list_canonical`). The order and
 * icons are fixed here. A `comingSoon` tab (feature not built, DA6) is dimmed, announced as
 * disabled with a hint, and only calls its `onPress` (the caller shows a toast) — it never
 * navigates. Active state is the capsule with its name, the Bold icon and `selected`, never color
 * alone; every other tab, coming-soon included, draws Broken (spec 009 FR-004/FR-009). Screen
 * readers get every tab's name from `accessibilityLabel`, shown or not.
 *
 * Floating frosted pill (Zaki, Dec 29): the bar floats above the screen's bottom edge with no
 * border, fully rounded, what scrolls under it blurred. The row follows the app's direction.
 */
export type BottomTabName = 'home' | 'persons' | 'transactions' | 'occasions' | 'settings';

const CANONICAL: { name: BottomTabName; icon: BoldIconName }[] = [
  { name: 'home', icon: 'home' },
  { name: 'persons', icon: 'users' },
  { name: 'transactions', icon: 'bill' },
  { name: 'occasions', icon: 'confetti' },
  { name: 'settings', icon: 'settings' },
];

/** The bar, for the app tour's last step: there is one bar in the app. */
export const tabBarRef = createRef<ViewInstance>();

/** Height of the floating bar. */
export const TAB_BAR_HEIGHT = 64;
/** Gap between the bar and the screen's bottom edge (above the system navigation area). */
const TAB_BAR_OFFSET = spacing.space4;
const BAR_PADDING = spacing.space2;
const ROW_HEIGHT = 44;
const PILL_HEIGHT = ROW_HEIGHT;
const PILL_RADIUS = PILL_HEIGHT / 2;
/** The width the pill's middle is drawn at before it is stretched. */
const MIDDLE = 100;
/** Below this width the bar gives up some of its air, so that "Transactions" still fits. */
const NARROW = 360;
const LABEL_MAX_FONT_SCALE = 1.3;
/** The widest name of the five as a share of the font size, with some to spare. */
const WIDEST_EM = { ar: 4.5, other: 6.2 };
/** Room in which each name is laid out, centred, so that it is never cut. */
const LABEL_ROOM = 240;
const SLIDE_MS = 260;
/** The new name comes once the pill is mostly there, sliding out from beside its icon. */
const LABEL_DELAY_MS = 90;
const LABEL_IN_MS = 180;
const LABEL_OUT_MS = 80;
const LABEL_SLIDE = 10;

/**
 * Android blurs from 12 (API 31) up; older versions draw the bar nearly solid instead, since rows
 * showing sharp through a see-through bar would be hard to read.
 */
const blurs = () => Platform.OS !== 'android' || Number(Platform.Version) >= 31;
/**
 * The glass Zaki picked (Dec 29, option B, the glassier one): a slight blur, so that the name and
 * the amount behind the bar stay recognisable shapes, under a very thin tint. The blur's softness
 * is in dp (a Gaussian's sigma), so it looks the same on any screen.
 */
const BLUR_SIGMA_DP = 2.4;
/** The blur's own tint follows the intensity (here about 8%); the radius is set by the factor. */
const BLUR_INTENSITY = 10;
/** Android's radius for that softness: its sigma is 0.577 × radius + 0.5, after the library's ×4. */
const blurReduction = () => {
  const radius = (BLUR_SIGMA_DP * PixelRatio.get() - 0.5) / 0.57735 / 4;
  return BLUR_INTENSITY / radius;
};
/** The colour laid over the blur; with the blur's own tint it makes about 22%. */
const GLASS = {
  dark: { blurred: 'rgba(27, 38, 54, 0.15)', solid: 'rgba(27, 38, 54, 0.97)' },
  light: { blurred: 'rgba(255, 255, 255, 0.15)', solid: 'rgba(255, 255, 255, 0.97)' },
} as const;
/** A thin lit edge, so the glass has an outline over a page of its own colour. */
const EDGE = { dark: 'rgba(255, 255, 255, 0.09)', light: 'rgba(255, 255, 255, 0.9)' } as const;
/** The selected tab's capsule, a little see-through like the rest. */
const CAPSULE = { dark: '#36475F', light: '#C4CBD8' } as const;
const CAPSULE_OPACITY = 0.7;
/** Drawn outside the bar only, so it does not darken the glass. */
const SHADOW = {
  dark: '0px 8px 24px rgba(0, 0, 0, 0.45)',
  light: '0px 8px 24px rgba(15, 23, 42, 0.16)',
} as const;

/** Names' widths as measured, kept so that a bar drawn again is right from its first frame. */
const measuredNames = new Map<string, number>();

/**
 * expo-blur connects the target after its first draw and does not send the radius again, which
 * leaves the library's default. Changing the intensity a frame later sends it.
 */
function useBlurIntensity(): number {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setConnected(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return connected ? BLUR_INTENSITY : BLUR_INTENSITY + 1;
}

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
  /** What is under the bar, to be blurred. Without it the glass only tints. */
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
  const intensity = useBlurIntensity();
  const narrow = width < NARROW;
  const sideInset = narrow ? spacing.space3 : spacing.space4;
  const iconTab = narrow ? 36 : 40;
  const pillPadding = narrow ? spacing.space3 : spacing.space4;
  // One size for all five, so the name does not change size from tab to tab. It grows with the
  // phone's text size up to 1.3×, and only as far as "Transactions" still leaves the other four
  // their room on a narrow phone (010 T016; phone reports, Dec 24 and 25).
  const rowWidth = width - 2 * sideInset - 2 * BAR_PADDING;
  const room =
    rowWidth - (CANONICAL.length - 1) * iconTab - 2 * pillPadding - BAR_TAB.iconBox - BAR_TAB.gap;
  const labelSize = Math.min(
    typography.secondary.fontSize * Math.min(fontScale, LABEL_MAX_FONT_SCALE),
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
    pillPadding,
  });

  // Each value holds a place or an opacity; they are made where the bar first stands.
  const [values] = useState(() => {
    const pillX = new Animated.Value(layout.pill.x);
    const pillWidth = new Animated.Value(layout.pill.width);
    return {
      pillX,
      pillWidth,
      // The pill is two rounded ends and a stretched middle: a width cannot be animated natively,
      // and stretching one rounded box would squash its corners.
      pillEnd: Animated.add(pillX, Animated.subtract(pillWidth, PILL_RADIUS)),
      middleX: Animated.add(
        pillX,
        Animated.subtract(Animated.multiply(pillWidth, 0.5), MIDDLE / 2),
      ),
      middleScale: Animated.multiply(Animated.subtract(pillWidth, 2 * PILL_RADIUS - 1), 1 / MIDDLE),
      iconX: layout.tabs.map((tab) => new Animated.Value(tab.iconX)),
      name: shown.map((_, i) => new Animated.Value(i === selected ? 1 : 0)),
    };
  });
  const redraw = useCallback(() => setMeasures((count) => count + 1), []);
  const drawn = useRef(selected);
  const places = [layout.pill.x, layout.pill.width, ...layout.tabs.map((tab) => tab.iconX)];
  const placesKey = places.join();

  useLayoutEffect(() => {
    // Only a change of tab slides; a new size or language is simply drawn.
    const slides = drawn.current !== selected && !reduceMotion;
    drawn.current = selected;
    const targets = [values.pillX, values.pillWidth, ...values.iconX];
    if (!slides) {
      targets.forEach((value, i) => value.setValue(places[i]!));
      values.name.forEach((value, i) => value.setValue(i === selected ? 1 : 0));
      return;
    }
    const timing = (value: Animated.Value, toValue: number, duration: number, delay = 0) =>
      Animated.timing(value, {
        toValue,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
    Animated.parallel([
      ...targets.map((value, i) => timing(value, places[i]!, SLIDE_MS)),
      ...values.name.map((value, i) =>
        i === selected
          ? timing(value, 1, LABEL_IN_MS, LABEL_DELAY_MS)
          : timing(value, 0, LABEL_OUT_MS),
      ),
    ]).start();
    // `places` is new on every draw; `placesKey` says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, placesKey, selected, reduceMotion]);

  const pillColor = CAPSULE[scheme];

  return (
    <View
      ref={tabBarRef}
      collapsable={false}
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          start: sideInset,
          end: sideInset,
          bottom: insets.bottom + TAB_BAR_OFFSET,
          boxShadow: SHADOW[scheme],
        },
      ]}
    >
      <View style={styles.glass} pointerEvents="none">
        <BlurView
          style={[StyleSheet.absoluteFill, styles.blur]}
          // Without a target there is no blur at all, so older Android does not pay for one.
          blurTarget={blurs() ? blurTarget : undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          tint={scheme === 'dark' ? 'dark' : 'light'}
          intensity={intensity}
          blurReductionFactor={blurReduction()}
        />
        <View
          testID="bar-tint"
          style={[
            StyleSheet.absoluteFill,
            styles.edge,
            {
              backgroundColor: GLASS[scheme][blurs() ? 'blurred' : 'solid'],
              borderColor: EDGE[scheme],
            },
          ]}
        />
      </View>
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
          {/* Faded as one: piece by piece, their overlaps would show as darker seams. */}
          <View style={styles.capsule} needsOffscreenAlphaCompositing>
            <Animated.View
              style={[
                styles.pillEnd,
                styles.pillLeft,
                { backgroundColor: pillColor, transform: [{ translateX: values.pillX }] },
              ]}
            />
            <Animated.View
              style={[
                styles.pillMiddle,
                {
                  backgroundColor: pillColor,
                  transform: [{ translateX: values.middleX }, { scaleX: values.middleScale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.pillEnd,
                styles.pillRight,
                { backgroundColor: pillColor, transform: [{ translateX: values.pillEnd }] },
              ]}
            />
          </View>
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
        size={BAR_TAB.iconBox}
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
            lineHeight: (typography.secondary.lineHeight * size) / typography.secondary.fontSize,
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
  bar: {
    position: 'absolute',
    height: TAB_BAR_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: BAR_PADDING,
    borderRadius: radius.full,
  },
  glass: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  blur: {
    borderRadius: TAB_BAR_HEIGHT / 2,
  },
  edge: {
    borderWidth: 1,
    borderRadius: radius.full,
  },
  capsule: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    opacity: CAPSULE_OPACITY,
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
    fontWeight: '700',
    textAlign: 'center',
  },
}));
