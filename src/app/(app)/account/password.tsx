import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, useColors } from '@/design-system/tokens';
import { useEditGate } from '@/features/account/useEditGate';
import { usePasswordChange } from '@/features/account/useProfileEdits';
import {
  PASSWORD_MIN_LENGTH,
  passwordChangeFormOptions,
  type PasswordChangeValues,
} from '@/features/auth/schemas';

const FIELDS = [
  {
    name: 'currentPassword',
    label: 'account.passwordEdit.current',
    autoComplete: 'current-password',
  },
  { name: 'newPassword', label: 'account.passwordEdit.new', autoComplete: 'new-password' },
  {
    name: 'passwordConfirmation',
    label: 'account.passwordEdit.confirm',
    autoComplete: 'new-password',
  },
] as const;

/**
 * 012 password change (spec FR-019–FR-021, research R8/R11): current, new, new again. The server
 * checks the current password; on success the session stays and the Account screen shows a toast.
 * Reached from the تغيير chip, which only email/password accounts have; a direct visit by any other
 * account goes straight back, and the form is not shown until the methods are known (FR-021).
 */
export default function PasswordChangeScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const router = useRouter();
  const { ready } = useEditGate('password');
  const { change, changing, errorKey } = usePasswordChange();
  const { control, handleSubmit } = useForm<PasswordChangeValues>(passwordChangeFormOptions);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('account.passwordEdit.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('account.back')}
      />
      {!ready ? (
        <ActivityIndicator style={styles.loading} color={colors.textMuted} />
      ) : (
        <FormScreen
          saveLabel={t('account.passwordEdit.save')}
          onSave={handleSubmit(({ currentPassword, newPassword }) =>
            // Close the keyboard first so it does not cover the changed toast on the Account screen.
            change(
              { currentPassword, newPassword },
              {
                onSuccess: () => {
                  Keyboard.dismiss();
                  router.back();
                },
              },
            ),
          )}
          pending={changing}
          errorText={errorKey && t(errorKey)}
        >
          <FormGroup>
            {FIELDS.map(({ name, label, autoComplete }) => (
              <Controller
                key={name}
                control={control}
                name={name}
                render={({ field, fieldState }) => (
                  <TextInput
                    presentation="grouped"
                    label={t(label)}
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete={autoComplete}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    errorText={
                      fieldState.error?.message &&
                      t(fieldState.error.message, { min: PASSWORD_MIN_LENGTH })
                    }
                  />
                )}
              />
            ))}
          </FormGroup>
        </FormScreen>
      )}
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: { flex: 1 },
  loading: { flex: 1 },
}));
