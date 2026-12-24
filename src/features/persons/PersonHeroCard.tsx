import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { BalanceStatus } from '@/lib/balance';
import { formatMonthDay } from '@/lib/dates';
import { formatAmount, formatNumber } from '@/lib/money';

import { Icon } from '@/components/Icon';
import { createStyles, heroCard, spacing, useColors, useElevationScheme } from '@/theme/tokens';

/** A closed note's lines. */
const NOTE_LINES = 2;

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
  isDark: boolean,
  colors: ReturnType<typeof useColors>,
): StateTheme {
  if (!isDark) {
    if (status === 'negative') {
      return {
        glowColor: heroCard.light.bloom.received.color,
        glowOpacity: heroCard.light.bloom.received.opacity,
        amountColor: heroCard.light.stateText.received,
        chipBg: colors.receivedSurface,
        chipText: heroCard.light.stateText.received,
        chipBorder: 'rgba(46, 125, 83, 0.22)',
      };
    }
    if (status === 'positive') {
      return {
        glowColor: heroCard.light.bloom.paid.color,
        glowOpacity: heroCard.light.bloom.paid.opacity,
        amountColor: heroCard.light.stateText.paid,
        chipBg: colors.paidSurface,
        chipText: heroCard.light.stateText.paid,
        chipBorder: 'rgba(194, 65, 58, 0.22)',
      };
    }
    return {
      glowColor: heroCard.light.bloom.neutral.color,
      glowOpacity: heroCard.light.bloom.neutral.opacity,
      amountColor: heroCard.light.stateText.neutral,
      chipBg: colors.neutralSurface,
      chipText: colors.neutral,
      chipBorder: colors.borderDefault,
    };
  }

  if (status === 'negative') {
    return {
      glowColor: heroCard.dark.glow.received.color,
      glowOpacity: heroCard.dark.glow.received.opacity,
      amountColor: heroCard.dark.stateText.received,
      textShadowColor: 'rgba(34, 197, 94, 0.28)',
      chipBg: heroCard.dark.pill.background,
      chipText: heroCard.dark.stateText.received,
      chipBorder: heroCard.dark.pill.border,
    };
  }
  if (status === 'positive') {
    return {
      glowColor: heroCard.dark.glow.paid.color,
      glowOpacity: heroCard.dark.glow.paid.opacity,
      amountColor: heroCard.dark.stateText.paid,
      textShadowColor: 'rgba(239, 68, 68, 0.28)',
      chipBg: heroCard.dark.pill.background,
      chipText: heroCard.dark.stateText.paid,
      chipBorder: heroCard.dark.pill.border,
    };
  }
  return {
    glowColor: heroCard.dark.glow.zero.color,
    glowOpacity: heroCard.dark.glow.zero.opacity,
    amountColor: heroCard.dark.text.primary,
    chipBg: heroCard.dark.pill.background,
    chipText: heroCard.dark.text.secondary,
    chipBorder: heroCard.dark.pill.border,
  };
}

/**
 * Full-width person detail hero card: identity row with the wallet badge, then "net balance" with
 * the status chip on one row (the chip under the wallet), the derived balance, (when transactions exist) count + last transaction date boxes, and
 * the notes last (Zaki, Dec 24): opening a long one only grows the card downward, so nothing above
 * it moves.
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
  const isDark = useElevationScheme() === 'dark';
  const { t, i18n } = useTranslation('persons');
  // Two lines until tapped: a long note could not be read here at all (audit Dec 24, #30).
  const [notesOpen, setNotesOpen] = useState(false);
  // Longer than that: only then "More" shows and the note answers to a tap (Zaki, Dec 24).
  const [notesLong, setNotesLong] = useState<boolean | null>(null); // null until measured
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const glowCx = isRtl ? 90 : width - 90;

  const amount = formatAmount(balanceMinor, language);
  const statusLabel = t(`common:balance.summary.${status}`);
  const stateTheme = getStateTheme(status, isDark, colors);

  const trimmedNotes = notes?.trim();
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);
  const heroWidth = cardSize?.width ?? width;
  const gradient = isDark ? heroCard.dark.gradient : heroCard.light.gradient;
  const tone = isDark
    ? {
        primary: heroCard.dark.text.primary,
        label: heroCard.dark.text.secondary,
        currency: heroCard.dark.text.currency,
        icon: heroCard.dark.text.icon,
        badgeBg: heroCard.dark.badge.background,
        badgeBorder: heroCard.dark.badge.border,
        statBg: heroCard.dark.statBox.background,
        statBorder: heroCard.dark.statBox.border,
      }
    : {
        primary: heroCard.light.text.primary,
        label: heroCard.light.text.label,
        currency: heroCard.light.text.currency,
        icon: heroCard.light.text.icon,
        badgeBg: colors.surfaceSubtle,
        badgeBorder: colors.borderDefault,
        statBg: colors.surfaceSubtle,
        statBorder: colors.borderDefault,
      };

  return (
    <View
      style={[
        styles.shadowShell,
        isDark ? { boxShadow: '0 22px 44px rgba(0, 0, 0, 0.5)' } : heroCard.light.shadow,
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
          { backgroundColor: gradient.base },
          isDark
            ? { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.06)' }
            : heroCard.light.border,
        ]}
      >
        <Svg
          style={StyleSheet.absoluteFill}
          width={cardSize?.width}
          height={cardSize?.height}
          accessible={false}
        >
          <Defs>
            <LinearGradient
              id="personHeroBg"
              x1={gradient.x1}
              y1={gradient.y1}
              x2={gradient.x2}
              y2={gradient.y2}
            >
              {gradient.stops.map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
              ))}
            </LinearGradient>
            {isDark ? (
              <RadialGradient
                id="personHeroGlow"
                cx={glowCx}
                cy={35}
                rx={heroCard.dark.glow.rx}
                ry={heroCard.dark.glow.ry}
                gradientUnits="userSpaceOnUse"
              >
                <Stop
                  offset="0"
                  stopColor={stateTheme.glowColor}
                  stopOpacity={stateTheme.glowOpacity}
                />
                <Stop
                  offset={heroCard.dark.glow.midOffset}
                  stopColor={stateTheme.glowColor}
                  stopOpacity={0}
                />
                <Stop offset="1" stopColor={stateTheme.glowColor} stopOpacity={0} />
              </RadialGradient>
            ) : (
              <RadialGradient
                id="personHeroGlow"
                cx={isRtl ? 0 : heroWidth}
                cy={0}
                r={heroWidth * heroCard.light.bloom.radiusFactor}
                gradientUnits="userSpaceOnUse"
              >
                <Stop
                  offset="0"
                  stopColor={stateTheme.glowColor}
                  stopOpacity={stateTheme.glowOpacity}
                />
                <Stop offset="1" stopColor={stateTheme.glowColor} stopOpacity={0} />
              </RadialGradient>
            )}
          </Defs>
          <Rect width="100%" height="100%" fill="url(#personHeroBg)" />
          <Rect width="100%" height="100%" fill="url(#personHeroGlow)" />
        </Svg>

        <View style={styles.topRow}>
          <View style={styles.identity}>
            <Text style={[styles.name, { color: tone.primary }]} numberOfLines={2}>
              {name}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: tone.label }]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.walletBadge,
              {
                backgroundColor: tone.badgeBg,
                borderColor: tone.badgeBorder,
              },
            ]}
          >
            <Icon name="wallet" size={22} color={tone.icon} />
          </View>
        </View>

        <View testID="person-hero-status" style={styles.statusRow}>
          <Text style={[styles.balanceLabel, { color: tone.label }]}>
            {t('common:balance.summaryTitle')}
          </Text>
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

        <View
          accessible
          accessibilityLabel={`${t('common:balance.summaryTitle')}, ${amount} ${currencyLabel}, ${statusLabel}`}
          style={styles.amountRow}
        >
          <View style={styles.amountGroup}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.4}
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
            <Text style={[styles.currency, { color: tone.currency }]}>EGP</Text>
          </View>
        </View>

        {transactionCount > 0 ? (
          <View style={styles.statsRow}>
            <View
              style={[
                styles.statBox,
                {
                  borderColor: tone.statBorder,
                  backgroundColor: tone.statBg,
                },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: tone.label }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {t('details.statsTransactions')}
              </Text>
              <Text
                style={[styles.statValue, { color: tone.primary }]}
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
                  borderColor: tone.statBorder,
                  backgroundColor: tone.statBg,
                },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: tone.label }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {t('details.statsLastTransaction')}
              </Text>
              <Text
                style={[styles.statValue, { color: tone.primary }]}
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

        {trimmedNotes ? (
          <Pressable
            onPress={() => setNotesOpen((open) => !open)}
            disabled={notesLong === false}
            accessibilityRole={notesLong === false ? undefined : 'button'}
            accessibilityLabel={trimmedNotes}
            accessibilityState={notesLong === false ? undefined : { expanded: notesOpen }}
            hitSlop={spacing.space2}
            style={styles.notesRow}
          >
            <View style={styles.notesIcon}>
              <Icon name="note" size={14} color={tone.icon} />
            </View>
            <View style={styles.notesBody}>
              <Text
                style={[styles.notesText, { color: tone.label }]}
                numberOfLines={notesOpen ? undefined : NOTE_LINES}
                ellipsizeMode="tail"
              >
                {trimmedNotes}
              </Text>
              {/* The whole note, unseen: a Text cut at two lines cannot say that there was more. */}
              <Text
                testID="person-notes-measure"
                style={[styles.notesText, styles.notesMeasure]}
                onTextLayout={(e) => setNotesLong(e.nativeEvent.lines.length > NOTE_LINES)}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
              >
                {trimmedNotes}
              </Text>
              {notesLong ? (
                <Text style={[styles.notesToggle, { color: tone.primary }]}>
                  {t(notesOpen ? 'details.notesLess' : 'details.notesMore')}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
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
    marginTop: spacing.space4, // sets the note apart from the boxes without a line
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  notesIcon: {
    marginTop: 2,
  },
  notesBody: {
    flex: 1,
    alignItems: 'flex-start',
  },
  notesText: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  notesMeasure: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    opacity: 0,
  },
  // At the side opposite the text: left in Arabic, right in English (Zaki, Dec 24).
  notesToggle: {
    alignSelf: 'flex-end',
    marginTop: spacing.space1,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  // Takes the rest of the row, so at a large text size it wraps instead of reaching the chip.
  balanceLabel: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 13.5,
    lineHeight: 18,
  },
  amountRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  amountGroup: {
    flexDirection: 'row',
    direction: 'ltr',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.4,
    lineHeight: 50,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    fontWeight: '500',
    paddingBottom: 6,
    flexShrink: 0,
  },
  statusRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chip: {
    flexShrink: 0,
    minHeight: 26, // grows with a large text size
    borderRadius: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  chipText: {
    fontFamily: t.fontFamily,
    fontSize: 12,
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
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    overflow: 'hidden',
  },
  statLabel: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 16,
  },
  statValue: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: t.fontFamily,
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
}));
