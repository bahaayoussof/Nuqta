import { ActivityIndicator, Pressable, StyleSheet, Text, type GestureResponderEvent } from 'react-native';

import {
  componentSize,
  hairlineWidth,
  radius,
  spacing,
  typography,
  useColors,
  type ColorRole,
} from './tokens';

/**
 * Shared Button primitive (DESIGN.md §11). One implementation, reused everywhere — no
 * screen-specific button styles.
 *
 * Variants are DESIGN.md's approved set: `primary | secondary | neutral | destructive-outline`.
 * This intentionally does not reuse the Component Showcase's `ghost`/filled-`destructive` prose
 * variants — see tokens.ts header for the resolution.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'neutral' | 'destructive-outline';

export interface ButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
}

function variantStyle(variant: ButtonVariant, colors: Record<ColorRole, string>) {
  switch (variant) {
    case 'primary':
      return {
        backgroundColor: colors.primary,
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.primaryText,
      };
    case 'secondary':
      return {
        backgroundColor: colors.surfaceSubtle,
        borderColor: colors.borderDefault,
        borderWidth: hairlineWidth,
        textColor: colors.textPrimary,
      };
    case 'neutral':
      // Reuses the `neutral`/`neutralSurface` semantic roles DESIGN.md §5 already defines —
      // not a new invented treatment, and not a reuse of Stitch's `ghost` (per approved
      // resolution).
      return {
        backgroundColor: colors.neutralSurface,
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.textPrimary,
      };
    case 'destructive-outline':
      return {
        backgroundColor: 'transparent',
        borderColor: colors.destructive,
        borderWidth: hairlineWidth,
        textColor: colors.destructive,
      };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = true,
  accessibilityLabel,
}: ButtonProps) {
  const colors = useColors();
  const { backgroundColor, borderColor, borderWidth, textColor } = variantStyle(variant, colors);
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor,
          borderColor,
          borderWidth,
          width: fullWidth ? '100%' : undefined,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: componentSize.buttonHeight,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  label: {
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
    // A label that wraps (e.g. a long English label in a half-width Dialog button) stays centered.
    textAlign: 'center',
  },
});

export default Button;
