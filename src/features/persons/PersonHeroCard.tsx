import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { HeroBlobs, HeroSettled, HeroSides } from '@/components/BalanceHero';
import { Icon } from '@/components/Icon';
import { textDirection } from '@/lib/bidi';
import {
  createStyles,
  heroCard,
  homeHero,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/** A closed note's lines. */
const NOTE_LINES = 2;

/** The settled خالص beside Home's. */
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
}

/**
 * Person detail hero card, in Home's look (Zaki, Dec 24): the identity row with the wallet badge,
 * then ليك (all that was paid to this person) at the start side and عليك (all that was received
 * from them) below it at the end side; when the two are equal, Home's خالص, smaller. No net
 * balance. The note is last: opening a long one only grows the card downward, so nothing above it
 * moves.
 */
export function PersonHeroCard({
  name,
  subtitle,
  notes,
  totals,
  currencyLabel,
}: PersonHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { t, i18n } = useTranslation('persons');
  // Two lines until tapped: a long note could not be read here at all (audit Dec 24, #30).
  const [notesOpen, setNotesOpen] = useState(false);
  // Longer than that: only then "More" shows and the note answers to a tap (Zaki, Dec 24).
  const [notesLong, setNotesLong] = useState<boolean | null>(null); // null until measured

  const trimmedNotes = notes?.trim();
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
          <HeroBlobs base={card.base} settled={settled} cutTop={BLOBS_CUT_TOP} />
          <View style={styles.topRow}>
            <View style={styles.identity}>
              <Text style={[styles.name, { color: tone.primary }]} numberOfLines={2}>
                {name}
              </Text>
              {subtitle ? (
                <Text
                  // Home's name colour, not its grey: this is small text on the strongest colour.
                  style={[styles.subtitle, { color: homeHero[scheme].greeting.name }]}
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
              ) : null}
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

          {totals && settled ? (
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

        {trimmedNotes ? (
          <Pressable
            onPress={() => setNotesOpen((open) => !open)}
            disabled={notesLong === false}
            accessibilityRole={notesLong === false ? undefined : 'button'}
            accessibilityLabel={trimmedNotes}
            accessibilityState={notesLong === false ? undefined : { expanded: notesOpen }}
            hitSlop={spacing.space2}
            // The note's own language decides its side; the icon and "More" go with it.
            style={[styles.notesRow, { direction: textDirection(trimmedNotes, i18n.dir()) }]}
          >
            <View style={styles.notesIcon}>
              <Icon name="note" size={14} color={tone.icon} />
            </View>
            <View style={styles.notesBody}>
              <Text
                style={[styles.notesText, { color: tone.label }]}
                numberOfLines={notesOpen ? undefined : NOTE_LINES}
                ellipsizeMode="tail"
              >
                {trimmedNotes}
              </Text>
              {/* The whole note, unseen: a Text cut at two lines cannot say that there was more. */}
              <Text
                testID="person-notes-measure"
                style={[styles.notesText, styles.notesMeasure]}
                onTextLayout={(e) => setNotesLong(e.nativeEvent.lines.length > NOTE_LINES)}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
              >
                {trimmedNotes}
              </Text>
              {notesLong ? (
                <Text style={[styles.notesToggle, { color: tone.label }]}>
                  {t(notesOpen ? 'details.notesLess' : 'details.notesMore')}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null}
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
  walletBadge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notesRow: {
    marginTop: spacing.space2, // sets the note apart from the amounts without a line
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  notesIcon: {
    marginTop: 2,
  },
  notesBody: {
    flex: 1,
    alignItems: 'flex-start',
  },
  notesText: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  notesMeasure: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    opacity: 0,
  },
  // At the side opposite the text: left under an Arabic note, right under an English one (Zaki,
  // Dec 24). The note's own grey, set apart by its weight and its side.
  notesToggle: {
    alignSelf: 'flex-end',
    marginTop: spacing.space1,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
}));
