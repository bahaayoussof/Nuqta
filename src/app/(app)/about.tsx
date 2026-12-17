import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { createStyles, spacing, useColors } from '@/design-system/tokens';

const ABOUT_PARAGRAPHS = ['p1', 'p2', 'p3', 'p4'] as const;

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
        <Text style={[styles.version, { color: colors.textMuted }]}>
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
