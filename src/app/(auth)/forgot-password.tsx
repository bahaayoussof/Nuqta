import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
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
  const insets = useSafeAreaInsets();
  const { requestReset, requesting, requested, requestErrorKey } = usePasswordReset();
  const { control, handleSubmit } = useForm<ForgotPasswordValues>(forgotPasswordFormOptions);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.space6, paddingBottom: insets.bottom + spacing.space6 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.textPrimary }]}>{t('forgotPassword.title')}</Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        {t('forgotPassword.explanation')}
      </Text>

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
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.error }]}>
          {t(requestErrorKey)}
        </Text>
      ) : null}
      {requested && !requesting ? (
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.success }]}>
          {t('forgotPassword.sent')}
        </Text>
      ) : null}
      <Button
        label={t('forgotPassword.submit')}
        loading={requesting}
        onPress={handleSubmit((values) => requestReset(values))}
      />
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
