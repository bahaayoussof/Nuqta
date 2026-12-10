import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';
import type { SyncState } from '@/services/local/accountStore';

import { Badge, SyncStateBadge } from './Badge';
import { createStyles, spacing, useColors } from './tokens';

/**
 * Canonical TransactionRow (DESIGN.md §15, Stitch `transactions_list_canonical`): person name and
 * the metadata line `occasion • date` (occasion omitted when none) at the start; amount over the
 * direction badge at the end (`استلمت` green / `دفعت` red — direction, never balance). Number only,
 * as PersonRow. Same row everywhere (list, Person Details, Occasion Details); the parent groups
 * rows and draws the dividers.
 */
export interface TransactionRowProps {
  personName: string;
  amountMinor: number;
  direction: 'RECEIVED' | 'PAID';
  occasionTitle?: string | null;
  /** `YYYY-MM-DD`. */
  date: string;
  syncState?: SyncState;
  onPress?: () => void;
}

export function TransactionRow({
  personName,
  amountMinor,
  direction,
  occasionTitle,
  date,
  syncState,
  onPress,
}: TransactionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('transactions');
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const amount = formatAmount(amountMinor, language);
  const tone = direction === 'RECEIVED' ? 'received' : 'paid';
  const label = t(direction === 'RECEIVED' ? 'direction.received' : 'direction.paid');
  const meta = [occasionTitle, formatCalendarDate(date, i18n.language)].filter(Boolean).join(' • ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={[personName, meta, amount, label].join(', ')}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={styles.identity}>
        <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
          {personName}
        </Text>
        <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
          {meta}
        </Text>
        <SyncStateBadge state={syncState} />
      </View>
      <View style={styles.amountBlock}>
        <Text style={[styles.amount, { color: colors[tone] }]}>{amount}</Text>
        <Badge label={label} tone={tone} />
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  // `flex-start`: a stretched Text would align by its first strong character in RTL.
  identity: {
    flexShrink: 1,
    alignItems: 'flex-start',
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  meta: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  amountBlock: {
    alignItems: 'flex-end',
    gap: spacing.space1,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountSmall.fontSize,
    fontWeight: t.typography.amountMedium.fontWeight,
    lineHeight: t.typography.amountSmall.lineHeight,
    fontVariant: ['tabular-nums'],
  },
}));

export default TransactionRow;
