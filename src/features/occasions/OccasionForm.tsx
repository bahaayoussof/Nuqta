import { Cake, CalendarDays, SquarePen, Tag } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { DatePickerSheet } from '@/design-system/DatePickerSheet';
import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { FormSelector } from '@/design-system/FormSelector';
import { OptionList } from '@/design-system/OptionList';
import { TextInput } from '@/design-system/TextInput';
import { formatCalendarDate } from '@/lib/dates';
import { OCCASION_TYPES, type OccasionInput, type OccasionType } from '@/types/occasions';

import { occasionTypeIcon } from './occasionTypes';
import { occasionFormOptions, type OccasionFormValues } from './schemas';
import type { OccasionsErrorKey } from './useOccasions';

/**
 * The one Add/Edit Occasion form (DESIGN.md §34 + §10, Stitch `add_edit_occasion_unified_inputs`):
 * `FormScreen` with title, type selector (never preselected, FR-005a), optional date selector and
 * notes in one grouped surface, the link note, and the pinned save button. A failed save keeps
 * every value (FR-018).
 */
export interface OccasionFormProps {
  initialValues?: OccasionFormValues;
  onSubmit: (input: OccasionInput) => void;
  pending: boolean;
  errorKey: OccasionsErrorKey | null;
}

export function OccasionForm({ initialValues, onSubmit, pending, errorKey }: OccasionFormProps) {
  const { t, i18n } = useTranslation('occasions');
  const [sheet, setSheet] = useState<'type' | 'date' | null>(null);
  // Blur the focused text field first: otherwise Android hands focus back to it when the sheet
  // (a Modal) closes and the keyboard pops up again over the form.
  const openSheet = (next: 'type' | 'date') => {
    Keyboard.dismiss();
    setSheet(next);
  };
  const closeSheet = () => setSheet(null);
  const { control, handleSubmit } = useForm<OccasionFormValues, unknown, OccasionInput>({
    ...occasionFormOptions,
    defaultValues: initialValues ?? occasionFormOptions.defaultValues,
  });
  const typeOptions = OCCASION_TYPES.map((type) => ({
    value: type,
    label: t(`types.${type}`),
    icon: occasionTypeIcon[type],
  }));

  return (
    <FormScreen
      identityIcon={Cake}
      identityCaption={t('form.identityCaption')}
      note={t('form.linkNote')}
      saveLabel={t('form.save')}
      onSave={handleSubmit(onSubmit)}
      pending={pending}
      errorText={errorKey ? t(errorKey) : null}
    >
      <FormGroup>
        <Controller
          control={control}
          name="title"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={Cake}
              label={t('form.title')}
              placeholder={t('form.titlePlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="type"
          render={({ field, fieldState }) => (
            <>
              <FormSelector
                icon={Tag}
                label={t('form.type')}
                placeholder={t('form.typePlaceholder')}
                value={field.value ? t(`types.${field.value}`) : null}
                onPress={() => openSheet('type')}
                accessibilityHint={t('form.selectHint')}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
              <BottomSheet
                visible={sheet === 'type'}
                title={t('form.typeSheetTitle')}
                icon={Tag}
                closeAccessibilityLabel={t('form.close')}
                onClose={closeSheet}
              >
                <OptionList
                  options={typeOptions}
                  selected={(field.value || null) as OccasionType | null}
                  onSelect={(type) => {
                    field.onChange(type);
                    closeSheet();
                  }}
                />
              </BottomSheet>
            </>
          )}
        />
        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <>
              <FormSelector
                icon={CalendarDays}
                label={t('form.date')}
                placeholder={t('form.datePlaceholder')}
                value={field.value ? formatCalendarDate(field.value, i18n.language) : null}
                onPress={() => openSheet('date')}
                accessibilityHint={t('form.selectHint')}
              />
              <DatePickerSheet
                visible={sheet === 'date'}
                title={t('date.sheetTitle')}
                closeAccessibilityLabel={t('date.close')}
                onClose={closeSheet}
                selected={field.value || null}
                onSelect={(iso) => {
                  field.onChange(iso);
                  closeSheet();
                }}
                clearLabel={t('date.clear')}
                onClear={() => {
                  field.onChange('');
                  closeSheet();
                }}
                navigationLabels={{
                  prevMonth: t('date.prevMonth'),
                  nextMonth: t('date.nextMonth'),
                  prevYear: t('date.prevYear'),
                  nextYear: t('date.nextYear'),
                }}
                todayLabel={t('date.today')}
              />
            </>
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

export default OccasionForm;
