import type { LucideIcon } from 'lucide-react-native';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';

import {
  componentSize,
  fontFamily,
  hairlineWidth,
  icon as iconToken,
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

/**
 * `compact` is the small header action of DESIGN.md §27 (`ضيف شخص`); its hit area stays ≥ 44px
 * via `hitSlop`. `default` is every existing button, unchanged.
 */
export type ButtonSize = 'default' | 'compact';

export interface ButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  /** Optional leading icon (Lucide, non-directional), e.g. `UserPlus`, `Check`. */
  icon?: LucideIcon;
  size?: ButtonSize;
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
  icon: Icon,
  size = 'default',
}: ButtonProps) {
  const colors = useColors();
  const { backgroundColor, borderColor, borderWidth, textColor } = variantStyle(variant, colors);
  const isDisabled = disabled || loading;
  const compact = size === 'compact';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      hitSlop={compact ? spacing.space2 : undefined}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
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
      ) : Icon ? (
        <View style={styles.content}>
          <Icon
            size={compact ? iconToken.size - spacing.space2 : iconToken.size - spacing.space1}
            strokeWidth={iconToken.strokeWidth}
            color={textColor}
          />
          <Text style={[styles.label, compact && styles.compactLabel, { color: textColor }]}>
            {label}
          </Text>
        </View>
      ) : (
        // No icon: the original single-Text rendering every existing button uses.
        <Text
          style={[
            styles.label,
            fullWidth && styles.fill,
            compact && styles.compactLabel,
            { color: textColor },
          ]}
        >
          {label}
        </Text>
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
  compact: {
    height: undefined,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space2,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
  },
  label: {
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
    // A label that wraps (e.g. a long English label in a half-width Dialog button) stays centered.
    textAlign: 'center',
  },
  // Android can measure a Tajawal Bold line a few px narrower than it draws it, so the last word
  // of a long label wrapped onto a hidden second line (D6-007). A full-width label takes the whole
  // button width instead of its measured width.
  fill: {
    alignSelf: 'stretch',
  },
  compactLabel: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
});

export default Button;
