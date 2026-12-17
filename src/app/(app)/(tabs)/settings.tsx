import { useRouter, type Href } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { BottomSheet } from '@/design-system/BottomSheet';
import { FormGroup } from '@/design-system/FormGroup';
import { HoldToConfirmButton } from '@/design-system/HoldToConfirmButton';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { SettingsRow } from '@/design-system/SettingsRow';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { backupStatusText } from '@/features/backup/backupStatusText';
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

/**
 * Settings (010, DESIGN.md §35, contracts/settings-ui.md §1–§2): root header with the title only,
 * then preferences, data (import from a sheet), privacy, about, and last a danger zone with
 * "Delete account" (a sheet whose confirm is held for three seconds). Language switches the whole app live (011
 * contracts/language-ui.md §1). Backup opens the Google Drive backup screen; the privacy policy
 * opens the in-app policy (with a link to its web page); support opens the support form.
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
  const themeRef = useRef<View>(null);
  const replayRef = useRef<View>(null);
  const health = backupState ? backupHealth(backupState).kind : 'unlinked';
  // Google's screen could not open (offline, setup): said on the row, never silent. Closing it
  // shows nothing (the row still offers it).
  const enableError = actions.enable.isPending ? null : backupActionErrorKey(actions.enable.error);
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
      <AppScrollView contentContainerStyle={styles.content}>
        {/* The Google account (backup) entry leads the page; its row says what the group is, and
          its second line the backup's state. Missing Drive permission: a tap opens Google's
          consent once instead of the screen. The backup warning lands here. */}
        {section(null, [
          <SettingsRow
            key="account"
            icon="account"
            label={t('settings:rows.account')}
            caption={
              enableError
                ? t(enableError)
                : backupState
                  ? backupStatusText(t, backupState, i18n.language)
                  : null
            }
            warning={health === 'needs_permission' || health === 'failing'}
            onPress={() =>
              health === 'needs_permission'
                ? !actions.enable.isPending &&
                  actions.enable.mutate(undefined, {
                    onSuccess: (r) => r.kind === 'conflict' && showConflict(false),
                  })
                : router.push('/(app)/backup' as Href)
            }
          />,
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
        ])}
        {section(t('settings:sections.preferences'), [
          <View key="appearance" ref={themeRef} collapsable={false}>
            <SettingsRow
              icon="palette"
              designSizeText
              label={t('settings:rows.appearance')}
              trailing={
                <SegmentedControl<AppearanceChoice>
                  size="compact"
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
          <SettingsRow
            key="language"
            icon="language"
            designSizeText
            label={t('settings:rows.language')}
            trailing={
              <SegmentedControl<AppLanguage>
                size="compact"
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
        {section(t('settings:sections.privacy'), [
          <SettingsRow
            key="privacy"
            icon="shield"
            label={t('settings:rows.privacy')}
            onPress={() => router.push('/(app)/privacy' as Href)}
          />,
        ])}
        {section(t('settings:sections.about'), [
          <SettingsRow
            key="about"
            icon="book"
            label={t('settings:rows.about')}
            onPress={() => router.push('/(app)/about' as Href)}
          />,
          <SettingsRow
            key="support"
            icon="support"
            label={t('settings:rows.support')}
            onPress={() => router.push('/(app)/support' as Href)}
          />,
        ])}
        {section(t('settings:sections.danger'), [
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
        visible={confirmDelete}
        title={t('settings:deleteAccount.title')}
        message={t(
          backupState?.linkedEmail
            ? 'settings:deleteAccount.body'
            : 'settings:deleteAccount.bodyDeviceOnly',
        )}
        closeAccessibilityLabel={t('settings:deleteAccount.cancel')}
        onClose={closeDelete}
        cancelLabel={t('settings:deleteAccount.cancel')}
        cancelDisabled={actions.deleteAccount.isPending}
        errorText={deleteError ? t(deleteError) : null}
        confirm={
          <View style={styles.hold}>
            <HoldToConfirmButton
              label={t('settings:deleteAccount.hold')}
              accessibilityHint={t('settings:deleteAccount.a11yHint')}
              loading={actions.deleteAccount.isPending}
              onConfirm={() => actions.deleteAccount.mutate()}
            />
            <Text style={[styles.holdHint, { color: colors.textMuted }]}>
              {t('settings:deleteAccount.holdHint')}
            </Text>
          </View>
        }
      />
      <SectionTour
        id="settings"
        ready
        steps={[
          {
            target: themeRef,
            title: t('common:tour.settings.theme.title'),
            body: t('common:tour.settings.theme.body'),
            radius: radius.lg, // FormGroup card corners
          },
          {
            target: replayRef,
            title: t('common:tour.settings.replay.title'),
            body: t('common:tour.settings.replay.body'),
            radius: radius.lg,
          },
        ]}
      />
    </View>
  );
}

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
  hold: { gap: spacing.space2 },
  holdHint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    textAlign: 'center',
  },
}));
