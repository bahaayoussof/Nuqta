import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { createStyles, radius, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { OptionList } from './OptionList';
import { useCentredLabel } from './opticalCentring';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  /** Shown at the row's end; derived, never stored. */
  count: number;
  /** Nothing behind it: faded and can't be picked, unless it's the one selected. */
  disabled?: boolean;
}

export interface FilterSheetProps<T extends string> {
  visible: boolean;
  options: readonly FilterOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/**
 * Every list's filter (Zaki, Dec 30, 189-filter-sheet.png): one row per choice with its count and a
 * tick on the one in use. A tap applies it and closes.
 */
export function FilterSheet<T extends string>({
  visible,
  options,
  selected,
  onSelect,
  onClose,
}: FilterSheetProps<T>) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      visible={visible}
      title={t('common:filter.title')}
      closeAccessibilityLabel={t('transactions:form.close')}
      onClose={onClose}
    >
      <OptionList
        options={options.map((o) => ({ ...o, disabled: o.disabled && o.value !== selected }))}
        selected={selected}
        onSelect={(value) => {
          onSelect(value);
          onClose();
        }}
      />
    </BottomSheet>
  );
}

/** The filter in use, shown on the screen; a tap takes it off. */
export function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const centred = useCentredLabel(useLanguageTokens().typography.caption.fontSize);
  return (
    <Pressable
      testID="filter-pill"
      accessibilityRole="button"
      accessibilityLabel={t('common:filter.clear', { name: label })}
      hitSlop={{ top: spacing.space2, bottom: spacing.space2 }}
      onPress={onClear}
      style={[styles.pill, { backgroundColor: colors.primary }]}
    >
      <Text style={[styles.label, centred, { color: colors.primaryText }]}>{label}</Text>
      <Icon name="close" size={spacing.space3 + 2} color={colors.primaryText} />
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    minHeight: spacing.space8,
    borderRadius: radius.full,
    paddingHorizontal: spacing.space3,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
}));
