import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { formatAmount } from '@/lib/money';

import { Icon } from './Icon';
import { createStyles, homeHero, useColors, useElevationScheme } from './tokens';

export interface HomeHeroCardProps {
  greeting: string;
  owedToMe: bigint | number;
  iOwe: bigint | number;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
  onPressProfile?: () => void;
  /** Coach-mark target: the ليك / عليك block (or the settled word). */
  summaryRef?: Ref<View>;
}

/** Width the blob geometry was drawn at (owner's approved mockup, 2026-12-17). */
const DESIGN_WIDTH = 390;

type Blob = { color: string; opacity: number };

/**
 * Home hero (owner, 2026-12-17): greeting with "ملخص حسابك", then what people owe you (ليك) at the
 * start edge and what you owe (عليك) below it at the end edge, over soft colour blobs that fade
 * into the page. No net balance and no card. When both are zero it shows only "خالص" over grey.
 */
export function HomeHeroCard({
  greeting,
  owedToMe,
  iOwe,
  onPressOwedToMe,
  onPressIOwe,
  onPressProfile,
  summaryRef,
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const { width: windowWidth } = useWindowDimensions();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const tone = isDark ? homeHero.dark : homeHero.light;
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const settled = owedToMeMinor === 0n && iOweMinor === 0n;
  const owedToMeAmount = formatAmount(owedToMeMinor, language);
  const iOweAmount = formatAmount(iOweMinor, language);

  // Blobs: the strong one in the top start corner, a second low on the end side, a warm one
  // between them. Settled swaps the colours for greys and drops the second blob.
  const w = size?.width ?? windowWidth;
  const h = size?.height ?? 320;
  const k = w / DESIGN_WIDTH;
  const startX = (x: number) => (isRtl ? w - x * k : x * k);
  const main: Blob = settled ? tone.blob.settled : tone.blob.received;
  const soft: Blob = settled ? tone.blob.settledSoft : tone.blob.warm;
  const fadeFrom = h * 0.62;

  const blobGradient = (id: string, blob: Blob, cx: number, cy: number, r: number) => (
    <RadialGradient id={id} cx={cx} cy={cy} r={r} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor={blob.color} stopOpacity={blob.opacity} />
      <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
    </RadialGradient>
  );

  return (
    <View
      onLayout={(e) => {
        const { width: lw, height: lh } = e.nativeEvent.layout;
        setSize((prev) =>
          prev && prev.width === lw && prev.height === lh ? prev : { width: lw, height: lh },
        );
      }}
      style={[styles.hero, { backgroundColor: colors.background }]}
    >
      <Svg style={StyleSheet.absoluteFill} width={w} height={h} accessible={false}>
        <Defs>
          {blobGradient('homeHeroMain', main, startX(DESIGN_WIDTH * 0.05), -10 * k, 330 * k)}
          {blobGradient('homeHeroSoft', soft, startX(DESIGN_WIDTH * 0.55), h * 0.34, 160 * k)}
          {settled
            ? null
            : blobGradient(
                'homeHeroPaid',
                tone.blob.paid,
                startX(DESIGN_WIDTH + 20),
                h * 0.62,
                250 * k,
              )}
          <LinearGradient
            id="homeHeroFade"
            x1="0"
            y1={fadeFrom}
            x2="0"
            y2={h}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill="url(#homeHeroMain)" />
        <Rect width={w} height={h} fill="url(#homeHeroSoft)" />
        {settled ? null : <Rect width={w} height={h} fill="url(#homeHeroPaid)" />}
        <Rect y={fadeFrom} width={w} height={h - fadeFrom} fill="url(#homeHeroFade)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + 14 }]}>
        {/* The profile button on its own row at the end edge, the greeting under it at full width
          and on one line (owner, Dec 17: beside the button the name wrapped to a second line). */}
        <View style={styles.topRow}>
          <Pressable
            onPress={onPressProfile}
            disabled={!onPressProfile}
            accessibilityRole="button"
            accessibilityLabel={t('hero.profile')}
            style={({ pressed }) => [
              styles.profile,
              {
                backgroundColor: tone.profile.background,
                borderColor: tone.profile.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Icon name="user" size={20} color={tone.profile.icon} />
          </Pressable>
        </View>
        <View style={styles.greetingBlock}>
          {/* One line: a long name shrinks a little, then ends with an ellipsis. */}
          <Text
            style={[styles.greeting, { color: tone.text.primary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {greeting}
          </Text>
          <Text style={[styles.subtitle, { color: tone.text.secondary }]}>
            {t('hero.subtitle')}
          </Text>
        </View>

        {settled ? (
          <View ref={summaryRef} collapsable={false} style={styles.settledBlock}>
            <Text style={[styles.settled, { color: tone.amount.settled }]}>
              {t('hero.settled')}
            </Text>
          </View>
        ) : (
          <View ref={summaryRef} collapsable={false} style={styles.summary}>
            <Pressable
              onPress={onPressOwedToMe}
              disabled={!onPressOwedToMe}
              accessibilityRole="button"
              accessibilityLabel={`${t('hero.owedToMe')}, ${owedToMeAmount} EGP`}
              style={({ pressed }) => [styles.side, styles.sideStart, pressed && styles.pressed]}
            >
              <View style={styles.labelRow}>
                <View style={[styles.dot, { backgroundColor: homeHero.dot.received }]} />
                <Text style={[styles.label, { color: tone.text.secondary }]}>
                  {t('hero.owedToMe')}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.amount,
                  {
                    color: owedToMeMinor > 0n ? tone.amount.received : tone.amount.zero,
                  },
                ]}
              >
                {owedToMeAmount}
              </Text>
            </Pressable>

            <Pressable
              onPress={onPressIOwe}
              disabled={!onPressIOwe}
              accessibilityRole="button"
              accessibilityLabel={`${t('hero.iOwe')}, ${iOweAmount} EGP`}
              style={({ pressed }) => [
                styles.side,
                styles.sideEnd,
                styles.secondSide,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.labelRow}>
                <View style={[styles.dot, { backgroundColor: homeHero.dot.paid }]} />
                <Text style={[styles.label, { color: tone.text.secondary }]}>{t('hero.iOwe')}</Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.amount,
                  { color: iOweMinor > 0n ? tone.amount.paid : tone.amount.zero },
                ]}
              >
                {iOweAmount}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  hero: {
    width: '100%',
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  topRow: {
    alignItems: 'flex-end',
  },
  greetingBlock: {
    marginTop: 12,
    alignItems: 'flex-start',
    gap: 2,
  },
  // Full width, not sized to its own text: Android measures Tajawal a few px short, which broke
  // the name onto a second line (as in CoachMark). Stretched text still starts on the right in
  // Arabic and on the left in English (natural alignment).
  greeting: {
    alignSelf: 'stretch',
    fontFamily: t.fontFamily,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  profile: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  summary: {
    marginTop: 24,
  },
  side: {
    maxWidth: '100%',
  },
  sideStart: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  sideEnd: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  secondSide: {
    marginTop: 20,
  },
  pressed: {
    opacity: 0.75,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  amount: {
    marginTop: 10,
    maxWidth: '100%',
    direction: 'ltr',
    fontFamily: t.fontFamily,
    fontSize: 38,
    fontWeight: '700',
    lineHeight: 44,
    includeFontPadding: false,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  settledBlock: {
    marginTop: 44,
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  settled: {
    fontFamily: t.fontFamily,
    fontSize: 38,
    fontWeight: '700',
    lineHeight: 46,
    includeFontPadding: false,
  },
}));
