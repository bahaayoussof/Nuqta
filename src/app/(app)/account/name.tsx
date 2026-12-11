import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, useColors } from '@/design-system/tokens';
import { useNameEdit } from '@/features/account/useProfileEdits';
import { nameChangeFormOptions, type NameChangeValues } from '@/features/auth/schemas';
import { useAuth } from '@/features/auth/useAuth';

/**
 * 012 name edit (spec FR-011–FR-013, research R11): one field prefilled with the current name, the
 * sign-up name rule, save → back. Any account can edit its name; a failure keeps the old name.
 */
export default function NameEditScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const router = useRouter();
  const { profile } = useAuth();
  const { save, saving, errorKey } = useNameEdit();
  const { control, handleSubmit } = useForm<NameChangeValues>(
    nameChangeFormOptions(profile?.displayName ?? ''),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('account.nameEdit.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('account.back')}
      />
      <FormScreen
        saveLabel={t('account.nameEdit.save')}
        onSave={handleSubmit(({ displayName }) =>
          save(displayName, { onSuccess: () => router.back() }),
        )}
        pending={saving}
        errorText={errorKey && t(errorKey)}
      >
        <FormGroup>
          <Controller
            control={control}
            name="displayName"
            render={({ field, fieldState }) => (
              <TextInput
                presentation="grouped"
                leadingIcon="user"
                label={t('account.displayName')}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
            )}
          />
        </FormGroup>
      </FormScreen>
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: { flex: 1 },
}));
