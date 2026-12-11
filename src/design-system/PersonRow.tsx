import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { BalanceStatus } from '@/lib/balance';
import { formatAmount } from '@/lib/money';
import type { SyncState } from '@/services/local/accountStore';

import { Badge, SyncStateBadge, type BadgeTone } from './Badge';
import { Icon } from './Icon';
import { type ColorRole, createStyles, icon, radius, spacing, useColors } from './tokens';

/**
 * Canonical PersonRow (DESIGN.md §16, Stitch `persons_list_canonical`): circular person icon well +
 * name (+ optional caption line, the stored relationship — DA4) at the start; amount over the
 * balance badge at the end. Number only — no currency in rows; settled rows show a dash.
 * Sits inside a grouped surface; the parent draws the dividers.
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
  /** 004 record marker under the name/caption (DESIGN.md §43 Sync state). */
  syncState?: SyncState;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function PersonRow({
  name,
  caption,
  balanceMinor,
  status,
  syncState,
  onPress,
  accessibilityLabel,
}: PersonRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('common');
  const amount =
    status === 'settled' ? '-' : formatAmount(balanceMinor, i18n.language === 'en' ? 'en' : 'ar');
  const label = t(`balance.row.${status}`);
  const marker = syncState && syncState !== 'synced' ? t(`sync:marker.${syncState}`) : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ??
        [name, caption, status === 'settled' ? undefined : amount, label, marker]
          .filter(Boolean)
          .join(', ')
      }
      // Pressed tint = canvas (export `slate-50`); `surfaceSubtle` would hide the settled badge.
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={styles.leading}>
        <View style={[styles.well, { backgroundColor: colors.surfaceSubtle }]}>
          <Icon name="account" size={icon.size - spacing.space1} color={colors.textSecondary} />
        </View>
        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
            {name}
          </Text>
          {caption ? (
            <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
              {caption}
            </Text>
          ) : null}
          <SyncStateBadge state={syncState} />
        </View>
      </View>
      <View style={styles.balance}>
        <Text style={[styles.amount, { color: colors[amountRole[status]] }]}>{amount}</Text>
        <Badge label={label} tone={statusTone[status]} />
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
  // name would jump to the far edge in RTL.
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
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  balance: {
    alignItems: 'flex-end',
    gap: spacing.space1,
    flexShrink: 0,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountSmall.fontSize,
    fontWeight: t.typography.amountMedium.fontWeight,
    lineHeight: t.typography.amountSmall.lineHeight,
    fontVariant: ['tabular-nums'],
  },
}));

export default PersonRow;
