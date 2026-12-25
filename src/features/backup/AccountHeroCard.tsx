import { PixelRatio, Text, View, useWindowDimensions } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Image as SvgImage,
  LinearGradient,
  Mask,
  Rect,
  Stop,
} from 'react-native-svg';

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
const AVATAR = 88;
const AVATAR_GAP = 20;
/** Where the photo starts to fade, from its top. Higher than half, and a face loses its mouth. */
const FADE_FROM = 0.5;
const AVATAR_ICON = AVATAR * 0.43;
/** The wordmark ends above the name at this width, and gets smaller on a narrow screen. */
const WORDMARK_MAX = 270;
const WORDMARK_SHARE = 0.69;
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
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const card = heroCard[scheme];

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

        <FadedAvatar photo={photo} />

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

/**
 * The photo as a circle that fades to nothing toward its bottom, so the wordmark shows through it
 * (Zaki, Dec 25). A real mask over everything in the circle: the icon stays under the photo, so
 * the circle is never blank while the photo loads, or when it fails.
 */
function FadedAvatar({ photo }: { photo: string | null }) {
  const styles = useStyles();
  const colors = useColors();
  const center = AVATAR / 2;
  const iconAt = center - AVATAR_ICON / 2;
  return (
    <View
      testID="account-avatar"
      style={styles.avatar}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={AVATAR} height={AVATAR}>
        <Defs>
          <LinearGradient id="fade" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={AVATAR}>
            <Stop offset={FADE_FROM} stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <Mask id="circle" maskUnits="userSpaceOnUse" x={0} y={0} width={AVATAR} height={AVATAR}>
            <Circle cx={center} cy={center} r={center} fill="url(#fade)" />
          </Mask>
        </Defs>
        <G mask="url(#circle)">
          <Rect width={AVATAR} height={AVATAR} fill={colors.surfaceSubtle} />
          {/* Its own group: an icon is an Svg, and moves what is drawn after it. */}
          <G x={iconAt} y={iconAt}>
            <Icon name="account" color={colors.textSecondary} size={AVATAR_ICON} />
          </G>
          {photo ? (
            <SvgImage
              // A new photo needs a new image: a changed address alone is not drawn on Android.
              key={photo}
              testID="google-account-photo"
              href={{ uri: photoAtSize(photo) }}
              width={AVATAR}
              height={AVATAR}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : null}
        </G>
      </Svg>
    </View>
  );
}

/** Google's photo in the size it is drawn at: its default is 96px, and Svg enlarges it roughly. */
function photoAtSize(photo: string) {
  return photo.replace(/=s\d+(-c)?$/, `=s${PixelRatio.getPixelSizeForLayoutSize(AVATAR)}-c`);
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
    marginBottom: AVATAR_GAP,
  },
  // Both take the card's width: a centred Tajawal line measured to its own width can lose a word.
  name: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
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
