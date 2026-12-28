import { Pressable, Text, View } from 'react-native';

import { useCentredLabel } from './opticalCentring';
import {
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared FilterChips (DESIGN.md §20, Stitch `persons_list_canonical`): pill-shaped quick filters,
 * exactly one selected (`primary`), the rest `surface` with subtle elevation. Labels may carry a
 * derived count, e.g. `الكل (18)`.
 */
// ponytail: wraps instead of the export's horizontal scroll — RN's horizontal ScrollView ignores
// the app-language RTL direction; switch to a ScrollView if a screen ever needs many chips.
interface FilterChipOption<T extends string> {
  value: T;
  label: string;
  /** Nothing behind it: faded and can't be pressed, unless it's the one selected. */
  disabled?: boolean;
}

export interface FilterChipsProps<T extends string> {
  options: FilterChipOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
}

/** A 32 px chip + 6 + 6 = a 44 px touch target; 4 at the sides, half the gap between two chips. */
const CHIP_HIT_SLOP = { top: 6, bottom: 6, left: spacing.space1, right: spacing.space1 };

export function FilterChips<T extends string>({
  options,
  selected,
  onSelect,
}: FilterChipsProps<T>) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const shadow = elevation.elevation1[scheme];
  const centred = useCentredLabel(useLanguageTokens().typography.caption.fontSize);

  return (
    <View style={styles.row}>
      {options.map(({ value, label, disabled }) => {
        const isSelected = value === selected;
        const off = Boolean(disabled) && !isSelected;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled: off }}
            disabled={off}
            hitSlop={CHIP_HIT_SLOP}
            style={[
              styles.chip,
              off && styles.off,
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
                centred,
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
  off: { opacity: 0.45 },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
}));
