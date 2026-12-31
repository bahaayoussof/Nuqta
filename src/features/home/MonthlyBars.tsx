import { Text, View } from 'react-native';

import { useCentredLabel } from '@/components/opticalCentring';

import {
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/**
 * Home chart (008, contracts §4): one stacked column per month (received bottom, paid on top),
 * plain Views (no SVG). Labels come in already formatted; no i18n or money logic here. The month
 * row follows the layout direction, so in Arabic the oldest month sits at the right (start) edge.
 * Column height = received + paid, scaled to the tallest month.
 *
 * No amounts are drawn over the columns (owner, 2026-12-12); screen readers get the exact ones.
 *
 * Sizes are the export's (`specs/design/exports/home_screen/code.html`, chart section): plot row
 * with `gap-3 px-1 pb-2` (baseline removed, owner 2026-12-08), tallest column `h-28`, column `w-3` / `rounded-t-md`,
 * month `text-xs font-bold mt-2`, card `rounded-3xl p-4 space-y-3`.
 * Bars and legend dots use the export hex; text colors are the nearest semantic tokens.
 */
export interface MonthlyBarsMonth {
  label: string;
  accessibilityLabel: string;
  receivedMinor: bigint;
  paidMinor: bigint;
}

export interface MonthlyBarsProps {
  title: string;
  receivedLabel: string;
  paidLabel: string;
  months: MonthlyBarsMonth[];
}

/** Export `h-28`: the tallest column's height. */
export const BAR_AREA = 112;
/** Plot `pb-2`, plus the hairline of the old bottom border so the columns' foot stays put. */
const PLOT_PADDING_BOTTOM = spacing.space2 + hairlineWidth;
/** Month label line height, and the label row under the columns (its mt-2 + the line). */
const MONTH_LINE = 16;
const MONTH_ROW = spacing.space2 + MONTH_LINE;
/** The plot row: the tallest column, the month labels and the bottom padding. */
const PLOT_HEIGHT = BAR_AREA + MONTH_ROW + PLOT_PADDING_BOTTOM;
/** Smallest visible column, so a tiny non-zero month is not mistaken for an empty one. */
const MIN_BAR = 2;

/** Stacked column height: received + paid, scaled against the tallest month's total. */
export function columnHeight(total: bigint, max: bigint): number {
  if (total <= 0n || max <= 0n) return 0;
  return Math.max(MIN_BAR, (Number((total * 1000n) / max) / 1000) * BAR_AREA);
}

const BAR_TONES = {
  dark: { received: '#94A3B8', paid: '#64748B' },
  light: { received: '#475569', paid: '#94A3B8' },
} as const;

const total = (m: MonthlyBarsMonth) => m.receivedMinor + m.paidMinor;

export function MonthlyBars({ title, receivedLabel, paidLabel, months }: MonthlyBarsProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const shadow = elevation.elevation1[scheme];
  const barTone = BAR_TONES[scheme];
  const max = months.reduce((top, m) => (total(m) > top ? total(m) : top), 0n);
  if (max === 0n) return null;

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
        <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
        <View style={styles.legend}>
          <LegendItem label={receivedLabel} color={barTone.received} />
          <LegendItem label={paidLabel} color={barTone.paid} />
        </View>
      </View>
      <View style={styles.plot}>
        {months.map((month) => {
          const monthTotal = total(month);
          const peak = max > 0n && monthTotal === max;
          return (
            <View
              key={month.label}
              accessible
              accessibilityLabel={month.accessibilityLabel}
              style={styles.column}
            >
              {/* One column, paid stacked on received, no gap; empty month renders an empty slot. */}
              {monthTotal > 0n ? (
                <View style={[styles.bar, { height: columnHeight(monthTotal, max) }]}>
                  <View style={{ flex: Number(month.paidMinor), backgroundColor: barTone.paid }} />
                  <View
                    style={{ flex: Number(month.receivedMinor), backgroundColor: barTone.received }}
                  />
                </View>
              ) : null}
              <Text
                style={[styles.month, { color: peak ? colors.textPrimary : colors.textSecondary }]}
                numberOfLines={1}
              >
                {month.label}
              </Text>
            </View>
          );
        })}
        {/* Baseline: the columns stand on it, the month labels read below it as the scale. */}
        <View style={[styles.baseline, { backgroundColor: colors.divider }]} />
      </View>
    </View>
  );
}

function LegendItem({ label, color }: { label: string; color: string }) {
  const styles = useStyles();
  const colors = useColors();
  // Beside its dot; the size is `styles.legendText`'s.
  const centred = useCentredLabel(11);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      {/* Export slate-700; nearest text role is textSecondary (slate-600). */}
      <Text style={[styles.legendText, centred, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // rounded-3xl p-4 space-y-3
  card: {
    borderRadius: radius.xl,
    padding: spacing.space4,
    gap: spacing.space1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
  },
  // text-sm font-bold
  title: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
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
    fontFamily: t.fontFamily,
    fontSize: 11,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: 16,
  },
  // Export plot border (1px slate-100 = `divider`), inset by px-1, moved up from under the month
  // labels to the columns' foot: its top edge is the columns' bottom edge, inside the month mt-2.
  baseline: {
    position: 'absolute',
    left: spacing.space1,
    right: spacing.space1,
    bottom: PLOT_PADDING_BOTTOM + MONTH_ROW - 1,
    height: 1,
  },
  // wrapper pt-2, then flex items-end gap-3 px-1 pb-2 (no gridlines or axis).
  plot: {
    marginTop: spacing.space2,
    height: PLOT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.space3,
    paddingHorizontal: spacing.space1,
    paddingBottom: PLOT_PADDING_BOTTOM,
  },
  // flex-1 flex-col items-center justify-end h-full
  column: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  // w-3 rounded-t-md on the column as a whole (overflow clips the top segment's corners)
  bar: {
    width: spacing.space5,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    overflow: 'hidden',
  },
  // text-xs font-bold mt-2
  month: {
    marginTop: spacing.space2,
    fontFamily: t.fontFamily,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: MONTH_LINE,
  },
}));
