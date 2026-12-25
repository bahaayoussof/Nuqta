import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { formatAmount } from '@/lib/money';
import { createStyles, icon, radius, spacing, useColors } from '@/theme/tokens';

import { OccasionCaption } from './OccasionCaption';

/**
 * Canonical OccasionRow (DESIGN.md §16): type icon well, title over the `type • date` caption, and
 * before a direction-aware chevron the occasion's total over the number of its transactions (Zaki's
 * drawing 8, Dec 25); neither when there are none. One pressable row inside a grouped surface; the
 * parent draws dividers.
 */
export interface OccasionRowProps {
  title: string;
  type: string;
  date: string | null;
  totalMinor: bigint;
  count: number;
  /** The count in words. */
  countLabel: string;
  icon: IconName;
  onPress: () => void;
  /** Coach-mark target: the total and the count; nothing without transactions. */
  totalRef?: Ref<ViewInstance>;
}

/** What the row's own paddings, the list's, the icon and the gaps take from the screen's width. */
const AROUND =
  2 * (spacing.space4 + spacing.space5) + spacing.space10 + spacing.space3 + spacing.space3;
const CHEVRON = icon.size - spacing.space2;
/** Widths at the normal text size: a digit of the total, the widest count, a full date. */
const DIGIT = 8;
const COUNT = 67;
const DATE = 80;

export function OccasionRow({
  title,
  type,
  date,
  totalMinor,
  count,
  countLabel,
  icon: iconName,
  onPress,
  totalRef,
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
      <View
        ref={totalRef}
        collapsable={false}
        style={stacked ? styles.totalUnder : styles.totalBeside}
      >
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
        type,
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
      <View style={styles.leading}>
        <View style={[styles.well, { backgroundColor: colors.surfaceSubtle }]}>
          <Icon name={iconName} size={icon.size - spacing.space1} color={colors.textSecondary} />
        </View>
        <View style={styles.identity}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          <OccasionCaption type={type} date={date} color={colors.textMuted} />
          {stacked ? total : null}
        </View>
      </View>
      <View style={styles.end}>
        {stacked ? null : total}
        <Icon name={chevron} size={CHEVRON} color={colors.textMuted} />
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
    paddingVertical: spacing.space4,
    paddingHorizontal: spacing.space5,
  },
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minWidth: 0,
  },
  well: {
    width: spacing.space10,
    height: spacing.space10,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // title would jump to the far edge in RTL.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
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
