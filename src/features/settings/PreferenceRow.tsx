import { useCallback, useState, type ReactNode } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { useCentredLabel } from '@/components/opticalCentring';
import { createStyles, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

/** The least room between the label and its control on one line; more whenever the row has it. */
const CONTROL_GAP = spacing.space2;

type MeasuredWidths = {
  inner?: number;
  label?: number;
  control?: number;
};

export interface PreferenceRowProps {
  label: string;
  control: ReactNode;
}

/**
 * Adaptive Preferences row: measures the natural width of label + control against the card's
 * inner width. Fits on one line → inline with the control at its natural width; does not fit →
 * stacked with the label on line 1 and the control on line 2 at the opposite edge.
 */
export function PreferenceRow({ label, control }: PreferenceRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { typography } = useLanguageTokens();
  // Tajawal draws its words high: lowered to the middle of the row, beside the control.
  const centred = useCentredLabel(typography.bodyStrong.fontSize);
  const [widths, setWidths] = useState<MeasuredWidths>({});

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

  const stacked =
    widths.inner !== undefined &&
    widths.label !== undefined &&
    widths.control !== undefined &&
    widths.label + CONTROL_GAP + widths.control > widths.inner;

  const labelEl = (
    <Text
      style={[
        styles.label,
        stacked ? styles.labelStacked : styles.labelInline,
        centred,
        { color: colors.textPrimary },
      ]}
      numberOfLines={stacked ? 2 : 1}
      onLayout={recordWidth('label')}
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
        <View style={stacked ? styles.stackedCol : styles.inlineRow}>
          {labelEl}
          {controlEl}
        </View>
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
  // `flex-start`: the label keeps its own width (it is what `stacked` measures), and RTL start
  // alignment follows the app language (bug-035).
  stackedCol: {
    alignItems: 'flex-start',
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
