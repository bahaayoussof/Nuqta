import { useState } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { HeroBlobs } from '@/components/BalanceHero';
import { Icon } from '@/components/Icon';
import { WORDMARK_ASPECT, Wordmark } from '@/components/Wordmark';
import {
  createStyles,
  heroCard,
  heroWordmarkOpacity,
  homeHero,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/** Keeps an email left-to-right inside Arabic text. */
const isolateLtr = (text: string) => `\u2066${text}\u2069`;

/** As on a person's card: the colours start above it, as if from the top of the screen. */
const BLOBS_CUT_TOP = 100;
const PADDING = 46;
const AVATAR = 108;
const AVATAR_GAP = 22;
/** The wordmark ends above the name at this width, and gets smaller on a narrow screen. */
const WORDMARK_MAX = 300;
const WORDMARK_SHARE = 0.77;
/** Fainter than in the other heroes: it is larger here, and behind the photo. */
const WORDMARK_FADE = 0.75;

export interface AccountHeroCardProps {
  /** The name Home greets with; empty shows `namePlaceholder`, which opens the name to edit. */
  name: string;
  namePlaceholder: string;
  onAddName: () => void;
  /** The linked Google account; without one there is no email line. Shown only, never edited. */
  email: string | null;
  photo: string | null;
}

/**
 * The Account screen's hero (Zaki, Dec 25): the Google photo in the middle, the name and the email
 * centred under it, over the faint نُقْطة wordmark. The colours are the greys of a settled person's
 * card: no money here.
 */
export function AccountHeroCard({
  name,
  namePlaceholder,
  onAddName,
  email,
  photo,
}: AccountHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const card = heroCard[scheme];
  // A photo that failed to load shows the icon instead (a new URL tries again).
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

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
        {/* To drop the word, remove this line and `HeroWordmark`. */}
        <HeroWordmark />

        <View
          testID="account-avatar"
          style={[
            styles.avatar,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderDefault },
          ]}
        >
          {/* The icon stays under the photo: no blank circle while it loads or with no internet. */}
          <Icon name="account" color={colors.textSecondary} size={AVATAR * 0.43} />
          {photo && photo !== failedPhoto ? (
            <Image
              testID="google-account-photo"
              source={{ uri: photo }}
              onError={() => setFailedPhoto(photo)}
              style={[StyleSheet.absoluteFill, styles.photo]}
              accessible={false}
            />
          ) : null}
        </View>

        <Text
          testID="account-name"
          onPress={name ? undefined : onAddName}
          accessibilityRole={name ? 'header' : 'button'}
          style={[styles.name, { color: name ? card.text.primary : card.text.label }]}
          numberOfLines={2}
        >
          {name || namePlaceholder}
        </Text>
        {email ? (
          <Text
            // Home's name colour, as the person's subtitle: small text on the strongest colour.
            style={[styles.email, { color: homeHero[scheme].greeting.name }]}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {isolateLtr(email)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The faint نُقْطة behind the photo, whole, ending above the name. */
function HeroWordmark() {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const { width } = useWindowDimensions();
  const wordmarkWidth = Math.min(WORDMARK_MAX, width * WORDMARK_SHARE);
  return (
    <View
      testID="account-wordmark"
      // Its foot stays at one height, whatever the width.
      style={[styles.wordmark, { top: 5 + (WORDMARK_MAX - wordmarkWidth) * WORDMARK_ASPECT }]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Wordmark
        width={wordmarkWidth}
        color={colors.wordmark}
        opacity={heroWordmarkOpacity[scheme] * WORDMARK_FADE}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderTopWidth: 1,
    paddingVertical: PADDING,
    paddingHorizontal: 30,
    alignItems: 'center',
    overflow: 'hidden',
  },
  wordmark: {
    position: 'absolute',
    start: 0,
    end: 0,
    alignItems: 'center',
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: AVATAR_GAP,
  },
  photo: { borderRadius: AVATAR / 2 },
  // Both take the card's width: a centred Tajawal line measured to its own width can lose a word.
  name: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: 28,
    fontWeight: '500',
    lineHeight: 34,
  },
  email: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.space1,
  },
}));
