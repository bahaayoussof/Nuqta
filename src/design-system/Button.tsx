import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  type ColorRole,
  componentSize,
  createStyles,
  hairlineWidth,
  icon as iconToken,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';
import { Icon, type IconName } from './Icon';

/**
 * Shared Button primitive (DESIGN.md §11). One implementation, reused everywhere — no
 * screen-specific button styles.
 *
 * Variants are DESIGN.md's approved set: `primary | secondary | neutral | destructive-outline`.
 * This intentionally does not reuse the Component Showcase's `ghost`/filled-`destructive` prose
 * variants — see tokens.ts header for the resolution.
 *
 * `destructive-text` (012 FR-029a, research R12): plain red text, no border or fill, same height
 * and touch target — the Account screen's «حذف الحساب نهائياً».
 */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'neutral'
  | 'destructive-outline'
  | 'destructive-text';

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
  /** Optional leading icon (non-directional), e.g. `'userAdd'`, `'check'`. */
  icon?: IconName;
  size?: ButtonSize;
  /** Optional corner radius override (e.g. 16dp on receipt screens). */
  borderRadius?: number;
  /** Optional vertical linear gradient fill (e.g. `#FFFFFF` → `#E8EEF6`). */
  gradientColors?: readonly [string, string];
  /** Optional border color override (e.g. `rgba(242,109,109,0.55)`). */
  borderColor?: string;
  /** Optional text/spinner color override. */
  textColor?: string;
}

function variantStyle(
  variant: ButtonVariant,
  colors: Record<ColorRole, string>,
  isLight: boolean,
) {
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
        borderColor: isLight ? colors.borderStrong : colors.borderDefault,
        borderWidth: hairlineWidth,
        textColor: colors.textPrimary,
      };
    case 'neutral':
      // Reuses the `neutral`/`neutralSurface` semantic roles DESIGN.md §5 already defines —
      // not a new invented treatment, and not a reuse of Stitch's `ghost` (per approved
      // resolution).
      return {
        backgroundColor: colors.neutralSurface,
        borderColor: isLight ? colors.borderDefault : 'transparent',
        borderWidth: isLight ? hairlineWidth : 0,
        textColor: colors.textPrimary,
      };
    case 'destructive-outline':
      return {
        backgroundColor: 'transparent',
        borderColor: colors.destructive,
        borderWidth: isLight ? 1.5 : hairlineWidth,
        textColor: colors.destructive,
      };
    case 'destructive-text':
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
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
  icon: iconName,
  size = 'default',
  borderRadius,
  gradientColors,
  borderColor: borderColorOverride,
  textColor: textColorOverride,
}: ButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const variantStyles = variantStyle(variant, colors, isLight);
  const backgroundColor = gradientColors ? 'transparent' : variantStyles.backgroundColor;
  const borderColor = borderColorOverride ?? variantStyles.borderColor;
  const borderWidth = variantStyles.borderWidth;
  const textColor = textColorOverride ?? variantStyles.textColor;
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
          borderRadius: borderRadius ?? radius.md,
          overflow: gradientColors ? 'hidden' : undefined,
          width: fullWidth ? '100%' : undefined,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
      ]}
    >
      {gradientColors ? (
        <Svg style={StyleSheet.absoluteFill} accessible={false}>
          <Defs>
            <LinearGradient id="buttonGradient" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={gradientColors[0]} />
              <Stop offset="1" stopColor={gradientColors[1]} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#buttonGradient)" />
        </Svg>
      ) : null}
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : iconName ? (
        <View style={styles.content}>
          <Icon
            name={iconName}
            size={compact ? iconToken.size - spacing.space2 : iconToken.size - spacing.space1}
            color={textColor}
          />
          {/* Shrink-to-fit next to the icon, so `fill` cannot apply. Android measures a Tajawal line a
              few px narrower than it draws it and dropped the last word (012: «غيّر كلمة السر» lost
              «السر»); one line that scales down those few px instead (bug-007). */}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.label, compact && styles.compactLabel, { color: textColor }]}
          >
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

const useStyles = createStyles((t) => ({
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default Button;
