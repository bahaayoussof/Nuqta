import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { ProfileCard } from '@/features/account/ProfileCard';
import {
  EmailChangeSheet,
  NameEditSheet,
  PasswordChangeSheet,
} from '@/features/account/AccountEditSheets';
import { ProfileHero } from '@/features/account/ProfileHero';
import { editCapabilities } from '@/features/account/signInMethods';
import { useAccountDetails } from '@/features/account/useAccountDetails';
import { useEmailSentNotice, usePasswordChangedNotice } from '@/features/account/useProfileEdits';
import { useAuth } from '@/features/auth/useAuth';
import { useDeleteAccount } from '@/features/auth/useDeleteAccount';
import { SignOutDialogs } from '@/features/sync/SignOutDialogs';
import { useSignOutFlow } from '@/features/sync/useSignOutFlow';
import { useTimedFlag } from '@/lib/useTimedFlag';

/**
 * Account and profile (012 spec FR-001–FR-010, contracts/account-ui.md §Account screen tree): hero
 * with the wordmark behind a placeholder avatar, one card of label-over-value rows, then sign out
 * and delete account pinned to the bottom. The hero takes all spare height (FR-007).
 *
 * Delete account (001 FR-013–FR-016) is gated by the shared Dialog only, with no re-authentication;
 * a failure keeps everything and says so with a Toast. Sign-out and delete flows are unchanged.
 */
export default function AccountScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();
  const { email, pendingEmail, signInMethods } = useAccountDetails();
  const signOutFlow = useSignOutFlow();
  const signingOut = signOutFlow.busy !== null;
  const { confirming, requestDeletion, cancel, confirm, deleting, failed, errorKey } =
    useDeleteAccount();
  const busy = signingOut || deleting;
  const name = profile?.displayName ?? '';
  const [activeSheet, setActiveSheet] = useState<'name' | 'email' | 'password' | null>(null);
  // FR-020: the password screen sets the notice on success; it shows here once, as a toast.
  const passwordChanged = usePasswordChangedNotice();
  const [passwordToast, showPasswordToast] = useTimedFlag();
  useEffect(() => {
    if (!passwordChanged.pending) return;
    passwordChanged.set(false);
    showPasswordToast();
  }, [passwordChanged, showPasswordToast]);
  // FR-016: after an email-change request, «sent» once; the row then shows the pending address.
  const emailSent = useEmailSentNotice();
  const [emailToast, showEmailToast] = useTimedFlag();
  useEffect(() => {
    if (!emailSent.pending) return;
    emailSent.set(false);
    showEmailToast();
  }, [emailSent, showEmailToast]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('account.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('account.back')}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <ProfileHero name={name} email={email} />
        <ProfileCard
          name={name}
          email={email}
          pendingEmail={pendingEmail}
          capabilities={editCapabilities(signInMethods)}
          onEditName={() => setActiveSheet('name')}
          onEditEmail={() => setActiveSheet('email')}
          onChangePassword={() => setActiveSheet('password')}
        />
      </ScrollView>

      <View>
        <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space4 }]}>
          <Button
            label={t('account.signOut')}
            variant="secondary"
            loading={signingOut}
            disabled={busy}
            onPress={() => void signOutFlow.start()}
          />
          <Button
            label={t('account.delete.action')}
            variant="destructive-text"
            disabled={busy}
            onPress={requestDeletion}
          />
        </View>
        {/* Overlay just above the footer: a toast never pushes the card up. Its parent has no
            padding (Android resolves a % inset against the content box, so a padded parent sank
            it onto the sign-out button), and it comes last so it draws over the buttons. */}
        <View style={styles.toast} pointerEvents="none">
          <Toast visible={failed && !deleting} variant="error" message={t(errorKey)} />
          <Toast visible={passwordToast} message={t('account.passwordEdit.changed')} />
          <Toast visible={emailToast} message={t('account.emailEdit.sent')} />
        </View>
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
      <NameEditSheet visible={activeSheet === 'name'} onClose={() => setActiveSheet(null)} />
      <EmailChangeSheet visible={activeSheet === 'email'} onClose={() => setActiveSheet(null)} />
      <PasswordChangeSheet
        visible={activeSheet === 'password'}
        onClose={() => setActiveSheet(null)}
      />
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: { flex: 1 },
  // flexGrow: the hero absorbs spare height, so the card sits right above the actions (FR-007).
  content: { flexGrow: 1, paddingBottom: spacing.space4 },
  actions: {
    gap: spacing.space2,
    paddingTop: spacing.space4,
    paddingHorizontal: spacing.space6,
  },
  toast: {
    position: 'absolute',
    bottom: '100%',
    start: spacing.space6,
    end: spacing.space6,
    gap: spacing.space2,
  },
}));
