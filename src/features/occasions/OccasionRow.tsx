import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { formatAmount } from '@/lib/money';
import { createStyles, icon, spacing, useColors } from '@/theme/tokens';

import { Bone } from '@/components/Skeleton';

/**
 * Canonical OccasionRow (DESIGN.md §16): title over its date, when it has one, and before a
 * direction-aware chevron the occasion's total over the number of its transactions (Zaki's drawing
 * 8, Dec 25); neither when there are none. No type icon: that is on the card on top only. One
 * pressable row inside a grouped surface; the parent draws dividers.
 */
export interface OccasionRowProps {
  title: string;
  date: string | null;
  totalMinor: bigint;
  count: number;
  /** The count in words. */
  countLabel: string;
  onPress: () => void;
}

/** What the row's own paddings, the list's and the gap take from the screen's width. */
const AROUND = 2 * (spacing.space4 + spacing.space5) + spacing.space3;
const CHEVRON = icon.size - spacing.space2;
/** Widths at the normal text size: a digit of the total, the widest count, a full date. */
const DIGIT = 8;
const COUNT = 67;
const DATE = 80;

export function OccasionRow({
  title,
  date,
  totalMinor,
  count,
  countLabel,
  onPress,
}: OccasionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('occasions');
  const { width, fontScale } = useWindowDimensions();
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  const amount = formatAmount(totalMinor, i18n.language === 'en' ? 'en' : 'ar');

  // The total goes under the date when beside it the date would not fit on one line.
  const endWidth = Math.max(amount.length * DIGIT, COUNT) * fontScale + spacing.space2 + CHEVRON;
  const stacked = width - AROUND - endWidth < DATE * fontScale;
  const total =
    count > 0 ? (
      <View style={stacked ? styles.totalUnder : styles.totalBeside}>
        <Text style={[styles.amount, { color: colors.textPrimary }]}>{amount}</Text>
        <Text style={[styles.count, { color: colors.textMuted }]}>{countLabel}</Text>
      </View>
    ) : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        date,
        ...(count > 0
          ? [`${t('details.totalLabel')} ${amount} ${t('common:currency.EGP')}`, countLabel]
          : [t('history.empty.title')]),
      ]
        .filter(Boolean)
        .join(', ')}
      // Pressed tint = canvas (export `slate-50`), as PersonRow.
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={styles.identity}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {date ? <Text style={[styles.date, { color: colors.textMuted }]}>{date}</Text> : null}
        {stacked ? total : null}
      </View>
      <View style={styles.end}>
        {stacked ? null : total}
        <Icon name={chevron} size={CHEVRON} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

/** Widths of the title's bone, row by row. */
const TITLE_WIDTHS = [121, 93, 140, 84, 112];

/** An `OccasionRow` not read yet; its chevron is already there. */
export function OccasionRowSkeleton({ index }: { index: number }) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  return (
    <View style={styles.row}>
      <View style={styles.identity}>
        <Bone width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]} height={13} line={22} />
        <Bone width={84} height={10} line={16} />
      </View>
      <View style={styles.end}>
        <View style={styles.totalBeside}>
          <Bone width={52} height={13} line={20} />
          <Bone width={42} height={10} line={16} />
        </View>
        <Icon
          name={i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight'}
          size={CHEVRON}
          color={colors.textMuted}
        />
      </View>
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
    paddingHorizontal: spacing.space5,
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // title would jump to the far edge in RTL.
  identity: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  date: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    flexShrink: 0,
  },
  totalBeside: {
    alignItems: 'flex-end',
  },
  totalUnder: {
    marginTop: spacing.space1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.space2,
  },
  amount: {
    fontFamily: t.fontFamily,
    ...t.typography.amountSmall,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  count: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
