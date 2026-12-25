import { useMemo } from 'react';
import { type Control, Controller, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormGroup } from '@/components/FormGroup';
import { FormHero, formHeroHeight, useFormHeroNote } from '@/components/FormHero';
import { FormScreen } from '@/components/FormScreen';
import { PhoneField } from '@/features/persons/PhoneField';
import { TextInput } from '@/components/TextInput';
import { useReportDirty } from '@/hooks/useLeaveGuard';
import type { Person, PersonInput } from '@/types/persons';

import { knownPeople, personWithName, personWithPhone } from './duplicates';
import {
  emptyPersonValues,
  personEditFormOptions,
  personFormOptions,
  type PersonFormValues,
} from './schemas';
import { personSubtitle } from './subtitle';
import type { PersonsErrorKey } from './usePersons';

/**
 * The one Add/Edit Person form (DESIGN.md §32 + §10, Stitch `add_edit_person`): the hero that shows
 * the person as they are written, name, optional phone, relationship (DA2) and notes (DA3) in one grouped surface, the balance
 * note, and the save button pinned to the bottom. A failed save keeps every value (FR-015).
 */
export interface PersonFormProps {
  initialValues?: PersonFormValues;
  /** Adding: the name to start with (typed in the person picker's search). */
  initialName?: string;
  /**
   * The people already in the notebook: a name or phone one of them has gets a hint under its field.
   * Only a hint, since two people can share a name. `selfId`: the person being edited.
   */
  people?: readonly Person[];
  selfId?: string;
  onSubmit: (input: PersonInput) => void;
  pending: boolean;
  errorKey: PersonsErrorKey | null;
  /** Told whether the form holds changes that are not saved (`useLeaveGuard`). */
  onDirtyChange?: (dirty: boolean) => void;
  /** In the sheet over a transaction: the fields and the save button only (Zaki, Dec 24). */
  inSheet?: boolean;
}

const NO_PEOPLE: readonly Person[] = [];

/** On its own, so that a typed letter draws the hero again and not the whole form. */
function LiveHero({
  control,
  ...note
}: {
  control: Control<PersonFormValues, unknown, PersonInput>;
  noteOpen: boolean;
  onNoteOpenChange: (open: boolean) => void;
}) {
  const [name, relationship, phone, country, notes] = useWatch({
    control,
    name: ['name', 'relationship', 'phone', 'phoneCountry', 'notes'],
  });
  const { t, i18n } = useTranslation('persons');
  return (
    <FormHero
      title={name}
      titlePlaceholder={t('form.heroName')}
      caption={personSubtitle(
        { relationship, phone },
        i18n.dir() === 'rtl' ? 'rtl' : 'ltr',
        country,
      )}
      captionPlaceholder={t('form.heroCaption')}
      icon="user"
      iconFaded={!name.trim()}
      notes={notes}
      {...note}
    />
  );
}

export function PersonForm({
  initialValues,
  initialName,
  people = NO_PEOPLE,
  selfId,
  onSubmit,
  pending,
  errorKey,
  onDirtyChange,
  inSheet = false,
}: PersonFormProps) {
  const { t } = useTranslation('persons');
  // Editing: the stored name saves unchanged even when it breaks the name rule (lib/names).
  const storedName = initialValues?.name;
  const options = useMemo(
    () => (storedName === undefined ? personFormOptions : personEditFormOptions(storedName)),
    [storedName],
  );
  const { control, handleSubmit, setValue } = useForm<PersonFormValues, unknown, PersonInput>({
    ...options,
    defaultValues: initialValues ?? emptyPersonValues(initialName),
  });
  const { isDirty, isSubmitSuccessful, submitCount } = useFormState({ control });
  useReportDirty(isDirty, onDirtyChange);
  // useWatch, not watch(): the React Compiler can't memoize watch() safely (react-hooks/incompatible-library).
  const phoneCountry = useWatch({ control, name: 'phoneCountry' });
  const { noteOpen, onNoteOpenChange, closeNote } = useFormHeroNote();
  // Changes with the first and last letter only, not with each one.
  const hasNote = useWatch({ control, name: 'notes', compute: (notes) => notes.trim() !== '' });
  // Once saved, the person just added is in the list too: no hint about them as the form closes.
  const known = useMemo(
    () => knownPeople(isSubmitSuccessful ? NO_PEOPLE : people, selfId),
    [isSubmitSuccessful, people, selfId],
  );
  const phoneSections = useMemo(
    () => ({
      device: t('form.phoneCountryDevice'),
      all: t('form.phoneCountryAll'),
    }),
    [t],
  );

  return (
    <FormScreen
      inSheet={inSheet}
      hero={
        inSheet ? undefined : (
          <LiveHero control={control} noteOpen={noteOpen} onNoteOpenChange={onNoteOpenChange} />
        )
      }
      heroHeight={formHeroHeight(hasNote, noteOpen)}
      note={inSheet ? undefined : t('form.balanceNote')}
      saveLabel={t('form.save')}
      onSave={handleSubmit(onSubmit)}
      pending={pending}
      errorText={errorKey ? t(errorKey) : null}
      attempts={submitCount}
    >
      <FormGroup>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon="user"
              label={t('form.name')}
              placeholder={t('form.namePlaceholder')}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              value={field.value}
              onChangeText={field.onChange}
              onFocus={closeNote}
              onBlur={field.onBlur}
              errorText={fieldState.error?.message && t(fieldState.error.message)}
              helperText={personWithName(known, field.value) ? t('form.nameExists') : undefined}
            />
          )}
        />
        <Controller
          control={control}
          name="phone"
          render={({ field, fieldState }) => {
            const owner = personWithPhone(known, field.value, phoneCountry);
            return (
              <PhoneField
                label={t('form.phone')}
                placeholder={t('form.phonePlaceholder')}
                value={field.value}
                onChangeText={field.onChange}
                onFocus={closeNote}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
                country={phoneCountry}
                onCountryChange={(country) =>
                  // Re-check a number already left: it may be valid (or not) for the new country.
                  setValue('phoneCountry', country, { shouldValidate: fieldState.isTouched })
                }
                countryTitle={t('form.phoneCountry')}
                searchPlaceholder={t('form.phoneCountrySearch')}
                closeAccessibilityLabel={t('form.close')}
                noResultsText={t('form.phoneCountryNone')}
                sectionTitles={phoneSections}
                helperText={owner ? t('form.phoneExists', { name: owner.name }) : undefined}
              />
            );
          }}
        />
        <Controller
          control={control}
          name="relationship"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon="handShake"
              label={t('form.relationship')}
              placeholder={t('form.relationshipPlaceholder')}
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
