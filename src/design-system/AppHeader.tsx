import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appLanguage } from '@/i18n';

import {
  elevation,
  fontFamily,
  hairlineWidth,
  icon,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared AppHeader primitive (DESIGN.md §18). Consistent title alignment, back/close action,
 * safe-area handling, correct RTL behavior. Used by non-root sub-screens (e.g. Account/Profile,
 * DESIGN.md §36) that need back navigation — not shown on Welcome/Sign In/Sign Up/Forgot/Reset
 * per DESIGN.md §37–41.
 *
 * `variant` adds the three exported Persons layouts (DESIGN.md §27/§28/§32, Stitch exports):
 * `root` (icon badge + title/subtitle, trailing action), `detail` (circular back + title/subtitle,
 * trailing icon actions), `form` (close + title, trailing caption, bottom divider). Without
 * `variant` the header renders exactly as before (centered title, plain back/close).
 */
export type AppHeaderVariant = 'default' | 'root' | 'detail' | 'form';

export interface AppHeaderProps {
  title: string;
  onBack?: () => void;
  onClose?: () => void;
  backAccessibilityLabel?: string;
  closeAccessibilityLabel?: string;
  variant?: AppHeaderVariant;
  /** Caption under the title (root/detail). */
  subtitle?: string;
  /** Root variant: screen identity icon in a circular `primary` badge (not an avatar). */
  leadingIcon?: LucideIcon;
  /** Root/detail: actions at the end (a compact `Button`, `HeaderIconAction`s). */
  trailing?: ReactNode;
  /** Form variant: muted context caption at the end. */
  trailingCaption?: string;
  /** Detail: element under the title block (004 sync marker, DESIGN.md §43). */
  marker?: ReactNode;
}

/** Circular icon action of the detail header (export: back, edit). Visual 36px, hit area ≥ 44px. */
export function HeaderIconAction({
  icon: Icon,
  onPress,
  accessibilityLabel,
}: {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={spacing.space1}
      style={({ pressed }) => [
        styles.circle,
        {
          backgroundColor: colors.surface,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon
        size={icon.size - spacing.space1}
        strokeWidth={icon.strokeWidth}
        color={colors.textPrimary}
      />
    </Pressable>
  );
}

export function AppHeader({
  title,
  onBack,
  onClose,
  backAccessibilityLabel,
  closeAccessibilityLabel,
  variant = 'default',
  subtitle,
  leadingIcon: LeadingIcon,
  trailing,
  trailingCaption,
  marker,
}: AppHeaderProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';

  if (variant !== 'default') {
    // Directional back arrow mirrors with the app language (points right in Arabic); X does not.
    const BackArrow = rtl ? ArrowRight : ArrowLeft;
    return (
      <View
        style={[
          styles.container,
          { paddingTop: insets.top, backgroundColor: colors.background },
          variant === 'form' && {
            borderBottomWidth: hairlineWidth,
            borderBottomColor: colors.divider,
          },
        ]}
      >
        <View style={[styles.row, styles.variantRow]}>
          <View style={styles.start}>
            {variant === 'root' && LeadingIcon ? (
              <View style={[styles.circle, { backgroundColor: colors.primary }]}>
                <LeadingIcon
                  size={icon.size - spacing.space1}
                  strokeWidth={icon.strokeWidth}
                  color={colors.primaryText}
                />
              </View>
            ) : null}
            {variant === 'detail' && onBack ? (
              <HeaderIconAction
                icon={BackArrow}
                onPress={onBack}
                accessibilityLabel={backAccessibilityLabel ?? ''}
              />
            ) : null}
            {variant === 'form' && onClose ? (
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={closeAccessibilityLabel}
                hitSlop={spacing.space3}
              >
                <X size={icon.size} strokeWidth={icon.strokeWidth} color={colors.textPrimary} />
              </Pressable>
            ) : null}
            <View style={styles.titleBlock}>
              <Text
                style={[
                  variant === 'root' ? styles.screenTitle : styles.formTitle,
                  { color: colors.textPrimary },
                ]}
                numberOfLines={1}
                accessibilityRole="header"
              >
                {title}
              </Text>
              {subtitle ? (
                <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              {marker}
            </View>
          </View>
          {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
          {trailingCaption ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>{trailingCaption}</Text>
          ) : null}
        </View>
      </View>
    );
  }

  // Chevrons are directional and must mirror with the app language's direction (not the
  // device's); X (close) is non-directional and must not.
  const BackIcon = rtl ? ChevronRight : ChevronLeft;

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <View style={styles.action}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backAccessibilityLabel}
              hitSlop={spacing.space3}
            >
              <BackIcon
                size={icon.size}
                strokeWidth={icon.strokeWidth}
                color={colors.textPrimary}
              />
            </Pressable>
          ) : null}
        </View>

        <Text
          style={[styles.title, { color: colors.textPrimary }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>

        <View style={styles.action}>
          {onClose ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              hitSlop={spacing.space3}
            >
              <X size={icon.size} strokeWidth={icon.strokeWidth} color={colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: spacing.space4,
  },
  action: {
    width: icon.size,
    alignItems: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily,
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    lineHeight: typography.headline.lineHeight,
  },
  variantRow: {
    height: undefined,
    paddingVertical: spacing.space3,
    gap: spacing.space3,
  },
  start: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  titleBlock: {
    flexShrink: 1,
  },
  screenTitle: {
    fontFamily,
    fontSize: typography.title.fontSize,
    fontWeight: typography.title.fontWeight,
    lineHeight: typography.title.lineHeight,
  },
  // Form and detail titles (exports: 16–18px) sit below the root screen title (20px).
  formTitle: {
    fontFamily,
    fontSize: typography.headline.fontSize,
    fontWeight: appLanguage === 'ar' ? typography.headline.fontWeight : typography.title.fontWeight,
    lineHeight: typography.headline.lineHeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    fontWeight: typography.caption.fontWeight,
    lineHeight: typography.caption.lineHeight,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
  },
  circle: {
    width: icon.size + spacing.space3,
    height: icon.size + spacing.space3,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default AppHeader;
