import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from '@/components/FillSvg';
import { Icon } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { createStyles, radius, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

/** The dot of a step sits in a box as high as the title's line. */
const DOT = 22;
/** How faded the title of a step is before its turn. */
const WAITING = 0.55;
/** The current step's dot, gone and back once (Zaki, Dec 30, 166-dot-smooth.gif). */
export const BREATH_MS = 4000;

/** Runs `value` to `to`; at once when the phone's "remove animations" setting is on. */
function run(value: Animated.Value, to: number, delay: number) {
  let animation: Animated.CompositeAnimation | undefined;
  let gone = false;
  void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
    if (gone) return;
    if (reduce) {
      value.setValue(to);
      return;
    }
    animation = Animated.timing(value, {
      toValue: to,
      delay,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
  });
  return () => {
    gone = true;
    animation?.stop();
  };
}

/**
 * Fades `value` out and in for as long as its caller lets it, soft at both ends. With "remove
 * animations" on it stays in.
 */
function breathe(value: Animated.Value) {
  let animation: Animated.CompositeAnimation | undefined;
  let gone = false;
  void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
    if (gone) return;
    if (reduce) {
      value.setValue(1);
      return;
    }
    const to = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration: BREATH_MS / 2,
        easing: Easing.inOut(Easing.sin),
        // It never ends: it must not hold back what waits for the animations to finish.
        isInteraction: false,
        useNativeDriver: true,
      });
    value.setValue(0);
    animation = Animated.loop(Animated.sequence([to(1), to(0)]));
    animation.start();
  });
  return () => {
    gone = true;
    animation?.stop();
  };
}

/**
 * Home before the first transaction (Zaki, Dec 29, 128-timeline-card.gif): two steps on a line in
 * one card, add a person and record a transaction. The second is done by leaving this card, so it
 * is never drawn as done. The move from the first step to the second plays when Home is back on
 * screen, not while the person form covers it.
 *
 * The card fades into the page (Zaki, Dec 30, 162-steps-links.png): no edge at its bottom. The
 * current step has its action as words at the end side, and a green dot in its ring that fades out
 * and in (166-dot-smooth.gif).
 */
export function GetStarted({
  hasPerson,
  onAddPerson,
  onRecord,
}: {
  hasPerson: boolean;
  onAddPerson: () => void;
  onRecord: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  // The words beside each ring, and the action beside them, move together.
  const centred = useCentredLabel(useLanguageTokens().typography.bodyStrong.fontSize);
  const [enter] = useState(() => new Animated.Value(0));
  const [step] = useState(() => new Animated.Value(hasPerson ? 1 : 0));
  // Made at 0: before each turn the loop puts it back to what it was made with, and from 1 the
  // dot came back at once instead of fading in (Zaki, Dec 30).
  const [breath] = useState(() => new Animated.Value(0));

  useEffect(() => run(enter, 1, 0), [enter]);
  useFocusEffect(useCallback(() => run(step, hasPerson ? 1 : 0, 250), [step, hasPerson]));
  // Only while Home is the screen looked at.
  useFocusEffect(useCallback(() => breathe(breath), [breath]));

  const before = step.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const hidden = (isHidden: boolean) =>
    ({
      pointerEvents: isHidden ? 'none' : 'auto',
      accessibilityElementsHidden: isHidden,
      importantForAccessibility: isHidden ? 'no-hide-descendants' : 'auto',
    }) as const;

  const action = (
    testID: string,
    label: string,
    onPress: () => void,
    opacity: Animated.Value | Animated.AnimatedInterpolation<number>,
    current: boolean,
  ) => (
    <Animated.View style={{ opacity }} {...hidden(!current)}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Text style={[styles.actionText, centred, { color: colors.textPrimary }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );

  /** The ring of a step not done, with the breathing dot inside when it is the current one. */
  const ring = (current: boolean) => (
    <>
      <View style={[styles.ring, { borderColor: colors.borderStrong }]} />
      {current ? (
        <Animated.View
          testID="get-started-dot"
          style={[styles.current, { backgroundColor: colors.received, opacity: breath }]}
        />
      ) : null}
    </>
  );

  return (
    <Animated.View
      testID="get-started"
      style={{
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.textPrimary }]}>{t('getStarted.title')}</Text>
        <Text style={[styles.count, { color: colors.textSecondary }]}>
          {t('getStarted.progress', { done: hasPerson ? 1 : 0, total: 2 })}
        </Text>
      </View>
      <View testID="get-started-card" style={styles.card}>
        {/* From the card's colour into the page's own: the card has no bottom edge. */}
        <FillSvg>
          <Defs>
            <LinearGradient id="stepsFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.sheetCard} />
              <Stop offset="1" stopColor={colors.background} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#stepsFade)" />
        </FillSvg>
        <View style={styles.step}>
          <View style={styles.rail}>
            <View style={styles.dot}>
              <Animated.View style={[styles.layer, { opacity: before }]}>
                {ring(true)}
              </Animated.View>
              <Animated.View style={[styles.layer, { opacity: step }]}>
                <View style={[styles.done, { backgroundColor: colors.received }]}>
                  <Icon name="check" size={12} color="#FFFFFF" />
                </View>
              </Animated.View>
            </View>
            <View style={[styles.line, { backgroundColor: colors.borderStrong }]}>
              <Animated.View
                style={[
                  styles.fill,
                  { backgroundColor: colors.received, transform: [{ scaleY: step }] },
                ]}
              />
            </View>
          </View>
          <View style={[styles.content, styles.gap]}>
            <View style={[styles.words, centred]}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('getStarted.person.title')}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {t('getStarted.person.body')}
              </Text>
            </View>
            {action(
              'get-started-person',
              t('getStarted.person.action'),
              onAddPerson,
              before,
              !hasPerson,
            )}
          </View>
        </View>
        <View style={styles.step}>
          <View style={styles.rail}>
            <View style={styles.dot}>
              <Animated.View style={[styles.layer, { opacity: before }]}>
                {ring(false)}
              </Animated.View>
              <Animated.View style={[styles.layer, { opacity: step }]}>{ring(true)}</Animated.View>
            </View>
          </View>
          <View style={styles.content}>
            <View style={[styles.words, centred]}>
              <Animated.Text
                style={[
                  styles.title,
                  {
                    color: colors.textPrimary,
                    opacity: step.interpolate({ inputRange: [0, 1], outputRange: [WAITING, 1] }),
                  },
                ]}
              >
                {t('getStarted.transaction.title')}
              </Animated.Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {t('getStarted.transaction.body')}
              </Text>
            </View>
            {action(
              'get-started-transaction',
              t('getStarted.transaction.action'),
              onRecord,
              step,
              hasPerson,
            )}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.space3,
  },
  heading: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  count: { fontFamily: t.fontFamily, ...t.typography.caption },
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space6,
    paddingBottom: spacing.space10,
  },
  step: { flexDirection: 'row', gap: spacing.space3 },
  rail: { width: DOT, alignItems: 'center' },
  dot: { width: DOT, height: DOT },
  layer: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { width: 16, height: 16, borderRadius: radius.full, borderWidth: 2 },
  current: { position: 'absolute', width: 8, height: 8, borderRadius: radius.full },
  done: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flex: 1, width: 2, marginVertical: 2 },
  fill: { flex: 1, transformOrigin: 'top' },
  content: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  gap: { paddingBottom: spacing.space10 },
  // `flex-start`, not stretch: RTL start alignment follows the app language (bug-035).
  words: { flex: 1, alignItems: 'flex-start' },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  body: { fontFamily: t.fontFamily, ...t.typography.secondary },
  // Words alone, with a button's room to touch; they keep to the card's end.
  action: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  actionText: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  pressed: { opacity: 0.7 },
}));
