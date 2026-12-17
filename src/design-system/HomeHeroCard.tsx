import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { formatAmount } from '@/lib/money';

import { Icon } from './Icon';
import { createStyles, heroCard, useColors, useElevationScheme } from './tokens';

export interface HomeHeroCardProps {
  greeting: string;
  owedToMe: bigint | number;
  iOwe: bigint | number;
  net: bigint | number;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
  /** Coach-mark target: the net balance block. */
  netRef?: Ref<View>;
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
        glowColor: heroCard.light.bloom.received.color,
        glowOpacity: heroCard.light.bloom.received.opacity,
        amountColor: heroCard.light.stateText.received,
        badgeBg: colors.receivedSurface,
        badgeBorder: 'rgba(46, 125, 83, 0.22)',
        badgeText: heroCard.light.stateText.received,
      };
    }
    if (netMinor < 0n) {
      return {
        glowColor: heroCard.light.bloom.paid.color,
        glowOpacity: heroCard.light.bloom.paid.opacity,
        amountColor: heroCard.light.stateText.paid,
        badgeBg: colors.paidSurface,
        badgeBorder: 'rgba(194, 65, 58, 0.22)',
        badgeText: heroCard.light.stateText.paid,
      };
    }
    return {
      glowColor: heroCard.light.bloom.neutral.color,
      glowOpacity: heroCard.light.bloom.neutral.opacity,
      amountColor: heroCard.light.text.primary,
    };
  }

  if (netMinor > 0n) {
    return {
      glowColor: heroCard.dark.glow.received.color,
      glowOpacity: heroCard.dark.glow.received.opacity,
      amountColor: heroCard.dark.stateText.received,
      badgeBg: heroCard.dark.pill.background,
      badgeBorder: heroCard.dark.pill.border,
      badgeText: heroCard.dark.stateText.received,
    };
  }
  if (netMinor < 0n) {
    return {
      glowColor: heroCard.dark.glow.paid.color,
      glowOpacity: heroCard.dark.glow.paid.opacity,
      amountColor: heroCard.dark.stateText.paid,
      badgeBg: heroCard.dark.pill.background,
      badgeBorder: heroCard.dark.pill.border,
      badgeText: heroCard.dark.stateText.paid,
    };
  }
  return {
    glowColor: heroCard.dark.glow.zero.color,
    glowOpacity: heroCard.dark.glow.zero.opacity,
    amountColor: heroCard.dark.text.primary,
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
  netRef,
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const glowCx = isRtl ? 90 : width - 90;
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const netMinor = BigInt(net);
  const bothZero = owedToMeMinor === 0n && iOweMinor === 0n;
  const stateTheme = getNetStateTheme(netMinor, isDark, colors);
  const heroWidth = cardSize?.width ?? width;
  const gradient = isDark ? heroCard.dark.gradient : heroCard.light.gradient;
  const upperTone = isDark
    ? {
        text: heroCard.dark.text.primary,
        label: heroCard.dark.text.secondary,
        currency: heroCard.dark.text.currency,
        icon: heroCard.dark.text.icon,
        walletBg: heroCard.dark.badge.background,
      }
    : {
        text: heroCard.light.text.primary,
        label: heroCard.light.text.label,
        currency: heroCard.light.text.currency,
        icon: heroCard.light.text.icon,
        walletBg: colors.surfaceSubtle,
      };

  const panelsTone = isDark
    ? {
        rowBg: heroCard.dark.gradient.base,
        text: '#F1F5F9',
        panelLabel: 'rgba(241, 245, 249, 0.55)',
        panelDivider: 'rgba(255, 255, 255, 0.08)',
        owedPanelBg: 'rgba(34, 197, 94, 0.08)',
        iOwePanelBg: 'rgba(239, 68, 68, 0.08)',
        received: '#22C55E',
        paid: '#EF4444',
      }
    : {
        rowBg: colors.surface,
        text: colors.textPrimary,
        panelLabel: colors.textSecondary,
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
    <View style={[styles.shadowShell, !isDark ? heroCard.light.shadow : undefined]}>
      <View
        style={[
          styles.card,
          { backgroundColor: gradient.base },
          !isDark ? heroCard.light.border : undefined,
        ]}
      >
        <View
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            setCardSize((prev) =>
              prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
            );
          }}
          style={[styles.heroUpper, { backgroundColor: gradient.base }]}
        >
          <Svg
            style={StyleSheet.absoluteFill}
            width={cardSize?.width}
            height={cardSize?.height}
            accessible={false}
          >
            <Defs>
              <LinearGradient
                id="homeHeroBg"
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
                  id="homeHeroGlow"
                  cx={glowCx}
                  cy={insets.top + 35}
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
                  id="homeHeroGlow"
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
            <Rect width="100%" height="100%" fill="url(#homeHeroBg)" />
            <Rect width="100%" height="100%" fill="url(#homeHeroGlow)" />
          </Svg>

          <View
            style={[
              styles.upperContent,
              { paddingTop: insets.top + 14, paddingBottom: bothZero ? 16 : 12 },
            ]}
          >
            <View style={styles.topRow}>
              <Text style={[styles.greeting, { color: upperTone.text }]} numberOfLines={2}>
                {greeting}
              </Text>
              <View style={[styles.walletBadge, { backgroundColor: upperTone.walletBg }]}>
                <Icon name="wallet" size={18} color={upperTone.icon} />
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

            <View
              ref={netRef}
              collapsable={false}
              style={[styles.balanceBlock, { marginTop: badgeLabel ? 10 : 18 }]}
            >
              <Text style={[styles.balanceLabel, { color: upperTone.label }]}>
                {t('card.title')}
              </Text>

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
                <Text style={[styles.currency, { color: upperTone.currency }]}>EGP</Text>
              </View>
            </View>
          </View>
        </View>

        {!bothZero ? (
          <View
            style={[
              styles.panelsRow,
              { backgroundColor: panelsTone.rowBg, borderTopColor: panelsTone.panelDivider },
            ]}
          >
            <Pressable
              onPress={onPressOwedToMe}
              disabled={!onPressOwedToMe}
              accessibilityRole="button"
              accessibilityLabel={`${t('card.owedToMe')}, ${owedToMeAmount} EGP`}
              style={({ pressed }) => [
                styles.panel,
                { backgroundColor: panelsTone.owedPanelBg, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={[styles.panelLabel, { color: panelsTone.panelLabel }]}>
                {t('card.owedToMe')}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.panelAmount,
                  { color: owedToMeMinor > 0n ? panelsTone.received : panelsTone.text },
                ]}
              >
                {owedToMeAmount}
              </Text>
            </Pressable>

            <View style={[styles.panelDivider, { backgroundColor: panelsTone.panelDivider }]} />

            <Pressable
              onPress={onPressIOwe}
              disabled={!onPressIOwe}
              accessibilityRole="button"
              accessibilityLabel={`${t('card.iOwe')}, ${iOweAmount} EGP`}
              style={({ pressed }) => [
                styles.panel,
                { backgroundColor: panelsTone.iOwePanelBg, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={[styles.panelLabel, { color: panelsTone.panelLabel }]}>
                {t('card.iOwe')}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.panelAmount,
                  { color: iOweMinor > 0n ? panelsTone.paid : panelsTone.text },
                ]}
              >
                {iOweAmount}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
    width: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  card: {
    width: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  heroUpper: {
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
