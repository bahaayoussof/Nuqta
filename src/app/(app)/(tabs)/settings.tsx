import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AppHeader, HeaderIconAction } from '@/design-system/AppHeader';
import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import type { IconName } from '@/design-system/Icon';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { SettingsRow } from '@/design-system/SettingsRow';
import { Toast } from '@/design-system/Toast';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { useDeleteAccount } from '@/features/auth/useDeleteAccount';
import type { AppearanceChoice } from '@/features/settings/appearance';
import { useAppearance, useSetAppearance } from '@/features/settings/useAppearance';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';
import { useTimedFlag } from '@/lib/useTimedFlag';

const APPEARANCE_CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];

/**
 * Settings (010, DESIGN.md §35, contracts/settings-ui.md §1–§2): root header with the account
 * action, the sync row (only when it has something to say), then every export row in the export's
 * order. Unbuilt rows (language, backup, restore, export, privacy policy, support) only show the
 * coming-soon toast (FR-005); delete account runs the Account screen's flow (FR-012). Hook calls
 * only; no logic here.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const appearance = useAppearance();
  const setAppearance = useSetAppearance();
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
      <AppHeader
        variant="root"
        title={t('common:nav.settings')}
        trailing={
          <HeaderIconAction
            icon="account"
            accessibilityLabel={t('home:header.account')}
            onPress={openAccount}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        <SyncStatusIndicator />
        {section(
          t('settings:sections.account'),
          <SettingsRow icon="account" label={t('settings:rows.account')} onPress={openAccount} />,
        )}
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
          comingSoonRow('language', 'language'),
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
          <SettingsRow
            key="version"
            icon="info"
            label={t('settings:rows.version')}
            value={Constants.expoConfig?.version ?? ''}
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.space4, gap: spacing.space6 },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  sectionTitleSlot: { alignItems: 'flex-start' },
  sectionTitle: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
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
});
