import { useCallback, useState, type ReactNode } from 'react';
import { Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { textLiftEm } from '@/components/opticalCentring';
import { createStyles, icon, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

const DEFAULT_ICON_WIDTH = icon.size - spacing.space1;
/** The least room between the label and its control on one line; more whenever the row has it. */
const CONTROL_GAP = spacing.space2;

type MeasuredWidths = {
  inner?: number;
  icon?: number;
  label?: number;
  control?: number;
};

export interface PreferenceRowProps {
  icon: IconName;
  label: string;
  control: ReactNode;
}

/**
 * Adaptive Preferences row: measures the natural width of icon + label + control against the
 * card's inner width. Fits on one line → inline with the control at its natural width; does not
 * fit → stacked with icon + label on line 1 and the control on line 2 at the opposite edge.
 */
export function PreferenceRow({ icon: iconName, label, control }: PreferenceRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { fontFamily, typography } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  const [widths, setWidths] = useState<MeasuredWidths>({});
  const [labelMultiLine, setLabelMultiLine] = useState(false);

  const recordWidth = useCallback(
    (key: keyof MeasuredWidths) => (event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width;
      setWidths((prev) =>
        prev[key] !== undefined && Math.abs(prev[key] - next) <= 0.5
          ? prev
          : { ...prev, [key]: next },
      );
    },
    [],
  );

  const lineHeight = typography.bodyStrong.lineHeight * fontScale;
  const onLabelLayout = (event: LayoutChangeEvent) => {
    recordWidth('label')(event);
    setLabelMultiLine(event.nativeEvent.layout.height > lineHeight * 1.5);
  };

  const stacked =
    widths.inner !== undefined &&
    widths.label !== undefined &&
    widths.control !== undefined &&
    (widths.icon ?? DEFAULT_ICON_WIDTH) +
      spacing.space2 +
      widths.label +
      CONTROL_GAP +
      widths.control >
      widths.inner;

  const lift =
    stacked && labelMultiLine
      ? undefined
      : {
          transform: [
            {
              translateY: -typography.bodyStrong.fontSize * fontScale * textLiftEm(fontFamily),
            },
          ],
        };

  const iconEl = (
    <View style={lift} onLayout={recordWidth('icon')}>
      <Icon name={iconName} size={DEFAULT_ICON_WIDTH} color={colors.textSecondary} />
    </View>
  );

  const labelEl = (
    <Text
      style={[
        styles.label,
        stacked ? styles.labelStacked : styles.labelInline,
        { color: colors.textPrimary },
      ]}
      numberOfLines={stacked ? 2 : 1}
      onLayout={onLabelLayout}
    >
      {label}
    </Text>
  );

  const controlEl = (
    <View
      style={stacked ? styles.controlStacked : styles.controlInline}
      onLayout={recordWidth('control')}
    >
      {control}
    </View>
  );

  return (
    <View accessibilityRole="text" accessibilityLabel={label} style={styles.row}>
      <View style={styles.inner} onLayout={recordWidth('inner')}>
        {stacked ? (
          <View style={styles.stackedCol}>
            <View style={styles.headerGroup}>
              {iconEl}
              {labelEl}
            </View>
            {controlEl}
          </View>
        ) : (
          <View style={styles.inlineRow}>
            <View style={styles.headerGroup}>
              {iconEl}
              {labelEl}
            </View>
            {controlEl}
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    minHeight: 44,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
    justifyContent: 'center',
  },
  inner: {
    width: '100%',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: CONTROL_GAP,
  },
  stackedCol: {
    gap: spacing.space2,
  },
  headerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: '500',
  },
  labelInline: {
    flexShrink: 0,
  },
  labelStacked: {
    flexShrink: 1,
  },
  controlInline: {
    flexShrink: 0,
  },
  controlStacked: {
    flexShrink: 0,
    alignSelf: 'flex-end',
  },
}));
