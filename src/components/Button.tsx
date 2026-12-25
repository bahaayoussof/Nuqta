import { ActivityIndicator, Pressable, Text, type GestureResponderEvent } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from './FillSvg';
import { useCentredLabel } from './opticalCentring';
import {
  type ColorRole,
  componentSize,
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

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
 *
 * `destructive`: filled red, the one confirm button of a destructive sheet (Person Details delete).
 * `plain`: muted text, no border or fill — the lightest action, e.g. that sheet's cancel.
 * `outline`: muted text in a 1px `borderDefault` outline, no fill — a sheet's cancel beside its
 * one action.
 *
 * Labelled buttons are text only: no icon slot. Icon-only actions (close, back, FAB) are their own
 * components.
 */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'neutral'
  | 'destructive'
  | 'destructive-outline'
  | 'destructive-text'
  | 'plain'
  | 'outline';

/**
 * `compact` is the small header action of DESIGN.md §27 (`ضيف شخص`); its hit area stays ≥ 44px
 * via `hitSlop`. `small` sits on a line of 12 px text, at the top of Settings (Zaki, Dec 25: a little
 * smaller than in its drawing): 26 high, 44 to touch. `default` is every existing button, unchanged.
 */
type ButtonSize = 'default' | 'compact' | 'small';

const SMALL = { height: 26, spinner: 16 } as const;
const HIT_SLOP = {
  default: undefined,
  compact: spacing.space2,
  small: {
    top: (44 - SMALL.height) / 2,
    bottom: (44 - SMALL.height) / 2,
    left: spacing.space2,
    right: spacing.space2,
  },
} as const;

export interface ButtonProps {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  size?: ButtonSize;
  /** Optional corner radius override (e.g. 16dp on receipt screens). */
  borderRadius?: number;
  /** Optional height override (48 in a sheet's two-button footer row). */
  height?: number;
  /** Optional vertical linear gradient fill (e.g. `#FFFFFF` → `#E8EEF6`). */
  gradientColors?: readonly [string, string];
  /** Optional border color override (e.g. `rgba(242,109,109,0.55)`). */
  borderColor?: string;
  /** Optional text/spinner color override. */
  textColor?: string;
}

function variantStyle(variant: ButtonVariant, colors: Record<ColorRole, string>, isLight: boolean) {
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
    case 'destructive':
      return {
        backgroundColor: colors.destructive,
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.destructiveText,
      };
    case 'destructive-text':
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.destructive,
      };
    case 'plain':
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.textSecondary,
      };
    case 'outline':
      return {
        backgroundColor: 'transparent',
        borderColor: colors.borderDefault,
        borderWidth: 1,
        textColor: colors.textSecondary,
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
  size = 'default',
  borderRadius,
  height,
  gradientColors,
  borderColor: borderColorOverride,
  textColor: textColorOverride,
}: ButtonProps) {
  const styles = useStyles();
  const colors = useColors();
  const { typography } = useLanguageTokens();
  const isLight = useElevationScheme() === 'light';
  const variantStyles = variantStyle(variant, colors, isLight);
  const backgroundColor = gradientColors ? 'transparent' : variantStyles.backgroundColor;
  const borderColor = borderColorOverride ?? variantStyles.borderColor;
  const borderWidth = variantStyles.borderWidth;
  const textColor = textColorOverride ?? variantStyles.textColor;
  const isDisabled = disabled || loading;
  const compact = size === 'compact';
  const small = size === 'small';
  // In a box this low, Tajawal's lift off the middle of its line shows.
  const centred = useCentredLabel(typography.caption.fontSize);

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      hitSlop={HIT_SLOP[size]}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        small && styles.small,
        {
          backgroundColor,
          borderColor,
          borderWidth,
          borderRadius: borderRadius ?? (small ? radius.DEFAULT : radius.md),
          ...(height ? { minHeight: height } : null),
          overflow: gradientColors ? 'hidden' : undefined,
          width: fullWidth ? '100%' : undefined,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
      ]}
    >
      {gradientColors ? (
        <FillSvg>
          <Defs>
            <LinearGradient id="buttonGradient" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={gradientColors[0]} />
              <Stop offset="1" stopColor={gradientColors[1]} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#buttonGradient)" />
        </FillSvg>
      ) : null}
      {loading ? (
        <ActivityIndicator color={textColor} size={small ? SMALL.spinner : undefined} />
      ) : (
        <Text
          style={[
            styles.label,
            fullWidth && styles.fill,
            compact && styles.compactLabel,
            small && [styles.smallLabel, centred],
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
    // At least: a label that wraps at a large font size makes the button taller, not cut.
    minHeight: componentSize.buttonHeight,
    paddingVertical: spacing.space1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  compact: {
    minHeight: undefined,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space2,
  },
  small: {
    minHeight: SMALL.height,
    paddingHorizontal: spacing.space2,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    // A label that wraps (e.g. a long English label in a half-width sheet footer button) stays centered.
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
  smallLabel: {
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
