import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { createStyles, hairlineWidth, icon, spacing, useColors } from './tokens';

/**
 * Shared OptionList (DESIGN.md §22, research R6): single-choice rows for a `CardSheet`, padded and
 * divided like the Home add sheet's rows — optional
 * leading icon, label, `Check` on the selected one. Each row is a radio with its selected state;
 * a tap calls `onSelect` (the caller applies and closes).
 */
export interface OptionListItem<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  /** Optional muted second line (005 person picker: relationship or phone). */
  caption?: string | null;
}

export interface OptionListProps<T extends string> {
  options: readonly OptionListItem<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
}

export function OptionList<T extends string>({ options, selected, onSelect }: OptionListProps<T>) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup">
      {options.map(({ value, label, icon: iconName, caption }, index) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="radio"
            accessibilityLabel={caption ? `${label}, ${caption}` : label}
            accessibilityState={{ selected: isSelected, checked: isSelected }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
              pressed && { backgroundColor: colors.surfaceSubtle },
            ]}
          >
            {iconName ? (
              <Icon
                name={iconName}
                size={icon.size - spacing.space1}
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
              <Icon name="check" size={icon.size - spacing.space1} color={colors.textPrimary} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minHeight: spacing.space10 + spacing.space1,
    padding: spacing.space4,
  },
  // `flex-start`: Text children keep the language start edge in RTL (bug-035).
  text: {
    flex: 1,
    alignItems: 'flex-start',
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  selectedLabel: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));

export default OptionList;
