import { Pressable, Text, View } from 'react-native';

import { useCentredLabel } from './opticalCentring';
import {
  type ColorRole,
  createStyles,
  elevation,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared SegmentedControl (DESIGN.md §13, Stitch `filter_bottom_sheet_canonical`): one
 * `surfaceSubtle` track, equal segments, the selected one raised on `surface`. An optional status
 * dot never carries meaning alone — the label does.
 */
interface SegmentOption<T extends string> {
  value: T;
  label: string;
  dot?: ColorRole;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  accessibilityLabel?: string;
  /**
   * `compact` (010 Settings appearance row, export `settings_simplified`): segments sized to their
   * text, 32 px tall track, 12 px label kept at design size at every font scale (owner: the row
   * stays on one line); touch targets still reach 44 through hitSlop. Default
   * (equal-width, 44 px segments) is unchanged for every other use.
   */
  size?: 'default' | 'compact';
  /** Defaults to `true` for `default` and `false` for `compact` to preserve existing callers. */
  allowFontScaling?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  selected,
  onSelect,
  accessibilityLabel,
  size = 'default',
  allowFontScaling,
}: SegmentedControlProps<T>) {
  const styles = useStyles();
  const compact = size === 'compact';
  const scalesWithFont = allowFontScaling ?? !compact;
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const { caption, secondary } = useLanguageTokens().typography;
  const centred = useCentredLabel(
    compact ? caption.fontSize + 1 : secondary.fontSize,
    scalesWithFont,
  );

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
            hitSlop={compact ? COMPACT_HIT_SLOP : undefined}
            style={[
              styles.segment,
              compact && styles.segmentCompact,
              isSelected && { backgroundColor: colors.surface, ...shadow },
            ]}
          >
            {dot ? <View style={[styles.dot, { backgroundColor: colors[dot] }]} /> : null}
            <Text
              numberOfLines={1}
              allowFontScaling={scalesWithFont}
              style={[
                styles.label,
                compact && styles.labelCompact,
                centred,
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

// Export `px-2.5 py-1 text-xs`, with 8 at the sides so that the Appearance row stays on one line on a
// 360 dp phone in English (Zaki, Dec 25). 24 px segment + 10 + 10 hitSlop = 44 touch target; at the
// sides each segment takes its half of the gap to the next.
const COMPACT_HIT_SLOP = {
  top: spacing.space2 + 2,
  bottom: spacing.space2 + 2,
  left: spacing.space1 / 2,
  right: spacing.space1 / 2,
};

const useStyles = createStyles((t) => ({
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
  segmentCompact: {
    flex: 0,
    minHeight: 0,
    paddingHorizontal: spacing.space2,
    paddingVertical: spacing.space1,
  },
  dot: {
    width: spacing.space2 - 2,
    height: spacing.space2 - 2,
    borderRadius: radius.full,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
  labelCompact: {
    fontSize: t.typography.caption.fontSize + 1,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
