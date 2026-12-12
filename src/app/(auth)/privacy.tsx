import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { createStyles, spacing, useColors } from '@/design-system/tokens';

/** Placeholder Privacy Policy screen linked from the Welcome legal line. */
export default function PrivacyScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const router = useRouter();
  const colors = useColors();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('privacy.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('privacy.back')}
      />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
          {t('privacy.placeholder')}
        </Text>
      </ScrollView>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: { padding: spacing.space6, alignItems: 'flex-start' },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
}));
