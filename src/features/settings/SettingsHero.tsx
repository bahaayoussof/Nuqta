import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { HeroBackground, useHeroText } from '@/components/HeroBackground';
import { Icon } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { BACKUP_NOTE_COLORS, BACKUP_NOTE_ICONS } from '@/features/backup/backupCloud';
import type { BackupNoteTone } from '@/features/backup/backupNote';
import { FadedAvatar } from '@/features/backup/FadedAvatar';
import {
  createStyles,
  homeHero,
  icon,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

const HEIGHT = 76;
const AVATAR = 48;
const CLOUD = 16;
const ARROW = icon.size - spacing.space2;
const RADIUS = 28;

export interface SettingsHeroProps {
  /** The name Home greets with, or the word "Account" without one. */
  title: string;
  photo: string | null;
  /** The line under the name: `none` is a grey cloud. Null until the state is read: its place stays. */
  note: { tone: BackupNoteTone | 'none'; text: string } | null;
  onPress: () => void;
}

/**
 * The account at the top of Settings, one low row (Zaki's drawing, Dec 25): the photo, and the name
 * over the last backup or what stopped it. Information only: a tap opens the Account screen, which has
 * the email, the faint نُقْطة and every retry.
 */
export function SettingsHero({ title, photo, note, onPress }: SettingsHeroProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { strong } = useHeroText();
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(typography.caption.fontSize);
  const [size, setSize] = useState({ width, height: HEIGHT });

  return (
    <Pressable
      testID="settings-hero"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[t('settings:rows.account'), title, note?.text]
        .filter((part, index, all) => part && all.indexOf(part) === index)
        .join(', ')}
      style={({ pressed }) => [
        styles.shell,
        {
          boxShadow: isDark
            ? '0 8px 20px rgba(0, 0, 0, 0.35)'
            : '0 8px 20px rgba(15, 23, 42, 0.08)',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize({ width: w, height: h });
        }}
        style={[
          styles.card,
          // Under the gradient, for the moment before it is drawn.
          { backgroundColor: isDark ? '#121A24' : colors.heroEnd },
          isDark && styles.cardDark,
        ]}
      >
        <HeroBackground width={size.width} height={size.height} />
        <View style={styles.row}>
          <FadedAvatar photo={photo} size={AVATAR} />
          <View style={styles.texts}>
            <Text style={[styles.name, { color: strong }]} numberOfLines={1}>
              {title}
            </Text>
            <View testID="backup-note" style={styles.note}>
              {note ? (
                <>
                  <View testID={`backup-note-icon-${note.tone}`}>
                    <Icon
                      name={note.tone === 'none' ? 'cloud' : BACKUP_NOTE_ICONS[note.tone]}
                      size={CLOUD}
                      color={
                        note.tone === 'none' ? colors.textSecondary : BACKUP_NOTE_COLORS[note.tone]
                      }
                    />
                  </View>
                  <Text
                    // The heroes' caption colour: small words on the glow, so not the hero's own grey.
                    style={[styles.noteText, centred, { color: homeHero[scheme].caption }]}
                  >
                    {note.text}
                  </Text>
                </>
              ) : null}
            </View>
          </View>
          <Icon
            name={i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight'}
            size={ARROW}
            color={colors.textSecondary}
          />
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  shell: {
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
  },
  card: {
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
    overflow: 'hidden',
  },
  cardDark: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  // Grows for a message of several lines, and at a large font size.
  row: {
    minHeight: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space6,
    paddingVertical: spacing.space2,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  texts: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 24,
  },
  // Takes the column's width, so that a long message wraps before the arrow.
  note: {
    alignSelf: 'stretch',
    minHeight: CLOUD,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noteText: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '500',
  },
}));
