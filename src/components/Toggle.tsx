import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Pressable } from 'react-native';

import { createStyles, radius, useColors } from '@/theme/tokens';

export interface ToggleProps {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

const TRACK_WIDTH = 44;
const TRACK_HEIGHT = 26;
const PADDING = 3;
const KNOB = TRACK_HEIGHT - 2 * PADDING;
/** How far the knob travels, start to end. */
export const TOGGLE_TRAVEL = TRACK_WIDTH - 2 * PADDING - KNOB;
const DURATION_MS = 180;

/**
 * An on/off switch (1.2.0, Settings' notifications row): a 44 × 26 track, the app's primary colour
 * when on. The knob sits at the row's end when on, so it moves left in Arabic, as Android's own do.
 * It slides and the colours cross-fade (Zaki, Dec 28: it jumped). Everything runs on the native
 * driver: the on colours are layers over the off ones whose opacity changes, as a colour itself
 * can't animate there.
 */
export function Toggle({ value, onChange, accessibilityLabel, disabled = false }: ToggleProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, value]);

  // A transform does not follow the layout direction: the knob's end is to the left in Arabic.
  const end = i18n.dir() === 'rtl' ? -TOGGLE_TRAVEL : TOGGLE_TRAVEL;
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, end] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onChange(!value)}
      style={[styles.track, { backgroundColor: colors.borderStrong }, disabled && styles.disabled]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.fill, { backgroundColor: colors.primary, opacity: progress }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.knob, { backgroundColor: '#FFFFFF', transform: [{ translateX }] }]}
      >
        <Animated.View
          style={[styles.fill, { backgroundColor: colors.primaryText, opacity: progress }]}
        />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: radius.full,
    padding: PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  fill: { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, borderRadius: radius.full },
  knob: { width: KNOB, height: KNOB, borderRadius: radius.full, overflow: 'hidden' },
  disabled: { opacity: 0.5 },
}));
