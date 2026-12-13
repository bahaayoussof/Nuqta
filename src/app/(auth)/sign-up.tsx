import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { TextInput, type TextInputPrimitiveProps } from '@/design-system/TextInput';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { AuthFormLayout } from '@/features/auth/AuthFormLayout';
import { LegalLine } from '@/features/auth/LegalLine';
import { PASSWORD_MIN_LENGTH, signUpFormOptions, type SignUpValues } from '@/features/auth/schemas';
import { useSignUp } from '@/features/auth/useAuth';

const passwordField = {
  secureTextEntry: true,
  autoCapitalize: 'none',
  autoComplete: 'new-password',
  textContentType: 'newPassword',
} as const;

const fields: { name: keyof SignUpValues; props: Partial<TextInputPrimitiveProps> }[] = [
  {
    name: 'displayName',
    props: { autoComplete: 'name', textContentType: 'name', autoCapitalize: 'words' },
  },
  {
    name: 'email',
    props: {
      keyboardType: 'email-address',
      autoCapitalize: 'none',
      autoComplete: 'email',
      textContentType: 'emailAddress',
    },
  },
  { name: 'password', props: passwordField },
  { name: 'passwordConfirmation', props: passwordField },
];

/**
 * Create account (FR-002, FR-018–FR-020, DESIGN.md §39): React Hook Form + the sign-up Zod
 * schema, inline field errors, shared `TextInput`/`Button`. After a successful submit the screen
 * turns into the inline "check your email" state with a resend action (FR-027); there is no
 * authenticated access until the email link is confirmed (FR-026).
 */
export default function SignUpScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    signUp,
    submitting,
    pendingEmail,
    signUpErrorKey,
    resend,
    resending,
    resent,
    resendErrorKey,
  } = useSignUp();
  const { control, handleSubmit } = useForm<SignUpValues>(signUpFormOptions);

  if (pendingEmail) {
    return (
      <View
        style={[
          styles.pendingScreen,
          {
            paddingTop: insets.top + spacing.space6,
            paddingBottom: insets.bottom + spacing.space6,
            backgroundColor: colors.background,
          },
        ]}
      >
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {t('signUp.pending.title')}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {t('signUp.pending.body', { email: pendingEmail })}
        </Text>
        {resendErrorKey && !resending ? (
          <Text accessibilityRole="alert" style={[styles.body, { color: colors.error }]}>
            {t(resendErrorKey)}
          </Text>
        ) : null}
        <Button
          label={t('signUp.pending.resend')}
          variant="secondary"
          loading={resending}
          onPress={() => resend({ email: pendingEmail })}
        />
        <Toast visible={resent && !resending} message={t('signUp.pending.resent')} />
      </View>
    );
  }

  return (
    <AuthFormLayout
      title={t('signUp.title')}
      subtitle={t('signUp.subtitle')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'))}
      backAccessibilityLabel={t('account.back')}
      primaryButton={
        <Button
          label={t('signUp.submit')}
          loading={submitting}
          onPress={handleSubmit((values) => signUp(values))}
        />
      }
      bottomRow={<LegalLine />}
    >
      {fields.map(({ name, props }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <TextInput
              {...props}
              label={t(`signUp.fields.${name}`)}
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

      {signUpErrorKey && !submitting ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
          {t(signUpErrorKey)}
        </Text>
      ) : null}
    </AuthFormLayout>
  );
}

const useStyles = createStyles((t) => ({
  pendingScreen: {
    flex: 1,
    gap: spacing.space4,
    paddingHorizontal: spacing.space6,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.title.fontSize,
    fontWeight: t.typography.title.fontWeight,
    lineHeight: t.typography.title.lineHeight,
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
  },
  error: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
