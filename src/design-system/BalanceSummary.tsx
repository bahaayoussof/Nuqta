import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { BalanceStatus } from '@/lib/balance';
import { formatAmount } from '@/lib/money';

import { Badge, type BadgeTone } from './Badge';
import {
  type ColorRole,
  createStyles,
  elevation,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Canonical balance summary of Person Details (DESIGN.md §17, Stitch `person_details_canonical`):
 * start-edge label, large centered amount colored by status with a smaller currency in the same color after
 * it on the same baseline, and the summary badge below. The amount is never repeated in the
 * badge. No decorative blob (§17). The balance is derived by the caller, never stored.
 */
// 005 FR-030: positive = the user owes the person → red `paid`; negative = owed to the user → green.
export const statusTone: Record<BalanceStatus, BadgeTone> = {
  positive: 'paid',
  negative: 'received',
  settled: 'neutral',
};

export const amountRole: Record<BalanceStatus, ColorRole> = {
  positive: 'paid',
  negative: 'received',
  settled: 'textMuted',
};

export interface BalanceSummaryProps {
  /** Derived balance (005: exact `bigint`, never converted to `number`). */
  balanceMinor: bigint;
  status: BalanceStatus;
  /** Localized currency label, e.g. `ج.م`. */
  currencyLabel: string;
}

export function BalanceSummary({ balanceMinor, status, currencyLabel }: BalanceSummaryProps) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const { t, i18n } = useTranslation('common');
  const amount = formatAmount(balanceMinor, i18n.language === 'en' ? 'en' : 'ar');
  const label = t(`balance.summary.${status}`);

  return (
    <View
      accessible
      accessibilityLabel={`${t('balance.summaryTitle')}, ${amount} ${currencyLabel}, ${label}`}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
        },
      ]}
    >
      <Text style={[styles.title, { color: colors.textSecondary }]}>
        {t('balance.summaryTitle')}
      </Text>
      <View style={styles.amountLine}>
        <Text style={[styles.amount, { color: colors[amountRole[status]] }]}>{amount}</Text>
        <Text style={[styles.currency, { color: colors[amountRole[status]] }]}>{currencyLabel}</Text>
      </View>
      <Badge label={label} tone={statusTone[status]} size="summary" />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  card: {
    borderRadius: radius.lg,
    padding: spacing.space5,
    gap: spacing.space3,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  amountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.space1,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountLarge.fontSize,
    fontWeight: t.typography.amountLarge.fontWeight,
    lineHeight: t.typography.amountLarge.lineHeight,
    letterSpacing: t.typography.amountLarge.letterSpacing,
    fontVariant: ['tabular-nums'],
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default BalanceSummary;
