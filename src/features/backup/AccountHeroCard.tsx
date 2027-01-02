import { Text, View } from 'react-native';

import { HeroBlobs } from '@/components/BalanceHero';
import { createStyles, heroCard, homeHero, spacing, useElevationScheme } from '@/theme/tokens';

import { FadedAvatar } from './FadedAvatar';
import { SyncRow, type SyncRowProps } from './SyncRow';

/** Keeps an email left-to-right inside Arabic text. */
const isolateLtr = (text: string) => `\u2066${text}\u2069`;

/** As on a person's card: the colours start above it, as if from the top of the screen. */
const BLOBS_CUT_TOP = 100;
const PADDING_TOP = 28;
const AVATAR = 88;

export interface AccountHeroCardProps {
  /** The name Home greets with; empty shows `namePlaceholder`, which opens the name to edit. */
  name: string;
  namePlaceholder: string;
  onAddName: () => void;
  /** The linked Google account; without one there is no email line. Shown only, never edited. */
  email: string | null;
  photo: string | null;
  /** Syncing, the hero's last row; null without a linked account. */
  sync?: SyncRowProps | null;
}

/**
 * The Account screen's hero (Zaki, Jan 2): the Google photo at the start (the right in Arabic), as
 * on Settings, the name and the email beside it, and syncing on a row of its own at the foot. No
 * نُقْطة behind them. The colours are the greys of a settled person's card: no money here.
 */
export function AccountHeroCard({
  name,
  namePlaceholder,
  onAddName,
  email,
  photo,
  sync,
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
        testID="account-hero"
        style={[
          styles.card,
          { backgroundColor: card.base },
          isDark
            ? { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.06)' }
            : heroCard.light.border,
        ]}
      >
        <HeroBlobs base={card.base} settled cutTop={BLOBS_CUT_TOP} />

        <View testID="account-identity" style={styles.identity}>
          <FadedAvatar photo={photo} size={AVATAR} />
          <View style={styles.texts}>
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
                // The caption colour, as the person's subtitle: small text on the strongest colour.
                style={[styles.email, { color: homeHero[scheme].caption }]}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {isolateLtr(email)}
              </Text>
            ) : null}
          </View>
        </View>
        {sync ? <SyncRow {...sync} /> : null}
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
    paddingTop: PADDING_TOP,
    paddingBottom: spacing.space5,
    paddingHorizontal: spacing.space6,
    gap: spacing.space4,
    overflow: 'hidden',
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space4,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  texts: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  email: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
}));
