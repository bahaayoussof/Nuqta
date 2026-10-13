import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { spacing, typography, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';

/**
 * Welcome / authentication entry (FR-021, DESIGN.md §37): identity in the upper area, actions
 * grouped at the bottom. Google sign-in is wired here (T028); the email sign-in and
 * create-account entries are added by their own user-story tasks (T043, T049).
 *
 * A failed or cancelled attempt leaves the user on this screen with a short localized message;
 * the button itself is the way to try again.
 */
export default function WelcomeScreen() {
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signingIn, signInErrorKey } = useAuth();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.identity}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{t('welcome.title')}</Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
        {signInErrorKey && !signingIn ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {t(signInErrorKey)}
          </Text>
        ) : null}
        <Button label={t('welcome.google.action')} onPress={signInWithGoogle} loading={signingIn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: spacing.space6,
  },
  identity: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: typography.display.fontSize,
    fontWeight: typography.display.fontWeight,
    lineHeight: typography.display.lineHeight,
  },
  actions: {
    gap: spacing.space3,
  },
  error: {
    fontSize: typography.body.fontSize,
    fontWeight: typography.body.fontWeight,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
