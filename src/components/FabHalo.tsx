import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';

import { radius } from '@/theme/tokens';

/**
 * The two rings, outer first: how far past the button each goes, and how strong it is. Smaller and
 * fainter in light, where dark rings on a pale page read as a heavy shadow (Zaki, Dec 31).
 */
const RINGS = {
  dark: [
    { spread: 24, opacity: 0.1, grow: 1.18 },
    { spread: 14, opacity: 0.15, grow: 1.1 },
  ],
  light: [
    { spread: 16, opacity: 0.05, grow: 1.18 },
    { spread: 8, opacity: 0.08, grow: 1.1 },
  ],
};
const PULSES = 3;

/**
 * Soft rings behind the add button (Zaki's pick 4, Dec 28): they pulse a few times, then stay
 * still. Still from the start when the phone's "remove animations" setting is on.
 */
export function FabHalo({
  size,
  offset,
  bottom,
  color,
  scheme,
}: {
  size: number;
  /** The button's distance from the end edge, and its `bottom` from the screen's. */
  offset: number;
  bottom: number;
  color: string;
  scheme: 'light' | 'dark';
}) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let animation: Animated.CompositeAnimation | undefined;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || gone) return;
      const to = (toValue: number) =>
        Animated.timing(pulse, { toValue, duration: 600, useNativeDriver: true });
      animation = Animated.loop(Animated.sequence([to(1), to(0)]), { iterations: PULSES });
      animation.start();
    });
    return () => {
      gone = true;
      animation?.stop();
    };
  }, [pulse]);

  return RINGS[scheme].map(({ spread, opacity, grow }, ring) => (
    <Animated.View
      key={ring}
      testID="fab-halo"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.ring,
        {
          width: size + 2 * spread,
          height: size + 2 * spread,
          bottom: bottom - spread,
          end: offset - spread,
          backgroundColor: color,
          opacity,
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, grow] }) }],
        },
      ]}
    />
  ));
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderRadius: radius.full,
  },
});
