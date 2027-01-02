import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from './FillSvg';
import { Icon, type IconName } from './Icon';
import { IconWords } from './IconWords';
import { useCentredButtonWords, useCentredLabel, useCentredWords } from './opticalCentring';
import { BUTTON_LOADER, NuqtaLoader } from './ui/NuqtaLoader';
import {
  appMark,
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
import { DIMMED, fade } from '@/theme/fade';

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
 * `link`: bold words in the primary colour, no border, fill or underline — "Sync" in the Account
 * screen's hero (Zaki, Jan 2).
 *
 * Labelled buttons are text, with an optional icon at the label's start (the export sheet's
 * "شارك", Zaki, Dec 25), in the label's colour. Icon-only actions (close, back, FAB) are their own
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
  | 'outline'
  | 'link';

/**
 * `compact` is the small header action of DESIGN.md §27 (`ضيف شخص`); its hit area stays ≥ 44px
 * via `hitSlop`. `small` is a step under it, 30 high with the same hit area: the sync card's button
 * (Zaki, Dec 26). `default` is every existing button, unchanged.
 */
type ButtonSize = 'default' | 'compact' | 'small';

export interface ButtonProps {
  label: string;
  /** A Solar icon at the label's start (right in Arabic, left in English), 20, in the text colour. */
  icon?: IconName;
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
  /** Optional text/loader color override. */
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
    case 'link':
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        textColor: colors.primary,
      };
  }
}

export function Button({
  label,
  icon: iconName,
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
  const isLight = useElevationScheme() === 'light';
  const variantStyles = variantStyle(variant, colors, isLight);
  const backgroundColor = gradientColors ? 'transparent' : variantStyles.backgroundColor;
  const borderColor = borderColorOverride ?? variantStyles.borderColor;
  const borderWidth = variantStyles.borderWidth;
  const textColor = textColorOverride ?? variantStyles.textColor;
  const isDisabled = disabled || loading;
  // Green on red would not read: a destructive button's dot takes the words' colour.
  const dotColor = variant.startsWith('destructive') ? textColor : appMark.dotTo;
  const small = size === 'small';
  const compact = size === 'compact' || small;
  const { typography } = useLanguageTokens();
  const smallWords = useCentredButtonWords(typography.caption.fontSize);
  const words = useCentredWords((compact ? typography.secondary : typography.bodyStrong).fontSize);
  // A link stands on a line of words: it comes down as far as they do, to share their baseline.
  const linkWords = useCentredLabel(typography.caption.fontSize);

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
        small && styles.small,
        {
          // While loading only the fill and the border dim: the loader on them stays at full colour.
          backgroundColor: loading ? fade(backgroundColor) : backgroundColor,
          borderColor: loading ? fade(borderColor) : borderColor,
          borderWidth,
          borderRadius: borderRadius ?? radius.md,
          ...(height ? { minHeight: height } : null),
          overflow: gradientColors ? 'hidden' : undefined,
          width: fullWidth ? '100%' : undefined,
          opacity: disabled && !loading ? DIMMED : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
      ]}
    >
      {gradientColors ? (
        <FillSvg>
          <Defs>
            <LinearGradient id="buttonGradient" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={gradientColors[0]} stopOpacity={loading ? DIMMED : 1} />
              <Stop offset="1" stopColor={gradientColors[1]} stopOpacity={loading ? DIMMED : 1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#buttonGradient)" />
        </FillSvg>
      ) : null}
      {/* While loading the words stay in place, unseen, so the button keeps its size. */}
      {iconName ? (
        <View style={[styles.withIcon, loading && styles.unseen]}>
          <IconWords
            icon={<Icon name={iconName} size={BUTTON_ICON} color={textColor} />}
            style={[
              styles.label,
              styles.iconLabel,
              compact && styles.compactLabel,
              small && styles.smallLabel,
              { color: textColor },
            ]}
          >
            {label}
          </IconWords>
        </View>
      ) : (
        <Text
          style={[
            styles.label,
            fullWidth && styles.fill,
            compact && styles.compactLabel,
            small && styles.smallLabel,
            variant === 'link' && styles.linkLabel,
            variant === 'link' ? linkWords : small ? smallWords : words(label),
            { color: textColor },
            loading && styles.unseen,
          ]}
        >
          {label}
        </Text>
      )}
      {loading ? (
        <View style={[StyleSheet.absoluteFill, styles.loader]} pointerEvents="none">
          <NuqtaLoader
            size={compact ? undefined : BUTTON_LOADER}
            color={textColor}
            dotColor={dotColor}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const BUTTON_ICON = 20;

const useStyles = createStyles((t) => ({
  unseen: {
    opacity: 0,
  },
  loader: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Icon and label centred together; the label may still wrap at a large font size.
  withIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
    maxWidth: '100%',
  },
  iconLabel: {
    flexShrink: 1,
  },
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
    paddingHorizontal: 10,
    paddingVertical: 6,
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
  },
  // Tajawal Bold: medium white words read like the grey ones beside them. The caption's line,
  // as theirs.
  linkLabel: {
    fontWeight: '700',
    lineHeight: t.typography.caption.lineHeight,
  },
}));
