import { Pressable, Text } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { createStyles, spacing } from '@/design-system/tokens';

import type { BackupNote, BackupNoteTone } from './backupNote';

/** Owner's colours (Dec 18), the same in both themes: colour on the icon, the text stays muted. */
export const BACKUP_NOTE_COLORS: Record<BackupNoteTone, string> = {
  ok: '#4ADE80',
  stale: '#F5B942',
  failed: '#F87171',
};
const TEXT_COLOR = '#7C8A9B';
const ICON_SIZE = 16;

// A cloud outline on a 16-unit box; the mark inside says the state.
const CLOUD = 'M4.5 12.5H11.5A3 3 0 0 0 12.1 6.56A4.5 4.5 0 0 0 3.6 7.9A2.35 2.35 0 0 0 4.5 12.5Z';

/** Cloud with a check (ok), a dot (stale) or a slash (failed). */
export function BackupCloudIcon({ tone }: { tone: BackupNoteTone }) {
  const color = BACKUP_NOTE_COLORS[tone];
  const stroke = {
    stroke: color,
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <Svg
      width={ICON_SIZE}
      height={ICON_SIZE}
      viewBox="0 0 16 16"
      testID={`backup-note-icon-${tone}`}
    >
      <Path d={CLOUD} fill="none" {...stroke} />
      {tone === 'ok' ? <Path d="M6.2 9.8L7.5 11L9.8 8.7" fill="none" {...stroke} /> : null}
      {tone === 'stale' ? <Circle cx={8} cy={9.9} r={1.25} fill={color} /> : null}
      {tone === 'failed' ? <Line x1={2.5} y1={2.5} x2={13.5} y2={13.5} {...stroke} /> : null}
    </Svg>
  );
}

/**
 * The backup note above the Settings Account card (owner, Dec 18): 16 px cloud + 11.5 px text on
 * one line, at the screen title's 24 px start edge, 10 px above the card. Tappable only when it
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
      <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">
        {note.text}
      </Text>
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
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
    color: TEXT_COLOR,
  },
}));
