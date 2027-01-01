import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { useErrorInView } from './errorInView';
import { useGroupEdgeRadii } from './groupEdge';
import { Icon, type IconName } from './Icon';
import { useCentredLabel } from './opticalCentring';
import {
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared FormSelector (DESIGN.md §10): a grouped-form row drawn as a grouped `TextInput` is —
 * caption label above, then the icon beside the value (or a muted placeholder when nothing is
 * chosen), then the error text — with a direction-aware chevron at the end (Zaki, Jan 1: the rows
 * of one form look alike). The whole row is one button that opens the caller's picker (usually a
 * `BottomSheet`). Lives inside a `FormGroup`.
 */
export interface FormSelectorProps {
  label: string;
  value: string | null;
  placeholder: string;
  icon: IconName;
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
  icon: iconName,
  onPress,
  errorText,
  accessibilityHint,
  trailingLabel,
}: FormSelectorProps) {
  const styles = useStyles();
  const colors = useColors();
  const edgeRadii = useGroupEdgeRadii();
  const field = useErrorInView(errorText);
  const { i18n } = useTranslation();
  // Chevrons are directional: "forward" points left in RTL.
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  // The words beside the icon, lowered as `TextInput`'s are.
  const { typography } = useLanguageTokens();
  const centredValue = useCentredLabel(typography.bodyStrong.fontSize);
  const centredPlaceholder = useCentredLabel(typography.secondary.fontSize);

  return (
    <Pressable
      ref={field}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${label}, ${value ?? placeholder}`}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.row,
        edgeRadii,
        {
          backgroundColor: colors.surface,
          borderWidth: hairlineWidth,
          borderColor: errorText ? colors.error : pressed ? colors.focus : 'transparent',
        },
      ]}
    >
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
        <View style={styles.valueLine}>
          <Icon name={iconName} size={icon.size - spacing.space1} color={colors.textMuted} />
          <Text
            numberOfLines={1}
            style={[
              value ? styles.value : styles.placeholder,
              { color: value ? colors.textPrimary : colors.textMuted },
              value ? centredValue : centredPlaceholder,
            ]}
          >
            {value ?? placeholder}
          </Text>
        </View>
        {errorText ? (
          <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : null}
      </View>
      {trailingLabel ? (
        <Text style={[styles.value, centredValue, { color: colors.primary }]}>{trailingLabel}</Text>
      ) : null}
      {onPress ? (
        <Icon name={chevron} size={icon.size - spacing.space2} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
    borderRadius: radius.md,
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // value would jump to the far edge in RTL (same as OccasionRow).
  text: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  valueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  value: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  // Every field's placeholder is `secondary`, as `TextInput`'s; the line keeps the row's height.
  placeholder: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  helper: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
