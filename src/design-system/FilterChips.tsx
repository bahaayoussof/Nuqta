import { Pressable, Text, View } from 'react-native';

import {
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared FilterChips (DESIGN.md §20, Stitch `persons_list_canonical`): pill-shaped quick filters,
 * exactly one selected (`primary`), the rest `surface` with subtle elevation. Labels may carry a
 * derived count, e.g. `الكل (18)`.
 */
// ponytail: wraps instead of the export's horizontal scroll — RN's horizontal ScrollView ignores
// the app-language RTL direction; switch to a ScrollView if a screen ever needs many chips.
export interface FilterChipOption<T extends string> {
  value: T;
  label: string;
}

export interface FilterChipsProps<T extends string> {
  options: FilterChipOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
}

export function FilterChips<T extends string>({
  options,
  selected,
  onSelect,
}: FilterChipsProps<T>) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const shadow = elevation.elevation1[scheme];

  return (
    <View style={styles.row}>
      {options.map(({ value, label }) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            hitSlop={spacing.space1}
            style={[
              styles.chip,
              isSelected
                ? { backgroundColor: colors.primary }
                : scheme === 'light'
                  ? {
                      backgroundColor: colors.surfaceSubtle,
                      borderWidth: hairlineWidth,
                      borderColor: colors.borderDefault,
                    }
                  : { backgroundColor: colors.surface, ...shadow },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: isSelected ? colors.primaryText : colors.textSecondary },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.space2,
  },
  chip: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space1,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
}));

export default FilterChips;
