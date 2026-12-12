import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '@/design-system/Icon';
import {
  componentSize,
  createStyles,
  heroWordmarkOpacity,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import { WORDMARK_ASPECT, Wordmark } from '@/design-system/Wordmark';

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

  return (
    <View style={styles.hero}>
      <Svg style={StyleSheet.absoluteFill} accessible={false}>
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
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hero)" />
      </Svg>

      <View
        style={{
          width: wordmarkWidth,
          height: scheme === 'dark' ? avatarTop + avatar : avatar,
        }}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        {scheme === 'dark' ? (
          <Wordmark
            width={wordmarkWidth}
            color={colors.wordmark}
            opacity={heroWordmarkOpacity[scheme]}
          />
        ) : null}
        <View
          testID="google-account-avatar"
          style={[
            styles.avatar,
            {
              top: scheme === 'dark' ? avatarTop : 0,
              start: (wordmarkWidth - avatar) / 2,
              width: avatar,
              height: avatar,
              borderRadius: avatar / 2,
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.borderDefault,
            },
          ]}
        >
          {photo ? (
            <Image
              testID="google-account-photo"
              source={{ uri: photo }}
              style={{ width: avatar, height: avatar, borderRadius: avatar / 2 }}
            />
          ) : (
            <Icon name="account" color={colors.textSecondary} size={avatar * 0.4} />
          )}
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
