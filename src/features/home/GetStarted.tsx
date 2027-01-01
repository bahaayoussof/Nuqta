import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from '@/components/FillSvg';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';

/** The dot of the step sits in a box as high as the title's line. */
const DOT = 22;
/** The step's dot, gone and back once (Zaki, Dec 30, 166-dot-smooth.gif). */
export const BREATH_MS = 4000;

/** Fades the card in; at once when the phone's "remove animations" setting is on. */
function run(value: Animated.Value) {
  let animation: Animated.CompositeAnimation | undefined;
  let gone = false;
  void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
    if (gone) return;
    if (reduce) {
      value.setValue(1);
      return;
    }
    animation = Animated.timing(value, {
      toValue: 1,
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
 * Home before the first transaction: one card with one step, record it (Zaki, Jan 1). The person is
 * added from inside the transaction, so there is no step of their own any more.
 *
 * The card fades into the page (Zaki, Dec 30, 162-steps-links.png): no edge at its bottom. The step
 * has its action as words at the end side, and a green dot in its ring that fades out and in
 * (166-dot-smooth.gif).
 */
export function GetStarted({ onRecord }: { onRecord: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const [enter] = useState(() => new Animated.Value(0));
  // Made at 0: before each turn the loop puts it back to what it was made with, and from 1 the
  // dot came back at once instead of fading in (Zaki, Dec 30).
  const [breath] = useState(() => new Animated.Value(0));

  useEffect(() => run(enter), [enter]);
  // Only while Home is the screen looked at.
  useFocusEffect(useCallback(() => breathe(breath), [breath]));

  return (
    <Animated.View
      testID="get-started"
      style={{
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      <Text style={[styles.heading, { color: colors.textPrimary }]}>{t('getStarted.title')}</Text>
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
          <View style={styles.dot}>
            <View style={[styles.ring, { borderColor: colors.borderStrong }]} />
            <Animated.View
              testID="get-started-dot"
              style={[styles.current, { backgroundColor: colors.received, opacity: breath }]}
            />
          </View>
          <View style={styles.content}>
            <View style={styles.words}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('getStarted.transaction.title')}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {t('getStarted.transaction.body')}
              </Text>
            </View>
            <Pressable
              testID="get-started-transaction"
              accessibilityRole="button"
              accessibilityLabel={t('getStarted.transaction.action')}
              onPress={onRecord}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Text style={[styles.actionText, { color: colors.textPrimary }]}>
                {t('getStarted.transaction.action')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  heading: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, paddingBottom: spacing.space3 },
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space6,
    paddingBottom: spacing.space10,
  },
  step: { flexDirection: 'row', gap: spacing.space3 },
  dot: { width: DOT, height: DOT, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 16, height: 16, borderRadius: radius.full, borderWidth: 2 },
  current: { position: 'absolute', width: 8, height: 8, borderRadius: radius.full },
  content: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  // `flex-start`, not stretch: RTL start alignment follows the app language (bug-035).
  words: { flex: 1, alignItems: 'flex-start' },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  body: { fontFamily: t.fontFamily, ...t.typography.secondary },
  // Words alone, with a button's room to touch; they keep to the card's end.
  action: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  actionText: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  pressed: { opacity: 0.7 },
}));
