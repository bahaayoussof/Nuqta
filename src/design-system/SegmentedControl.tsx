import { Pressable, StyleSheet, Text, View } from 'react-native';

import { appLanguage } from '@/i18n';

import {
  elevation,
  fontFamily,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
  type ColorRole,
} from './tokens';

/**
 * Shared SegmentedControl (DESIGN.md §13, Stitch `filter_bottom_sheet_canonical`): one
 * `surfaceSubtle` track, equal segments, the selected one raised on `surface`. An optional status
 * dot never carries meaning alone — the label does.
 */
export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  dot?: ColorRole;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  accessibilityLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  selected,
  onSelect,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: colors.surfaceSubtle }]}
    >
      {options.map(({ value, label, dot }) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            style={[styles.segment, isSelected && { backgroundColor: colors.surface, ...shadow }]}
          >
            {dot ? <View style={[styles.dot, { backgroundColor: colors[dot] }]} /> : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: isSelected ? colors.textPrimary : colors.textSecondary },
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

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.space1,
    padding: spacing.space1,
    borderRadius: radius.md,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space1,
    minHeight: 44,
    borderRadius: radius.DEFAULT,
  },
  dot: {
    width: spacing.space2 - 2,
    height: spacing.space2 - 2,
    borderRadius: radius.full,
  },
  label: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
    fontWeight: appLanguage === 'ar' ? typography.headline.fontWeight : typography.title.fontWeight,
  },
});

export default SegmentedControl;
