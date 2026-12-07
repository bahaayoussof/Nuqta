import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fontFamily, hairlineWidth, icon, radius, spacing, typography, useColors } from './tokens';

/**
 * Shared FormSelector (DESIGN.md §10, research R6, Stitch `add_edit_occasion_unified_inputs`
 * variant approved 2026-10-25): a grouped-form row — rounded icon well at the start, caption label
 * stacked over the value (or a muted placeholder when nothing is chosen) and the error text,
 * direction-aware chevron at the end. The whole row is one button that opens the caller's picker
 * (usually a `BottomSheet`). Lives inside a `FormGroup`.
 */
export interface FormSelectorProps {
  label: string;
  value: string | null;
  placeholder: string;
  icon: LucideIcon;
  /** 005: omitted → a read-only info row (Transaction Details §31), no chevron. */
  onPress?: () => void;
  errorText?: string;
  accessibilityHint?: string;
  /** 005: link text before the chevron, e.g. `الملف` (§31). */
  trailingLabel?: string;
}

export function FormSelector({
  label,
  value,
  placeholder,
  icon: Icon,
  onPress,
  errorText,
  accessibilityHint,
  trailingLabel,
}: FormSelectorProps) {
  const colors = useColors();
  const { i18n } = useTranslation();
  // Chevrons are directional: "forward" points left in RTL.
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${label}, ${value ?? placeholder}`}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.row,
        {
          borderWidth: hairlineWidth,
          borderColor: errorText ? colors.error : pressed ? colors.focus : 'transparent',
        },
      ]}
    >
      <View style={[styles.well, { backgroundColor: colors.surfaceSubtle }]}>
        <Icon
          size={icon.size - spacing.space1}
          strokeWidth={icon.strokeWidth}
          color={colors.textSecondary}
        />
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
        <Text
          numberOfLines={1}
          style={[
            value ? styles.value : styles.placeholder,
            { color: value ? colors.textPrimary : colors.textMuted },
          ]}
        >
          {value ?? placeholder}
        </Text>
        {errorText ? (
          <Text style={[styles.helper, { color: colors.error }]}>{errorText}</Text>
        ) : null}
      </View>
      {trailingLabel ? (
        <Text style={[styles.value, { color: colors.primary }]}>{trailingLabel}</Text>
      ) : null}
      {onPress ? (
        <Chevron
          size={icon.size - spacing.space2}
          strokeWidth={icon.strokeWidth}
          color={colors.textMuted}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
    borderRadius: radius.md,
  },
  // Export `w-9 h-9 rounded-xl`: 36 dp well.
  well: {
    width: spacing.space8 + spacing.space1,
    height: spacing.space8 + spacing.space1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // value would jump to the far edge in RTL (same as OccasionRow).
  text: {
    flex: 1,
    alignItems: 'flex-start',
  },
  label: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.caption.fontWeight,
  },
  value: {
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    lineHeight: typography.bodyStrong.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  placeholder: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  helper: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
});

export default FormSelector;
