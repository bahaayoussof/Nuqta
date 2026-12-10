import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import {
  PASSWORD_MIN_LENGTH,
  resetPasswordFormOptions,
  type ResetPasswordValues,
} from '@/features/auth/schemas';
import { usePasswordReset } from '@/features/auth/usePasswordReset';

const passwordField = {
  secureTextEntry: true,
  autoCapitalize: 'none',
  autoComplete: 'new-password',
  textContentType: 'newPassword',
} as const;

const fields = ['newPassword', 'passwordConfirmation'] as const;

/**
 * Reset password (FR-004, FR-019, DESIGN.md §41): the single-purpose landing screen of the
 * recovery link — new password, confirmation, update. Success sends the user to sign in with the
 * new password; an expired or used link offers to request a new one.
 */
export default function ResetPasswordScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { completeReset, completing, completed, completeErrorKey } = usePasswordReset();
  const { control, handleSubmit } = useForm<ResetPasswordValues>(resetPasswordFormOptions);

  useEffect(() => {
    if (completed) {
      router.replace('/(auth)/sign-in');
    }
  }, [completed, router]);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.space6, paddingBottom: insets.bottom + spacing.space6 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.textPrimary }]}>{t('resetPassword.title')}</Text>

      {fields.map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <TextInput
              {...passwordField}
              label={t(`resetPassword.fields.${name}`)}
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

      {completeErrorKey && !completing ? (
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.error }]}>
          {t(completeErrorKey)}
        </Text>
      ) : null}
      <Button
        label={t('resetPassword.submit')}
        loading={completing}
        onPress={handleSubmit(({ newPassword }) => completeReset({ newPassword }))}
      />
      {completeErrorKey === 'resetPassword.errors.linkExpired' && !completing ? (
        <Button
          label={t('resetPassword.requestNewLink')}
          variant="secondary"
          onPress={() => router.replace('/(auth)/forgot-password')}
        />
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  content: {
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
}));
