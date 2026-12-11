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
import { useEmailChange } from '@/features/account/useProfileEdits';
import { emailChangeFormOptions, type EmailChangeValues } from '@/features/auth/schemas';

/**
 * 012 email change (spec FR-014–FR-018, research R7). The caveat sits above the save button before
 * anything is submitted: links go to both addresses, both must be opened, the current address keeps
 * working until then. Success goes back; the Account screen says «sent» and shows the pending line.
 * Email-only accounts reach it from the pencil; anyone else who lands here goes straight back, and
 * the form is not shown until the account is known to be email-only (FR-014).
 */
export default function EmailChangeScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const router = useRouter();
  const { email, ready } = useEditGate('email');
  const { request, requesting, errorKey } = useEmailChange();
  const { control, handleSubmit } = useForm<EmailChangeValues>(emailChangeFormOptions(email));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('account.emailEdit.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('account.back')}
      />
      {!ready ? (
        <ActivityIndicator style={styles.loading} color={colors.textMuted} />
      ) : (
        <FormScreen
          note={t('account.emailEdit.caveat')}
          saveLabel={t('account.emailEdit.save')}
          onSave={handleSubmit(({ email: newEmail }) =>
            // Close the keyboard first so it does not cover the sent toast on the Account screen.
            request(newEmail, {
              onSuccess: () => {
                Keyboard.dismiss();
                router.back();
              },
            }),
          )}
          pending={requesting}
          errorText={errorKey && t(errorKey)}
        >
          <FormGroup>
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <TextInput
                  presentation="grouped"
                  label={t('account.emailEdit.newLabel')}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  errorText={fieldState.error?.message && t(fieldState.error.message)}
                />
              )}
            />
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
