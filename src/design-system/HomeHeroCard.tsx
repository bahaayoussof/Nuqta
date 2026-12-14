import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { formatAmount } from '@/lib/money';

import { Icon } from './Icon';
import { createStyles, useColors, useElevationScheme } from './tokens';

export interface HomeHeroCardProps {
  greeting: string;
  owedToMe: bigint | number;
  iOwe: bigint | number;
  net: bigint | number;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
}

type NetStateTheme = {
  glowColor: string;
  glowOpacity: number;
  amountColor: string;
  badgeBg?: string;
  badgeBorder?: string;
  badgeText?: string;
};

function getNetStateTheme(
  netMinor: bigint,
  isDark: boolean,
  colors: ReturnType<typeof useColors>,
): NetStateTheme {
  if (!isDark) {
    if (netMinor > 0n) {
      return {
        glowColor: colors.received,
        glowOpacity: 0,
        amountColor: colors.received,
        badgeBg: colors.receivedSurface,
        badgeBorder: 'rgba(22, 163, 74, 0.25)',
        badgeText: colors.received,
      };
    }
    if (netMinor < 0n) {
      return {
        glowColor: colors.paid,
        glowOpacity: 0,
        amountColor: colors.paid,
        badgeBg: colors.paidSurface,
        badgeBorder: 'rgba(220, 38, 38, 0.25)',
        badgeText: colors.paid,
      };
    }
    return {
      glowColor: colors.textPrimary,
      glowOpacity: 0,
      amountColor: colors.textPrimary,
    };
  }

  if (netMinor > 0n) {
    return {
      glowColor: '#22C55E',
      glowOpacity: 0.2,
      amountColor: '#22C55E',
      badgeBg: 'rgba(34, 197, 94, 0.14)',
      badgeBorder: 'rgba(34, 197, 94, 0.28)',
      badgeText: '#22C55E',
    };
  }
  if (netMinor < 0n) {
    return {
      glowColor: '#EF4444',
      glowOpacity: 0.2,
      amountColor: '#EF4444',
      badgeBg: 'rgba(239, 68, 68, 0.14)',
      badgeBorder: 'rgba(239, 68, 68, 0.28)',
      badgeText: '#EF4444',
    };
  }
  return {
    glowColor: '#FFFFFF',
    glowOpacity: 0.06,
    amountColor: '#F1F5F9',
  };
}

/**
 * Full-width Home dashboard hero card: greeting with wallet icon, net status pill badge,
 * net balance (ليك − عليك) with EGP currency, and edge-to-edge ليك / عليك panels.
 */
export function HomeHeroCard({
  greeting,
  owedToMe,
  iOwe,
  net,
  onPressOwedToMe,
  onPressIOwe,
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const glowCx = i18n.dir() === 'rtl' ? 90 : width - 90;
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const netMinor = BigInt(net);
  const bothZero = owedToMeMinor === 0n && iOweMinor === 0n;
  const stateTheme = getNetStateTheme(netMinor, isDark, colors);

  const tone = isDark
    ? {
        text: '#F1F5F9',
        muted: '#6E7A8C',
        faint: 'rgba(241, 245, 249, 0.38)',
        panelLabel: 'rgba(241, 245, 249, 0.55)',
        walletBg: '#1B2532',
        panelDivider: 'rgba(255, 255, 255, 0.08)',
        owedPanelBg: 'rgba(34, 197, 94, 0.08)',
        iOwePanelBg: 'rgba(239, 68, 68, 0.08)',
        received: '#22C55E',
        paid: '#EF4444',
      }
    : {
        text: colors.textPrimary,
        muted: colors.textSecondary,
        faint: colors.textMuted,
        panelLabel: colors.textSecondary,
        walletBg: colors.surfaceSubtle,
        panelDivider: colors.divider,
        owedPanelBg: 'rgba(22, 163, 74, 0.08)',
        iOwePanelBg: 'rgba(220, 38, 38, 0.08)',
        received: colors.received,
        paid: colors.paid,
      };

  const netAmount = formatAmount(netMinor, language);
  const owedToMeAmount = formatAmount(owedToMeMinor, language);
  const iOweAmount = formatAmount(iOweMinor, language);

  const badgeLabel =
    netMinor > 0n ? t('card.badgeOwedToMe') : netMinor < 0n ? t('card.badgeIOwe') : null;
  const onPressBadge = netMinor > 0n ? onPressOwedToMe : netMinor < 0n ? onPressIOwe : undefined;

  return (
    <View
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setCardSize((prev) =>
          prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
        );
      }}
      style={[styles.card, { backgroundColor: isDark ? '#111823' : colors.heroEnd }]}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width={cardSize?.width}
        height={cardSize?.height}
        accessible={false}
      >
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
            cx={glowCx}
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

      <View
        style={[
          styles.upperContent,
          { paddingTop: insets.top + 14, paddingBottom: bothZero ? 16 : 12 },
        ]}
      >
        <View style={styles.topRow}>
          <Text style={[styles.greeting, { color: tone.text }]} numberOfLines={2}>
            {greeting}
          </Text>
          <View style={[styles.walletBadge, { backgroundColor: tone.walletBg }]}>
            <Icon name="wallet" size={18} color={tone.text} />
          </View>
        </View>

        {badgeLabel ? (
          <Pressable
            onPress={onPressBadge}
            disabled={!onPressBadge}
            accessibilityRole="button"
            accessibilityLabel={badgeLabel}
            style={({ pressed }) => [
              styles.pillBadge,
              {
                backgroundColor: stateTheme.badgeBg,
                borderColor: stateTheme.badgeBorder,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <View style={[styles.pillDot, { backgroundColor: stateTheme.badgeText }]} />
            <Text style={[styles.pillBadgeText, { color: stateTheme.badgeText }]}>
              {badgeLabel}
            </Text>
          </Pressable>
        ) : null}

        <View style={[styles.balanceBlock, { marginTop: badgeLabel ? 10 : 18 }]}>
          <Text style={[styles.balanceLabel, { color: tone.muted }]}>{t('card.title')}</Text>

          <View
            accessible
            accessibilityLabel={`${t('card.title')}, ${netAmount} EGP`}
            style={styles.amountRow}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={[styles.amount, { color: stateTheme.amountColor }]}
            >
              {netAmount}
            </Text>
            <Text style={[styles.currency, { color: tone.muted }]}>EGP</Text>
          </View>
        </View>
      </View>

      {!bothZero ? (
        <View style={[styles.panelsRow, { borderTopColor: tone.panelDivider }]}>
          <Pressable
            onPress={onPressOwedToMe}
            disabled={!onPressOwedToMe}
            accessibilityRole="button"
            accessibilityLabel={`${t('card.owedToMe')}, ${owedToMeAmount} EGP`}
            style={({ pressed }) => [
              styles.panel,
              { backgroundColor: tone.owedPanelBg, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[styles.panelLabel, { color: tone.panelLabel }]}>
              {t('card.owedToMe')}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={[
                styles.panelAmount,
                { color: owedToMeMinor > 0n ? tone.received : tone.text },
              ]}
            >
              {owedToMeAmount}
            </Text>
          </Pressable>

          <View style={[styles.panelDivider, { backgroundColor: tone.panelDivider }]} />

          <Pressable
            onPress={onPressIOwe}
            disabled={!onPressIOwe}
            accessibilityRole="button"
            accessibilityLabel={`${t('card.iOwe')}, ${iOweAmount} EGP`}
            style={({ pressed }) => [
              styles.panel,
              { backgroundColor: tone.iOwePanelBg, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[styles.panelLabel, { color: tone.panelLabel }]}>{t('card.iOwe')}</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              style={[styles.panelAmount, { color: iOweMinor > 0n ? tone.paid : tone.text }]}
            >
              {iOweAmount}
            </Text>
          </Pressable>
        </View>
      ) : null}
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
    overflow: 'hidden',
  },
  upperContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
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
  pillBadge: {
    alignSelf: 'flex-end',
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  pillBadgeText: {
    fontFamily: t.fontFamily,
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 14,
  },
  balanceBlock: {
    alignItems: 'flex-start',
  },
  balanceLabel: {
    fontFamily: t.fontFamily,
    fontSize: 11,
    textAlign: t.isArabic ? 'right' : 'left',
  },
  amountRow: {
    marginTop: 18,
    maxWidth: '100%',
    alignSelf: t.isArabic ? 'flex-end' : 'flex-start',
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'flex-end',
    gap: 6,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: 46,
    fontWeight: '700',
    lineHeight: 52,
    includeFontPadding: false,
    letterSpacing: -1.6,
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
  panelsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  panelDivider: {
    width: 1,
  },
  panel: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 7,
  },
  panelLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    fontWeight: '500',
    textAlign: t.isArabic ? 'right' : 'left',
  },
  panelAmount: {
    maxWidth: '100%',
    alignSelf: t.isArabic ? 'flex-end' : 'flex-start',
    direction: 'ltr',
    fontFamily: t.fontFamily,
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 28,
    includeFontPadding: false,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
}));
