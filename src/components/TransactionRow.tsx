import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { joinIsolated } from '@/lib/bidi';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';

import { Icon } from './Icon';
import { Bone } from './Skeleton';
import {
  createStyles,
  elevation,
  icon,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/**
 * Canonical TransactionRow (DESIGN.md §15, Stitch `transactions_list_canonical`): direction arrow
 * icon (`arrowDown` green received / `arrowUp` red paid) in a 40dp slot, person name and
 * metadata line `occasion • date` (occasion omitted when none) at the start; single-line amount
 * vertically centered at the end (`received` green / `paid` red). Number only, as PersonRow; zero
 * amounts show a dash. Same row everywhere (list, Person Details, Occasion Details); the parent
 * groups rows and draws the dividers.
 */
export interface TransactionRowProps {
  personName: string;
  amountMinor: number;
  direction: 'RECEIVED' | 'PAID';
  occasionTitle?: string | null;
  /** `YYYY-MM-DD`. */
  date: string;
  /** `'card'` renders a standalone card with a start status rail (Transactions list); `'grouped'` sits inside `GroupedRow`. */
  variant?: 'grouped' | 'card';
  onPress?: () => void;
}

export function TransactionRow({
  personName,
  amountMinor,
  direction,
  occasionTitle,
  date,
  variant = 'grouped',
  onPress,
}: TransactionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const elevationScheme = useElevationScheme();
  const shadow = elevation.elevation1[elevationScheme];
  const { t, i18n } = useTranslation('transactions');
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const amount = amountMinor === 0 ? '-' : formatAmount(amountMinor, language);
  const currencyLabel = t('common:currency.EGP');
  const isReceived = direction === 'RECEIVED';
  const tone = isReceived ? 'received' : 'paid';
  const dirIcon = isReceived ? 'arrowDown' : 'arrowUp';
  const arrowRotation = i18n.dir() === 'rtl' ? '45deg' : '-45deg';
  const label = t(isReceived ? 'direction.received' : 'direction.paid');
  const metaParts = [occasionTitle, formatCalendarDate(date, i18n.language)];
  const meta = metaParts.filter(Boolean).join(' • ');
  // Shown with each part isolated: a Latin occasion title must not reorder the Arabic date.
  const metaShown = joinIsolated(metaParts, i18n.dir() === 'rtl' ? 'rtl' : 'ltr');
  const isCard = variant === 'card';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={[personName, meta, amountMinor === 0 ? undefined : amount, label]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.row,
        isCard
          ? [
              styles.card,
              {
                backgroundColor: pressed ? colors.surfaceSubtle : colors.surface,
                shadowColor: shadow.shadowColor,
                shadowOffset: shadow.shadowOffset,
                shadowOpacity: shadow.shadowOpacity,
                shadowRadius: shadow.shadowRadius,
                elevation: shadow.elevation,
              },
            ]
          : pressed && { backgroundColor: colors.background },
      ]}
    >
      <View style={styles.leading}>
        <View style={[styles.well, { transform: [{ rotate: arrowRotation }] }]}>
          <Icon name={dirIcon} size={icon.size - spacing.space1} color={colors[tone]} />
        </View>
        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
            {personName}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
            {metaShown}
          </Text>
        </View>
      </View>
      <View style={styles.amountBlock}>
        <View style={styles.amountLine}>
          <Text style={[styles.amount, { color: colors.textPrimary }]}>{amount}</Text>
          {amountMinor !== 0 ? (
            <Text style={[styles.currency, { color: colors.textMuted }]}>{currencyLabel}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Widths of the name's bone, row by row, so a list does not look ruled. */
const NAME_WIDTHS = [121, 95, 141, 105, 125];

/** A `TransactionRow` not read yet; `'card'` draws the Transactions list's card around it. */
export function TransactionRowSkeleton({
  index,
  variant = 'grouped',
}: {
  index: number;
  variant?: 'grouped' | 'card';
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={[styles.row, variant === 'card' && [styles.card, { backgroundColor: colors.surface }]]}
    >
      <View style={styles.leading}>
        <Bone width={spacing.space6} height={spacing.space6} radius={radius.DEFAULT} />
        <View style={styles.identity}>
          <Bone width={NAME_WIDTHS[index % NAME_WIDTHS.length]} height={13} line={22} />
          <Bone width={70} height={10} line={16} />
        </View>
      </View>
      <Bone width={58} height={13} />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
    paddingVertical: spacing.space4,
    paddingHorizontal: spacing.space4,
  },
  card: {
    minHeight: 66,
    borderRadius: radius.md,
    marginBottom: spacing.space2,
    paddingVertical: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    minWidth: 0,
  },
  well: {
    width: spacing.space6,
    height: spacing.space6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // `flex-start`: a stretched Text would align by its first strong character in RTL.
  identity: {
    flex: 1,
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
    flexShrink: 0,
  },
  amountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.space1,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountSmall.fontSize,
    fontWeight: t.typography.amountMedium.fontWeight,
    lineHeight: t.typography.amountSmall.lineHeight,
    fontVariant: ['tabular-nums'],
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
