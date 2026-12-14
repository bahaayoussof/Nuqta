import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { BalanceStatus } from '@/lib/balance';
import { formatMonthDay } from '@/lib/dates';
import { formatAmount, formatNumber } from '@/lib/money';

import { Icon } from './Icon';
import { createStyles, useColors, useElevationScheme } from './tokens';

export interface PersonHeroCardProps {
  name: string;
  subtitle?: string;
  notes?: string | null;
  balanceMinor: bigint;
  status: BalanceStatus;
  currencyLabel: string;
  transactionCount: number;
  lastTransactionDate?: string;
}

type StateTheme = {
  glowColor: string;
  glowOpacity: number;
  amountColor: string;
  textShadowColor?: string;
  chipBg: string;
  chipText: string;
  chipBorder: string;
};

function getStateTheme(
  status: BalanceStatus,
  scheme: 'light' | 'dark',
  colors: ReturnType<typeof useColors>,
): StateTheme {
  if (scheme === 'dark') {
    if (status === 'negative') {
      return {
        glowColor: '#2FD26B',
        glowOpacity: 0.24,
        amountColor: '#2FD26B',
        textShadowColor: 'rgba(47, 210, 107, 0.32)',
        chipBg: 'rgba(47, 210, 107, 0.13)',
        chipText: '#2FD26B',
        chipBorder: 'rgba(47, 210, 107, 0.24)',
      };
    }
    if (status === 'positive') {
      return {
        glowColor: '#F26D6D',
        glowOpacity: 0.24,
        amountColor: '#F26D6D',
        textShadowColor: 'rgba(242, 109, 109, 0.32)',
        chipBg: 'rgba(242, 109, 109, 0.13)',
        chipText: '#F26D6D',
        chipBorder: 'rgba(242, 109, 109, 0.24)',
      };
    }
    return {
      glowColor: '#93A2B4',
      glowOpacity: 0.16,
      amountColor: '#A7B3C4',
      chipBg: 'rgba(255, 255, 255, 0.06)',
      chipText: '#93A0B4',
      chipBorder: 'rgba(255, 255, 255, 0.09)',
    };
  }

  if (status === 'negative') {
    return {
      glowColor: colors.received,
      glowOpacity: 0.12,
      amountColor: colors.received,
      chipBg: colors.receivedSurface,
      chipText: colors.received,
      chipBorder: 'rgba(22, 163, 74, 0.2)',
    };
  }
  if (status === 'positive') {
    return {
      glowColor: colors.paid,
      glowOpacity: 0.12,
      amountColor: colors.paid,
      chipBg: colors.paidSurface,
      chipText: colors.paid,
      chipBorder: 'rgba(220, 38, 38, 0.2)',
    };
  }
  return {
    glowColor: colors.neutral,
    glowOpacity: 0.08,
    amountColor: colors.neutral,
    chipBg: colors.neutralSurface,
    chipText: colors.neutral,
    chipBorder: colors.borderDefault,
  };
}

/**
 * Full-width person detail hero card: identity row with wallet badge, derived net balance with
 * status chip, and (when transactions exist) count + last transaction date boxes.
 */
export function PersonHeroCard({
  name,
  subtitle,
  notes,
  balanceMinor,
  status,
  currencyLabel,
  transactionCount,
  lastTransactionDate,
}: PersonHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { t, i18n } = useTranslation('persons');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const glowCx = isRtl ? 90 : width - 90;

  const amount = formatAmount(balanceMinor, language);
  const statusLabel = t(`common:balance.summary.${status}`);
  const stateTheme = getStateTheme(status, scheme, colors);

  const nameColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const mutedColor = isDark ? '#78859A' : colors.textSecondary;
  const statLabelColor = isDark ? '#6E7A8C' : colors.textSecondary;
  const statValueColor = isDark ? '#F1F5F9' : colors.textPrimary;
  const trimmedNotes = notes?.trim();
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);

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
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setCardSize((prev) =>
            prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
          );
        }}
        style={[
          styles.card,
          {
            backgroundColor: isDark ? '#121A24' : colors.heroEnd,
            borderTopWidth: isDark ? 1 : 0,
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
          },
        ]}
      >
        <Svg
          style={StyleSheet.absoluteFill}
          width={cardSize?.width}
          height={cardSize?.height}
          accessible={false}
        >
          <Defs>
            {/* 158deg CSS linear-gradient: (0.313, 0.036) -> (0.687, 0.964) */}
            <LinearGradient id="personHeroBg" x1="0.313" y1="0.036" x2="0.687" y2="0.964">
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
                id="personHeroGlow"
                cx={glowCx}
                cy={35}
                rx={150}
                ry={125}
                gradientUnits="userSpaceOnUse"
              >
                <Stop
                  offset="0"
                  stopColor={stateTheme.glowColor}
                  stopOpacity={stateTheme.glowOpacity}
                />
                <Stop offset="0.68" stopColor={stateTheme.glowColor} stopOpacity={0} />
                <Stop offset="1" stopColor={stateTheme.glowColor} stopOpacity={0} />
              </RadialGradient>
            ) : null}
          </Defs>
          <Rect width="100%" height="100%" fill="url(#personHeroBg)" />
          {isDark ? <Rect width="100%" height="100%" fill="url(#personHeroGlow)" /> : null}
        </Svg>

        <View style={styles.topRow}>
          <View style={styles.identity}>
            <Text style={[styles.name, { color: nameColor }]} numberOfLines={2}>
              {name}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: mutedColor }]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.walletBadge,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.surfaceSubtle,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : colors.borderDefault,
              },
            ]}
          >
            <Icon name="wallet" size={22} color={nameColor} />
          </View>
        </View>

        {trimmedNotes ? (
          <View style={styles.notesRow}>
            <View style={styles.notesIcon}>
              <Icon name="note" size={14} color={statLabelColor} />
            </View>
            <Text
              style={[styles.notesText, { color: statLabelColor }]}
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {trimmedNotes}
            </Text>
          </View>
        ) : null}

        <Text style={[styles.balanceLabel, { color: mutedColor }]}>
          {t('common:balance.summaryTitle')}
        </Text>

        <View
          accessible
          accessibilityLabel={`${t('common:balance.summaryTitle')}, ${amount} ${currencyLabel}, ${statusLabel}`}
          style={styles.amountRow}
        >
          <View style={styles.amountGroup}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              style={[
                styles.amount,
                { color: stateTheme.amountColor },
                stateTheme.textShadowColor
                  ? {
                      textShadowColor: stateTheme.textShadowColor,
                      textShadowOffset: { width: 0, height: 0 },
                      textShadowRadius: 18,
                    }
                  : undefined,
              ]}
            >
              {amount}
            </Text>
            <Text style={[styles.currency, { color: stateTheme.amountColor }]}>
              {currencyLabel}
            </Text>
          </View>

          <View
            style={[
              styles.chip,
              {
                backgroundColor: stateTheme.chipBg,
                borderColor: stateTheme.chipBorder,
              },
            ]}
          >
            <View style={[styles.chipDot, { backgroundColor: stateTheme.chipText }]} />
            <Text style={[styles.chipText, { color: stateTheme.chipText }]}>{statusLabel}</Text>
          </View>
        </View>

        {transactionCount > 0 ? (
          <View style={styles.statsRow}>
            <View
              style={[
                styles.statBox,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : colors.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: statLabelColor }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {t('details.statsTransactions')}
              </Text>
              <Text
                style={[styles.statValue, { color: statValueColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                ellipsizeMode="tail"
              >
                {formatNumber(transactionCount, language)}
              </Text>
            </View>
            <View
              style={[
                styles.statBox,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : colors.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: statLabelColor }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {t('details.statsLastTransaction')}
              </Text>
              <Text
                style={[styles.statValue, { color: statValueColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                ellipsizeMode="tail"
              >
                {lastTransactionDate ? formatMonthDay(lastTransactionDate, i18n.language) : '—'}
              </Text>
            </View>
          </View>
        ) : null}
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
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 14,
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
  walletBadge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notesRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  notesIcon: {
    marginTop: 2,
  },
  notesText: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  balanceLabel: {
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 16,
  },
  amountRow: {
    marginTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountLarge.fontSize,
    fontWeight: t.typography.amountLarge.fontWeight,
    letterSpacing: t.typography.amountLarge.letterSpacing,
    lineHeight: t.typography.amountLarge.lineHeight,
    includeFontPadding: false,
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
  chip: {
    height: 28,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  chipDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  chipText: {
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
  },
  statsRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statBox: {
    flex: 1,
    minWidth: 0,
    height: 28,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    overflow: 'hidden',
  },
  statLabel: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 11,
    lineHeight: 15,
  },
  statValue: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
}));
