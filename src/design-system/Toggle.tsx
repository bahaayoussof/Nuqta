import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useColorScheme } from 'react-native';

import { useColors } from './tokens';

const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 24;
const TRACK_RADIUS = 8;
const KNOB_WIDTH = 24;
const KNOB_HEIGHT = 16;
const KNOB_RADIUS = 5;
const INSET = 4;
const TRAVEL = TRACK_WIDTH - KNOB_WIDTH - INSET * 2;
const DURATION_MS = 180;

const TRACK_OFF = { light: '#DDE2E9', dark: '#2C3849' } as const;
const KNOB_COLOR = { light: '#FFFFFF', dark: '#F8FAFC' } as const;
const OFF_BORDER_COLOR = 'rgba(148,163,184,0.20)';

// 24px track + 8px top + 8px bottom = 40px touch target height (52x40 total), kept as designed.
const HIT_SLOP = { top: 8, bottom: 8 } as const;

export interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * Shared Toggle primitive (`52x24` pill track, `24x16` oval knob).
 * Slides from `start` to `end` over 180ms ease-out.
 */
export function Toggle({
  value,
  onValueChange,
  disabled = false,
  testID,
  accessibilityLabel,
}: ToggleProps) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = useColors();
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, value]);

  const trackColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [TRACK_OFF[scheme], colors.switchOn],
  });
  const borderOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  // Logical `start` flips automatically between LTR (left) and RTL (right).
  const knobStart = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [INSET, INSET + TRAVEL],
  });

  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      hitSlop={HIT_SLOP}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.hitTarget, disabled && styles.disabled]}
    >
      <Animated.View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.offBorder, { opacity: borderOpacity }]}
        />
        <Animated.View
          style={[styles.knob, { start: knobStart, backgroundColor: KNOB_COLOR[scheme] }]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hitTarget: {
    alignSelf: 'flex-start',
  },
  disabled: {
    opacity: 0.5,
  },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_RADIUS,
    justifyContent: 'center',
  },
  offBorder: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    borderRadius: TRACK_RADIUS,
    borderWidth: 1,
    borderColor: OFF_BORDER_COLOR,
  },
  knob: {
    position: 'absolute',
    top: INSET,
    width: KNOB_WIDTH,
    height: KNOB_HEIGHT,
    borderRadius: KNOB_RADIUS,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
});
