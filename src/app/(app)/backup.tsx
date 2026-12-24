import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { FormGroup } from '@/components/FormGroup';
import { SettingsRow } from '@/components/SettingsRow';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { GoogleAccountHero } from '@/features/backup/GoogleAccountHero';
import { GoogleButton } from '@/features/backup/GoogleButton';
import { NameSheet } from '@/features/profile/NameSheet';
import { useProfile, useSetDisplayName } from '@/features/profile/useProfile';
import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
  useLatestBackup,
  useLinkedAccount,
  useUndoableRestore,
  useUnsavedChanges,
} from '@/features/backup/useBackup';
import { formatDateTime, formatLocalDate } from '@/lib/dates';
import type { BackupResult } from '@/services/backup/backupService';
import type { DriveBackup } from '@/services/backup/driveClient';
import { backupHealth } from '@/services/backup/backupHealth';
import { backupErrorKey } from '@/services/backup/errors';
import { useTimedFlag } from '@/hooks/useTimedFlag';

/**
 * Backup (Settings → Backup): link Google Drive, see the last backup and why one failed. The
 * actions end the scrolling content, kept at the bottom by a spacer when it is short: "Save a
 * copy" only while this device has unsaved data, "Restore" only when Drive holds a backup (after
 * a confirmation), and "Sign out" (unlink) always.
 */
export default function BackupScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const { data: state } = useBackupState();
  const actions = useBackupActions();
  const showConflict = useConflictSheet((s) => s.setDismissed);
  const [confirm, setConfirm] = useState<'restore' | 'undo' | 'unlink' | null>(null);
  const [savedVisible, showSaved] = useTimedFlag();
  const [restoredVisible, showRestored] = useTimedFlag();
  const [undoneVisible, showUndone] = useTimedFlag();
  const [nameSavedVisible, showNameSaved] = useTimedFlag();
  const [editingName, setEditingName] = useState(false);
  const { profile } = useProfile();
  const setDisplayName = useSetDisplayName();
  const displayName = profile.displayName?.trim() ?? '';
  // A backup Drive already held when an empty phone linked: offered before anything else.
  const [found, setFound] = useState<DriveBackup | null>(null);
  // Saved → the toast; a conflict → its sheet; an empty notebook saves nothing, and a backup
  // already on Drive is offered for restore first.
  const afterBackup = (r: BackupResult) => {
    if (r.kind === 'backed_up') showSaved();
    else if (r.kind === 'conflict') showConflict(false);
    else if (r.found) {
      setFound(r.found);
      setConfirm('restore');
    }
  };
  // A failed action's message belongs to that try only: every new action starts without the
  // previous one's error (a restore that failed must not stay red under a backup that worked),
  // and signing out clears them all — the next account starts clean.
  const { reset: resetLink } = actions.link;
  const { reset: resetBackupNow } = actions.backupNow;
  const { reset: resetEnable } = actions.enable;
  const { reset: resetRestore } = actions.restore;
  const { reset: resetUndo } = actions.undoRestore;
  const clearErrors = useCallback(() => {
    resetLink();
    resetBackupNow();
    resetEnable();
    resetRestore();
    resetUndo();
  }, [resetLink, resetBackupNow, resetEnable, resetRestore, resetUndo]);
  const signedOut = state !== undefined && !state.linkedEmail;
  useEffect(() => {
    if (signedOut) clearErrors();
  }, [signedOut, clearErrors]);
  const insets = useSafeAreaInsets();
  const linked = Boolean(state?.linkedEmail);
  const latest = useLatestBackup(linked);
  const account = useLinkedAccount();
  const unsaved = useUnsavedChanges(linked);
  const undoable = useUndoableRestore();
  const busy =
    actions.link.isPending ||
    actions.backupNow.isPending ||
    actions.enable.isPending ||
    actions.restore.isPending ||
    actions.undoRestore.isPending ||
    actions.unlink.isPending;
  const actionError = busy
    ? null
    : backupActionErrorKey(
        actions.link.error ??
          actions.backupNow.error ??
          actions.enable.error ??
          actions.restore.error ??
          actions.undoRestore.error,
      );
  // Drive permission missing (declined at sign-in, or taken back): the "turn on" button says it.
  const needsPermission = state ? backupHealth(state).kind === 'needs_permission' : false;
  // The last failure, also from an automatic backup, until a backup succeeds.
  const errorKey =
    actionError ??
    (state?.linkLost
      ? 'backup:screen.signInAgain'
      : state?.lastError && !needsPermission
        ? backupErrorKey(state.lastError)
        : null);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={t('backup:screen.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('backup:screen.back')}
      />
      {/* Below the header, so the toast shows at the top like every other screen. The actions end
        the scrolling content; the spacer before them only opens a gap when the content is shorter
        than the screen. */}
      {/* The bottom inset pads the screen, not the scroll content: when a message (no internet,
        a failed backup) makes the content taller than the screen, the scroll area still ends
        above the gesture bar, so the last button is never drawn against it. */}
      <View style={[styles.content, { paddingBottom: insets.bottom }]}>
        <AppScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: spacing.space6 }]}
          onScrollBeginDrag={hideToasts}
        >
          {linked && state?.linkedEmail ? (
            <GoogleAccountHero
              name={account.data?.name ?? state.linkedName}
              email={state.linkedEmail}
              photo={account.data?.photo ?? state.linkedPhoto}
            />
          ) : null}
          <View style={styles.body}>
            {/* The name Home greets with: typed at the start, or Google's on linking; kept after
              sign-out, and editable here. */}
            <FormGroup>
              <SettingsRow
                icon="user"
                label={displayName || t('backup:screen.nameEmpty')}
                accessibilityLabel={`${t('backup:screen.nameRow')}, ${displayName || t('backup:screen.nameEmpty')}`}
                onPress={() => setEditingName(true)}
              />
            </FormGroup>
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {t('backup:screen.intro')}
            </Text>
            {errorKey ? (
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {t(errorKey)}
              </Text>
            ) : null}

            {/* More than one "Nuqta" folder on Drive (L6): backups may land in the wrong one. */}
            {state?.driveFolderDuplicate ? (
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {t('backup:screen.folderDuplicate')}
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

            {linked ? (
              <View style={styles.group}>
                <Text style={[styles.text, { color: colors.textSecondary }]}>
                  {state?.lastSuccessAt
                    ? t('backup:screen.lastBackup', {
                        when: formatDateTime(state.lastSuccessAt, i18n.language),
                      })
                    : t('backup:screen.noBackupYet')}
                </Text>
                <Text style={[styles.text, { color: colors.textMuted }]}>
                  {t('backup:screen.auto')}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.spacer} />

          <View testID="account-actions" style={styles.actions}>
            {/* The week after a restore: the notebook it replaced is still on the phone. */}
            {undoable.data ? (
              <View style={styles.group}>
                <Button
                  label={t('backup:undoRestore.action')}
                  variant="secondary"
                  loading={actions.undoRestore.isPending}
                  disabled={busy}
                  onPress={() => setConfirm('undo')}
                />
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t('backup:undoRestore.caption', {
                    date: formatLocalDate(undoable.data.until, i18n.language),
                  })}
                </Text>
              </View>
            ) : null}
            {!linked ? (
              <View style={styles.group}>
                <GoogleButton
                  label={t('backup:screen.link')}
                  busy={actions.link.isPending}
                  onPress={() => {
                    clearErrors();
                    actions.link.mutate(undefined, { onSuccess: afterBackup });
                  }}
                />
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t('backup:screen.linkCaption')}
                </Text>
              </View>
            ) : (
              <>
                {needsPermission ? (
                  <Button
                    label={t('backup:status.enable')}
                    loading={actions.enable.isPending}
                    disabled={busy}
                    onPress={() => {
                      clearErrors();
                      actions.enable.mutate(undefined, { onSuccess: afterBackup });
                    }}
                  />
                ) : null}
                {unsaved.data && !needsPermission ? (
                  <Button
                    label={t('backup:screen.backupNow')}
                    loading={actions.backupNow.isPending}
                    disabled={busy}
                    onPress={() => {
                      clearErrors();
                      actions.backupNow.mutate(undefined, { onSuccess: afterBackup });
                    }}
                  />
                ) : null}
                {latest.data ? (
                  <Button
                    label={t('backup:screen.restore')}
                    variant="secondary"
                    loading={actions.restore.isPending}
                    disabled={busy}
                    onPress={() => setConfirm('restore')}
                  />
                ) : null}
                <Button
                  label={t('backup:screen.unlink')}
                  variant="destructive-outline"
                  disabled={busy}
                  onPress={() => setConfirm('unlink')}
                />
              </>
            )}
          </View>
        </AppScrollView>

        <ToastOverlay>
          <Toast visible={savedVisible} message={t('backup:screen.backedUp')} />
          <Toast visible={restoredVisible} message={t('backup:screen.restored')} />
          <Toast visible={undoneVisible} message={t('backup:undoRestore.done')} />
          <Toast visible={nameSavedVisible} message={t('backup:screen.nameSaved')} />
        </ToastOverlay>
      </View>

      <NameSheet
        visible={editingName}
        initial={displayName}
        title={t('backup:screen.nameEditTitle')}
        subtitle={t('backup:screen.nameEditBody')}
        buttonLabel={t('backup:screen.nameSave')}
        onClose={() => setEditingName(false)}
        onSave={(name) => {
          setEditingName(false);
          setDisplayName.mutate(name, { onSuccess: () => showNameSaved() });
        }}
      />
      <BottomSheet
        visible={confirm === 'restore'}
        title={t(found ? 'backup:restoreConfirm.foundTitle' : 'backup:restoreConfirm.title')}
        message={
          found
            ? t('backup:restoreConfirm.foundBody', {
                date: formatDateTime(found.createdAt, i18n.language),
              })
            : latest.data
              ? [
                  t('backup:restoreConfirm.body', {
                    date: formatDateTime(latest.data.createdAt, i18n.language),
                  }),
                  // Only when restoring would drop something: data here that Drive does not have.
                  unsaved.data ? t('backup:restoreConfirm.unsaved') : null,
                ]
                  .filter(Boolean)
                  .join(' ')
              : undefined
        }
        closeAccessibilityLabel={t('backup:restoreConfirm.cancel')}
        cancelLabel={t('backup:restoreConfirm.cancel')}
        onClose={() => {
          setConfirm(null);
          setFound(null);
        }}
        // Restoring is the step the user asked for, not a delete: the normal action style.
        primaryAction={
          found || latest.data
            ? {
                label: t('backup:restoreConfirm.confirm'),
                onPress: () => {
                  setConfirm(null);
                  setFound(null);
                  clearErrors();
                  actions.restore.mutate(undefined, { onSuccess: () => showRestored() });
                },
              }
            : undefined
        }
      />
      <BottomSheet
        visible={confirm === 'undo'}
        title={t('backup:undoRestore.title')}
        message={[
          t('backup:undoRestore.body'),
          undoable.data?.changedSince ? t('backup:undoRestore.changed') : null,
        ]
          .filter(Boolean)
          .join(' ')}
        closeAccessibilityLabel={t('backup:undoRestore.cancel')}
        cancelLabel={t('backup:undoRestore.cancel')}
        onClose={() => setConfirm(null)}
        primaryAction={{
          label: t('backup:undoRestore.confirm'),
          tone: undoable.data?.changedSince ? 'destructive' : 'default',
          onPress: () => {
            setConfirm(null);
            clearErrors();
            actions.undoRestore.mutate(undefined, {
              onSuccess: (store) => {
                if (store) showUndone();
              },
            });
          },
        }}
      />
      <BottomSheet
        visible={confirm === 'unlink'}
        title={t('backup:unlinkConfirm.title')}
        message={t('backup:unlinkConfirm.body')}
        closeAccessibilityLabel={t('backup:unlinkConfirm.cancel')}
        cancelLabel={t('backup:unlinkConfirm.cancel')}
        onClose={() => setConfirm(null)}
        primaryAction={{
          label: t('backup:unlinkConfirm.confirm'),
          tone: 'destructive',
          onPress: () => {
            setConfirm(null);
            clearErrors();
            actions.unlink.mutate();
          },
        }}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
  scroll: { flexGrow: 1 },
  body: { padding: spacing.space6, gap: spacing.space4 },
  group: { gap: spacing.space3 },
  spacer: { flexGrow: 1 },
  actions: { paddingHorizontal: spacing.space6, gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'center' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
