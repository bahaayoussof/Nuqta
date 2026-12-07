import { Check, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fontFamily, icon, spacing, typography, useColors } from './tokens';

/**
 * Shared OptionList (DESIGN.md §22, research R6): single-choice rows for a `BottomSheet` — optional
 * leading icon, label, `Check` on the selected one. Each row is a radio with its selected state;
 * a tap calls `onSelect` (the caller applies and closes).
 */
export interface OptionListItem<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** Optional muted second line (005 person picker: relationship or phone). */
  caption?: string | null;
}

export interface OptionListProps<T extends string> {
  options: readonly OptionListItem<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
}

export function OptionList<T extends string>({ options, selected, onSelect }: OptionListProps<T>) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup">
      {options.map(({ value, label, icon: Icon, caption }) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="radio"
            accessibilityLabel={caption ? `${label}, ${caption}` : label}
            accessibilityState={{ selected: isSelected, checked: isSelected }}
            // Pressed tint = canvas, as the list rows (PersonRow lesson).
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
          >
            {Icon ? (
              <Icon
                size={icon.size - spacing.space1}
                strokeWidth={icon.strokeWidth}
                color={colors.textSecondary}
              />
            ) : null}
            <View style={styles.text}>
              <Text
                style={[
                  styles.label,
                  isSelected && styles.selectedLabel,
                  { color: colors.textPrimary },
                ]}
              >
                {label}
              </Text>
              {caption ? (
                <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
                  {caption}
                </Text>
              ) : null}
            </View>
            {isSelected ? (
              <Check
                size={icon.size - spacing.space1}
                strokeWidth={icon.strokeWidth}
                color={colors.textPrimary}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minHeight: spacing.space10 + spacing.space1,
    paddingVertical: spacing.space3,
    paddingHorizontal: spacing.space1,
  },
  // `flex-start`: Text children keep the language start edge in RTL (bug-035).
  text: {
    flex: 1,
    alignItems: 'flex-start',
  },
  label: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  selectedLabel: {
    fontWeight: typography.bodyStrong.fontWeight,
  },
});

export default OptionList;
