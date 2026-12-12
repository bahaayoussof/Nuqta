import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { FormGroup } from '@/design-system/FormGroup';
import type { IconName } from '@/design-system/Icon';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { SettingsRow } from '@/design-system/SettingsRow';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import type { AppearanceChoice } from '@/features/settings/appearance';
import type { AppLanguage } from '@/features/settings/language';
import { useAppearance, useSetAppearance } from '@/features/settings/useAppearance';
import { useSetLanguage } from '@/features/settings/useLanguage';
import { useTimedFlag } from '@/lib/useTimedFlag';

const APPEARANCE_CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];
const LANGUAGES: AppLanguage[] = ['ar', 'en'];

/** The privacy policy page (Arabic and English), on the developer's own domain. */
const PRIVACY_POLICY_URL = 'https://bahaa.qzz.io/nuqta/privacy/';

/**
 * Settings (010, DESIGN.md §35, contracts/settings-ui.md §1–§2): root header with the title only,
 * then preferences, data, privacy and about. Language switches the whole app live (011
 * contracts/language-ui.md §1). Backup opens the Google Drive backup screen; the privacy policy
 * opens its web page in the browser; support still shows the coming-soon toast (FR-005).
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
  const comingSoonRow = (key: string, icon: IconName) => (
    <SettingsRow key={key} icon={icon} label={t(`settings:rows.${key}`)} onPress={showComingSoon} />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('common:nav.settings')} />
      <AppScrollView contentContainerStyle={styles.content} onScrollBeginDrag={hideToasts}>
        {/* The Google account (backup) entry leads the page; its row says what the group is. */}
        {section(null, [
          <SettingsRow
            key="account"
            icon="account"
            label={t('settings:rows.account')}
            onPress={() => router.push('/(app)/backup' as Href)}
          />,
        ])}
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
        {section(t('settings:sections.privacy'), [
          <SettingsRow
            key="privacy"
            icon="shield"
            label={t('settings:rows.privacy')}
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined)}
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
      </AppScrollView>

      <ToastOverlay position="bottom">
        <Toast visible={comingSoonVisible} message={t('settings:comingSoon')} />
      </ToastOverlay>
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
}));
