import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { GroupedRow } from '@/components/GroupedRow';
import { Icon } from '@/components/Icon';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';

/** The dot of a step sits in a box as high as the title's line. */
const DOT = 22;
/** How faded the title of a step is before its turn. */
const WAITING = 0.55;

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
 * Home before the first transaction (Zaki, Dec 29, 128-timeline-card.gif): two steps on a line in
 * one card, add a person and record a transaction. The second is done by leaving this card, so it
 * is never drawn as done. The move from the first step to the second plays when Home is back on
 * screen, not while the person form covers it.
 *
 * The card keeps one height, with room for the second step's button. Until that button shows, the
 * steps sit half its room lower, in the card's middle, and slide up with the move
 * (150-steps-centred.png).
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
  const [enter] = useState(() => new Animated.Value(0));
  const [step] = useState(() => new Animated.Value(hasPerson ? 1 : 0));
  // A button's height, read from the screen: it grows with the phone's font size.
  const [actionHeight, setActionHeight] = useState(0);
  const lower = actionHeight === 0 ? 0 : (actionHeight + spacing.space3) / 2;

  useEffect(() => run(enter, 1, 0), [enter]);
  useFocusEffect(useCallback(() => run(step, hasPerson ? 1 : 0, 250), [step, hasPerson]));

  const before = step.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const hidden = (isHidden: boolean) =>
    ({
      pointerEvents: isHidden ? 'none' : 'auto',
      accessibilityElementsHidden: isHidden,
      importantForAccessibility: isHidden ? 'no-hide-descendants' : 'auto',
    }) as const;

  const action = (
    label: string,
    onPress: () => void,
    opacity: Animated.Value | Animated.AnimatedInterpolation<number>,
    current: boolean,
  ) => (
    <Animated.View
      style={[styles.action, { opacity }]}
      onLayout={(event) => setActionHeight(event.nativeEvent.layout.height)}
      {...hidden(!current)}
    >
      <Button label={label} size="small" borderRadius={radius.full} onPress={onPress} />
    </Animated.View>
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
      <GroupedRow first last>
        <View style={styles.card}>
          <Animated.View
            testID="get-started-steps"
            style={{
              transform: [
                { translateY: step.interpolate({ inputRange: [0, 1], outputRange: [lower, 0] }) },
              ],
            }}
          >
            <View style={styles.step}>
              <View style={styles.rail}>
                <View style={styles.dot}>
                  <Animated.View style={[styles.layer, { opacity: before }]}>
                    <View style={[styles.halo, { backgroundColor: colors.received }]} />
                    <View style={[styles.current, { backgroundColor: colors.received }]} />
                  </Animated.View>
                  <Animated.View style={[styles.layer, { opacity: step }]}>
                    <View style={[styles.done, { backgroundColor: colors.received }]}>
                      <Icon name="checkWhole" size={12} color="#FFFFFF" />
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
              <View style={[styles.words, styles.gap]}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>
                  {t('getStarted.person.title')}
                </Text>
                <Text style={[styles.body, { color: colors.textSecondary }]}>
                  {t('getStarted.person.body')}
                </Text>
                {action(t('getStarted.person.action'), onAddPerson, before, !hasPerson)}
              </View>
            </View>
            <View style={styles.step}>
              <View style={styles.rail}>
                <View style={styles.dot}>
                  <Animated.View style={[styles.layer, { opacity: before }]}>
                    <View style={[styles.waiting, { borderColor: colors.borderStrong }]} />
                  </Animated.View>
                  <Animated.View style={[styles.layer, { opacity: step }]}>
                    <View style={[styles.halo, { backgroundColor: colors.received }]} />
                    <View style={[styles.current, { backgroundColor: colors.received }]} />
                  </Animated.View>
                </View>
              </View>
              <View style={styles.words}>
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
                {action(t('getStarted.transaction.action'), onRecord, step, hasPerson)}
              </View>
            </View>
          </Animated.View>
        </View>
      </GroupedRow>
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
  card: { padding: spacing.space4 },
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
  halo: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: radius.full,
    opacity: 0.22,
  },
  current: { width: 14, height: 14, borderRadius: radius.full },
  done: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waiting: { width: 16, height: 16, borderRadius: radius.full, borderWidth: 2 },
  line: { flex: 1, width: 2 },
  fill: { flex: 1, transformOrigin: 'top' },
  // `flex-start`, not stretch: RTL start alignment follows the app language (bug-035).
  words: { flex: 1, alignItems: 'flex-start' },
  gap: { paddingBottom: spacing.space5 },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  body: { fontFamily: t.fontFamily, ...t.typography.secondary },
  action: { width: 88, marginTop: spacing.space3 },
}));
