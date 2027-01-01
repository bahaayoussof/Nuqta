import { useState } from 'react';
import { type Control, Controller, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';

import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormGroup } from '@/components/FormGroup';
import { FormHero, formHeroHeight, useFormHeroNote } from '@/components/FormHero';
import { FormScreen } from '@/components/FormScreen';
import { FormSelector } from '@/components/FormSelector';
import { TextInput } from '@/components/TextInput';
import { useReportDirty } from '@/hooks/useLeaveGuard';
import { formatCalendarDate, todayIso } from '@/lib/dates';
import type { OccasionInput } from '@/types/occasions';

import { OCCASION_ICON } from './occasionIcon';
import { occasionFormOptions, type OccasionFormValues } from './schemas';
import type { OccasionsErrorKey } from './useOccasions';

/**
 * The one Add/Edit Occasion form (DESIGN.md §34 + §10, Stitch `add_edit_occasion_unified_inputs`):
 * `FormScreen` with the hero that shows the occasion as it is written, then title, optional date
 * selector and notes in one grouped surface, the link note, and the pinned save button. No type
 * (Zaki, Jan 1). A failed save keeps every value (FR-018).
 */
export interface OccasionFormProps {
  initialValues?: OccasionFormValues;
  onSubmit: (input: OccasionInput) => void;
  pending: boolean;
  errorKey: OccasionsErrorKey | null;
  /** Told whether the form holds changes that are not saved (`useLeaveGuard`). */
  onDirtyChange?: (dirty: boolean) => void;
}

/** On its own, so that a typed letter draws the hero again and not the whole form. */
function LiveHero({
  control,
  ...note
}: {
  control: Control<OccasionFormValues, unknown, OccasionInput>;
  noteOpen: boolean;
  onNoteOpenChange: (open: boolean) => void;
}) {
  const [title, date, notes] = useWatch({ control, name: ['title', 'date', 'notes'] });
  const { t, i18n } = useTranslation('occasions');
  return (
    <FormHero
      title={title}
      titlePlaceholder={t('form.heroTitle')}
      caption={date ? formatCalendarDate(date, i18n.language) : null}
      captionPlaceholder={t('form.heroCaption')}
      icon={OCCASION_ICON}
      iconFaded={!title.trim()}
      notes={notes}
      {...note}
    />
  );
}

export function OccasionForm({
  initialValues,
  onSubmit,
  pending,
  errorKey,
  onDirtyChange,
}: OccasionFormProps) {
  const { t, i18n } = useTranslation('occasions');
  const [sheet, setSheet] = useState<'date' | null>(null);
  // Blur the focused text field first: otherwise Android hands focus back to it when the sheet
  // (a Modal) closes and the keyboard pops up again over the form.
  const openSheet = (next: 'date') => {
    Keyboard.dismiss();
    setSheet(next);
  };
  const closeSheet = () => setSheet(null);
  const { control, handleSubmit } = useForm<OccasionFormValues, unknown, OccasionInput>({
    ...occasionFormOptions,
    defaultValues: initialValues ?? occasionFormOptions.defaultValues,
  });
  const { isDirty, submitCount } = useFormState({ control });
  useReportDirty(isDirty, onDirtyChange);
  const { noteOpen, onNoteOpenChange, closeNote } = useFormHeroNote();
  // Changes with the first and last letter only, not with each one.
  const hasNote = useWatch({ control, name: 'notes', compute: (notes) => notes.trim() !== '' });
  return (
    <FormScreen
      hero={<LiveHero control={control} noteOpen={noteOpen} onNoteOpenChange={onNoteOpenChange} />}
      heroHeight={formHeroHeight(hasNote, noteOpen)}
      note={t('form.linkNote')}
      saveLabel={t('form.save')}
      onSave={handleSubmit(onSubmit)}
      pending={pending}
      errorText={errorKey ? t(errorKey) : null}
      attempts={submitCount}
    >
      <FormGroup>
        <Controller
          control={control}
          name="title"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={OCCASION_ICON}
              label={t('form.title')}
              placeholder={t('form.titlePlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onFocus={closeNote}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <>
              <FormSelector
                icon="calendar"
                label={t('form.date')}
                placeholder={t('form.datePlaceholder')}
                value={field.value ? formatCalendarDate(field.value, i18n.language) : null}
                onPress={() => {
                  // An empty date opens on today, and the field takes it (Zaki, Dec 24): what the
                  // sheet shows chosen is what gets saved, also when it is closed without a tap.
                  if (!field.value) field.onChange(todayIso());
                  openSheet('date');
                }}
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
                clear={{
                  label: t('date.clear'),
                  onPress: () => {
                    field.onChange('');
                    closeSheet();
                  },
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
              leadingIcon="note"
              multiline
              label={t('form.notes')}
              placeholder={t('form.notesPlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onFocus={closeNote}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
            />
          )}
        />
      </FormGroup>
    </FormScreen>
  );
}
