import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { TextInput, type TextInputPrimitiveProps } from '@/design-system/TextInput';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { signInFormOptions, type SignInValues } from '@/features/auth/schemas';
import { useSignIn } from '@/features/auth/useAuth';

const fields: { name: keyof SignInValues; props: Partial<TextInputPrimitiveProps> }[] = [
  {
    name: 'email',
    props: {
      keyboardType: 'email-address',
      autoCapitalize: 'none',
      autoComplete: 'email',
      textContentType: 'emailAddress',
    },
  },
  {
    name: 'password',
    props: {
      secureTextEntry: true,
      autoCapitalize: 'none',
      autoComplete: 'current-password',
      textContentType: 'password',
    },
  },
];

/**
 * Email/password sign-in (FR-003, DESIGN.md §38): React Hook Form + the sign-in Zod schema,
 * shared `TextInput`/`Button`. A rejected attempt shows one generic message that never says
 * whether the email is registered; success moves the user into `(app)` through the guards.
 */
export default function SignInScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signIn, submitting, signInErrorKey } = useSignIn();
  const { control, handleSubmit } = useForm<SignInValues>(signInFormOptions);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.space6, paddingBottom: insets.bottom + spacing.space6 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.textPrimary }]}>{t('signIn.title')}</Text>

      {fields.map(({ name, props }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <TextInput
              {...props}
              label={t(`signIn.fields.${name}`)}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
      ))}

      {signInErrorKey && !submitting ? (
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.error }]}>
          {t(signInErrorKey)}
        </Text>
      ) : null}
      <Button
        label={t('signIn.submit')}
        loading={submitting}
        onPress={handleSubmit((values) => signIn(values))}
      />
      <Button
        label={t('signIn.forgotPassword')}
        variant="neutral"
        disabled={submitting}
        onPress={() => router.push('/(auth)/forgot-password')}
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
