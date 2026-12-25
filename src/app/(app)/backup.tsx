import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { HeaderCircleButton } from '@/components/HeaderCircleButton';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { createStyles, spacing, useColors, useHeaderDivider } from '@/theme/tokens';
import { AccountHeroCard } from '@/features/backup/AccountHeroCard';
import { lastBackupNote } from '@/features/backup/backupNote';
import { GoogleButton } from '@/features/backup/GoogleButton';
import { SyncCard, type SyncCardProps } from '@/features/backup/SyncCard';
import { NameSheet } from '@/features/profile/NameSheet';
import { useProfile, useSetDisplayName } from '@/features/profile/useProfile';
import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
  useLatestBackup,
  useLinkedAccount,
  useUnsavedChanges,
} from '@/features/backup/useBackup';
import { formatDateTime } from '@/lib/dates';
import type { BackupResult } from '@/services/backup/backupService';
import type { DriveBackup } from '@/services/backup/driveClient';
import { backupHealth } from '@/services/backup/backupHealth';
import { backupErrorKey } from '@/services/backup/errors';
import { useTimedFlag } from '@/hooks/useTimedFlag';

/**
 * The screen's width in units of the font size: from the first the two bottom buttons are equal
 * halves, from the second the longer label gets more room, below it they stack.
 */
const EQUAL_FROM = 380;
const SIDE_BY_SIDE_FROM = 340;
/** "رجّع من Google Drive" beside "تسجيل الخروج" on a narrow phone, each on one line. */
const LONGER_LABEL_SHARE = 1.3;

/**
 * Account (Settings → the account card): the Google account in the hero, the header's pen for the
 * name, then the sync card with the one step syncing needs now: "Sync" while this device has
 * unsaved data, "Try again" after a failure, "Turn on" without Drive permission, or the merge. The
 * bottom of the screen has "Restore" only when Drive holds a backup (after a confirmation), and
 * "Sign out" (unlink) always; a spacer keeps them there when the content is short.
 */
export default function BackupScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const headerDividerStyle = useHeaderDivider();
  const { data: state } = useBackupState();
  const actions = useBackupActions();
  const showConflict = useConflictSheet((s) => s.setDismissed);
  const [confirm, setConfirm] = useState<'restore' | 'unlink' | null>(null);
  const [savedVisible, showSaved] = useTimedFlag();
  const [restoredVisible, showRestored] = useTimedFlag();
  const [nameSavedVisible, showNameSaved] = useTimedFlag();
  const [editingName, setEditingName] = useState(false);
  const { profile } = useProfile();
  const setDisplayName = useSetDisplayName();
  // "today" / "yesterday" in the sync card, read when the screen opens.
  const [openedAt] = useState(() => Date.now());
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
  const clearErrors = useCallback(() => {
    resetLink();
    resetBackupNow();
    resetEnable();
    resetRestore();
  }, [resetLink, resetBackupNow, resetEnable, resetRestore]);
  const signedOut = state !== undefined && !state.linkedEmail;
  useEffect(() => {
    if (signedOut) clearErrors();
  }, [signedOut, clearErrors]);
  const insets = useSafeAreaInsets();
  const linked = Boolean(state?.linkedEmail);
  const latest = useLatestBackup(linked);
  const account = useLinkedAccount();
  // The name Home greets with: typed at the start, or Google's on linking; kept after sign-out.
  const displayName =
    profile.displayName?.trim() ||
    (linked ? (account.data?.name ?? state?.linkedName ?? '').trim() : '');
  const unsaved = useUnsavedChanges(linked);
  const busy =
    actions.link.isPending ||
    actions.backupNow.isPending ||
    actions.enable.isPending ||
    actions.restore.isPending ||
    actions.unlink.isPending;
  // A failed sync shows in its card, and the rest at the bottom, above the button that fixes it.
  const syncError = busy
    ? null
    : backupActionErrorKey(
        (linked ? actions.link.error : null) ?? actions.backupNow.error ?? actions.enable.error,
      );
  const bottomError = busy
    ? null
    : (backupActionErrorKey((linked ? null : actions.link.error) ?? actions.restore.error) ??
      (state?.linkLost ? 'backup:screen.signInAgain' : null));

  const sync = (): SyncCardProps | null => {
    if (!linked || !state) return null;
    const health = backupHealth(state).kind;
    const at = state.lastSuccessAt;
    const base = {
      title: t('backup:sync.title'),
      last:
        at === null
          ? t('backup:screen.noBackupYet')
          : // A backup made after the screen opened is from today, not from the future.
            lastBackupNote(t, at, Math.max(openedAt, at), i18n.language).text,
      // More than one "Nuqta" folder on Drive (L6): backups may land in the wrong one.
      warning: state.driveFolderDuplicate ? t('backup:screen.folderDuplicate') : null,
    };
    const backUp = (label: string) => ({
      label,
      loading: actions.backupNow.isPending,
      disabled: busy,
      onPress: () => {
        clearErrors();
        actions.backupNow.mutate(undefined, { onSuccess: afterBackup });
      },
    });
    const failed = (text: string) => ({
      tone: 'failed' as const,
      reason: { text, error: true },
    });
    if (state.conflict) {
      return {
        ...base,
        tone: 'stale',
        reason: { text: t('backup:conflict.title'), error: false },
        action: {
          label: t('backup:conflict.merge'),
          loading: false,
          disabled: busy,
          onPress: () => showConflict(false),
        },
      };
    }
    // Drive permission missing (declined at sign-in, or taken back): Google's consent turns it on.
    if (health === 'needs_permission') {
      return {
        ...base,
        ...failed(t(syncError ?? 'backup:reasons.permission')),
        action: {
          label: t('backup:sync.enable'),
          loading: actions.enable.isPending,
          disabled: busy,
          onPress: () => {
            clearErrors();
            actions.enable.mutate(undefined, { onSuccess: afterBackup });
          },
        },
      };
    }
    // The last failure, also from an automatic backup, until a backup succeeds.
    const errorKey = syncError ?? (state.lastError ? backupErrorKey(state.lastError) : null);
    if (errorKey) {
      return { ...base, ...failed(t(errorKey)), action: backUp(t('backup:sync.retry')) };
    }
    if (unsaved.data) {
      return {
        ...base,
        tone: at === null ? 'none' : 'stale',
        action: backUp(t('backup:sync.now')),
      };
    }
    // Nothing backed up and nothing to back up (an empty notebook): no word and no button.
    if (at === null) return { ...base, tone: 'none' };
    return { ...base, tone: 'ok', done: unsaved.data === false ? t('backup:sync.done') : null };
  };
  const syncCard = sync();

  // Two buttons at the bottom share a row; a single one takes it all.
  const { width, fontScale } = useWindowDimensions();
  const units = width / fontScale;
  const restoreShown = linked && Boolean(latest.data);
  const sideBySide = restoreShown && units >= SIDE_BY_SIDE_FROM;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* The person page's header: back, and the pen. It edits the name; the email is Google's. */}
      <View
        style={[
          styles.topBar,
          { paddingTop: insets.top + spacing.space2, backgroundColor: colors.background },
          headerDividerStyle,
        ]}
      >
        <HeaderCircleButton
          icon={i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft'}
          accessibilityLabel={t('backup:screen.back')}
          onPress={() => router.back()}
        />
        <HeaderCircleButton
          icon="pen"
          accessibilityLabel={t('backup:screen.nameEditTitle')}
          onPress={() => setEditingName(true)}
        />
      </View>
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
          <AccountHeroCard
            name={displayName}
            namePlaceholder={t('backup:screen.nameEmpty')}
            onAddName={() => setEditingName(true)}
            email={state?.linkedEmail ?? null}
            photo={linked ? (account.data?.photo ?? state?.linkedPhoto ?? null) : null}
          />
          {syncCard ? (
            <View style={styles.sync}>
              <SyncCard {...syncCard} />
            </View>
          ) : null}

          <View style={styles.spacer} />

          <View testID="account-actions" style={styles.actions}>
            {/* What went wrong, right above the button that fixes it. */}
            {bottomError ? (
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {t(bottomError)}
              </Text>
            ) : null}

            {!linked ? (
              <View style={styles.group}>
                <Text style={[styles.text, { color: colors.textSecondary }]}>
                  {t('backup:screen.intro')}
                </Text>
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
              <View testID="account-buttons" style={sideBySide ? styles.pair : styles.group}>
                {restoreShown ? (
                  <View
                    style={sideBySide && { flex: units >= EQUAL_FROM ? 1 : LONGER_LABEL_SHARE }}
                  >
                    <Button
                      label={t('backup:screen.restore')}
                      variant="secondary"
                      loading={actions.restore.isPending}
                      disabled={busy}
                      onPress={() => setConfirm('restore')}
                    />
                  </View>
                ) : null}
                <View style={sideBySide && styles.half}>
                  <Button
                    label={t('backup:screen.unlink')}
                    variant="outline"
                    disabled={busy}
                    onPress={() => setConfirm('unlink')}
                  />
                </View>
              </View>
            )}
          </View>
        </AppScrollView>

        <ToastOverlay>
          <Toast visible={savedVisible} message={t('backup:screen.backedUp')} />
          <Toast visible={restoredVisible} message={t('backup:screen.restored')} />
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space2,
  },
  // With the card's own 12: the space under the hero.
  sync: { marginTop: spacing.space3 },
  pair: { flexDirection: 'row', gap: spacing.space3 },
  half: { flex: 1 },
  group: { gap: spacing.space3 },
  // At least a gap when the content fills the screen; the sync card's sides.
  spacer: { flexGrow: 1, minHeight: spacing.space6 },
  actions: { paddingHorizontal: spacing.space4, gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'center' },
}));
