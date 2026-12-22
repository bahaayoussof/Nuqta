import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { FormGroup } from '@/design-system/FormGroup';
import { HoldToConfirmButton } from '@/design-system/HoldToConfirmButton';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { SettingsRow } from '@/design-system/SettingsRow';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { PreferenceRow } from '@/features/settings/PreferenceRow';
import { OptionList } from '@/design-system/OptionList';
import { LOCK_MODES, type AuthOutcome, type LockMode } from '@/features/appLock/appLock';
import { useAppLock, useSetAppLock, useSetLockMode } from '@/features/appLock/useAppLock';
import { BackupNoteLine } from '@/features/backup/BackupNoteLine';
import { backupNote } from '@/features/backup/backupNote';
import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
} from '@/features/backup/useBackup';
import { SectionTour, useResetTours } from '@/features/onboarding/SectionTour';
import type { AppearanceChoice } from '@/features/settings/appearance';
import { backupHealth } from '@/services/backup/backupHealth';
import type { AppLanguage } from '@/features/settings/language';
import { useAppearance, useSetAppearance } from '@/features/settings/useAppearance';
import { useSetLanguage } from '@/features/settings/useLanguage';

const APPEARANCE_CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];
const LANGUAGES: AppLanguage[] = ['ar', 'en'];

/** What the line under the Privacy card says after the lock switch could not change. */
const LOCK_NOTE: Partial<Record<AuthOutcome, string>> = {
  no_screen_lock: 'settings:appLock.noScreenLock',
  lockout: 'settings:appLock.lockout',
  failed: 'settings:appLock.failed',
};

const LOCK_MODE_LABEL: Record<LockMode, string> = {
  immediate: 'settings:appLock.after.immediate',
  '15m': 'settings:appLock.after.15m',
  '1h': 'settings:appLock.after.1h',
  close: 'settings:appLock.after.close',
};

/**
 * Settings (010, DESIGN.md §35, contracts/settings-ui.md §1–§2): root header with the title only,
 * the backup note and the Account card (owner, Dec 18), then preferences, data (import from a
 * sheet), privacy, about (with the app tour again), and last, on its own, a red "Delete account"
 * row (a sheet whose confirm is held for two seconds).
 * Language switches the whole app live (011 contracts/language-ui.md §1). Backup opens the Google
 * Drive backup screen; the privacy policy opens the in-app policy (with a link to its web page);
 * support opens the support form. App lock (Dec 22) is a switch at the top of Privacy: changing it
 * asks for the phone's lock first, and a line under the card says why it could not change. With it
 * on, a "Lock when" row under it opens a sheet with the time choices.
 */
export default function SettingsScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const appearance = useAppearance();
  const setAppearance = useSetAppearance();
  const setLanguage = useSetLanguage();
  const { data: backupState } = useBackupState();
  const actions = useBackupActions();
  const showConflict = useConflictSheet((s) => s.setDismissed);
  const resetTours = useResetTours();
  const appLock = useAppLock();
  const setAppLock = useSetAppLock();
  const setLockMode = useSetLockMode();
  const lockMode = appLock.data ?? null;
  const [pickLockMode, setPickLockMode] = useState(false);
  const [lockNote, setLockNote] = useState<string | null>(null);
  const toggleLock = (on: boolean) => {
    if (setAppLock.isPending) return;
    setLockNote(null);
    setAppLock.mutate(
      { on, prompt: t('settings:appLock.confirmPrompt') },
      { onSuccess: (outcome) => setLockNote(LOCK_NOTE[outcome] ?? null) },
    );
  };
  const themeRef = useRef<ViewInstance>(null);
  const replayRef = useRef<ViewInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const health = backupState ? backupHealth(backupState).kind : 'unlinked';
  // Google's screen could not open (offline, setup): said in the note, never silent. Closing it
  // shows nothing (the row still offers it).
  const enableError = actions.enable.isPending ? null : backupActionErrorKey(actions.enable.error);
  const enable = () =>
    !actions.enable.isPending &&
    actions.enable.mutate(undefined, {
      onSuccess: (r) => r.kind === 'conflict' && showConflict(false),
    });
  // Retry: Google's consent when the permission is missing, otherwise a backup now.
  const retry = () => {
    if (health === 'needs_permission') enable();
    else if (!actions.backupNow.isPending) actions.backupNow.mutate();
  };
  // "today" / "N days ago" are read again each time the tab comes into view.
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  const stateNote = backupState ? backupNote(t, backupState, now, i18n.language) : null;
  const note = enableError ? { tone: 'failed' as const, text: t(enableError) } : stateNote;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteError = actions.deleteAccount.isPending
    ? null
    : backupActionErrorKey(actions.deleteAccount.error);
  const closeDelete = () => {
    if (actions.deleteAccount.isPending) return;
    setConfirmDelete(false);
    actions.deleteAccount.reset();
  };

  const section = (title: string | null, children: ReactNode) => (
    <View>
      <View style={styles.sectionTitleSlot}>
        {title ? (
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
        ) : null}
      </View>
      {/* Rows as an array, not a fragment: FormGroup draws its divider between direct children. */}
      <FormGroup>{children}</FormGroup>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('common:nav.settings')} />
      <AppScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        {/* The Google account (backup) entry leads the page: a one-line note above the card says
          when the last backup was, or that it failed (tap to retry); the row keeps its title only
          (owner, Dec 18). Missing Drive permission: the row and the retry open Google's consent
          once instead of the screen. */}
        <View>
          {note ? (
            <BackupNoteLine
              note={note}
              onRetry={retry}
              retryAccessibilityLabel={t('backup:note.retryA11y')}
            />
          ) : null}
          <FormGroup>
            {[
              <SettingsRow
                key="account"
                icon="account"
                label={t('settings:rows.account')}
                singleLine
                onPress={() =>
                  health === 'needs_permission' ? enable() : router.push('/(app)/backup' as Href)
                }
              />,
            ]}
          </FormGroup>
        </View>
        {section(t('settings:sections.preferences'), [
          <View key="appearance" ref={themeRef} collapsable={false}>
            <PreferenceRow
              icon="palette"
              label={t('settings:rows.appearance')}
              control={
                <SegmentedControl<AppearanceChoice>
                  size="compact"
                  allowFontScaling
                  options={APPEARANCE_CHOICES.map((value) => ({
                    value,
                    label: t(`settings:appearance.${value}`),
                  }))}
                  selected={appearance.data ?? 'system'}
                  onSelect={(choice) => setAppearance.mutate(choice)}
                  accessibilityLabel={t('settings:rows.appearance')}
                />
              }
            />
          </View>,
          <PreferenceRow
            key="language"
            icon="language"
            label={t('settings:rows.language')}
            control={
              <SegmentedControl<AppLanguage>
                size="compact"
                allowFontScaling
                options={LANGUAGES.map((value) => ({
                  value,
                  label: t(`settings:language.${value}`),
                }))}
                // The applied language, never a pending or stored value.
                selected={i18n.language === 'en' ? 'en' : 'ar'}
                onSelect={(choice) => setLanguage.mutate(choice)}
                accessibilityLabel={t('settings:rows.language')}
              />
            }
          />,
        ])}
        {section(t('settings:sections.data'), [
          <SettingsRow
            key="sheetImport"
            icon="notebook"
            label={t('settings:rows.import')}
            onPress={() => router.push('/(app)/sheet-import' as Href)}
          />,
        ])}
        <View>
          {section(t('settings:sections.privacy'), [
            <PreferenceRow
              key="appLock"
              icon="lock"
              label={t('settings:rows.appLock')}
              control={
                <Switch
                  // Shows the saved choice: it flips only once the phone's lock said yes.
                  value={lockMode !== null}
                  onValueChange={toggleLock}
                  disabled={setAppLock.isPending}
                  accessibilityLabel={t('settings:appLock.switchA11y')}
                  trackColor={{ false: colors.borderStrong, true: colors.primary }}
                  thumbColor={colors.surface}
                />
              }
            />,
            ...(lockMode
              ? [
                  <SettingsRow
                    key="lockAfter"
                    icon="clock"
                    label={t('settings:rows.lockAfter')}
                    caption={t(LOCK_MODE_LABEL[lockMode])}
                    onPress={() => setPickLockMode(true)}
                  />,
                ]
              : []),
            <SettingsRow
              key="privacy"
              icon="shield"
              label={t('settings:rows.privacy')}
              onPress={() => router.push('/(app)/privacy' as Href)}
            />,
          ])}
          {lockNote ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.lockNote, { color: colors.textMuted }]}
            >
              {t(lockNote)}
            </Text>
          ) : null}
        </View>
        {section(t('settings:sections.about'), [
          <SettingsRow
            key="about"
            icon="book"
            label={t('settings:rows.about')}
            onPress={() => router.push('/(app)/about' as Href)}
          />,
          // Under About, not in the first card, where it was tapped by mistake (owner, Dec 17).
          <View key="homeTour" ref={replayRef} collapsable={false}>
            <SettingsRow
              icon="info"
              label={t('settings:rows.homeTour')}
              onPress={() => {
                // Every section's tour shows again; Home's runs first.
                resetTours();
                router.navigate('/(app)/(tabs)' as Href);
              }}
            />
          </View>,
          <SettingsRow
            key="support"
            icon="support"
            label={t('settings:rows.support')}
            onPress={() => router.push('/(app)/support' as Href)}
          />,
        ])}
        {/* Danger zone: one red row on its own at the very bottom, no heading (owner, Dec 17). */}
        {section(null, [
          <SettingsRow
            key="deleteAccount"
            icon="alert"
            destructive
            label={t('settings:rows.deleteAccount')}
            onPress={() => setConfirmDelete(true)}
          />,
        ])}
      </AppScrollView>
      <BottomSheet
        visible={pickLockMode}
        title={t('settings:appLock.afterTitle')}
        subtitle={t('settings:appLock.afterNote')}
        closeAccessibilityLabel={t('settings:appLock.close')}
        onClose={() => setPickLockMode(false)}
      >
        <OptionList<LockMode>
          options={LOCK_MODES.map((value) => ({ value, label: t(LOCK_MODE_LABEL[value]) }))}
          selected={lockMode}
          onSelect={(mode) => {
            setLockMode.mutate(mode);
            setPickLockMode(false);
          }}
        />
      </BottomSheet>
      <BottomSheet
        visible={confirmDelete}
        title={t('settings:deleteAccount.title')}
        closeAccessibilityLabel={t('settings:deleteAccount.cancel')}
        onClose={closeDelete}
        errorText={deleteError ? t(deleteError) : null}
        confirm={
          <View style={styles.hold}>
            <Text style={[styles.holdHint, { color: colors.textMuted }]}>
              {t('settings:deleteAccount.holdHint')}
            </Text>
            {/* The hold button at the row start (right in Arabic, owner), Cancel at its end. */}
            <View style={styles.holdRow}>
              <View style={styles.holdSlot}>
                <HoldToConfirmButton
                  label={t('settings:deleteAccount.hold')}
                  accessibilityHint={t('settings:deleteAccount.a11yHint')}
                  height={SHEET_BUTTON_HEIGHT}
                  loading={actions.deleteAccount.isPending}
                  onConfirm={() => actions.deleteAccount.mutate()}
                />
              </View>
              <View style={styles.holdSlot}>
                <Button
                  label={t('settings:deleteAccount.cancel')}
                  variant="neutral"
                  height={SHEET_BUTTON_HEIGHT}
                  onPress={closeDelete}
                  disabled={actions.deleteAccount.isPending}
                />
              </View>
            </View>
          </View>
        }
      >
        <View style={styles.deleteBody}>
          <Text style={[styles.deleteText, { color: colors.textSecondary }]}>
            {t(
              backupState?.linkedEmail
                ? 'settings:deleteAccount.body'
                : 'settings:deleteAccount.bodyDeviceOnly',
            )}{' '}
            <Text style={[styles.deleteStrong, { color: colors.textPrimary }]}>
              {t('settings:deleteAccount.irreversible')}
            </Text>
          </Text>
        </View>
      </BottomSheet>
      <SectionTour
        id="settings"
        ready
        scrollRef={scrollRef}
        steps={[
          {
            target: themeRef,
            title: t('common:tour.settings.theme.title'),
            body: t('common:tour.settings.theme.body'),
            radius: radius.lg, // FormGroup card corners
            scroll: 'top',
          },
          {
            target: replayRef,
            title: t('common:tour.settings.replay.title'),
            body: t('common:tour.settings.replay.body'),
            radius: radius.lg,
            scroll: 'end', // the row sits under About, near the bottom
          },
        ]}
      />
    </View>
  );
}

/** The two buttons side by side in the delete sheet (the sheets' two-button row height). */
const SHEET_BUTTON_HEIGHT = 48;

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { padding: spacing.space4, gap: spacing.space6 },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  sectionTitleSlot: { alignItems: 'flex-start' },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '500',
    marginBottom: spacing.space2,
    paddingHorizontal: spacing.space2,
  },
  // The sheet's body card, laid out like a sheet `message` (start-aligned, bug-035).
  deleteBody: { padding: spacing.space4, alignItems: 'flex-start' },
  deleteText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  deleteStrong: { fontWeight: t.typography.bodyStrong.fontWeight },
  hold: { gap: spacing.space3 },
  holdHint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    alignSelf: 'flex-start',
  },
  holdRow: { flexDirection: 'row', gap: spacing.space3 },
  holdSlot: { flex: 1 },
  lockNote: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    marginTop: spacing.space2,
    paddingHorizontal: spacing.space2,
    alignSelf: 'flex-start',
  },
}));
