import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { Toast } from '@/design-system/Toast';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { useAccountDeletedNotice } from '@/features/auth/useDeleteAccount';
import { showLockedDataNotice } from '@/services/local/accountStore';

/**
 * Welcome / authentication entry (FR-021, DESIGN.md §37): identity in the upper area, actions
 * grouped at the bottom: Google sign-in (T028), email sign-in (T049) and create account (T043).
 *
 * A failed or cancelled attempt leaves the user on this screen with a short localized message;
 * the button itself is the way to try again.
 */
export default function WelcomeScreen() {
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signInWithGoogle, signingIn, signInErrorKey } = useAuth();
  const accountDeleted = useAccountDeletedNotice((state) => state.visible);
  const setAccountDeleted = useAccountDeletedNotice((state) => state.setVisible);
  const { data: lockedData } = useQuery({
    queryKey: ['lockedDataNotice'],
    queryFn: showLockedDataNotice,
    networkMode: 'always', // local read
    gcTime: 0, // re-read on every Welcome visit
  });

  // The deletion confirmation is shown once, on the Welcome visit that follows it.
  useEffect(() => () => setAccountDeleted(false), [setAccountDeleted]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.identity}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{t('welcome.title')}</Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
        <Toast visible={accountDeleted} message={t('account.delete.succeeded')} />
        {lockedData ? (
          <Text style={[styles.notice, { color: colors.textSecondary }]}>
            {t('welcome.lockedDataNotice')}
          </Text>
        ) : null}
        {signInErrorKey && !signingIn ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {t(signInErrorKey)}
          </Text>
        ) : null}
        <Button label={t('welcome.google.action')} onPress={signInWithGoogle} loading={signingIn} />
        <Button
          label={t('welcome.signIn')}
          variant="secondary"
          disabled={signingIn}
          onPress={() => router.push('/(auth)/sign-in')}
        />
        <Button
          label={t('welcome.createAccount')}
          variant="secondary"
          disabled={signingIn}
          onPress={() => router.push('/(auth)/sign-up')}
        />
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
    fontFamily,
    fontSize: typography.display.fontSize,
    fontWeight: typography.display.fontWeight,
    lineHeight: typography.display.lineHeight,
  },
  actions: {
    gap: spacing.space3,
  },
  notice: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
  error: {
    fontFamily,
    fontSize: typography.body.fontSize,
    fontWeight: typography.body.fontWeight,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
