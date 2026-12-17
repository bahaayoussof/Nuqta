import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/design-system/Button';
import { colorsDark } from '@/design-system/palette';
import { createStyles, radius, SheetScope, spacing, useColors } from '@/design-system/tokens';

export interface CoachStep {
  target: RefObject<View | null>;
  title: string;
  body: string;
  /** Scrolls `scrollRef` before measuring, to bring the target into view. */
  scroll?: 'top' | 'end';
}

type Box = { x: number; y: number; w: number; h: number };
type Hole = { x: number; y: number; r: number; b: number };

const BACKDROP = 'rgba(4, 6, 10, 0.78)';
// The ring sits on the dim overlay in both themes: the dark scheme's primary (light) reads there.
const RING = colorsDark.primary;
const HOLE_PAD = 8;
const HOLE_RADIUS = 20;
const GAP = 12;
const EDGE = 16;
const MAX_WIDTH = 360;
const RETRY_MS = 50;
const RETRIES = 20;

/** Where the dialog goes: below the hole, else above; `null` = neither side fits. */
export function placeDialog(
  hole: Hole,
  height: number,
  screen: { top: number; bottom: number },
): { top: number } | null {
  if (hole.b + GAP + height <= screen.bottom) return { top: hole.b + GAP };
  if (hole.y - GAP - height >= screen.top) return { top: hole.y - GAP - height };
  return null;
}

/**
 * Coach-mark tour: one dim overlay with the target cut out and ringed (radius 20), and a dialog
 * anchored below the target (above when there is no room), never over it. When neither side fits
 * the body drops to two lines. A tap on the dim area and Android back do nothing; only the dialog
 * actions move the tour. Mount it to show it.
 */
export function CoachMark({
  steps,
  scrollRef,
  onFinish,
}: {
  steps: CoachStep[];
  scrollRef?: RefObject<ScrollView | null>;
  onFinish: () => void;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [step, setStep] = useState(0);
  // Keyed by step so a new step never draws the previous step's hole; `rect: null` = not found.
  const [measured, setMeasured] = useState<{ step: number; rect: Box | null } | null>(null);
  // The dialog's measured heights for this step: full body, and body cut to two lines.
  const [heights, setHeights] = useState<{ step: number; full?: number; short?: number } | null>(
    null,
  );
  const { target: targetRef, scroll, title, body } = steps[Math.min(step, steps.length - 1)];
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
    const subs = ['keyboardDidShow', 'keyboardDidHide'].map((e) =>
      Keyboard.addListener(e as 'keyboardDidShow', () => measure(RETRIES)),
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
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

  // Placement is computed from the dialog's measured height before it is shown: the full body
  // first; when neither side fits, the two-line body (rendered, measured, then placed).
  const screen = { top: insets.top + EDGE, bottom: H - insets.bottom - EDGE };
  const own = heights?.step === step ? heights : null;
  const compact = hole !== null && own?.full !== undefined && !placeDialog(hole, own.full, screen);
  const height = (compact ? own?.short : own?.full) ?? 0;
  const width = Math.min(MAX_WIDTH, W - EDGE * 2);
  let top: number | null = null;
  let left = (W - width) / 2;
  if (target !== undefined && height > 0) {
    if (!hole) top = (H - height) / 2;
    else {
      const place = placeDialog(hole, height, screen);
      if (place) top = place.top;
      else {
        // ponytail: still too tall at two lines → the roomier side, clamped to the screen; can
        // only touch the target on a target taller than about two thirds of the screen.
        const below = screen.bottom - hole.b;
        const above = hole.y - screen.top;
        top =
          below >= above
            ? Math.min(hole.b + GAP, screen.bottom - height)
            : Math.max(hole.y - GAP - height, screen.top);
      }
    }
    if (hole) {
      const center = (hole.x + hole.r) / 2;
      left = Math.min(Math.max(center - width / 2, EDGE), W - EDGE - width);
    }
  }
  const onDialogLayout = (h: number) => {
    const key = compact ? 'short' : 'full';
    if (own?.[key] === h) return;
    setHeights({ ...own, step, [key]: h });
  };

  const next = () => (last ? onFinish() : setStep(step + 1));

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      // Back does nothing: only the dialog's actions move the tour.
      onRequestClose={() => {}}
    >
      {/* Window coordinates are physical: lay out left-to-right; the dialog sets its own direction. */}
      <View style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} accessible={false}>
          <Path fill={BACKDROP} fillRule="evenodd" d={backdropPath(W, H, hole)} />
          {hole ? <Path fill="none" stroke={RING} strokeWidth={2} d={holePath(hole)} /> : null}
        </Svg>
        <SheetScope.Provider value>
          <Dialog
            style={{ top: top ?? 0, left, width, opacity: top === null ? 0 : 1 }}
            direction={i18n.dir()}
            onHeight={onDialogLayout}
          >
            <Title text={title} />
            <Body text={body} compact={compact} />
            <View style={styles.actions}>
              <Dots count={steps.length} current={step} />
              <View style={styles.buttons}>
                <Button
                  label={t('tour.skip')}
                  variant="plain"
                  size="compact"
                  fullWidth={false}
                  onPress={onFinish}
                />
                <Button
                  label={t(last ? 'tour.done' : 'tour.next')}
                  size="compact"
                  fullWidth={false}
                  borderRadius={radius.full}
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
  children,
}: {
  style: { top: number; left: number; width: number; opacity: number };
  direction: 'ltr' | 'rtl';
  onHeight: (h: number) => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      accessibilityViewIsModal
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[styles.dialog, { backgroundColor: colors.surface, direction }, style]}
    >
      {children}
    </View>
  );
}

function Title({ text }: { text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
      {text}
    </Text>
  );
}

function Body({ text, compact }: { text: string; compact: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Text
      numberOfLines={compact ? 2 : undefined}
      style={[styles.body, { color: colors.textSecondary }]}
    >
      {text}
    </Text>
  );
}

/** Progress: one dot per step, the current one filled; no counter text. */
function Dots({ count, current }: { count: number; current: number }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={styles.dots}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            { backgroundColor: i === current ? colors.primary : colors.borderDefault },
          ]}
        />
      ))}
    </View>
  );
}

/** The cut-out's rounded rect (radius 20, clamped to half its size). */
export function holePath({ x, y, r: right, b }: Hole): string {
  const r = Math.min(HOLE_RADIUS, (right - x) / 2, (b - y) / 2);
  return (
    `M${x + r} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}` +
    `V${b - r}A${r} ${r} 0 0 1 ${right - r} ${b}H${x + r}A${r} ${r} 0 0 1 ${x} ${b - r}` +
    `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}

/** Full-screen rect with the cut-out (even-odd fill): one overlay. */
export function backdropPath(W: number, H: number, hole: Hole | null): string {
  const outer = `M0 0H${W}V${H}H0Z`;
  return hole ? outer + holePath(hole) : outer;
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
  title: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 12 * 1.7,
    fontWeight: '400',
    marginTop: 9,
  },
  // Dots at the start edge, the buttons at the end (skip, then the pill at the very end).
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
    width: 6,
    height: 6,
    borderRadius: 3,
  },
}));
