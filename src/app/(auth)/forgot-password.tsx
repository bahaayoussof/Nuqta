import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Button } from '@/design-system/Button';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, useColors } from '@/design-system/tokens';
import { AuthFormLayout, AuthLinkRow } from '@/features/auth/AuthFormLayout';
import { forgotPasswordFormOptions, type ForgotPasswordValues } from '@/features/auth/schemas';
import { usePasswordReset } from '@/features/auth/usePasswordReset';

/**
 * Forgot password (FR-004, FR-025, DESIGN.md §40): title, short explanation, email, send. After
 * the request the same concise inline confirmation is shown whether or not the email belongs to
 * an account; the form stays so another email can be sent.
 */
export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const router = useRouter();
  const { requestReset, requesting, requested, requestErrorKey } = usePasswordReset();
  const { control, handleSubmit } = useForm<ForgotPasswordValues>(forgotPasswordFormOptions);

  return (
    <AuthFormLayout
      title={t('forgotPassword.title')}
      subtitle={t('forgotPassword.explanation')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'))}
      backAccessibilityLabel={t('account.back')}
      primaryButton={
        <Button
          label={t('forgotPassword.submit')}
          loading={requesting}
          onPress={handleSubmit((values) => requestReset(values))}
        />
      }
      bottomRow={
        <AuthLinkRow
          prefix={t('forgotPassword.rememberedPrefix')}
          linkLabel={t('forgotPassword.signInLink')}
          onPress={() => router.push('/(auth)/sign-in')}
        />
      }
    >
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextInput
            label={t('forgotPassword.fields.email')}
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

      {requestErrorKey && !requesting ? (
        <Text accessibilityRole="alert" style={[styles.feedback, { color: colors.error }]}>
          {t(requestErrorKey)}
        </Text>
      ) : null}
      {requested && !requesting ? (
        <Text accessibilityRole="alert" style={[styles.feedback, { color: colors.success }]}>
          {t('forgotPassword.sent')}
        </Text>
      ) : null}
    </AuthFormLayout>
  );
}

const useStyles = createStyles((t) => ({
  feedback: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
