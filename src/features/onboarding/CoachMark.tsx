import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { SCREEN_SLIDE_MS } from '@/components/screenTransition';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colorsDark } from '@/theme/palette';
import { createStyles, radius, SheetScope, spacing, useColors } from '@/theme/tokens';

export interface CoachStep {
  target: RefObject<ViewInstance | null>;
  title: string;
  body: string;
  /**
   * The target's own corner radius (a card's radius, size/2 for a round button; 0 if square).
   * The cut-out and ring are drawn concentric with it: this radius + the 6 padding.
   */
  radius?: number;
  /** Scrolls `scrollRef` before measuring, to bring the target into view. */
  scroll?: 'top' | 'end';
}

type Box = { x: number; y: number; w: number; h: number };
type Hole = { x: number; y: number; r: number; b: number };

const BACKDROP = 'rgba(4, 6, 10, 0.78)';
// The ring sits on the dim overlay in both themes: the dark scheme's primary (light) reads there.
const RING = colorsDark.primary;
const HOLE_PAD = 6;
const GAP = 12;
const DOT = 6;
const DOT_ON = 16;
const STEP_MS = 220;
const EDGE = 16;
const MAX_WIDTH = 360;
const RETRY_MS = 50;
/** A tab's screen slides into place (Zaki, Dec 29): measured again once it has. */
const SETTLE_MS = SCREEN_SLIDE_MS + 100;
const RETRIES = 20;
const SWIPE_SLOP = 10;
const SWIPE_MIN = 40;
const SLIDE = 32;
const SLIDE_MS = 200;

/**
 * The step a horizontal swipe moves to, from the finger's screen direction (`1` = rightwards).
 * Arabic reads right to left, so a right swipe is next; English mirrors it: a left swipe is next.
 */
export function swipeStep(finger: 1 | -1, layout: 'ltr' | 'rtl'): 1 | -1 {
  return layout === 'rtl' ? finger : finger === 1 ? -1 : 1;
}

/**
 * Where the card starts its slide for a step change (`step` 1 = next, -1 = previous, 0 = none), in
 * px along x: it travels the way the swipe goes, so next comes in from the left in Arabic (moving
 * rightwards) and from the right in English (moving leftwards).
 */
export function slideFrom(step: 1 | -1 | 0, layout: 'ltr' | 'rtl'): number {
  if (step === 0) return 0;
  return -swipeStep(step, layout) * SLIDE;
}

/**
 * Where the dialog goes: below the hole, else above. With no room on either side (a very large font
 * on a small screen) it keeps its whole text and goes to the roomier side's edge of the screen,
 * over as little of the lit part as it can. `height` is never more than the screen's.
 */
export function placeDialog(
  hole: Hole,
  height: number,
  screen: { top: number; bottom: number },
): number {
  if (hole.b + GAP + height <= screen.bottom) return hole.b + GAP;
  if (hole.y - GAP - height >= screen.top) return hole.y - GAP - height;
  return screen.bottom - hole.b >= hole.y - screen.top ? screen.bottom - height : screen.top;
}

/**
 * Coach-mark tour: one dim overlay with the target cut out and ringed in its own shape, and a dialog
 * anchored below the target (above when there is no room), and over it only when neither side has
 * room. Its text is never cut: taller than the screen, it scrolls. A tap on the dim area does
 * nothing; Android back is the same as "Skip" (021 DC-001). A screen reader hears each step and its
 * number. Mount it to show it.
 */
export function CoachMark({
  steps,
  scrollRef,
  onFinish,
}: {
  steps: CoachStep[];
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onFinish: () => void;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [step, setStep] = useState(0);
  // Keyed by step so a new step never draws the previous step's hole; `rect: null` = not found.
  const [measured, setMeasured] = useState<{ step: number; rect: Box | null } | null>(null);
  // The dialog's own height for this step, with its whole text.
  const [natural, setNatural] = useState<{ step: number; height: number } | null>(null);
  const {
    target: targetRef,
    scroll,
    title,
    body,
    radius: targetRadius = 0,
  } = steps[Math.min(step, steps.length - 1)];
  const holeRadius = targetRadius + HOLE_PAD;
  const last = step === steps.length - 1;

  // Measure on show, on rotation (W/H change) and when the keyboard opens or closes.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = (tries: number) => {
      const node = targetRef.current;
      const retry = () => {
        if (tries > 0) timer = setTimeout(() => measure(tries - 1), RETRY_MS);
        else if (!cancelled) setMeasured({ step, rect: null });
      };
      if (!node) return retry();
      node.measureInWindow((x, y, w, h) => {
        if (cancelled) return;
        if (w === 0 && h === 0) return retry();
        setMeasured({ step, rect: { x, y, w, h } });
      });
    };
    if (scroll === 'top') scrollRef?.current?.scrollTo({ y: 0, animated: false });
    if (scroll === 'end') scrollRef?.current?.scrollToEnd({ animated: false });
    timer = setTimeout(() => measure(RETRIES), RETRY_MS);
    const settled = setTimeout(() => measure(0), SETTLE_MS);
    const subs = ['keyboardDidShow', 'keyboardDidHide'].map((e) =>
      Keyboard.addListener(e as 'keyboardDidShow', () => measure(RETRIES)),
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(settled);
      subs.forEach((s) => s.remove());
    };
  }, [targetRef, scroll, scrollRef, step, W, H]);

  const target = measured?.step === step ? measured.rect : undefined;
  // The cut-out, clamped to the window (a long list may run past the screen edge).
  const hole: Hole | null = target
    ? {
        x: Math.max(target.x - HOLE_PAD, 0),
        y: Math.max(target.y - HOLE_PAD, 0),
        r: Math.min(target.x + target.w + HOLE_PAD, W),
        b: Math.min(target.y + target.h + HOLE_PAD, H),
      }
    : null;

  // Placement is computed from the dialog's measured height before it is shown.
  const screen = { top: insets.top + EDGE, bottom: H - insets.bottom - EDGE };
  const room = screen.bottom - screen.top;
  const fullHeight = natural?.step === step ? natural.height : 0;
  const tall = fullHeight > room;
  const height = Math.min(fullHeight, room);
  const width = Math.min(MAX_WIDTH, W - EDGE * 2);
  let top: number | null = null;
  let left = (W - width) / 2;
  if (target !== undefined && height > 0) {
    if (hole) {
      top = placeDialog(hole, height, screen);
      const center = (hole.x + hole.r) / 2;
      left = Math.min(Math.max(center - width / 2, EDGE), W - EDGE - width);
    } else {
      top = tall ? screen.top : (H - height) / 2;
    }
  }
  const onDialogLayout = (h: number) => {
    // Once it scrolls, its height is the screen's and not its own.
    if (tall || fullHeight === h) return;
    setNatural({ step, height: h });
  };

  // The card slides in the direction of travel (next = rightwards in Arabic, leftwards in English)
  // once it is placed for the new step; the ring just jumps. 0 = no slide (the first step). With the
  // phone's "remove animations" on, nothing slides.
  const layout = i18n.dir();
  const [dir, setDir] = useState<1 | -1 | 0>(0);
  const [slide] = useState(() => new Animated.Value(0));
  const still = useReduceMotion();
  const shown = top !== null;
  useEffect(() => {
    if (!shown) return;
    if (still) {
      slide.setValue(0);
      return;
    }
    slide.setValue(slideFrom(dir, layout));
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [shown, step, dir, slide, layout, still]);

  // A new step changes the card under a screen reader's focus, which stays on "Next": it is told.
  const progress = t('tour.progress', { current: step + 1, total: steps.length });
  useEffect(() => {
    if (shown) AccessibilityInfo.announceForAccessibility(`${progress}. ${title}. ${body}`);
  }, [shown, progress, title, body]);

  const go = (d: 1 | -1) => {
    setDir(d);
    setStep(step + d);
  };

  const next = () => (last ? onFinish() : go(1));
  // Swipe moves one step and never finishes the tour: toward the reading direction's start is
  // next (right in Arabic, left in English).
  const swipe = (finger: 1 | -1) => {
    const d = swipeStep(finger, layout);
    const to = step + d;
    if (to >= 0 && to < steps.length) go(d);
  };

  const words = (
    <>
      <Title text={title} accessibilityLabel={`${progress}. ${title}`} />
      <Body text={body} />
    </>
  );

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      // Back is the same as "Skip", on the last step too.
      onRequestClose={onFinish}
    >
      {/* Window coordinates are physical: lay out left-to-right; the dialog sets its own direction. */}
      <View style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} accessible={false}>
          <Path fill={BACKDROP} fillRule="evenodd" d={backdropPath(W, H, hole, holeRadius)} />
          {/* The ring is the cut-out's own outline: same rect, same shape. */}
          {hole ? (
            <Path fill="none" stroke={RING} strokeWidth={2} d={holePath(hole, holeRadius)} />
          ) : null}
        </Svg>
        <SheetScope.Provider value>
          <Dialog
            style={{
              top: top ?? 0,
              left,
              width,
              maxHeight: tall ? room : undefined,
              opacity: top === null ? 0 : 1,
              transform: [{ translateX: slide }],
            }}
            direction={layout}
            onHeight={onDialogLayout}
            onSwipe={swipe}
          >
            {tall ? (
              // The scroll bar stays in view: nothing else says that there is more to read.
              <AppScrollView style={styles.scroll} showsVerticalScrollIndicator persistentScrollbar>
                {words}
              </AppScrollView>
            ) : (
              words
            )}
            <View style={styles.actions}>
              <Dots count={steps.length} current={step} still={still} />
              <View style={styles.buttons}>
                {/* Not on the last step: there "Done" closes the tour just the same. */}
                {last ? null : (
                  <Button
                    label={t('tour.skip')}
                    variant="plain"
                    size="compact"
                    fullWidth={false}
                    onPress={onFinish}
                  />
                )}
                <Button
                  label={t(last ? 'tour.done' : 'tour.next')}
                  size="compact"
                  fullWidth={false}
                  borderRadius={radius.md}
                  onPress={next}
                />
              </View>
            </View>
          </Dialog>
        </SheetScope.Provider>
      </View>
    </Modal>
  );
}

/** The sheet card's surface (inside `SheetScope`), radius 18, padding 16 / 18 / 15. */
function Dialog({
  style,
  direction,
  onHeight,
  onSwipe,
  children,
}: {
  style: {
    top: number;
    left: number;
    width: number;
    maxHeight: number | undefined;
    opacity: number;
    transform: [{ translateX: Animated.Value }];
  };
  direction: 'ltr' | 'rtl';
  onHeight: (h: number) => void;
  onSwipe: (dir: 1 | -1) => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  // The card takes a touch that lands on it (buttons, being deeper, still get theirs first), so the
  // drag reaches it on Android. Horizontal drags are claimed in the capture phase, so a swipe that
  // starts on a button still counts; a tap never moves past the slop and does nothing on the card.
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > SWIPE_SLOP && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) >= SWIPE_MIN) onSwipe(g.dx > 0 ? 1 : -1);
    },
  });
  return (
    <Animated.View
      {...pan.panHandlers}
      accessibilityViewIsModal
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[styles.dialog, { backgroundColor: colors.surface, direction }, style]}
    >
      {children}
    </Animated.View>
  );
}

/** `accessibilityLabel` is the title with the step's number, which the dots only show. */
function Title({ text, accessibilityLabel }: { text: string; accessibilityLabel: string }) {
  const styles = useStyles();
  const colors = useColors();
  // A row across the content width so the title can flex: 1 along it (the dialog is a column).
  return (
    <View style={styles.titleRow}>
      <Text
        accessibilityRole="header"
        accessibilityLabel={accessibilityLabel}
        style={[styles.title, { color: colors.textPrimary }]}
      >
        {text}
      </Text>
    </View>
  );
}

function Body({ text }: { text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return <Text style={[styles.body, { color: colors.textSecondary }]}>{text}</Text>;
}

/**
 * Progress, no counter text: the current step a 16x6 pill, the others 6x6 dots. The pill's width
 * moves to the new step over 220ms, or at once when `still`. Hidden from a screen reader, which hears
 * the number with the title.
 */
function Dots({ count, current, still }: { count: number; current: number; still: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const [widths] = useState(() =>
    Array.from({ length: count }, (_, i) => new Animated.Value(i === current ? DOT_ON : DOT)),
  );
  useEffect(() => {
    const animation = Animated.parallel(
      widths.map((w, i) =>
        Animated.timing(w, {
          toValue: i === current ? DOT_ON : DOT,
          duration: still ? 0 : STEP_MS,
          useNativeDriver: false,
        }),
      ),
    );
    animation.start();
    return () => animation.stop();
  }, [current, widths, still]);
  return (
    <View
      style={styles.dots}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {widths.map((width, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            { width, backgroundColor: i === current ? colors.primary : colors.borderDefault },
          ]}
        />
      ))}
    </View>
  );
}

/** The cut-out's rounded rect (radius clamped to half its size: a circle around a round target). */
export function holePath({ x, y, r: right, b }: Hole, radius: number): string {
  const r = Math.min(radius, (right - x) / 2, (b - y) / 2);
  return (
    `M${x + r} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}` +
    `V${b - r}A${r} ${r} 0 0 1 ${right - r} ${b}H${x + r}A${r} ${r} 0 0 1 ${x} ${b - r}` +
    `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}

/** Full-screen rect with the cut-out (even-odd fill): one overlay. */
export function backdropPath(W: number, H: number, hole: Hole | null, radius: number): string {
  const outer = `M0 0H${W}V${H}H0Z`;
  return hole ? outer + holePath(hole, radius) : outer;
}

const useStyles = createStyles((t) => ({
  dialog: {
    position: 'absolute',
    borderRadius: 18,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 15,
    // Start-aligned through the layout direction (right in Arabic), not textAlign (bug-035).
    alignItems: 'flex-start',
  },
  // Only when the text is taller than the screen: it gives way, and the buttons stay in view.
  scroll: {
    alignSelf: 'stretch',
    flexGrow: 0,
    flexShrink: 1,
  },
  // Title and body take the full width: a start-aligned Text is sized to its measured width, and
  // Android measures Tajawal a few px short, so «دوّر وفلتر» broke its last word onto a second
  // line (as D6-007). Stretched text still starts on the right in Arabic (natural alignment).
  titleRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
  },
  title: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  body: {
    alignSelf: 'stretch',
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 12 * 1.7,
    fontWeight: '400',
    marginTop: 9,
  },
  // Dots at the start edge, the buttons at the end (skip, if any, then the pill at the very end).
  actions: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    height: DOT,
    borderRadius: DOT / 2,
  },
}));
