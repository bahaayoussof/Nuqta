import { HeartHandshake, Phone, SquarePen, User } from 'lucide-react-native';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { TextInput } from '@/design-system/TextInput';
import type { PersonInput } from '@/types/persons';

import { personFormOptions, type PersonFormValues } from './schemas';
import type { PersonsErrorKey } from './usePersons';

/**
 * The one Add/Edit Person form (DESIGN.md §32 + §10, Stitch `add_edit_person`): identity header,
 * name, optional phone, relationship (DA2) and notes (DA3) in one grouped surface, the balance
 * note, and the save button pinned to the bottom. A failed save keeps every value (FR-015).
 */
export interface PersonFormProps {
  initialValues?: PersonFormValues;
  onSubmit: (input: PersonInput) => void;
  pending: boolean;
  errorKey: PersonsErrorKey | null;
}

export function PersonForm({ initialValues, onSubmit, pending, errorKey }: PersonFormProps) {
  const { t } = useTranslation('persons');
  const { control, handleSubmit } = useForm<PersonFormValues, unknown, PersonInput>({
    ...personFormOptions,
    defaultValues: initialValues ?? personFormOptions.defaultValues,
  });

  return (
    <FormScreen
      identityIcon={User}
      identityCaption={t('form.identityCaption')}
      note={t('form.balanceNote')}
      saveLabel={t('form.save')}
      onSave={handleSubmit(onSubmit)}
      pending={pending}
      errorText={errorKey ? t(errorKey) : null}
    >
      <FormGroup>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={User}
              label={t('form.name')}
              placeholder={t('form.namePlaceholder')}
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
        <Controller
          control={control}
          name="phone"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={Phone}
              ltrDigits
              label={t('form.phone')}
              placeholder={t('form.phonePlaceholder')}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="relationship"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={HeartHandshake}
              label={t('form.relationship')}
              placeholder={t('form.relationshipPlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="notes"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={SquarePen}
              multiline
              label={t('form.notes')}
              placeholder={t('form.notesPlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
      </FormGroup>
    </FormScreen>
  );
}

export default PersonForm;
