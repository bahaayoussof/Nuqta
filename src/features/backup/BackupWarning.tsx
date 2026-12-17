import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { type BackupWarning as Warning, dueWarning } from '@/services/backup/backupHealth';
import { markWarningShown } from '@/services/backup/backupService';

import { backupWarningText } from './backupStatusText';
import { backupStateKey, useBackupState } from './useBackup';

/**
 * Home's backup warning: shown when backups start failing, again after 7 and 30 days, never on
 * every launch (it counts as seen once shown). Gone as soon as a backup succeeds, or once tapped;
 * the tap opens Settings, whose first row is the backup row.
 */
export function BackupWarning() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: state } = useBackupState();
  const [shown, setShown] = useState<Warning | null>(null);
  const marking = useRef(false);

  useEffect(() => {
    if (!state || shown || marking.current) return;
    const due = dueWarning(state, Date.now());
    if (!due) return;
    // Counted as seen before it shows, so a crash or quick exit never makes it show every launch.
    marking.current = true;
    void markWarningShown()
      .then(() => {
        setShown(due);
        return qc.invalidateQueries({ queryKey: backupStateKey });
      })
      .finally(() => {
        marking.current = false;
      });
  }, [state, shown, qc]);

  // A success clears `lastError`: the warning goes with it.
  if (!shown || !state?.lastError) return null;
  const message = backupWarningText(t, shown, state, i18n.language);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      onPress={() => {
        setShown(null);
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
