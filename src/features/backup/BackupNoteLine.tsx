import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { createStyles, spacing, useColors } from '@/theme/tokens';

import type { BackupNote, BackupNoteTone } from './backupNote';

/** Owner's colours (Dec 18), the same in both themes. Only the icon has colour; the text is muted. */
export const BACKUP_NOTE_COLORS: Record<BackupNoteTone, string> = {
  ok: '#4ADE80',
  stale: '#F5B942',
  failed: '#F87171',
};
const ICON_SIZE = 16;

/** Solar clouds (the app's only icon set): with a check, plain, and crossed out. */
export const BACKUP_NOTE_ICONS: Record<BackupNoteTone, IconName> = {
  ok: 'cloudCheck',
  stale: 'cloud',
  failed: 'cloudOff',
};

/** The note's cloud, in its state's colour. */
export function BackupCloudIcon({ tone }: { tone: BackupNoteTone }) {
  return (
    <View testID={`backup-note-icon-${tone}`}>
      <Icon name={BACKUP_NOTE_ICONS[tone]} size={ICON_SIZE} color={BACKUP_NOTE_COLORS[tone]} />
    </View>
  );
}

/**
 * The backup note above the Settings Account card (owner, Dec 18): 16 px cloud + 12 px text, on
 * one line but for the long note about skipped rows (audit Dec 24, #28), at the screen title's 24 px start edge, 10 px above the card. Tappable only when it
 * offers a retry.
 */
export function BackupNoteLine({
  note,
  onRetry,
  retryAccessibilityLabel,
}: {
  note: BackupNote;
  onRetry?: () => void;
  retryAccessibilityLabel?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const tappable = note.tone === 'failed' && onRetry !== undefined;
  return (
    <Pressable
      testID="backup-note"
      onPress={tappable ? onRetry : undefined}
      accessibilityRole={tappable ? 'button' : 'text'}
      accessibilityLabel={note.text}
      accessibilityHint={tappable ? retryAccessibilityLabel : undefined}
      hitSlop={tappable ? spacing.space2 : undefined}
      style={({ pressed }) => [styles.row, pressed && tappable ? styles.pressed : null]}
    >
      <BackupCloudIcon tone={note.tone} />
      <Text style={[styles.text, { color: colors.textMuted }]}>{note.text}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  // The content already has 16 px padding: 8 more puts the note on the title's 24 px edge.
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'flex-start',
    gap: 6,
    paddingStart: spacing.space2,
    paddingEnd: spacing.space2,
    marginBottom: 10,
  },
  pressed: { opacity: 0.6 },
  text: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
}));
