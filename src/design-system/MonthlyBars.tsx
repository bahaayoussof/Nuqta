import { StyleSheet, Text, View } from 'react-native';

import {
  elevation,
  fontFamily,
  hairlineWidth,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Home chart (008, contracts §4): received/paid bars per month, plain Views (no SVG). Labels come
 * in already formatted; no i18n or money logic here. The month row follows the layout direction,
 * so in Arabic the oldest month sits at the right (start) edge. Bars scale to the largest value.
 *
 * Sizes are the export's (`files/design/exports/home_screen/code.html`, chart section): plot row
 * `h-40` with `gap-3 px-1 pb-2 border-b`, bar box `h-28`, bars `w-3` / `gap-1.5` / `rounded-t-md`,
 * value `text-[10px] mb-1`, month `text-xs font-bold mt-2`, card `rounded-3xl p-4 space-y-3`.
 * Bars and legend dots use the export hex; text colors are the nearest semantic tokens.
 */
export interface MonthlyBarsMonth {
  label: string;
  valueLabel: string;
  accessibilityLabel: string;
  receivedMinor: bigint;
  paidMinor: bigint;
}

export interface MonthlyBarsProps {
  title: string;
  subtitle: string;
  receivedLabel: string;
  paidLabel: string;
  months: MonthlyBarsMonth[];
}

/** Export `h-40`: the plot row. */
const PLOT_HEIGHT = 160;
/** Export `h-28`: the bar box inside each month column. */
const BAR_AREA = 112;
/** Smallest visible bar, so a tiny non-zero month is not mistaken for an empty one. */
const MIN_BAR = 2;

function barHeight(value: bigint, max: bigint): number {
  if (value <= 0n || max <= 0n) return 0;
  return Math.max(MIN_BAR, (Number((value * 1000n) / max) / 1000) * BAR_AREA);
}

/** Export bar and legend colors (owner, 2026-12-08: exact export hex, not the received/paid tokens). */
const RECEIVED_BAR = '#10b981';
const PAID_BAR = '#ef4444';

const larger = (a: bigint, b: bigint) => (b > a ? b : a);

export function MonthlyBars({
  title,
  subtitle,
  receivedLabel,
  paidLabel,
  months,
}: MonthlyBarsProps) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const max = months.reduce((top, m) => larger(top, larger(m.receivedMinor, m.paidMinor)), 0n);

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
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          {/* Export slate-500 = the `neutral` role's light value (#64748B). */}
          <Text style={[styles.subtitle, { color: colors.neutral }]}>{subtitle}</Text>
        </View>
        <View style={styles.legend}>
          <LegendItem label={receivedLabel} color={RECEIVED_BAR} />
          <LegendItem label={paidLabel} color={PAID_BAR} />
        </View>
      </View>
      <View style={[styles.plot, { borderBottomColor: colors.divider }]}>
        {months.map((month) => {
          // Export: the peak month's label is slate-900, the others slate-700.
          const peak = max > 0n && larger(month.receivedMinor, month.paidMinor) === max;
          return (
            <View
              key={month.label}
              accessible
              accessibilityLabel={month.accessibilityLabel}
              style={styles.column}
            >
              <Text
                style={[styles.value, { color: colors.textMuted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {month.valueLabel}
              </Text>
              <View style={styles.bars}>
                <Bar height={barHeight(month.receivedMinor, max)} color={RECEIVED_BAR} />
                <Bar height={barHeight(month.paidMinor, max)} color={PAID_BAR} />
              </View>
              <Text
                style={[styles.month, { color: peak ? colors.textPrimary : colors.textSecondary }]}
                numberOfLines={1}
              >
                {month.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Bar({ height, color }: { height: number; color: string }) {
  return <View style={[styles.bar, { height, backgroundColor: height ? color : 'transparent' }]} />;
}

function LegendItem({ label, color }: { label: string; color: string }) {
  const colors = useColors();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      {/* Export slate-700; nearest text role is textSecondary (slate-600). */}
      <Text style={[styles.legendText, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // rounded-3xl p-4 space-y-3
  card: {
    borderRadius: radius.xl,
    padding: spacing.space4,
    gap: spacing.space3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.space3,
  },
  // Start-edge Text column (cerebrum bug-035: parent alignItems, not textAlign).
  titleBlock: {
    flexShrink: 1,
    alignItems: 'flex-start',
  },
  // text-sm font-bold
  title: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  // text-[11px] mt-0.5
  subtitle: {
    marginTop: 2,
    fontFamily,
    fontSize: 11,
    lineHeight: 16,
  },
  // gap-3 between items
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  // gap-1.5 dot to text
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // w-2.5 h-2.5 rounded-full
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  // text-[11px] font-semibold
  legendText: {
    fontFamily,
    fontSize: 11,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: 16,
  },
  // wrapper pt-2, then h-40 flex items-end gap-3 px-1 border-b pb-2 (no gridlines, no axis)
  plot: {
    marginTop: spacing.space2,
    height: PLOT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.space3,
    paddingHorizontal: spacing.space1,
    paddingBottom: spacing.space2,
    borderBottomWidth: hairlineWidth,
  },
  // flex-1 flex-col items-center justify-end h-full
  column: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  // text-[10px] font-normal text-slate-400 mb-1
  value: {
    marginBottom: spacing.space1,
    textAlign: 'center',
    fontFamily,
    fontSize: 10,
    fontWeight: '400',
    lineHeight: 14,
  },
  // w-full h-28 flex items-end justify-center gap-1.5
  bars: {
    width: '100%',
    height: BAR_AREA,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },
  // w-3 rounded-t-md
  bar: {
    width: spacing.space3,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  // text-xs font-bold mt-2
  month: {
    marginTop: spacing.space2,
    fontFamily,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
});

export default MonthlyBars;
