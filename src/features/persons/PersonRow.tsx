import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { BalanceStatus } from '@/lib/balance';
import { formatAmount } from '@/lib/money';

import type { BadgeTone } from '@/components/Badge';
import { Bone } from '@/components/Skeleton';
import {
  type ColorRole,
  createStyles,
  elevation,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/**
 * Person card row: standalone surface card per person with name (+ optional relationship caption)
 * at the start, vertically centered amount at the end (no status chip; dash when settled), and a
 * logical-start vertical status rail colored by balance state.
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

export interface PersonRowProps {
  name: string;
  /** Secondary caption line under the name; omitted when empty. */
  caption?: string | null;
  /** Derived balance (005: exact `bigint`, never converted to `number`). */
  balanceMinor: bigint;
  status: BalanceStatus;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function PersonRow({
  name,
  caption,
  balanceMinor,
  status,
  onPress,
  accessibilityLabel,
}: PersonRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const elevationScheme = useElevationScheme();
  const shadow = elevation.elevation1[elevationScheme];
  const { t, i18n } = useTranslation('common');
  const amount =
    status === 'settled' ? '-' : formatAmount(balanceMinor, i18n.language === 'en' ? 'en' : 'ar');
  const currencyLabel = t('currency.EGP');
  const label = t(`balance.row.${status}`);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ??
        [name, caption, status === 'settled' ? undefined : amount, label].filter(Boolean).join(', ')
      }
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceSubtle : colors.surface,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
        },
      ]}
    >
      <View style={styles.identity}>
        <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        {caption ? (
          <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </View>
      <View style={styles.balance}>
        <View style={styles.amountLine}>
          <Text style={[styles.amount, { color: colors[amountRole[status]] }]}>{amount}</Text>
          {status !== 'settled' ? (
            <Text style={[styles.currency, { color: colors[amountRole[status]] }]}>
              {currencyLabel}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Widths of the name's bone, row by row. */
const NAME_WIDTHS = [121, 95, 141, 85, 105];

/** A `PersonRow` not read yet. */
export function PersonRowSkeleton({ index }: { index: number }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.row, { backgroundColor: colors.surface }]}>
      <View style={styles.identity}>
        <Bone width={NAME_WIDTHS[index % NAME_WIDTHS.length]} height={13} line={22} />
        <Bone width={66} height={10} line={16} />
      </View>
      <Bone width={52} height={13} />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
    minHeight: 66,
    borderRadius: radius.md,
    marginBottom: spacing.space2,
    paddingVertical: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // name would jump to the far edge in RTL.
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
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  balance: {
    alignItems: 'flex-end',
    justifyContent: 'center',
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
