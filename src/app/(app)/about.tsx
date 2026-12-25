import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { AboutHero } from '@/features/settings/AboutHero';
import { runningUpdate } from '@/features/updates/runningUpdate';
import { formatLocalDate } from '@/lib/dates';
import { LATEST_RELEASE_URL, SITE_URL } from '@/lib/links';
import { createStyles, hairlineWidth, spacing, useColors } from '@/theme/tokens';

const ABOUT_PARAGRAPHS = ['p1', 'p2'] as const;

/**
 * About (010 FR-014/FR-015; the look is Zaki's, Dec 25): Nuqta's mark, name and version, who made
 * it, and buttons to share it, open the site or write to us; under them what the app does, the icon
 * credit from 009, and the update it runs, so a user can tell the developer exactly what is on their
 * phone (improvement 8). Pushed on the `(app)` stack, so no tab bar.
 */
export default function AboutScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const update = runningUpdate();

  // With nothing on the phone to share with or open a page in, the button does nothing.
  const share = () =>
    void Share.share({
      // The address on its own line: it keeps its order inside Arabic text.
      message: `${t('settings:about.shareMessage')}\n${LATEST_RELEASE_URL}`,
    }).catch(() => undefined);
  const openSite = () => void Linking.openURL(SITE_URL).catch(() => undefined);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('settings:about.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:about.back')}
      />
      <AppScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.space4 }}>
        <AboutHero
          onShare={share}
          onOpenSite={openSite}
          onContact={() => router.push('/(app)/support' as Href)}
        />
        {/* `flex-start`: RTL start alignment follows the app language (bug-035). */}
        <View style={styles.body}>
          {ABOUT_PARAGRAPHS.map((key) => (
            <Text key={key} style={[styles.paragraph, { color: colors.textSecondary }]}>
              {t(`settings:about.${key}`)}
            </Text>
          ))}
          <View style={[styles.divider, { backgroundColor: colors.divider }]} />
          {/* The credit reads and wraps left to right in both languages (FR-014). */}
          <View style={styles.ltr}>
            <Text style={[styles.small, { color: colors.textMuted }]}>
              {t('settings:about.credit')}
            </Text>
          </View>
          <Text selectable style={[styles.small, { color: colors.textMuted }]}>
            {update
              ? t('settings:about.update', {
                  id: update.id,
                  date: update.at === null ? '' : formatLocalDate(update.at, i18n.language),
                }).trim()
              : t('settings:about.updateNone')}
          </Text>
        </View>
      </AppScrollView>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: {
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space5,
    gap: spacing.space2,
    alignItems: 'flex-start',
  },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
  divider: { height: hairlineWidth, alignSelf: 'stretch', marginVertical: spacing.space1 },
  ltr: { direction: 'ltr', alignSelf: 'stretch' },
  small: { fontFamily: t.fontFamily, ...t.typography.caption },
}));
