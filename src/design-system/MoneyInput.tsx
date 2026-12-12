import { useState } from 'react';
import { Text, TextInput as RNTextInput, View } from 'react-native';

import { createStyles, elevation, radius, spacing, useColors, useElevationScheme } from './tokens';

/**
 * Canonical MoneyInput (DESIGN.md §14, Stitch `add_transaction`): small top label, large centered
 * amount with the smaller currency beside it, a subtle decorative circle entering from the top-end
 * corner, and a semantic helper under the amount. Received and paid share every dimension and
 * position — only the tone (`received` / `paid` tokens) and the helper text change. No permanent
 * colored border; focus adds a subtle ring. The value stays raw text (parsed on save).
 */
export interface MoneyInputProps {
  value: string;
  onChangeText: (text: string) => void;
  direction: 'RECEIVED' | 'PAID';
  error?: string;
  label: string;
  currency: string;
  helper: string;
}

export function MoneyInput({
  value,
  onChangeText,
  direction,
  error,
  label,
  currency,
  helper,
}: MoneyInputProps) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const [focused, setFocused] = useState(false);
  const tone = direction === 'RECEIVED' ? 'received' : 'paid';
  const toneSurface = direction === 'RECEIVED' ? 'receivedSurface' : 'paidSurface';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: focused ? colors.divider : 'transparent',
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
        },
      ]}
    >
      <View
        style={[styles.circle, { backgroundColor: colors[toneSurface] }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.amountLine}>
        <RNTextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={`${label}, ${currency}`}
          accessibilityHint={helper}
          style={[styles.amount, { color: colors.textPrimary }]}
        />
        <Text style={[styles.currency, { color: value ? colors.textPrimary : colors.textMuted }]}>
          {currency}
        </Text>
      </View>
      <Text style={[styles.helper, { color: colors[tone] }]}>{helper}</Text>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.helper, { color: colors.error }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const CIRCLE = spacing.space10 * 3;

const useStyles = createStyles((t) => ({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.space5,
    gap: spacing.space2,
    overflow: 'hidden',
    // Text children keep the language start edge (RTL, cerebrum bug-035).
    alignItems: 'flex-start',
  },
  circle: {
    position: 'absolute',
    top: -CIRCLE / 2,
    end: -CIRCLE / 2,
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  amountLine: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.space1,
  },
  amount: {
    minWidth: spacing.space10,
    padding: 0,
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountLarge.fontSize,
    fontWeight: t.typography.amountLarge.fontWeight,
    lineHeight: t.typography.amountLarge.lineHeight,
    fontVariant: ['tabular-nums'],
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
  helper: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default MoneyInput;
