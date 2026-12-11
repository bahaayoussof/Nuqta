import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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

import { isolateLtr } from './signInMethods';

/** Wordmark width as a share of the screen width (research R3: 495 / 824 px in the references). */
const WORDMARK_SHARE = 0.6;
/** The avatar's centre sits at this share of the wordmark height (research R3, as drawn). */
const AVATAR_CENTRE = 0.87;

/**
 * 012 Account hero (spec FR-002, FR-003, FR-003a, FR-005; research R2–R4): the نُقْطة wordmark as a
 * faint watermark behind a static placeholder avatar, then the name and email centred. Grows to
 * take all spare height (FR-007), keeping its content centred. The avatar has no badge, no press
 * handler and is never announced; its size is the token a later real avatar will use.
 */
export function ProfileHero({ name, email }: { name: string; email: string }) {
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
          testID="profile-avatar"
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
          <Icon name="account" color={colors.textSecondary} size={avatar * 0.4} />
        </View>
      </View>

      <Text style={[styles.name, { color: colors.textPrimary }]}>{name}</Text>
      <Text style={[styles.email, { color: colors.textSecondary }]}>{isolateLtr(email)}</Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  hero: {
    flexGrow: 1,
    alignItems: 'center',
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
