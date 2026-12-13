import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { formatAmount } from '@/lib/money';

import { Icon } from './Icon';
import { createStyles, useColors, useElevationScheme } from './tokens';

export interface HomeHeroCardProps {
  greeting: string;
  net: bigint | number;
  received: bigint | number;
  paid: bigint | number;
}

type NetStateTheme = {
  glowColor: string;
  glowOpacity: number;
  amountColor: string;
};

function getNetStateTheme(
  netMinor: bigint,
  isDark: boolean,
  colors: ReturnType<typeof useColors>,
): NetStateTheme {
  if (!isDark) {
    // Light mode (DESIGN.md §6): white hero like the person card, no glow, palette tones.
    const color =
      netMinor > 0n ? colors.received : netMinor < 0n ? colors.paid : colors.textPrimary;
    return { glowColor: color, glowOpacity: 0, amountColor: color };
  }
  if (netMinor > 0n) {
    return {
      glowColor: '#22C55E',
      glowOpacity: 0.2,
      amountColor: '#22C55E',
    };
  }
  if (netMinor < 0n) {
    return {
      glowColor: '#EF4444',
      glowOpacity: 0.2,
      amountColor: '#EF4444',
    };
  }
  return {
    glowColor: '#FFFFFF',
    glowOpacity: 0.06,
    amountColor: '#F1F5F9',
  };
}

/**
 * Full-width Home dashboard hero card: greeting with wallet badge, net balance with EGP currency,
 * and received / paid summary boxes.
 */
export function HomeHeroCard({ greeting, net, received, paid }: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';

  const netMinor = BigInt(net);
  const stateTheme = getNetStateTheme(netMinor, isDark, colors);
  const tone = isDark
    ? {
        text: '#F1F5F9',
        muted: '#6E7A8C',
        faint: 'rgba(241, 245, 249, 0.34)',
        statLabel: 'rgba(241, 245, 249, 0.36)',
        badge: '#1B2532',
        statBorder: 'rgba(255, 255, 255, 0.07)',
        statBg: 'rgba(255, 255, 255, 0.018)',
        received: '#22C55E',
        paid: '#EF4444',
      }
    : {
        text: colors.textPrimary,
        muted: colors.textSecondary,
        faint: colors.textSecondary,
        statLabel: colors.textSecondary,
        badge: colors.surfaceSubtle,
        statBorder: colors.borderDefault,
        statBg: colors.surfaceSubtle,
        received: colors.received,
        paid: colors.paid,
      };
  const netAmount = formatAmount(netMinor, language);
  const receivedAmount = formatAmount(received, language);
  const paidAmount = formatAmount(paid, language);

  return (
    <View style={[styles.card, { paddingTop: insets.top + 14 }]}>
      <Svg style={StyleSheet.absoluteFill} accessible={false}>
        <Defs>
          <LinearGradient id="homeHeroBg" x1="0.313" y1="0.036" x2="0.687" y2="0.964">
            {isDark
              ? [
                  <Stop key="0" offset="0" stopColor="#1A2534" />,
                  <Stop key="0.45" offset="0.45" stopColor="#141C28" />,
                  <Stop key="1" offset="1" stopColor="#111823" />,
                ]
              : [
                  <Stop key="0" offset="0" stopColor={colors.heroStart} />,
                  <Stop key="1" offset="1" stopColor={colors.heroEnd} />,
                ]}
          </LinearGradient>
          <RadialGradient
            id="homeHeroGlow"
            cx={width - 90}
            cy={insets.top + 35}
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
        </Defs>
        <Rect width="100%" height="100%" fill="url(#homeHeroBg)" />
        {isDark ? <Rect width="100%" height="100%" fill="url(#homeHeroGlow)" /> : null}
      </Svg>

      <View style={styles.topRow}>
        <Text style={[styles.greeting, { color: tone.text }]} numberOfLines={2}>
          {greeting}
        </Text>
        <View style={[styles.walletBadge, { backgroundColor: tone.badge }]}>
          <Icon name="wallet" size={18} color={tone.text} />
        </View>
      </View>

      <View style={styles.balanceBlock}>
        <Text style={[styles.balanceLabel, { color: tone.muted }]}>{t('card.title')}</Text>

        <View
          accessible
          accessibilityLabel={`${t('card.title')}, ${netAmount} EGP`}
          style={styles.amountRow}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            style={[styles.amount, { color: stateTheme.amountColor }]}
          >
            {netAmount}
          </Text>
          <Text style={[styles.currency, { color: tone.faint }]}>EGP</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View
          style={[styles.statBox, { borderColor: tone.statBorder, backgroundColor: tone.statBg }]}
        >
          <Text style={[styles.statLabel, { color: tone.statLabel }]}>
            {t('transactions:direction.received')}
          </Text>
          <Text style={[styles.statValue, { color: tone.received }]} numberOfLines={1}>
            {receivedAmount}
          </Text>
        </View>
        <View
          style={[styles.statBox, { borderColor: tone.statBorder, backgroundColor: tone.statBg }]}
        >
          <Text style={[styles.statLabel, { color: tone.statLabel }]}>
            {t('transactions:direction.paid')}
          </Text>
          <Text style={[styles.statValue, { color: tone.paid }]} numberOfLines={1}>
            {paidAmount}
          </Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  card: {
    width: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  greeting: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  walletBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  balanceBlock: {
    marginTop: 26,
    alignItems: 'flex-start',
  },
  balanceLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    textAlign: t.isArabic ? 'right' : 'left',
  },
  amountRow: {
    marginTop: 7,
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'flex-end',
    gap: 6,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: 46,
    fontWeight: '700',
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    fontWeight: '700',
    paddingBottom: 6,
    flexShrink: 0,
  },
  statsRow: {
    marginTop: 11,
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingTop: 7,
    paddingBottom: 8,
    gap: 2,
  },
  statLabel: {
    fontFamily: t.fontFamily,
    fontSize: 10,
    alignSelf: 'flex-start',
    textAlign: t.isArabic ? 'right' : 'left',
  },
  statValue: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '700',
    alignSelf: 'flex-end',
    textAlign: t.isArabic ? 'left' : 'right',
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
}));
