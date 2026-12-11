import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Switch, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import type { IconName } from '@/design-system/Icon';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { SettingsRow } from '@/design-system/SettingsRow';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useDeleteAccount } from '@/features/auth/useDeleteAccount';
import type { AppearanceChoice } from '@/features/settings/appearance';
import type { AppLanguage } from '@/features/settings/language';
import { useAppearance, useSetAppearance } from '@/features/settings/useAppearance';
import { useSetLanguage } from '@/features/settings/useLanguage';
import { OtherAccountData } from '@/features/sync/OtherAccountData';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';
import { useTimedFlag } from '@/lib/useTimedFlag';

const APPEARANCE_CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];
const LANGUAGES: AppLanguage[] = ['ar', 'en'];

/**
 * Settings (010, DESIGN.md §35, contracts/settings-ui.md §1–§2): root header with the title only
 * (the account row is the way into the profile), the sync row (only when it has something to say), then every export row in the export's
 * order. Language switches the whole app live (011 contracts/language-ui.md §1). Unbuilt rows
 * (backup, restore, export, privacy policy, support) only show the coming-soon toast (FR-005);
 * delete account runs the Account screen's flow (FR-012). Hook calls only; no logic here.
 */
export default function SettingsScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const appearance = useAppearance();
  const setAppearance = useSetAppearance();
  const setLanguage = useSetLanguage();
  const [comingSoonVisible, showComingSoon] = useTimedFlag();
  const deletion = useDeleteAccount();
  // The generated route types list `account/index.tsx` only as `/account/index`.
  const openAccount = () => router.push('/(app)/account' as Href);

  const section = (title: string, children: ReactNode) => (
    <View>
      <View style={styles.sectionTitleSlot}>
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
      </View>
      {/* Rows as an array, not a fragment: FormGroup draws its divider between direct children. */}
      <FormGroup>{children}</FormGroup>
    </View>
  );
  const comingSoonRow = (key: string, icon: IconName) => (
    <SettingsRow key={key} icon={icon} label={t(`settings:rows.${key}`)} onPress={showComingSoon} />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('common:nav.settings')} />
      <ScrollView contentContainerStyle={styles.content}>
        <SyncStatusIndicator />
        {/* 012 FR-010: saved data from another account, moved here from the Account screen. */}
        <OtherAccountData />
        {/* One row: no section label (a label groups two or more rows). */}
        <FormGroup>
          <SettingsRow icon="account" label={t('settings:rows.account')} onPress={openAccount} />
        </FormGroup>
        {section(t('settings:sections.preferences'), [
          <SettingsRow
            key="appearance"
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
          />,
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
            key="backup"
            icon="backup"
            label={t('settings:rows.backup')}
            trailing={
              // Not built: always off; a tap only shows the coming-soon toast (FR-005).
              <Switch
                value={false}
                onValueChange={showComingSoon}
                accessibilityLabel={t('settings:rows.backup')}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                // Not `surface`: in dark the thumb matched the row and vanished (T016).
                thumbColor={colors.textMuted}
              />
            }
          />,
          comingSoonRow('restore', 'restore'),
          comingSoonRow('export', 'download'),
        ])}
        {section(t('settings:sections.privacy'), [
          comingSoonRow('privacy', 'shield'),
          <SettingsRow
            key="deleteAccount"
            icon="trash"
            label={t('settings:rows.deleteAccount')}
            destructive
            onPress={deletion.requestDeletion}
          />,
        ])}
        {section(t('settings:sections.about'), [
          <SettingsRow
            key="about"
            icon="book"
            label={t('settings:rows.about')}
            onPress={() => router.push('/(app)/about' as Href)}
          />,
          comingSoonRow('support', 'support'),
        ])}
      </ScrollView>

      <View style={styles.toast} pointerEvents="none">
        <Toast visible={comingSoonVisible} message={t('settings:comingSoon')} />
        <Toast
          visible={deletion.failed && !deletion.deleting}
          variant="error"
          message={t(deletion.errorKey)}
        />
      </View>
      {/* Same confirmation as the Account screen (auth FR-013–FR-016). */}
      <Dialog
        visible={deletion.confirming}
        title={t('auth:account.delete.confirmTitle')}
        description={t('auth:account.delete.confirmBody')}
        cancelLabel={t('auth:account.delete.cancel')}
        confirmLabel={t('auth:account.delete.confirm')}
        onCancel={deletion.cancel}
        onConfirm={deletion.confirm}
        confirmLoading={deletion.deleting}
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
    fontWeight: '600',
    marginBottom: spacing.space2,
    paddingHorizontal: spacing.space2,
  },
  // Above the content, at the bottom of the screen (just above the tab bar).
  toast: {
    position: 'absolute',
    bottom: spacing.space4,
    start: spacing.space4,
    end: spacing.space4,
    gap: spacing.space2,
  },
}));
