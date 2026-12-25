import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { HeroBackground, useHeroText } from '@/components/HeroBackground';
import { Icon } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { BACKUP_NOTE_COLORS, BACKUP_NOTE_ICONS } from '@/features/backup/backupCloud';
import type { BackupNoteTone } from '@/features/backup/backupNote';
import { FadedAvatar } from '@/features/backup/FadedAvatar';
import {
  createStyles,
  hairlineWidth,
  icon,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

const AVATAR = 60;
const STRIP = 52;
const CLOUD = 16;
/** In dark the strip is a shade darker; in light that shade is the page's own, so a line sets it off. */
const STRIP_SHADE = 'rgba(0, 0, 0, 0.16)';

export interface SettingsHeroProps {
  /** The name Home greets with, or the word "Account" without one. */
  title: string;
  /** The linked Google account; without one there is no email line. */
  email: string | null;
  photo: string | null;
  /** The strip: `none` is a grey cloud. Null until the state is read, and the strip keeps its place. */
  note: { tone: BackupNoteTone | 'none'; text: string } | null;
  /** Only after a failure that a tap here can fix. */
  retry: { onPress: () => void; loading: boolean } | null;
  onPress: () => void;
}

/**
 * The account at the top of Settings (Zaki's drawing, Dec 25): photo, name and email, and in a strip
 * of its own the last backup, or what stopped it with "Try again". A tap anywhere else on it opens
 * the account.
 */
export function SettingsHero({ title, email, photo, note, retry, onPress }: SettingsHeroProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { strong } = useHeroText();
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(typography.caption.fontSize);
  const [size, setSize] = useState({ width, height: 152 });

  return (
    // The card takes the touch, and its parts are what a screen reader stops at: the account, the
    // last backup, and the button, which it could not reach inside one large button.
    <Pressable
      testID="settings-hero"
      onPress={onPress}
      accessible={false}
      focusable={false}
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
        <View
          testID="settings-hero-account"
          accessible
          accessibilityRole="button"
          accessibilityLabel={[t('settings:rows.account'), title, email]
            .filter((part, index, all) => part && all.indexOf(part) === index)
            .join(', ')}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={onPress}
          style={styles.account}
        >
          <FadedAvatar photo={photo} size={AVATAR} />
          <View style={styles.identity}>
            <Text style={[styles.name, { color: strong }]} numberOfLines={2}>
              {title}
            </Text>
            {email ? (
              <Text
                // Small words on the glow, so not the hero's own grey.
                style={[styles.email, { color: colors.textSecondary }]}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {`\u2066${email}\u2069`}
              </Text>
            ) : null}
          </View>
          <Icon
            name={i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight'}
            size={icon.size - spacing.space2}
            color={colors.textSecondary}
          />
        </View>
        <View
          style={[
            styles.strip,
            isDark
              ? { backgroundColor: STRIP_SHADE }
              : { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
          ]}
        >
          {note ? (
            <View testID="backup-note" accessible accessibilityRole="text" style={styles.note}>
              <View testID={`backup-note-icon-${note.tone}`}>
                <Icon
                  name={note.tone === 'none' ? 'cloud' : BACKUP_NOTE_ICONS[note.tone]}
                  size={CLOUD}
                  color={
                    note.tone === 'none' ? colors.textSecondary : BACKUP_NOTE_COLORS[note.tone]
                  }
                />
              </View>
              <Text style={[styles.noteText, centred, { color: colors.textSecondary }]}>
                {note.text}
              </Text>
            </View>
          ) : null}
          {retry ? (
            <Button
              size="small"
              fullWidth={false}
              label={t('backup:sync.retry')}
              accessibilityLabel={t('backup:note.retryA11y')}
              loading={retry.loading}
              onPress={retry.onPress}
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  shell: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  cardDark: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space5,
    paddingBottom: spacing.space5,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.title.fontSize,
    fontWeight: '500',
    lineHeight: 26,
  },
  email: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  // The cloud and its words at the start, the button at the end (Zaki, Dec 25).
  strip: {
    minHeight: STRIP,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
    paddingHorizontal: spacing.space6,
    paddingVertical: spacing.space2,
  },
  note: {
    flexShrink: 1,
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
