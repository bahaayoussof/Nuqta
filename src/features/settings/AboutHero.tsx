import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { HeroBlobs } from '@/components/BalanceHero';
import { Button } from '@/components/Button';
import {
  aboutShape,
  appMark,
  createStyles,
  heroCard,
  homeHero,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/** As on the account's hero: the colours start above it, as if from the top of the screen. */
const BLOBS_CUT_TOP = 100;
const SHAPE = 112;
const MARK = 56;
const BUTTON_HEIGHT = 48;

export interface AboutHeroProps {
  onShare: () => void;
  onOpenSite: () => void;
  onContact: () => void;
}

/**
 * The top of About (Zaki, Dec 25, look 2 of about-2-looks.png): Nuqta's mark in a wavy shape, the
 * name with the version, the tagline, who made it, and the three buttons.
 */
export function AboutHero({ onShare, onOpenSite, onContact }: AboutHeroProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const card = heroCard[scheme];
  const appName = t('home:header.title');
  const version = Constants.expoConfig?.version ?? '';

  return (
    <View
      style={[
        styles.shadowShell,
        isDark ? { boxShadow: '0 22px 44px rgba(0, 0, 0, 0.5)' } : heroCard.light.shadow,
      ]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: card.base },
          isDark
            ? { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.06)' }
            : heroCard.light.border,
        ]}
      >
        <HeroBlobs base={card.base} settled cutTop={BLOBS_CUT_TOP} />

        <WavyMark />

        {/* One line of text, so the name and the version wrap and centre together at any font size. */}
        <Text
          accessibilityRole="header"
          accessibilityLabel={`${appName}, ${t('settings:about.version', { version })}`}
          style={[styles.name, { color: card.text.primary }]}
        >
          {appName}
          <Text style={[styles.version, { color: homeHero[scheme].greeting.name }]}>
            {` \u2066${version}\u2069`}
          </Text>
        </Text>
        <Text style={[styles.tagline, { color: homeHero[scheme].greeting.name }]}>
          {t('settings:about.tagline')}
        </Text>
        <Text style={[styles.maker, { color: colors.textMuted }]}>{t('settings:about.maker')}</Text>

        <View style={styles.buttons}>
          <Button
            label={t('settings:about.share')}
            icon="share"
            height={BUTTON_HEIGHT}
            onPress={onShare}
          />
          <View style={styles.pair}>
            <View style={styles.half}>
              <Button
                label={t('settings:about.site')}
                icon="language"
                variant="secondary"
                height={BUTTON_HEIGHT}
                onPress={onOpenSite}
              />
            </View>
            <View style={styles.half}>
              <Button
                label={t('settings:about.contact')}
                icon="letter"
                variant="secondary"
                height={BUTTON_HEIGHT}
                onPress={onContact}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/** The eight-point star of Arabic patterns, softened to a wave, in a `SHAPE` square. */
const WAVE = (() => {
  const points = 180;
  const waves = 8;
  const depth = 0.055;
  const r = SHAPE / 2 - 1;
  const at = Array.from({ length: points }, (_, i) => {
    const angle = (2 * Math.PI * i) / points;
    const reach = (r * (1 + depth * Math.cos(waves * angle - Math.PI))) / (1 + depth);
    const [x, y] = [Math.cos(angle), Math.sin(angle)].map((v) => SHAPE / 2 + reach * v);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
  });
  return `M${at.join('L')}Z`;
})();

/** The mark in the icon's 1024 drawing: how wide it is there, stroke included, and its middle. */
const MARK_DRAWN = { width: 542, x: 512, y: 496 } as const;

function WavyMark() {
  const tone = aboutShape[useElevationScheme()];
  const scale = MARK / MARK_DRAWN.width;
  return (
    <View
      testID="about-mark"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={SHAPE} height={SHAPE}>
        <Defs>
          <LinearGradient id="aboutShape" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={tone.from} />
            <Stop offset="1" stopColor={tone.to} />
          </LinearGradient>
          <LinearGradient id="aboutDot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={appMark.dotFrom} />
            <Stop offset="1" stopColor={appMark.dotTo} />
          </LinearGradient>
        </Defs>
        <Path d={WAVE} fill="url(#aboutShape)" stroke={tone.edge} strokeWidth={1} />
        <G
          transform={`translate(${SHAPE / 2 - MARK_DRAWN.x * scale} ${SHAPE / 2 - MARK_DRAWN.y * scale}) scale(${scale})`}
        >
          {/* As in assets/images/icon-source/nuqta-icon-foreground.svg. */}
          <Path
            d="M 726.2 451.3 A 215 215 0 1 1 335.9 346.7"
            fill="none"
            stroke={appMark.bowl}
            strokeWidth={112}
            strokeLinecap="round"
          />
          <Circle cx={512} cy={330} r={72} fill="url(#aboutDot)" />
        </G>
      </Svg>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
    alignSelf: 'stretch',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderTopWidth: 1,
    paddingVertical: spacing.space6,
    paddingHorizontal: spacing.space6,
    alignItems: 'center',
    overflow: 'hidden',
  },
  // The texts take the card's width: a centred Tajawal line measured to its own width can lose a word.
  name: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    ...t.typography.displayMobile,
    letterSpacing: 0,
    marginTop: spacing.space3,
  },
  version: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    fontWeight: '400',
  },
  tagline: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    ...t.typography.body,
  },
  maker: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    ...t.typography.secondary,
    marginTop: spacing.space2,
  },
  buttons: {
    alignSelf: 'stretch',
    gap: spacing.space2,
    marginTop: spacing.space5,
  },
  pair: { flexDirection: 'row', gap: spacing.space2 },
  half: { flex: 1 },
}));
