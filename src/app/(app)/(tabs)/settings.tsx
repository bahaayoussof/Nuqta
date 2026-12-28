import Constants from 'expo-constants';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { FormGroup } from '@/components/FormGroup';
import { HoldToConfirmButton } from '@/components/HoldToConfirmButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SettingsRow } from '@/components/SettingsRow';
import { Toggle } from '@/components/Toggle';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';
import { PreferenceRow } from '@/features/settings/PreferenceRow';
import { SettingsHero } from '@/features/settings/SettingsHero';
import { backupNote } from '@/features/backup/backupNote';
import {
  backupActionErrorKey,
  useAccountIdentity,
  useBackupActions,
  useBackupState,
  useUnsavedChanges,
} from '@/features/backup/useBackup';
import { SectionTour, useResetTours } from '@/features/onboarding/SectionTour';
import {
  useNotificationsState,
  useSetNotifications,
} from '@/features/notifications/useNotifications';
import { useNotebookExport } from '@/features/sheetExport/NotebookSheet';
import type { AppearanceChoice } from '@/features/settings/appearance';
import type { AppLanguage } from '@/features/settings/language';
import { useAppearance, useSetAppearance } from '@/features/settings/useAppearance';
import { useSetLanguage } from '@/features/settings/useLanguage';

const APPEARANCE_CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];
const LANGUAGES: AppLanguage[] = ['ar', 'en'];

/**
 * Settings (010, DESIGN.md §35): root header with the title only, then the account hero with the
 * last backup in it, the preferences, "Your data" with import from a sheet and export to one (the
 * export saves from its row), the rows about the app (with its tour again), and last, on its own,
 * a red "Delete account" row (a sheet whose confirm is held for two seconds). Rows of 46, gaps of
 * 12 and 4 under headings, so that it shows whole on a 360 × 800 dp phone (Zaki, Dec 25, look B).
 * Language switches the whole app live (011 contracts/language-ui.md §1). The hero opens the Google
 * account and backup screen. The very last line is the app's version, as About reads it, with no
 * update number (Zaki, Dec 26).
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
  const identity = useAccountIdentity();
  const actions = useBackupActions();
  const resetTours = useResetTours();
  const notifications = useNotificationsState().data;
  const setNotifications = useSetNotifications();
  const notificationsOn = notifications?.status === 'on';
  const notificationsBlocked = notifications?.status === 'blocked';
  const themeRef = useRef<ViewInstance>(null);
  const replayRef = useRef<ViewInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // "today" / "N days ago", and whether something here is not backed up yet, are read again each
  // time the tab comes into view: it stays mounted while people and transactions change elsewhere.
  const [now, setNow] = useState(() => Date.now());
  const linked = Boolean(backupState?.linkedEmail);
  const { data: unsaved, refetch: refetchUnsaved } = useUnsavedChanges(linked);
  const notebookExport = useNotebookExport();
  const refreshExport = notebookExport.refresh;
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      if (linked) void refetchUnsaved({ cancelRefetch: false });
      // Whether there is anything to export changes on the other tabs.
      refreshExport();
    }, [linked, refetchUnsaved, refreshExport]),
  );
  // Until the first answer the cloud is green: never amber for a moment with nothing to save. The
  // row always says something: linked with nothing backed up yet, or how to start.
  const note = backupState
    ? (backupNote(t, backupState, now, i18n.language, unsaved === true) ?? {
        tone: 'none' as const,
        text: t(linked ? 'backup:screen.noBackupYet' : 'backup:screen.link'),
      })
    : null;
  const version = Constants.expoConfig?.version ?? '';
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteError = actions.deleteAccount.isPending
    ? null
    : backupActionErrorKey(actions.deleteAccount.error);
  const closeDelete = () => {
    if (actions.deleteAccount.isPending) return;
    setConfirmDelete(false);
    actions.deleteAccount.reset();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('common:nav.settings')} />
      <AppScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        {/* The account leads the page, with the last backup in it (Zaki, Dec 25). */}
        <SettingsHero
          title={identity.name || t('settings:rows.account')}
          photo={identity.photo}
          note={note}
          onPress={() => router.push('/(app)/backup' as Href)}
        />
        <View style={styles.groups}>
          <Section title={t('settings:sections.preferences')}>
            <FormGroup>
              {[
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
                // One switch for both notifications (1.2.0, Zaki Dec 26). Blocked by Android: the
                // switch shows off, and turning it on opens Android's settings for Nuqta.
                <SettingsRow
                  short
                  key="notifications"
                  icon="bell"
                  label={t('settings:rows.notifications')}
                  caption={t(
                    notificationsBlocked
                      ? 'settings:notifications.blocked'
                      : notificationsOn
                        ? 'settings:notifications.on'
                        : 'settings:notifications.off',
                  )}
                  warning={notificationsBlocked}
                  trailing={
                    <Toggle
                      // It moves at the tap and stays bright while the choice saves; the saved
                      // state (off again if Android refused) follows (Zaki, Dec 28).
                      value={
                        setNotifications.isPending
                          ? (setNotifications.variables ?? notificationsOn)
                          : notificationsOn
                      }
                      disabled={!notifications}
                      accessibilityLabel={
                        notificationsBlocked
                          ? `${t('settings:rows.notifications')}, ${t('settings:notifications.blockedHint')}`
                          : t('settings:rows.notifications')
                      }
                      onChange={(on) => {
                        if (!setNotifications.isPending) setNotifications.mutate(on);
                      }}
                    />
                  }
                />,
              ]}
            </FormGroup>
          </Section>
          {/* Its own heading, so import and export are found at a glance (Zaki, Dec 25, look B). */}
          <Section title={t('settings:sections.data')}>
            <FormGroup>
              {[
                <SettingsRow
                  short
                  key="import"
                  icon="import"
                  label={t('settings:rows.import')}
                  onPress={() => router.push('/(app)/sheet-import' as Href)}
                />,
                <SettingsRow
                  short
                  key="export"
                  icon="export"
                  label={t('settings:rows.export')}
                  caption={notebookExport.exportRow.caption}
                  onPress={notebookExport.exportRow.onPress}
                />,
              ]}
            </FormGroup>
          </Section>
          <Section title={t('settings:sections.help')}>
            <FormGroup>
              {[
                <SettingsRow
                  short
                  key="about"
                  icon="book"
                  label={t('settings:rows.about')}
                  onPress={() => router.push('/(app)/about' as Href)}
                />,
                // Under About, not in the first card, where it was tapped by mistake (owner, Dec 17).
                <View key="homeTour" ref={replayRef} collapsable={false}>
                  <SettingsRow
                    short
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
                  short
                  key="support"
                  icon="support"
                  label={t('settings:rows.support')}
                  onPress={() => router.push('/(app)/support' as Href)}
                />,
                <SettingsRow
                  short
                  key="privacy"
                  icon="shield"
                  label={t('settings:rows.privacy')}
                  onPress={() => router.push('/(app)/privacy' as Href)}
                />,
              ]}
            </FormGroup>
          </Section>
          {/* Danger zone: one red row on its own at the very bottom, no heading (owner, Dec 17). */}
          <FormGroup>
            <SettingsRow
              short
              icon="alert"
              destructive
              label={t('settings:rows.deleteAccount')}
              onPress={() => setConfirmDelete(true)}
            />
          </FormGroup>
          {version ? (
            <Text style={[styles.version, { color: colors.textMuted }]}>
              {t('settings:versionLine', { version })}
            </Text>
          ) : null}
        </View>
      </AppScrollView>
      {notebookExport.sheet}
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
            scroll: 'end', // on a small screen the row can sit below the fold
          },
        ]}
      />
    </View>
  );
}

/** A group of rows under its small heading. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View>
      <Text
        accessibilityRole="header"
        style={[styles.sectionTitle, { color: colors.textSecondary }]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** The two buttons side by side in the delete sheet (the sheets' two-button row height). */
const SHEET_BUTTON_HEIGHT = 48;

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  // The hero meets the header and the screen's sides; the cards keep the usual margin.
  // 12 between the groups, 4 under a heading and 8 at the end, so the page fits with "Your data"
  // (Zaki, Dec 25, look B).
  content: { gap: spacing.space3, paddingBottom: spacing.space2 },
  groups: { gap: spacing.space3, paddingHorizontal: spacing.space4 },
  // The occasions list's heading. `flex-start`: RTL start alignment follows the app language (bug-035).
  sectionTitle: {
    alignSelf: 'flex-start',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    marginBottom: spacing.space1,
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
  // The app's version under everything, small and centred (Zaki, Dec 26).
  version: {
    alignSelf: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.caption.fontWeight,
  },
}));
