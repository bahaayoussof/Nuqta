import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroBlobs, HeroSettled, HeroSides } from '@/components/BalanceHero';
import { HeroBackground } from '@/components/HeroBackground';
import { Bone } from '@/components/Skeleton';
import { FadedAvatar } from '@/features/backup/FadedAvatar';
import { createStyles, homeHero, useColors, useElevationScheme } from '@/theme/tokens';

const AVATAR = 52;
/** About the settled card's height, until the screen says. */
const CARD_HEIGHT = 320;
/** The settled word on Home, against its full size: it read too big (Zaki, Dec 29). */
const SETTLED_SCALE = 0.72;
/** A space in the greeting's type: between its words and where the name goes. */
const NAME_GAP = 5;
const NAME_BONE_HEIGHT = 16;
/** About how wide the loading words are, until the phone has drawn them once. */
const WORDS_WIDTH = { rtl: 70, ltr: 85 };
/**
 * The widths the phone has drawn. Home's header mounts twice while loading (the screen shown while
 * the store opens, then Home): the second one puts the name's bone in the same place at once.
 */
const drawnWidths = new Map<string, number>();

export interface HomeHeroCardProps {
  greeting: string;
  /** The name inside `greeting`, drawn stronger and heavier than the words before it. */
  name?: string;
  /** The linked Google account's photo URL; without one (or when it fails) the person icon. */
  photo?: string | null;
  /** Sync needs attention: an amber dot over the avatar. */
  alert?: boolean;
  owedToMe: bigint | number;
  iOwe: bigint | number;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
  onPressProfile?: () => void;
  /** Coach-mark target: "ملخص حسابك" with ليك and عليك (or the settled word). */
  summaryRef?: Ref<ViewInstance>;
  /** Nothing is read yet: the fixed words stay, the name, avatar and amounts are bones. */
  loading?: boolean;
  /** The name is not read yet: the header keeps its loading look, whatever else has arrived. */
  nameLoading?: boolean;
}

/**
 * Home hero (owner, 2026-12-17/18): greeting and avatar on one row, "ملخص حسابك", then what
 * people owe you (ليك) at the start edge and what you owe (عليك) below it at the end edge, over
 * soft colour blobs that fade into the page. No net balance. When both are zero it shows only
 * "خالص", on the card the add forms have at their top (`FormHero`): from the top of the screen, with
 * round bottom corners and a shadow (Zaki, Dec 29, 157-khalis-hero-card.png). While loading the
 * blobs are grey.
 */
export function HomeHeroCard({
  greeting,
  name,
  photo,
  alert,
  owedToMe,
  iOwe,
  onPressOwedToMe,
  onPressIOwe,
  onPressProfile,
  summaryRef,
  loading,
  nameLoading,
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const tone = isDark ? homeHero.dark : homeHero.light;
  const nameAt = name ? greeting.lastIndexOf(name) : -1;
  // The loading words are the named greeting without its name, comma and all (Zaki, Dec 30). The
  // name's bone starts after them, and is there from the first frame.
  const loadingWords = t('greeting.named', { name: '' }).trim();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const wordsKey = `${loadingWords}|${fontScale}`;
  const [drawn, setDrawn] = useState<{ key: string; width: number } | null>(null);
  const wordsWidth =
    drawn?.key === wordsKey
      ? drawn.width
      : (drawnWidths.get(wordsKey) ?? WORDS_WIDTH[i18n.dir()] * fontScale);

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const settled = !loading && owedToMeMinor === 0n && iOweMinor === 0n;
  const cardColor = isDark ? '#121A24' : colors.heroEnd;
  // The settled card's gradient is drawn over its own size.
  const [card, setCard] = useState({ width: windowWidth, height: CARD_HEIGHT });

  return (
    // The shadow is on a view of its own: the card under it clips what it draws.
    <View
      style={
        settled && [
          styles.shell,
          {
            boxShadow: isDark
              ? '0 8px 20px rgba(0, 0, 0, 0.35)'
              : '0 8px 20px rgba(15, 23, 42, 0.08)',
          },
        ]
      }
    >
      <View
        testID="home-hero"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setCard({ width, height });
        }}
        style={[
          styles.hero,
          // On the card: under the gradient, for the moment before it is drawn.
          { backgroundColor: settled ? cardColor : colors.background },
          settled && styles.card,
        ]}
      >
        {settled ? (
          <HeroBackground width={card.width} height={card.height} />
        ) : (
          <HeroBlobs base={colors.background} settled={Boolean(loading)} />
        )}

        <View
          style={[styles.content, settled && styles.cardContent, { paddingTop: insets.top + 18 }]}
        >
          {/* Greeting at the start edge, avatar at the end edge, on one row (owner, Dec 18). */}
          <View testID="home-header-row" style={styles.headerRow}>
            {loading || nameLoading ? (
              <>
                {/* The words take the row, as the loaded greeting does: sized to their own text,
                  «أهلاً بيك» broke onto two lines on Android. */}
                <View style={styles.greetingLoading}>
                  <Text
                    style={[styles.greeting, { color: tone.greeting.lead }]}
                    numberOfLines={1}
                    onTextLayout={(e) => {
                      const width = e.nativeEvent.lines[0]?.width ?? 0;
                      if (width <= 0) return;
                      drawnWidths.set(wordsKey, width);
                      setDrawn({ key: wordsKey, width });
                    }}
                  >
                    {loadingWords}
                  </Text>
                  <Bone
                    width={90}
                    height={NAME_BONE_HEIGHT}
                    style={[styles.nameBone, { start: wordsWidth + NAME_GAP }]}
                  />
                </View>
                <Bone width={AVATAR} height={AVATAR} />
              </>
            ) : (
              <>
                {/* One line: a long name shrinks a little, then ends with an ellipsis. */}
                <Text
                  style={[styles.greeting, { color: tone.greeting.lead }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {nameAt >= 0
                    ? [
                        greeting.slice(0, nameAt),
                        <Text
                          key="name"
                          style={[styles.greetingName, { color: tone.greeting.name }]}
                        >
                          {greeting.slice(nameAt)}
                        </Text>,
                      ]
                    : greeting}
                </Text>
                <Pressable
                  onPress={onPressProfile}
                  disabled={!onPressProfile}
                  accessibilityRole="button"
                  accessibilityLabel={t('hero.profile')}
                  style={({ pressed }) => [styles.profile, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <FadedAvatar photo={photo ?? null} size={AVATAR} />
                  {alert ? (
                    <View
                      testID="home-avatar-alert"
                      style={[
                        styles.alert,
                        {
                          backgroundColor: colors.warning,
                          borderColor: settled ? cardColor : colors.background,
                        },
                      ]}
                    />
                  ) : null}
                </Pressable>
              </>
            )}
          </View>
          {settled ? (
            <HeroSettled
              ref={summaryRef}
              subtitle={t('hero.settledSubtitle')}
              scale={SETTLED_SCALE}
            />
          ) : (
            // One block: the tour rings the title with both sides.
            <View ref={summaryRef} collapsable={false}>
              <Text style={[styles.subtitle, { color: tone.text.secondary }]}>
                {t('hero.subtitle')}
              </Text>
              <View style={styles.summary}>
                <HeroSides
                  owedToMeMinor={owedToMeMinor}
                  iOweMinor={iOweMinor}
                  onPressOwedToMe={onPressOwedToMe}
                  onPressIOwe={onPressIOwe}
                  loading={loading}
                />
              </View>
            </View>
          )}
        </View>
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
  shell: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  cardContent: {
    paddingBottom: 16,
  },
  // Above what follows it: the settled block is pulled up under this row, and without this it
  // took the taps on the avatar's lower part.
  headerRow: {
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // flex 1, not sized to its own text: Android measures Tajawal a few px short, which broke the
  // name onto a second line (as in CoachMark). Natural alignment keeps it on the start edge.
  greeting: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  // As tall as the avatar, so the words and the name's bone share its middle. A `top: '50%'` put
  // the bone below the words on the phone (Zaki's screenshot, Dec 30).
  greetingLoading: {
    flex: 1,
    height: AVATAR,
    flexDirection: 'row',
    alignItems: 'center',
  },
  nameBone: {
    position: 'absolute',
    top: (AVATAR - NAME_BONE_HEIGHT) / 2,
  },
  greetingName: {
    fontWeight: '800',
  },
  subtitle: {
    alignSelf: 'flex-start',
    marginTop: 4,
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  // The photo or icon fades toward the bottom, with no ring, as on the Account screen.
  profile: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    flexShrink: 0,
  },
  // Amber dot on the top end corner, ringed in the hero background so it reads over a photo.
  alert: {
    position: 'absolute',
    top: -2,
    end: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
  },
  summary: {
    marginTop: 12,
  },
}));
