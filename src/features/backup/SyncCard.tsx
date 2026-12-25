import { Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { RowCard } from '@/components/RowCard';
import { createStyles, icon, radius, spacing, useColors } from '@/theme/tokens';

import { BACKUP_NOTE_COLORS, BACKUP_NOTE_ICONS } from './BackupNoteLine';
import type { BackupNoteTone } from './backupNote';

/** From this font scale the button goes under the texts, so they keep a readable width. */
const STACK_FROM_SCALE = 1.5;

export interface SyncCardProps {
  title: string;
  /** The cloud and its colour; `none`: nothing to say yet, a grey cloud. */
  tone: BackupNoteTone | 'none';
  /** When the last backup was. */
  last: string;
  /** Why syncing needs the user. `error` is red. */
  reason?: { text: string; error: boolean } | null;
  /** A longer warning, on lines of its own under the rest. */
  warning?: string | null;
  /** The word at the end when all is saved; the button takes its place when there is a step. */
  done?: string | null;
  action?: { label: string; onPress: () => void; loading: boolean; disabled: boolean } | null;
}

/**
 * The Account screen's sync card (Zaki, Dec 25), laid out as a transaction's card: a cloud, "Sync"
 * over the last backup, and at the end one word when everything is saved, or the one button that is
 * needed now.
 */
export function SyncCard({ title, tone, last, reason, warning, done, action }: SyncCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FROM_SCALE;

  return (
    // The radius of the Settings cards: 20 looked too round on this one card (Zaki, Dec 25).
    <RowCard testID="sync-card" borderRadius={radius.lg}>
      <View style={styles.body}>
        <View style={[styles.row, stacked && styles.stacked]}>
          <View style={[styles.leading, stacked && styles.leadingStacked]}>
            <View style={styles.well}>
              <Icon
                name={tone === 'none' ? 'cloud' : BACKUP_NOTE_ICONS[tone]}
                size={icon.size - spacing.space1}
                color={tone === 'none' ? colors.textMuted : BACKUP_NOTE_COLORS[tone]}
              />
            </View>
            <View style={styles.texts}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
              <Text testID="sync-last" style={[styles.small, { color: colors.textMuted }]}>
                {last}
              </Text>
              {reason ? (
                <Text
                  testID="sync-reason"
                  accessibilityRole={reason.error ? 'alert' : undefined}
                  style={[
                    styles.small,
                    styles.reason,
                    { color: reason.error ? colors.error : colors.textSecondary },
                  ]}
                >
                  {reason.text}
                </Text>
              ) : null}
            </View>
          </View>
          {action ? (
            <Button
              size="compact"
              fullWidth={stacked}
              label={action.label}
              loading={action.loading}
              disabled={action.disabled}
              onPress={action.onPress}
            />
          ) : done ? (
            <Text testID="sync-done" style={[styles.done, { color: colors.textPrimary }]}>
              {done}
            </Text>
          ) : null}
        </View>
        {warning ? (
          <Text accessibilityRole="alert" style={[styles.small, { color: colors.error }]}>
            {warning}
          </Text>
        ) : null}
      </View>
    </RowCard>
  );
}

// The sizes of `TransactionRow`.
const useStyles = createStyles((t) => ({
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  body: {
    padding: spacing.space4,
    gap: spacing.space3,
    alignItems: 'flex-start',
  },
  row: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
  },
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    minWidth: 0,
  },
  // In a column, `flex: 1` would take the height, not the width.
  leadingStacked: { flex: undefined },
  well: {
    width: spacing.space6,
    height: spacing.space6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  texts: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  small: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  reason: { marginTop: spacing.space1 },
  done: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: '700',
    lineHeight: t.typography.bodyStrong.lineHeight,
    flexShrink: 0,
  },
}));
