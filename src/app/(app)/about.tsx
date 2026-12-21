import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useTranslation } from 'react-i18next';
import { Alert, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { configVersion, installedVersion, useApkUpdate } from '@/features/updates/apkUpdate';
import { useAppUpdate } from '@/features/updates/appUpdate';

const ABOUT_PARAGRAPHS = ['p1', 'p2', 'p3', 'p4'] as const;

const time = (ms: number | null) => (ms === null ? 'never' : new Date(ms).toISOString());

/**
 * Update diagnostics on a long press of the version (hotfix for 1.0.0, owner, 2026-12-21): the
 * 1.0.1 card did not show on 1.0.0 and release builds log nothing, so this shows what the app
 * runs and what its last checks found. Not translated: it is for the owner's checks.
 */
export function showUpdateDiagnostics(): void {
  const ota = useAppUpdate.getState();
  const apk = useApkUpdate.getState();
  Alert.alert(
    'Update diagnostics',
    [
      `update: ${Updates.updateId ?? 'none'}${Updates.isEmbeddedLaunch ? ' (embedded)' : ''}`,
      `runtime: ${Updates.runtimeVersion ?? 'none'}`,
      `config version: ${configVersion() ?? 'none'}; used: ${installedVersion()}`,
      `OTA: ${ota.phase}, checked ${time(ota.lastCheckAt)}`,
      `APK: ${apk.phase}, checked ${time(apk.lastCheckAt)}`,
      `APK result: ${apk.lastResult ?? 'none'}`,
    ].join('\n'),
  );
}

/**
 * About (010 FR-014/FR-015, contracts/settings-ui.md §4): app name, the owner's four-paragraph
 * description, the icon credit from 009, then the app version (x.y.z, moved from Settings).
 * Pushed on the `(app)` stack, so no tab bar.
 */
export default function AboutScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('settings:about.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:about.back')}
      />
      {/* `flex-start`: RTL start alignment follows the app language (bug-035). */}
      <AppScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.appName, { color: colors.textPrimary }]}>
          {t('home:header.title')}
        </Text>
        {ABOUT_PARAGRAPHS.map((key) => (
          <Text key={key} style={[styles.paragraph, { color: colors.textSecondary }]}>
            {t(`settings:about.${key}`)}
          </Text>
        ))}
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
          {t('settings:about.creditsHeading')}
        </Text>
        {/* The credit reads and wraps left to right in both languages (FR-014). */}
        <View style={styles.ltr}>
          <Text style={[styles.credit, { color: colors.textPrimary }]}>
            {t('settings:about.credit')}
          </Text>
        </View>
        <Text
          style={[styles.version, { color: colors.textMuted }]}
          onLongPress={showUpdateDiagnostics}
        >
          {t('settings:about.version', { version: Constants.expoConfig?.version ?? '' })}
        </Text>
      </AppScrollView>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: { padding: spacing.space6, gap: spacing.space3, alignItems: 'flex-start' },
  appName: { fontFamily: t.fontFamily, ...t.typography.title },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
  heading: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, marginTop: spacing.space3 },
  ltr: { direction: 'ltr', alignSelf: 'stretch' },
  credit: { fontFamily: t.fontFamily, ...t.typography.body },
  version: { fontFamily: t.fontFamily, ...t.typography.caption, marginTop: spacing.space3 },
}));
