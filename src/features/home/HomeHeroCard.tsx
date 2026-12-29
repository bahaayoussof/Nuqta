import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroBlobs, HeroSettled, HeroSides } from '@/components/BalanceHero';
import { Icon } from '@/components/Icon';
import { Bone } from '@/components/Skeleton';
import { createStyles, homeHero, useColors, useElevationScheme } from '@/theme/tokens';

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
}

/**
 * Home hero (owner, 2026-12-17/18): greeting and avatar on one row, "ملخص حسابك", then what
 * people owe you (ليك) at the start edge and what you owe (عليك) below it at the end edge, over
 * soft colour blobs that fade into the page. No net balance and no card. When both are zero it
 * shows only "خالص" over grey. While loading the blobs are grey too.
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
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('home');
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const tone = isDark ? homeHero.dark : homeHero.light;
  const nameAt = name ? greeting.lastIndexOf(name) : -1;
  // A photo that failed to load shows the icon instead of a broken frame (a new URL tries again).
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const showPhoto = !!photo && photo !== failedPhoto;
  // How wide the loading greeting's words are drawn: the name's bone starts after them.
  const [wordsWidth, setWordsWidth] = useState(0);

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const settled = !loading && owedToMeMinor === 0n && iOweMinor === 0n;

  return (
    <View style={[styles.hero, { backgroundColor: colors.background }]}>
      <HeroBlobs base={colors.background} settled={loading || settled} />

      <View style={[styles.content, { paddingTop: insets.top + 18 }]}>
        {/* Greeting at the start edge, avatar at the end edge, on one row (owner, Dec 18). */}
        <View style={styles.headerRow}>
          {loading ? (
            <>
              {/* The words take the row, as the loaded greeting does: sized to their own text,
                  «أهلاً بيك» broke onto two lines on Android. */}
              <View style={styles.greetingLoading}>
                <Text
                  style={[styles.greeting, { color: tone.greeting.lead }]}
                  numberOfLines={1}
                  onTextLayout={(e) => setWordsWidth(e.nativeEvent.lines[0]?.width ?? 0)}
                >
                  {t('greeting.plain')}
                </Text>
                {wordsWidth > 0 ? (
                  <Bone
                    width={90}
                    height={16}
                    style={[styles.nameBone, { start: wordsWidth + 8 }]}
                  />
                ) : null}
              </View>
              <Bone width={52} height={52} />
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
                      <Text key="name" style={[styles.greetingName, { color: tone.greeting.name }]}>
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
                style={({ pressed }) => [
                  styles.profile,
                  {
                    backgroundColor: tone.profile.background,
                    borderColor: tone.profile.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                {/* The icon stays under the photo, so the circle is never blank while it loads. */}
                <Icon name="user" size={24} color={tone.profile.icon} />
                {showPhoto ? (
                  <Image
                    source={{ uri: photo }}
                    resizeMode="cover"
                    onError={() => setFailedPhoto(photo)}
                    style={styles.photo}
                    accessible={false}
                  />
                ) : null}
                {alert ? (
                  <View
                    testID="home-avatar-alert"
                    style={[
                      styles.alert,
                      { backgroundColor: colors.warning, borderColor: colors.background },
                    ]}
                  />
                ) : null}
              </Pressable>
            </>
          )}
        </View>
        {settled ? (
          <HeroSettled ref={summaryRef} subtitle={t('hero.settledSubtitle')} />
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
  headerRow: {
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
  greetingLoading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  nameBone: {
    position: 'absolute',
    top: '50%',
    marginTop: -8,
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
  // 52px circle: white ring + hairline border, the photo (or icon) inside.
  profile: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Over the icon, inside the ring's 2dp gap.
  photo: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    start: 2,
    end: 2,
    borderRadius: 26,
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
