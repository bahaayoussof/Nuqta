import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { Toast } from '@/design-system/Toast';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { useDeleteAccount } from '@/features/auth/useDeleteAccount';
import { OtherAccountData } from '@/features/sync/OtherAccountData';
import { SignOutDialogs } from '@/features/sync/SignOutDialogs';
import { useSignOutFlow } from '@/features/sync/useSignOutFlow';

/**
 * Account / Profile (FR-022, FR-023, DESIGN.md §36): view-only identity in the upper area, sign
 * out and delete account at the bottom. No editing controls of any kind — display-name editing
 * belongs to the Settings feature; language/theme/currency are not here either.
 *
 * Delete account (FR-013–FR-016) is gated by the shared Dialog only, with no re-authentication;
 * a failure keeps everything and says so with a Toast.
 */
export default function AccountScreen() {
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();
  const signOutFlow = useSignOutFlow();
  const signingOut = signOutFlow.busy !== null;
  const { confirming, requestDeletion, cancel, confirm, deleting, failed, errorKey } =
    useDeleteAccount();
  const busy = signingOut || deleting;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('account.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('account.back')}
      />

      <View style={styles.identity}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {t('account.displayName')}
        </Text>
        <Text style={[styles.value, { color: colors.textPrimary }]}>{profile?.displayName}</Text>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{t('account.email')}</Text>
        <Text style={[styles.value, { color: colors.textPrimary }]}>{profile?.email}</Text>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          {t('sync:help.singleDevice')}
        </Text>
      </View>

      <OtherAccountData />

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
        <Toast visible={failed && !deleting} variant="error" message={t(errorKey)} />
        <Button
          label={t('account.signOut')}
          variant="secondary"
          loading={signingOut}
          disabled={busy}
          onPress={() => void signOutFlow.start()}
        />
        <Button
          label={t('account.delete.action')}
          variant="destructive-outline"
          disabled={busy}
          onPress={requestDeletion}
        />
      </View>

      <Dialog
        visible={confirming}
        title={t('account.delete.confirmTitle')}
        description={t('account.delete.confirmBody')}
        cancelLabel={t('account.delete.cancel')}
        confirmLabel={t('account.delete.confirm')}
        onCancel={cancel}
        onConfirm={confirm}
        confirmLoading={deleting}
      />
      <SignOutDialogs flow={signOutFlow} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  identity: {
    flex: 1,
    gap: spacing.space2,
    padding: spacing.space6,
  },
  label: {
    fontFamily,
    fontSize: typography.body.fontSize,
    fontWeight: typography.body.fontWeight,
    lineHeight: typography.body.lineHeight,
  },
  value: {
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
    marginBottom: spacing.space3,
  },
  actions: {
    gap: spacing.space3,
    paddingHorizontal: spacing.space6,
  },
});
