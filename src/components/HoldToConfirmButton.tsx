import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { BUTTON_LOADER, NuqtaLoader } from './ui/NuqtaLoader';
import { useCentredButtonWords } from './opticalCentring';
import {
  appMark,
  componentSize,
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';
import { DIMMED, fade } from '@/theme/fade';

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
  /** Visual tone: `'destructive'` (red, delete account) or `'primary'` (neutral surface + primary fill). */
  tone?: 'destructive' | 'primary';
  /** Height override (48 in a sheet's two-button row, like Button). */
  height?: number;
  /** Tests only. */
  holdMs?: number;
}

/**
 * A confirm button that has to be held: solid fill grows from the reading start while the
 * finger stays down, and the part of the label it covers turns to the inverse text color, letter
 * by letter. The action runs only when it is full. Letting go early empties it and nothing
 * happens. A screen reader's double tap confirms at once: the button sits in a confirmation sheet
 * that was already opened on purpose, and holding is not possible there.
 */
export function HoldToConfirmButton({
  label,
  accessibilityHint,
  onConfirm,
  loading = false,
  disabled = false,
  tone = 'destructive',
  height,
  holdMs = HOLD_MS,
}: HoldToConfirmButtonProps) {
  const { i18n } = useTranslation();
  const isRtl = i18n.dir(i18n.language) === 'rtl';
  const styles = useStyles();
  const colors = useColors();
  const words = useCentredButtonWords(useLanguageTokens().typography.bodyStrong.fontSize);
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

  const isPrimary = tone === 'primary';
  const fillColor = isPrimary ? colors.primary : colors.destructive;
  const baseLabelColor = isPrimary ? colors.textPrimary : colors.destructive;
  const coverLabelColor = isPrimary ? colors.primaryText : colors.destructiveText;
  const borderColor = isPrimary ? colors.borderDefault : colors.destructive;
  const borderWidth = isPrimary ? hairlineWidth : isLight ? 1.5 : hairlineWidth;
  const baseBg = isPrimary ? colors.sheetCard : 'transparent';
  const fillStyle = { backgroundColor: fillColor };
  const labelText = (color: string) => (
    <Text numberOfLines={1} style={[styles.label, words, { color }]}>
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
        { direction: isRtl ? 'rtl' : 'ltr' },
        height ? { height } : null,
        {
          // While loading only the fill and the border dim: the loader stays at full colour.
          backgroundColor: loading ? fade(baseBg) : baseBg,
          borderColor: loading ? fade(borderColor) : borderColor,
          borderWidth,
          opacity: disabled && !loading ? DIMMED : 1,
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
          <View style={[StyleSheet.absoluteFill, fillStyle, styles.dimmed]} />
          <NuqtaLoader
            size={BUTTON_LOADER}
            color={coverLabelColor}
            dotColor={isPrimary ? appMark.dotTo : coverLabelColor}
          />
        </>
      ) : (
        <>
          {labelText(baseLabelColor)}
          {/* The fill clips a copy of the label laid out exactly over the base one. */}
          <Animated.View
            testID="hold-to-confirm-fill"
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[
              styles.fill,
              fillStyle,
              {
                width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, inner.width] }),
              },
            ]}
          >
            <View style={[styles.cover, { width: inner.width, height: inner.height }]}>
              {labelText(coverLabelColor)}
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
  dimmed: { opacity: DIMMED },
  // From the reading start: right in Arabic, left in English. `start`, never `left` or `right`:
  // React Native swaps those two in a right-to-left view, which filled Arabic from the left.
  fill: { position: 'absolute', start: 0, top: 0, bottom: 0, overflow: 'hidden' },
  // Same box and centring as the button itself, so the covered letters sit on the base ones.
  cover: {
    position: 'absolute',
    start: 0,
    top: 0,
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
