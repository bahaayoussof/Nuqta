import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { GoogleButton } from '@/features/backup/GoogleButton';
import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
  useLatestBackup,
} from '@/features/backup/useBackup';
import { formatDateTime } from '@/lib/dates';
import { backupErrorKey } from '@/services/backup/errors';
import { useTimedFlag } from '@/lib/useTimedFlag';

/**
 * Backup (Settings → Backup): link Google Drive, see the last backup and why one failed, back up
 * now, restore Drive's newest copy (after a confirmation), or unlink. Hook calls only.
 */
export default function BackupScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const { data: state } = useBackupState();
  const actions = useBackupActions();
  const showConflict = useConflictSheet((s) => s.setDismissed);
  const [confirm, setConfirm] = useState<'restore' | 'unlink' | null>(null);
  const [savedVisible, showSaved] = useTimedFlag();
  const [restoredVisible, showRestored] = useTimedFlag();
  const latest = useLatestBackup(confirm === 'restore');

  const linked = Boolean(state?.linkedEmail);
  const busy =
    actions.link.isPending ||
    actions.backupNow.isPending ||
    actions.restore.isPending ||
    actions.unlink.isPending;
  const actionError = busy
    ? null
    : backupActionErrorKey(actions.link.error ?? actions.backupNow.error ?? actions.restore.error);
  // The last failure, also from an automatic backup, until a backup succeeds.
  const errorKey = actionError ?? (state?.lastError ? backupErrorKey(state.lastError) : null);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('backup:screen.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('backup:screen.back')}
      />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.text, { color: colors.textSecondary }]}>
          {t('backup:screen.intro')}
        </Text>

        {errorKey ? (
          <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
            {t(errorKey)}
          </Text>
        ) : null}

        {state?.conflict ? (
          <View style={styles.group}>
            <Text style={[styles.strong, { color: colors.textPrimary }]}>
              {t('backup:conflict.title')}
            </Text>
            <Button label={t('backup:conflict.merge')} onPress={() => showConflict(false)} />
          </View>
        ) : null}

        {!linked ? (
          <View style={styles.group}>
            <GoogleButton
              label={t('backup:screen.link')}
              busy={actions.link.isPending}
              onPress={() => actions.link.mutate(undefined, { onSuccess: () => showSaved() })}
            />
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t('backup:screen.linkCaption')}
            </Text>
          </View>
        ) : (
          <View style={styles.group}>
            <Text style={[styles.strong, { color: colors.textPrimary }]}>
              {t('backup:screen.linkedAs', { email: state?.linkedEmail })}
            </Text>
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {state?.lastBackupAt
                ? t('backup:screen.lastBackup', {
                    when: formatDateTime(state.lastBackupAt, i18n.language),
                  })
                : t('backup:screen.noBackupYet')}
            </Text>
            <Text style={[styles.text, { color: colors.textMuted }]}>
              {t('backup:screen.auto')}
            </Text>
            <Button
              label={t('backup:screen.backupNow')}
              loading={actions.backupNow.isPending}
              disabled={busy}
              onPress={() =>
                actions.backupNow.mutate(undefined, {
                  onSuccess: (r) => (r.kind === 'backed_up' ? showSaved() : showConflict(false)),
                })
              }
            />
            <Button
              label={t('backup:screen.restore')}
              variant="secondary"
              loading={actions.restore.isPending}
              disabled={busy}
              onPress={() => setConfirm('restore')}
            />
            <Button
              label={t('backup:screen.unlink')}
              variant="destructive-outline"
              disabled={busy}
              onPress={() => setConfirm('unlink')}
            />
          </View>
        )}
      </ScrollView>

      <View style={styles.toast} pointerEvents="none">
        <Toast visible={savedVisible} message={t('backup:screen.backedUp')} />
        <Toast visible={restoredVisible} message={t('backup:screen.restored')} />
      </View>

      <Dialog
        visible={confirm === 'restore'}
        title={t('backup:restoreConfirm.title')}
        description={
          latest.data
            ? t('backup:restoreConfirm.body', {
                date: formatDateTime(latest.data.createdAt, i18n.language),
              })
            : latest.isPending
              ? t('backup:start.lookingUp')
              : latest.isSuccess
                ? t('backup:errors.notFound')
                : undefined
        }
        errorText={
          latest.isError ? t(backupActionErrorKey(latest.error) ?? 'backup:errors.generic') : null
        }
        cancelLabel={t('backup:restoreConfirm.cancel')}
        confirmLabel={latest.data ? t('backup:restoreConfirm.confirm') : undefined}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          actions.restore.mutate(undefined, { onSuccess: () => showRestored() });
        }}
      />
      <Dialog
        visible={confirm === 'unlink'}
        title={t('backup:unlinkConfirm.title')}
        description={t('backup:unlinkConfirm.body')}
        cancelLabel={t('backup:unlinkConfirm.cancel')}
        confirmLabel={t('backup:unlinkConfirm.confirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          actions.unlink.mutate();
        }}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: { padding: spacing.space6, gap: spacing.space4 },
  group: { gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'center' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
  toast: {
    position: 'absolute',
    bottom: spacing.space4,
    start: spacing.space4,
    end: spacing.space4,
    gap: spacing.space2,
  },
}));
