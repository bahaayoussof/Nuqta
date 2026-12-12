import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { CashFlowDirection } from '@/features/home/cashFlow';
import { formatAmount } from '@/lib/money';

import { Icon, type IconName } from './Icon';
import {
  type ColorRole,
  createStyles,
  elevation,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Home summary card (008, contracts §4): net headline in the who-owes-whom direction with the
 * wallet tile, then received and paid tiles. The amount is absolute (no sign); color and the
 * direction label carry the meaning. Settled shows no number at all. Labels come from the caller.
 */
const netRole: Record<CashFlowDirection, ColorRole> = {
  userOwes: 'paid',
  owedToUser: 'received',
  settled: 'neutral',
};

export interface CashFlowSummaryProps {
  title: string;
  receivedLabel: string;
  paidLabel: string;
  receivedMinor: bigint;
  paidMinor: bigint;
  netMinor: bigint;
  direction: CashFlowDirection;
  directionLabel: string;
  currencyLabel: string;
}

export function CashFlowSummary({
  title,
  receivedLabel,
  paidLabel,
  receivedMinor,
  paidMinor,
  netMinor,
  direction,
  directionLabel,
  currencyLabel,
}: CashFlowSummaryProps) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const { i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const settled = direction === 'settled';
  const net = formatAmount(netMinor, language);
  const role = netRole[direction];

  return (
    <View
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
      <View
        accessible
        accessibilityLabel={
          settled
            ? `${title}, ${directionLabel}`
            : `${title}, ${net} ${currencyLabel}, ${directionLabel}`
        }
        style={styles.headline}
      >
        <View style={styles.headlineText}>
          <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
          {settled ? null : (
            <View style={styles.amountLine}>
              <Text style={[styles.amount, { color: colors[role] }]}>{net}</Text>
              <Text style={[styles.currency, { color: colors[role] }]}>{currencyLabel}</Text>
            </View>
          )}
          <Text
            style={[settled ? styles.settledLabel : styles.directionLabel, { color: colors[role] }]}
          >
            {directionLabel}
          </Text>
        </View>
        <View style={[styles.iconTile, { backgroundColor: colors.surfaceSubtle }]}>
          <Icon name="wallet" size={icon.size} color={colors.textPrimary} />
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.divider }]} />
      <View style={styles.tiles}>
        <Tile
          icon="arrowDown"
          label={receivedLabel}
          amount={formatAmount(receivedMinor, language)}
          currencyLabel={currencyLabel}
          tone="received"
          surface="receivedSurface"
        />
        <Tile
          icon="arrowUp"
          label={paidLabel}
          amount={formatAmount(paidMinor, language)}
          currencyLabel={currencyLabel}
          tone="paid"
          surface="paidSurface"
        />
      </View>
    </View>
  );
}

function Tile({
  icon: iconName,
  label,
  amount,
  currencyLabel,
  tone,
  surface,
}: {
  icon: IconName;
  label: string;
  amount: string;
  currencyLabel: string;
  tone: ColorRole;
  surface: ColorRole;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    // Export: neutral tile (`bg-slate-50/80`); the series color lives only in the arrow circle.
    <View
      accessible
      accessibilityLabel={`${label}, ${amount} ${currencyLabel}`}
      style={[styles.tile, { backgroundColor: colors.neutralSurface }]}
    >
      {/* Export: label at the start edge, arrow circle at the end edge (left in Arabic). */}
      <View style={styles.tileLabelLine}>
        <Text style={[styles.tileLabel, { color: colors.neutral }]}>{label}</Text>
        <View style={[styles.arrowCircle, { backgroundColor: colors[surface] }]}>
          <Icon name={iconName} size={15} color={colors[tone]} />
        </View>
      </View>
      <View style={styles.amountLine}>
        <Text style={[styles.tileAmount, { color: colors.textPrimary }]}>{amount}</Text>
        <Text style={[styles.tileCurrency, { color: colors.textPrimary }]}>{currencyLabel}</Text>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  card: {
    borderRadius: radius.lg,
    padding: spacing.space5,
    gap: spacing.space4,
  },
  headline: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space3,
  },
  // Start-edge Text column (cerebrum bug-035: parent alignItems, not textAlign).
  headlineText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  amountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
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
  directionLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
  settledLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    fontWeight: t.typography.headline.fontWeight,
    lineHeight: t.typography.headline.lineHeight,
  },
  iconTile: {
    width: icon.size + spacing.space6,
    height: icon.size + spacing.space6,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  tile: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.space3,
    alignItems: 'flex-start',
  },
  // Export: flex items-center justify-between mb-1.5.
  tileLabelLine: {
    marginBottom: 6,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space1,
  },
  // Export: `border-b border-slate-100` inside the card's `p-4` → 16px from the card edges. The
  // card pads space5, so pull the line out by the difference.
  divider: {
    height: hairlineWidth,
    marginHorizontal: spacing.space4 - spacing.space5,
  },
  // Export tile label: text-xs font-semibold text-slate-500.
  tileLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: 16,
  },
  // Export: w-6 h-6 rounded-full, glyph text-[15px].
  arrowCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Export tile amount: text-lg font-extrabold text-slate-900.
  tileAmount: {
    fontFamily: t.fontFamily,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  // Export: text-xs font-bold text-slate-500.
  tileCurrency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default CashFlowSummary;
