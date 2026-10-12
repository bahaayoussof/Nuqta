import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, typography, useColors } from '@/design-system/tokens';

/**
 * Static Welcome shell (FR-021 scaffold, T023). Entry actions (Google sign-in, sign-in,
 * create-account links) are added by their own user-story tasks (T028, T043, T049) — this shell
 * intentionally has no buttons yet.
 */
export default function WelcomeScreen() {
  const { t } = useTranslation('auth');
  const colors = useColors();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{t('welcome.title')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space6,
  },
  title: {
    fontSize: typography.display.fontSize,
    fontWeight: typography.display.fontWeight,
    lineHeight: typography.display.lineHeight,
  },
});
