import { Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconWords } from '@/components/IconWords';
import { createStyles, homeHero, spacing, useColors, useElevationScheme } from '@/theme/tokens';

import { BACKUP_NOTE_COLORS, BACKUP_NOTE_ICONS } from './backupCloud';
import type { BackupNoteTone } from './backupNote';

const CLOUD = 16;
/** A small button's own padding, above and under its line and at its sides. */
const LINK_PADDING_Y = 6;
const LINK_PADDING_X = 10;

export interface SyncRowProps {
  /** Only read out, before the last backup. */
  title: string;
  /** The cloud and its colour; `none`: nothing to say yet, a grey cloud. */
  tone: BackupNoteTone | 'none';
  /** When the last backup was. */
  last: string;
  /** Why syncing needs the user. `error` is red. */
  reason?: { text: string; error: boolean } | null;
  /** A longer warning, on lines of its own under the rest. */
  warning?: string | null;
  /** All is saved: only read out, after the last backup. The green cloud says it on screen. */
  done?: string | null;
  action?: { label: string; onPress: () => void; loading: boolean; disabled: boolean } | null;
}

/**
 * Syncing, as the last row of the Account screen's hero (Zaki, Jan 2): a cloud and the last backup
 * at the start, and at the end the one link that is needed now. No card and no "Sync" word. The row
 * is as high with the link as without it, so the hero keeps its height when the link comes or goes.
 * Only a reason or a warning adds lines under it.
 */
export function SyncRow({ title, tone, last, reason, warning, done, action }: SyncRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const { fontScale } = useWindowDimensions();
  const caption = homeHero[scheme].caption;
  const linkHeight = styles.small.lineHeight * fontScale + 2 * LINK_PADDING_Y;

  return (
    <View testID="sync-row" style={styles.body}>
      <View testID="sync-line" style={[styles.row, { minHeight: linkHeight }]}>
        <View style={styles.leading}>
          <IconWords
            testID="sync-last"
            accessibilityLabel={[title, last, done].filter(Boolean).join(', ')}
            icon={
              <Icon
                name={tone === 'none' ? 'cloud' : BACKUP_NOTE_ICONS[tone]}
                size={CLOUD}
                color={tone === 'none' ? colors.textSecondary : BACKUP_NOTE_COLORS[tone]}
              />
            }
            style={[styles.small, styles.last, { color: caption }]}
          >
            {last}
          </IconWords>
        </View>
        {action ? (
          // The link's words end on the row's edge, not its touch padding.
          <View style={styles.link}>
            <Button
              variant="link"
              size="small"
              fullWidth={false}
              label={action.label}
              loading={action.loading}
              disabled={action.disabled}
              onPress={action.onPress}
            />
          </View>
        ) : null}
      </View>
      {reason ? (
        <Text
          testID="sync-reason"
          accessibilityRole={reason.error ? 'alert' : undefined}
          style={[styles.small, { color: reason.error ? colors.error : caption }]}
        >
          {reason.text}
        </Text>
      ) : null}
      {warning ? (
        <Text accessibilityRole="alert" style={[styles.small, { color: colors.error }]}>
          {warning}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  body: {
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  row: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
  },
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  link: { marginEnd: -LINK_PADDING_X },
  small: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '500',
  },
  last: { flexShrink: 1 },
}));
