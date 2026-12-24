import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from '@/components/FillSvg';
import { Icon } from '@/components/Icon';
import {
  componentSize,
  createStyles,
  heroCard,
  heroWordmarkOpacity,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';
import { WORDMARK_ASPECT, Wordmark } from '@/components/Wordmark';

/** Keeps an email left-to-right inside Arabic text. */
const isolateLtr = (text: string) => `\u2066${text}\u2069`;

/** Wordmark width as a share of the screen width (research R3: 495 / 824 px in the references). */
const WORDMARK_SHARE = 0.6;
/** The avatar's centre sits at this share of the wordmark height (research R3, as drawn). */
const AVATAR_CENTRE = 0.87;

/**
 * The linked Google account on the Backup screen, in the 012 Account hero's look: the نُقْطة
 * wordmark as a faint watermark behind the avatar (Google's photo, or the placeholder), then the
 * name and email centred. Read-only. With no name from Google the email stands alone.
 */
export function GoogleAccountHero({
  name,
  email,
  photo,
}: {
  name: string | null;
  email: string;
  photo: string | null;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const { width } = useWindowDimensions();
  const wordmarkWidth = width * WORDMARK_SHARE;
  const wordmarkHeight = wordmarkWidth * WORDMARK_ASPECT;
  const avatar = componentSize.avatar;
  const avatarTop = wordmarkHeight * AVATAR_CENTRE - avatar / 2;
  const { i18n } = useTranslation();
  // Light: the Home hero's bloom in the top end corner (neutral: no money state here).
  const bloom = heroCard.light.bloom.neutral;

  // One tree in both schemes: only the paint below changes with it.
  return (
    <View style={styles.hero}>
      <FillSvg>
        <Defs>
          {scheme === 'dark' ? (
            <RadialGradient id="hero" cx="50%" cy="35%" rx="75%" ry="65%">
              <Stop offset="0" stopColor={colors.heroStart} />
              <Stop offset="1" stopColor={colors.heroEnd} />
            </RadialGradient>
          ) : (
            <LinearGradient id="hero" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.heroStart} />
              <Stop offset="1" stopColor={colors.heroEnd} />
            </LinearGradient>
          )}
          <RadialGradient
            id="heroBloom"
            cx={i18n.dir() === 'rtl' ? 0 : width}
            cy={0}
            r={width * heroCard.light.bloom.radiusFactor}
            gradientUnits="userSpaceOnUse"
          >
            <Stop
              offset="0"
              stopColor={bloom.color}
              stopOpacity={scheme === 'dark' ? 0 : bloom.opacity}
            />
            <Stop offset="1" stopColor={bloom.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hero)" />
        <Rect width="100%" height="100%" fill="url(#heroBloom)" />
      </FillSvg>

      <View
        style={{ width: wordmarkWidth, height: avatarTop + avatar }}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Wordmark
          width={wordmarkWidth}
          color={colors.wordmark}
          opacity={heroWordmarkOpacity[scheme]}
        />
        <View
          testID="google-account-avatar"
          style={[
            styles.avatar,
            {
              top: avatarTop,
              start: (wordmarkWidth - avatar) / 2,
              width: avatar,
              height: avatar,
              borderRadius: avatar / 2,
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.borderDefault,
            },
          ]}
        >
          {/* The icon stays under the photo: no blank circle while it loads or with no internet. */}
          <Icon name="account" color={colors.textSecondary} size={avatar * 0.4} />
          {photo ? (
            <Image
              testID="google-account-photo"
              source={{ uri: photo }}
              style={[StyleSheet.absoluteFill, { borderRadius: avatar / 2 }]}
            />
          ) : null}
        </View>
      </View>

      {name ? <Text style={[styles.name, { color: colors.textPrimary }]}>{name}</Text> : null}
      <Text style={[styles.email, { color: colors.textSecondary }]}>{isolateLtr(email)}</Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  hero: {
    alignItems: 'center',
    overflow: 'hidden',
    justifyContent: 'center',
    paddingVertical: spacing.space4,
    paddingHorizontal: spacing.margin,
    gap: spacing.space1,
  },
  avatar: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  name: {
    marginTop: spacing.space3,
    fontFamily: t.fontFamily,
    fontSize: t.typography.title.fontSize,
    fontWeight: t.typography.title.fontWeight,
    lineHeight: t.typography.title.lineHeight,
    textAlign: 'center',
  },
  email: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.secondary.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));
