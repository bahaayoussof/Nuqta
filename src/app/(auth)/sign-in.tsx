import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { Button } from '@/design-system/Button';
import { TextInput, type TextInputPrimitiveProps } from '@/design-system/TextInput';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { AuthFormLayout, AuthLinkRow } from '@/features/auth/AuthFormLayout';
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
  const router = useRouter();
  const { signIn, submitting, signInErrorKey } = useSignIn();
  const { control, handleSubmit } = useForm<SignInValues>(signInFormOptions);

  return (
    <AuthFormLayout
      title={t('signIn.title')}
      subtitle={t('signIn.subtitle')}
      primaryButton={
        <Button
          label={t('signIn.submit')}
          loading={submitting}
          onPress={handleSubmit((values) => signIn(values))}
        />
      }
      bottomRow={
        <AuthLinkRow
          prefix={t('signIn.noAccountPrefix')}
          linkLabel={t('signIn.createAccountLink')}
          onPress={() => router.push('/(auth)/sign-up')}
        />
      }
    >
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

      <Pressable
        accessibilityRole="link"
        disabled={submitting}
        hitSlop={spacing.space2}
        style={styles.forgotLink}
        onPress={() => router.push('/(auth)/forgot-password')}
      >
        <Text style={[styles.forgotText, { color: colors.textSecondary }]}>
          {t('signIn.forgotPassword')}
        </Text>
      </Pressable>

      {signInErrorKey && !submitting ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
          {t(signInErrorKey)}
        </Text>
      ) : null}
    </AuthFormLayout>
  );
}

const useStyles = createStyles((t) => ({
  forgotLink: {
    alignSelf: 'flex-start',
  },
  forgotText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
    textDecorationLine: 'underline',
  },
  error: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
