import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { HeroBlobs } from '@/components/BalanceHero';
import { Icon } from '@/components/Icon';
import { WORDMARK_ASPECT, Wordmark } from '@/components/Wordmark';
import {
  createStyles,
  heroCard,
  heroWordmarkOpacity,
  homeHero,
  icon,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

import { BACKUP_NOTE_COLORS, BACKUP_NOTE_ICONS } from './BackupNoteLine';
import type { BackupNoteTone } from './backupNote';

/** Keeps an email left-to-right inside Arabic text. */
const isolateLtr = (text: string) => `\u2066${text}\u2069`;

/** Wordmark width as a share of the screen width. */
const WORDMARK_SHARE = 0.58;
/** As on a person's card: the colours start above it, as if from the top of the screen. */
const BLOBS_CUT_TOP = 100;
const AVATAR = 56;

/** `none`: linked, but nothing backed up yet. */
export type AccountStatus = { tone: BackupNoteTone | 'none'; text: string };

export interface AccountHeroCardProps {
  /** The name Home greets with; empty shows `namePlaceholder`. */
  name: string;
  namePlaceholder: string;
  onEditName: () => void;
  editNameLabel: string;
  /** The linked Google account; without one there is no email line. */
  email: string | null;
  photo: string | null;
  /** The last backup, small and grey under the rest; null shows no line. */
  status: AccountStatus | null;
}

/**
 * The Account screen's hero, in the person card's look (Zaki, Dec 25): the name with its edit
 * button and the email at the start side, the Google photo at the end, then the last backup in
 * small grey text, over the faint نُقْطة wordmark. The colours are the greys of a settled hero: no
 * money here. The backup icon has colour only when the backup is old or failed.
 */
export function AccountHeroCard({
  name,
  namePlaceholder,
  onEditName,
  editNameLabel,
  email,
  photo,
  status,
}: AccountHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { width } = useWindowDimensions();
  const card = heroCard[scheme];
  const tone = card.text;
  const wordmarkWidth = width * WORDMARK_SHARE;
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
          // Tall enough for the whole wordmark; large text only makes it taller.
          { backgroundColor: card.base, minHeight: wordmarkWidth * WORDMARK_ASPECT + 64 },
          isDark
            ? { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.06)' }
            : heroCard.light.border,
        ]}
      >
        <HeroBlobs base={card.base} settled cutTop={BLOBS_CUT_TOP} />
        <View
          style={styles.wordmark}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <Wordmark
            width={wordmarkWidth}
            color={colors.wordmark}
            opacity={heroWordmarkOpacity[scheme]}
          />
        </View>

        <View style={styles.topRow}>
          <View style={styles.identity}>
            {/* The name and its button are one target. */}
            <Pressable
              testID="account-name"
              onPress={onEditName}
              accessibilityRole="button"
              accessibilityLabel={editNameLabel}
              hitSlop={spacing.space2}
              style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}
            >
              <Text
                style={[styles.name, { color: name ? tone.primary : tone.label }]}
                numberOfLines={2}
              >
                {name || namePlaceholder}
              </Text>
              <View
                style={[
                  styles.edit,
                  isDark
                    ? {
                        backgroundColor: heroCard.dark.badge.background,
                        borderColor: heroCard.dark.badge.border,
                      }
                    : { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderDefault },
                ]}
              >
                <Icon name="pen" size={icon.size - spacing.space2} color={tone.primary} />
              </View>
            </Pressable>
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
          <View
            testID="account-avatar"
            style={[
              styles.avatar,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderDefault },
            ]}
          >
            {/* The icon stays under the photo: no blank circle while it loads or with no internet. */}
            <Icon name="account" color={colors.textSecondary} size={icon.size} />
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
        </View>

        {status ? (
          <View testID="account-backup-status" style={styles.status}>
            <Icon
              name={status.tone === 'none' ? 'cloud' : BACKUP_NOTE_ICONS[status.tone]}
              size={16}
              color={
                status.tone === 'none' || status.tone === 'ok'
                  ? tone.label
                  : BACKUP_NOTE_COLORS[status.tone]
              }
            />
            <Text style={[styles.statusText, { color: tone.label }]}>{status.text}</Text>
          </View>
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
    padding: spacing.space5,
    gap: spacing.space4,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  // Behind the texts, a little below the middle: clear of the name.
  wordmark: {
    ...StyleSheet.absoluteFill,
    top: spacing.space5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.space3,
  },
  identity: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: spacing.space3,
  },
  pressed: { opacity: 0.75 },
  name: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  edit: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  email: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  photo: { borderRadius: AVATAR / 2 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  statusText: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    fontWeight: t.typography.caption.fontWeight,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
