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

/** How long the button must be held before it confirms (owner, Dec 17: two seconds). */
export const HOLD_MS = 2000;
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
  /** Height override (48 in a sheet's two-button row, like Button). */
  height?: number;
  /** Tests only. */
  holdMs?: number;
}

/**
 * A destructive confirm that has to be held: solid red grows from the reading start while the
 * finger stays down, and the part of the label it covers turns white, letter by letter. The action
 * runs only when it is full. Letting go early empties it and nothing happens. A screen reader's
 * double tap confirms at once: the button sits in a confirmation sheet that was already opened on
 * purpose, and holding is not possible there.
 */
export function HoldToConfirmButton({
  label,
  accessibilityHint,
  onConfirm,
  loading = false,
  disabled = false,
  height,
  holdMs = HOLD_MS,
}: HoldToConfirmButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const [progress] = useState(() => new Animated.Value(0));
  // The inside of the border: the fill grows to it, and the white label is laid out on it.
  const [inner, setInner] = useState({ width: 0, height: 0 });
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

  // Solid red, the same as the label and border; the covered letters turn white (owner, Dec 17).
  const red = { backgroundColor: colors.destructive };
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
      style={[
        styles.base,
        height ? { height } : null,
        {
          borderColor: colors.destructive,
          borderWidth: isLight ? 1.5 : hairlineWidth,
          opacity: isDisabled && !loading ? 0.45 : 1,
        },
      ]}
    >
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onLayout={(e) =>
          setInner({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
        }
      />
      {loading ? (
        <>
          <View style={[StyleSheet.absoluteFill, red]} />
          <ActivityIndicator color={colors.destructiveText} />
        </>
      ) : (
        <>
          {labelText(colors.destructive)}
          {/* The fill clips a white copy of the label laid out exactly over the red one. */}
          <Animated.View
            testID="hold-to-confirm-fill"
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[
              styles.fill,
              red,
              {
                width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, inner.width] }),
              },
            ]}
          >
            <View style={[styles.cover, { width: inner.width, height: inner.height }]}>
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
  // From the reading start: right in Arabic, left in English.
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0, overflow: 'hidden' },
  // Same box and centring as the button itself, so the white letters sit on the red ones.
  cover: {
    position: 'absolute',
    top: 0,
    start: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    textAlign: 'center',
  },
}));
