import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { BalanceStatus } from '@/lib/balance';
import { formatAmount } from '@/lib/money';
import type { SyncState } from '@/services/local/accountStore';

import { SyncStateBadge, type BadgeTone } from './Badge';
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
  const elevationScheme = useElevationScheme();
  const shadow = elevation.elevation1[elevationScheme];
  const { t, i18n } = useTranslation('common');
  const amount =
    status === 'settled' ? '-' : formatAmount(balanceMinor, i18n.language === 'en' ? 'en' : 'ar');
  const label = t(`balance.row.${status}`);
  const marker = syncState && syncState !== 'synced' ? t(`sync:marker.${syncState}`) : null;
  const railColor =
    status === 'negative'
      ? colors.received
      : status === 'positive'
        ? colors.paid
        : elevationScheme === 'dark'
          ? '#2A3444'
          : colors.borderStrong;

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
        <SyncStateBadge state={syncState} />
      </View>
      <View style={styles.balance}>
        <Text style={[styles.amount, { color: colors[amountRole[status]] }]}>{amount}</Text>
      </View>
      <View pointerEvents="none" style={[styles.rail, { backgroundColor: railColor }]} />
    </Pressable>
  );
}

const RAIL_WIDTH = 4;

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
    paddingStart: spacing.space6,
    paddingEnd: spacing.space4,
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
  rail: {
    position: 'absolute',
    start: spacing.space2,
    top: spacing.space3,
    bottom: spacing.space3,
    width: RAIL_WIDTH,
    borderRadius: RAIL_WIDTH / 2,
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
