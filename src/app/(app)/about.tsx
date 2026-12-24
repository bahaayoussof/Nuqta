import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { runningUpdate } from '@/features/updates/runningUpdate';
import { formatLocalDate } from '@/lib/dates';
import { createStyles, spacing, useColors } from '@/theme/tokens';

const ABOUT_PARAGRAPHS = ['p1', 'p2', 'p3', 'p4'] as const;

/**
 * About (010 FR-014/FR-015, contracts/settings-ui.md §4): app name, the owner's four-paragraph
 * description, the icon credit from 009, then the app version (x.y.z, moved from Settings) and the
 * update it runs, so a user can tell the developer exactly what is on their phone (improvement 8).
 * Pushed on the `(app)` stack, so no tab bar.
 */
export default function AboutScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const update = runningUpdate();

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
        <Text style={[styles.version, { color: colors.textMuted }]}>
          {t('settings:about.version', { version: Constants.expoConfig?.version ?? '' })}
        </Text>
        <Text selectable style={[styles.update, { color: colors.textMuted }]}>
          {update
            ? t('settings:about.update', {
                id: update.id,
                date: update.at === null ? '' : formatLocalDate(update.at, i18n.language),
              }).trim()
            : t('settings:about.updateNone')}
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
  update: { fontFamily: t.fontFamily, ...t.typography.caption },
}));
