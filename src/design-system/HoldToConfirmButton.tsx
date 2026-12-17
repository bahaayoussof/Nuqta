import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  componentSize,
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';

/** How long the button must be held before it confirms (owner, Dec 17: three seconds). */
export const HOLD_MS = 3000;
/** Letting go early empties the bar this fast. */
const RELEASE_MS = 200;

export interface HoldToConfirmButtonProps {
  label: string;
  /** Read by a screen reader after the label (what the button does). */
  accessibilityHint?: string;
  /** Runs once the bar is full, or on a screen reader's activate (it can't hold). */
  onConfirm: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Tests only. */
  holdMs?: number;
}

/**
 * A destructive confirm that has to be held: the red fill grows from the reading start while the
 * finger stays down, and the action runs only when it is full. Letting go early empties it and
 * nothing happens. A screen reader's double tap confirms at once: the button sits in a
 * confirmation sheet that was already opened on purpose, and holding is not possible there.
 */
export function HoldToConfirmButton({
  label,
  accessibilityHint,
  onConfirm,
  loading = false,
  disabled = false,
  holdMs = HOLD_MS,
}: HoldToConfirmButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const [progress] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const isDisabled = disabled || loading;

  useEffect(() => () => animation.current?.stop(), []);
  // Done or failed: the bar starts empty again.
  useEffect(() => {
    if (!loading) progress.setValue(0);
  }, [loading, progress]);

  const start = () => {
    if (isDisabled) return;
    animation.current?.stop();
    animation.current = Animated.timing(progress, {
      toValue: 1,
      duration: holdMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.current.start(({ finished }) => {
      if (finished) onConfirm();
    });
  };

  const release = () => {
    animation.current?.stop();
    animation.current = Animated.timing(progress, {
      toValue: 0,
      duration: RELEASE_MS,
      useNativeDriver: false,
    });
    animation.current.start();
  };

  const labelText = (color: string) => (
    <Text numberOfLines={1} style={[styles.label, { color }]}>
      {label}
    </Text>
  );

  return (
    <Pressable
      testID="hold-to-confirm"
      onPressIn={start}
      onPressOut={release}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !isDisabled) onConfirm();
      }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.base,
        {
          borderColor: colors.destructive,
          borderWidth: isLight ? 1.5 : hairlineWidth,
          opacity: isDisabled && !loading ? 0.45 : 1,
        },
      ]}
    >
      {loading ? (
        <View
          style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.destructive }]}
        >
          <ActivityIndicator color={colors.destructiveText} />
        </View>
      ) : (
        <>
          {labelText(colors.destructive)}
          {/* The fill holds the same label in the on-red colour, full width, so the text keeps
              reading as the red passes under it. */}
          <Animated.View
            testID="hold-to-confirm-fill"
            pointerEvents="none"
            style={[
              styles.fill,
              {
                backgroundColor: colors.destructive,
                width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, width] }),
              },
            ]}
          >
            <View style={[styles.center, { width, height: '100%' }]}>
              {labelText(colors.destructiveText)}
            </View>
          </Animated.View>
        </>
      )}
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  base: {
    height: componentSize.buttonHeight,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
    width: '100%',
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  // From the reading start: right in Arabic, left in English.
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0, overflow: 'hidden' },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    textAlign: 'center',
  },
}));
