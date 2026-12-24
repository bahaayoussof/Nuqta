import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount, formatNumber } from '@/lib/money';
import type { OccasionType } from '@/types/occasions';

import { FillSvg } from '@/components/FillSvg';
import { HeroNote } from '@/components/HeroNote';
import { Icon } from '@/components/Icon';
import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';

export interface OccasionHeroCardProps {
  title: string;
  subtitle?: string;
  type: OccasionType;
  notes?: string | null;
  /** null when the transactions could not be read: the card then shows no total. */
  totalMinor: bigint | null;
  currencyLabel: string;
  transactionCount: number;
  lastTransactionDate?: string;
}

const PADDING = { x: 22, y: 20 } as const;

/**
 * The card's gradient, a CSS 158deg one, (0.313, 0.036) to (0.687, 0.964) of the card, as points of
 * a card this wide and high. Fractions of the card itself would stretch it when the card grows.
 */
export function gradientAcross(width: number, height: number) {
  const x1 = 0.313 * width;
  const y1 = 0.036 * height;
  const [dx, dy] = [0.687 - 0.313, 0.964 - 0.036];
  // How fast the colour changes along x and y; the end is one full step from the start.
  const step = dx * dx + dy * dy;
  const [ax, ay] = [dx / (step * width), dy / (step * height)];
  const length = ax * ax + ay * ay;
  return { x1, y1, x2: x1 + ax / length, y2: y1 + ay / length };
}

/**
 * Full-width occasion detail hero card: title/type-date row with occasion type badge, total
 * occasion amount, (when transactions exist) count + last transaction date boxes, and the note last,
 * as on a person's card.
 */
export function OccasionHeroCard({
  title,
  subtitle,
  type,
  notes,
  totalMinor,
  currencyLabel,
  transactionCount,
  lastTransactionDate,
}: OccasionHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { t, i18n } = useTranslation('occasions');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const glowCx = isRtl ? 90 : width - 90;

  const amount = totalMinor === null ? null : formatAmount(totalMinor, language);
  const nameColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const mutedColor = isDark ? '#78859A' : colors.textSecondary;
  const statValueColor = isDark ? '#D7DEE9' : colors.textPrimary;
  const glowColor = isDark ? '#93A2B8' : colors.neutral;
  const glowOpacity = isDark ? 0.18 : 0.08;
  // The card without its note: the gradient spans that part and its last colour goes on below it,
  // so opening the note changes nothing above.
  const [main, setMain] = useState({ width, height: 240 });
  const gradient = gradientAcross(main.width, main.height);

  return (
    <View
      style={[
        styles.shadowShell,
        {
          boxShadow: isDark
            ? '0 22px 44px rgba(0, 0, 0, 0.5)'
            : '0 12px 28px rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      <View
        style={[
          styles.card,
          {
            // Under the gradient, for the moment before it is drawn at a new size.
            backgroundColor: isDark ? '#121A24' : colors.heroEnd,
            borderTopWidth: isDark ? 1 : 0,
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
          },
        ]}
      >
        <FillSvg>
          <Defs>
            <LinearGradient id="occasionHeroBg" gradientUnits="userSpaceOnUse" {...gradient}>
              {isDark
                ? [
                    <Stop key="0" offset="0" stopColor="#1E2A3C" />,
                    <Stop key="0.45" offset="0.45" stopColor="#17212E" />,
                    <Stop key="1" offset="1" stopColor="#121A24" />,
                  ]
                : [
                    <Stop key="0" offset="0" stopColor={colors.heroStart} />,
                    <Stop key="1" offset="1" stopColor={colors.heroEnd} />,
                  ]}
            </LinearGradient>
            {isDark ? (
              <RadialGradient
                id="occasionHeroGlow"
                cx={glowCx}
                cy={35}
                rx={150}
                ry={125}
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0" stopColor={glowColor} stopOpacity={glowOpacity} />
                <Stop offset="0.68" stopColor={glowColor} stopOpacity={0} />
                <Stop offset="1" stopColor={glowColor} stopOpacity={0} />
              </RadialGradient>
            ) : null}
          </Defs>
          <Rect width="100%" height="100%" fill="url(#occasionHeroBg)" />
          {isDark ? <Rect width="100%" height="100%" fill="url(#occasionHeroGlow)" /> : null}
        </FillSvg>

        <View
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            setMain({ width: w + 2 * PADDING.x, height: h + 2 * PADDING.y });
          }}
        >
          <View style={styles.topRow}>
            <View style={styles.identity}>
              <Text style={[styles.name, { color: nameColor }]} numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: mutedColor }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.typeBadge,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.surfaceSubtle,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : colors.borderDefault,
                },
              ]}
            >
              <Icon name={occasionTypeIcon[type]} size={22} color={nameColor} />
            </View>
          </View>

          {amount === null ? null : (
            <>
              <Text style={[styles.totalLabel, { color: mutedColor }]}>
                {t('details.totalLabel')}
              </Text>

              <View
                accessible
                accessibilityLabel={`${t('details.totalLabel')}, ${amount} ${currencyLabel}`}
                style={styles.amountRow}
              >
                <View style={styles.amountGroup}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                    style={[
                      styles.amount,
                      { color: nameColor },
                      isDark
                        ? {
                            textShadowColor: 'rgba(244, 247, 251, 0.18)',
                            textShadowOffset: { width: 0, height: 0 },
                            textShadowRadius: 18,
                          }
                        : undefined,
                    ]}
                  >
                    {amount}
                  </Text>
                  <Text style={[styles.currency, { color: nameColor }]}>{currencyLabel}</Text>
                </View>
              </View>
            </>
          )}

          {transactionCount > 0 ? (
            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statBox,
                  {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.borderDefault,
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : colors.surfaceSubtle,
                  },
                ]}
              >
                <Text style={[styles.statLabel, { color: mutedColor }]}>
                  {t('details.statsTransactions')}
                </Text>
                <Text style={[styles.statValue, { color: statValueColor }]}>
                  {formatNumber(transactionCount, language)}
                </Text>
              </View>
              <View
                style={[
                  styles.statBox,
                  {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.borderDefault,
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : colors.surfaceSubtle,
                  },
                ]}
              >
                <Text style={[styles.statLabel, { color: mutedColor }]}>
                  {t('details.statsLastTransaction')}
                </Text>
                <Text style={[styles.statValue, { color: statValueColor }]}>
                  {lastTransactionDate
                    ? formatCalendarDate(lastTransactionDate, i18n.language)
                    : '—'}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        <HeroNote text={notes} style={styles.note} />
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
    marginTop: 14,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderTopWidth: 1,
    paddingHorizontal: PADDING.x,
    paddingVertical: PADDING.y,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  typeBadge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  totalLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 24,
  },
  amountRow: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 1,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountLarge.fontSize,
    fontWeight: t.typography.amountLarge.fontWeight,
    letterSpacing: t.typography.amountLarge.letterSpacing,
    lineHeight: t.typography.amountLarge.lineHeight,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
    flexShrink: 0,
  },
  // At a large text size the second box goes under the first instead of past the card's edge.
  statsRow: {
    marginTop: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  note: {
    marginTop: spacing.space4,
  },
  statBox: {
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 16,
  },
  statValue: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
}));
