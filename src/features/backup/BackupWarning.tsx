import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { dueWarning, warningFor } from '@/services/backup/backupHealth';
import {
  clearsByItself,
  getBackupState,
  hasUnsavedChanges,
  markWarningShown,
  retryFailedBackup,
} from '@/services/backup/backupService';

import { backupWarningText } from './backupStatusText';
import { backupStateKey, useBackupState } from './useBackup';

/**
 * Home's backup warning: shown when backups start failing, again after 7 and 30 days, never on
 * every launch (it counts as seen once shown). Gone as soon as a backup succeeds, or once tapped;
 * the tap opens Settings, whose first row is the backup row. Before it shows, a failure that
 * clears by itself (no internet) is tried once more: it shows only when that try fails too, so a
 * backup that failed as the app left the screen never warns "no internet" on a working connection.
 * It shows only while this device holds data Drive doesn't have yet. While it shows, a failure
 * that clears by itself is tried again every minute, so it goes once the connection is back.
 */
export const RETRY_WHILE_SHOWN_MS = 60 * 1000;

export function BackupWarning() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: state } = useBackupState();
  const [shown, setShown] = useState(false);
  const marking = useRef(false);
  /** The failure last looked at: each one is weighed once, never in a loop of re-reads. */
  const checked = useRef<string | null>(null);

  useEffect(() => {
    if (!state || shown || marking.current) return;
    const failure = `${state.lastError}|${state.lastAttemptAt}|${state.failingSince}|${state.warningsShown}`;
    if (checked.current === failure) return;
    if (!dueWarning(state, Date.now())) return;
    checked.current = failure;
    marking.current = true;
    void (async () => {
      await retryFailedBackup().catch(() => null);
      // Decided on the state after that try: a success leaves nothing to warn about.
      const due = dueWarning(await getBackupState(), Date.now());
      if (due && (await hasUnsavedChanges())) {
        // Counted as seen before it shows, so a crash or quick exit never makes it show every launch.
        await markWarningShown();
        setShown(true);
      }
      await qc.invalidateQueries({ queryKey: backupStateKey });
    })().finally(() => {
      marking.current = false;
    });
  }, [state, shown, qc]);

  const retrying = shown && clearsByItself(state?.lastError ?? null);
  useEffect(() => {
    if (!retrying) return;
    const timer = setInterval(() => {
      void retryFailedBackup()
        .catch(() => null)
        .then(() => qc.invalidateQueries({ queryKey: backupStateKey }));
    }, RETRY_WHILE_SHOWN_MS);
    return () => clearInterval(timer);
  }, [retrying, qc]);

  // A success clears `lastError`: the warning goes with it. Its text follows the latest failure.
  if (!shown || !state?.lastError) return null;
  const message = backupWarningText(t, warningFor(state.lastError), state, i18n.language);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      onPress={() => {
        setShown(false);
        router.navigate('/settings' as Href);
      }}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: colors.warningSurface, borderColor: colors.warning },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="alert" color={colors.warning} />
      <View style={styles.textSlot}>
        <Text style={[styles.text, { color: colors.textPrimary }]}>{message}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  pressed: { opacity: 0.7 },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  textSlot: { flex: 1, alignItems: 'flex-start' },
  text: { fontFamily: t.fontFamily, ...t.typography.body },
}));
