import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import {
  emailChangeFormOptions,
  nameChangeFormOptions,
  PASSWORD_MIN_LENGTH,
  passwordChangeFormOptions,
  type EmailChangeValues,
  type NameChangeValues,
  type PasswordChangeValues,
} from '@/features/auth/schemas';
import { useAuth } from '@/features/auth/useAuth';

import { AccountEditSheet, SheetField } from './AccountEditSheet';
import { useAccountDetails } from './useAccountDetails';
import { useEmailChange, useNameEdit, usePasswordChange } from './useProfileEdits';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Name edit bottom sheet (FR-011–FR-013): one field prefilled with the current display name,
 * same validation and `useNameEdit` mutation as before, closes on success.
 */
export function NameEditSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation('auth');
  const { profile } = useAuth();
  const currentName = profile?.displayName ?? '';
  const { save, saving, errorKey, reset: resetMutation } = useNameEdit();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NameChangeValues>(nameChangeFormOptions(currentName));

  useEffect(() => {
    if (visible) {
      reset({ displayName: currentName });
      resetMutation();
    }
  }, [visible, currentName, reset, resetMutation]);

  const fieldError = errors.displayName?.message;
  const errorText = fieldError ? t(fieldError) : errorKey ? t(errorKey) : null;

  return (
    <AccountEditSheet
      visible={visible}
      title={t('account.nameEdit.title')}
      closeAccessibilityLabel={t('account.back')}
      onClose={onClose}
      errorText={errorText}
      saveLabel={t('account.nameEdit.save')}
      saving={saving}
      onSave={handleSubmit(
        ({ displayName }) => save(displayName, { onSuccess: onClose }),
        () => resetMutation(),
      )}
    >
      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <SheetField
            label={t('account.displayName')}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            hasError={Boolean(fieldError)}
            testID="name-edit-input"
          />
        )}
      />
    </AccountEditSheet>
  );
}

/**
 * Email change bottom sheet (FR-014–FR-018): one field for the new email plus the caveat,
 * same validation and `useEmailChange` mutation as before, closes on success.
 */
export function EmailChangeSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation('auth');
  const { email } = useAccountDetails();
  const { request, requesting, errorKey, reset: resetMutation } = useEmailChange();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EmailChangeValues>(emailChangeFormOptions(email));

  useEffect(() => {
    if (visible) {
      reset({ email: '' });
      resetMutation();
    }
  }, [visible, reset, resetMutation]);

  const fieldError = errors.email?.message;
  const serverFieldError =
    errorKey === 'account.emailEdit.errors.inUse' || errorKey === 'signUp.errors.emailInvalid';
  const errorText = fieldError ? t(fieldError) : errorKey ? t(errorKey) : null;

  return (
    <AccountEditSheet
      visible={visible}
      title={t('account.emailEdit.title')}
      closeAccessibilityLabel={t('account.back')}
      onClose={onClose}
      errorText={errorText}
      saveLabel={t('account.nameEdit.save')}
      saving={requesting}
      footerNote={t('account.emailEdit.caveat')}
      onSave={handleSubmit(
        ({ email: newEmail }) =>
          request(newEmail, {
            onSuccess: () => {
              Keyboard.dismiss();
              onClose();
            },
          }),
        () => resetMutation(),
      )}
    >
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <SheetField
            label={t('account.emailEdit.newLabel')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            hasError={Boolean(fieldError || serverFieldError)}
            testID="email-edit-input"
          />
        )}
      />
    </AccountEditSheet>
  );
}

const PASSWORD_FIELDS = [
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
 * Password change bottom sheet (FR-019–FR-021): current, new, and confirmation fields,
 * same validation and `usePasswordChange` mutation as before, closes on success.
 */
export function PasswordChangeSheet({ visible, onClose }: SheetProps) {
  const { t } = useTranslation('auth');
  const { change, changing, errorKey, reset: resetMutation } = usePasswordChange();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordChangeValues>(passwordChangeFormOptions);

  useEffect(() => {
    if (visible) {
      reset({ currentPassword: '', newPassword: '', passwordConfirmation: '' });
      resetMutation();
    }
  }, [visible, reset, resetMutation]);

  const firstFieldError =
    errors.currentPassword?.message ??
    errors.newPassword?.message ??
    errors.passwordConfirmation?.message;
  const errorText = firstFieldError
    ? t(firstFieldError, { min: PASSWORD_MIN_LENGTH })
    : errorKey
      ? t(errorKey)
      : null;

  const hasServerFieldError = (name: (typeof PASSWORD_FIELDS)[number]['name']) => {
    if (name === 'currentPassword') return errorKey === 'account.passwordEdit.errors.wrongCurrent';
    if (name === 'newPassword') {
      return (
        errorKey === 'account.passwordEdit.errors.same' ||
        errorKey === 'signUp.errors.weakPassword'
      );
    }
    return false;
  };

  return (
    <AccountEditSheet
      visible={visible}
      title={t('account.passwordEdit.title')}
      closeAccessibilityLabel={t('account.back')}
      onClose={onClose}
      errorText={errorText}
      saveLabel={t('account.nameEdit.save')}
      saving={changing}
      onSave={handleSubmit(
        ({ currentPassword, newPassword }) =>
          change(
            { currentPassword, newPassword },
            {
              onSuccess: () => {
                Keyboard.dismiss();
                onClose();
              },
            },
          ),
        () => resetMutation(),
      )}
    >
      {PASSWORD_FIELDS.map(({ name, label, autoComplete }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field, fieldState }) => (
            <SheetField
              label={t(label)}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={autoComplete}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              hasError={Boolean(fieldState.error || hasServerFieldError(name))}
              testID={`password-edit-${name}`}
            />
          )}
        />
      ))}
    </AccountEditSheet>
  );
}

