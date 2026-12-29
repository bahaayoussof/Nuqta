import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { HeroBlobs, HeroSettled, HeroSides } from '@/components/BalanceHero';
import { HeroNote } from '@/components/HeroNote';
import { Icon } from '@/components/Icon';
import { Bone } from '@/components/Skeleton';
import {
  createStyles,
  heroCard,
  homeHero,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/** The settled خالص on a person's card, against its full size (smaller than Home's). */
const SETTLED_SCALE = 0.6;

/**
 * The colours start this far above the card, about the height of the page's header: as if they came
 * from the top of the screen, as at Home. The labels keep Home's contrast on them.
 */
const BLOBS_CUT_TOP = 100;

export interface PersonHeroCardProps {
  name: string;
  subtitle?: string;
  notes?: string | null;
  /** Everything received from this person and everything paid to them; null when not known. */
  totals: { receivedMinor: bigint; paidMinor: bigint } | null;
  currencyLabel: string;
  /** The person is not read yet: the fixed words and the wallet stay, the rest is bones. */
  loading?: boolean;
}

/**
 * Person detail hero card, in Home's look (Zaki, Dec 24): the identity row with the wallet badge,
 * then ليك (all that was paid to this person) at the start side and عليك (all that was received
 * from them) below it at the end side; when the two are equal, Home's خالص, smaller. No net
 * balance. The note is last.
 */
export function PersonHeroCard({
  name,
  subtitle,
  notes,
  totals,
  currencyLabel,
  loading,
}: PersonHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { t } = useTranslation('persons');
  const settled = totals?.receivedMinor === totals?.paidMinor;
  const card = heroCard[scheme];
  const tone = card.text;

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
        <View style={styles.main}>
          {/* Behind this part only: they fade out above the note, whatever its length. */}
          <HeroBlobs base={card.base} settled={loading || settled} cutTop={BLOBS_CUT_TOP} />
          <View style={styles.topRow}>
            <View style={styles.identity}>
              {loading ? (
                <>
                  <Bone width={136} height={20} line={28} radius={10} />
                  <Bone width={84} height={10} line={17} style={styles.subtitleBone} />
                </>
              ) : (
                <>
                  <Text style={[styles.name, { color: tone.primary }]} numberOfLines={2}>
                    {name}
                  </Text>
                  {subtitle ? (
                    <Text
                      // The caption colour, not Home's grey: this is small text on the strongest colour.
                      style={[styles.subtitle, { color: homeHero[scheme].caption }]}
                      numberOfLines={1}
                    >
                      {subtitle}
                    </Text>
                  ) : null}
                </>
              )}
            </View>
            <View
              style={[
                styles.walletBadge,
                isDark
                  ? {
                      backgroundColor: heroCard.dark.badge.background,
                      borderColor: heroCard.dark.badge.border,
                    }
                  : { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderDefault },
              ]}
            >
              <Icon name="wallet" size={22} color={tone.icon} />
            </View>
          </View>

          {loading ? (
            <View style={styles.sides}>
              <HeroSides owedToMeMinor={0n} iOweMinor={0n} loading />
            </View>
          ) : totals && settled ? (
            <HeroSettled subtitle={t('details.settledSubtitle')} scale={SETTLED_SCALE} />
          ) : totals ? (
            <View style={styles.sides}>
              <HeroSides
                owedToMeMinor={totals.paidMinor}
                iOweMinor={totals.receivedMinor}
                currency={currencyLabel}
              />
            </View>
          ) : null}
        </View>

        <HeroNote text={notes} style={styles.note} />
      </View>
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
    paddingBottom: 14,
    overflow: 'hidden',
  },
  main: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: spacing.space2,
  },
  sides: {
    marginTop: spacing.space4,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  subtitleBone: {
    marginTop: 5,
  },
  walletBadge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // With the space under the amounts, 16 between them.
  note: {
    marginTop: spacing.space2,
    paddingHorizontal: 20,
  },
}));
