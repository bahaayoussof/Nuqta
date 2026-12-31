import { useMemo, useState } from 'react';
import { Controller, FormProvider, useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardSheet } from '@/components/CardSheet';
import { OptionList, type OptionListItem } from '@/components/OptionList';
import { ReceiptRow } from '@/components/ReceiptCard';
import { createStyles } from '@/theme/tokens';
import { AddPersonSheet } from '@/features/persons/AddPersonSheet';
import { useReportDirty } from '@/hooks/useLeaveGuard';
import { normalizeForSearch } from '@/features/persons/search';
import { formatPhoneDisplay } from '@/lib/phone';
import type { Occasion } from '@/types/occasions';
import type { Person } from '@/types/persons';
import type { TransactionInput } from '@/types/transactions';

import { PersonSearchRow } from './PersonSearchRow';
import { ReceiptDateSheet, ReceiptForm } from './ReceiptForm';
import {
  transactionDefaultValues,
  transactionResolver,
  type TransactionFormValues,
} from './schemas';
import type { TransactionsErrorKey } from './useTransactions';

/** What the direction changes in the form: only the tone and helper (US1 #2). */
export function directionView(direction: 'RECEIVED' | 'PAID') {
  return direction === 'RECEIVED'
    ? { tone: 'received' as const, helperKey: 'form.helperReceived' as const }
    : { tone: 'paid' as const, helperKey: 'form.helperPaid' as const };
}

/** Record screen: the form, or "add the person first" when no active person exists. */
export function recordScreenState(persons: readonly Person[]): 'form' | 'noPersons' {
  return persons.some((p) => p.archivedAt === null) ? 'form' : 'noPersons';
}

/** Person picker rows: active persons only, relationship (or phone) as the second line. */
export function personPickerOptions(persons: readonly Person[]): OptionListItem<string>[] {
  return persons
    .filter((p) => p.archivedAt === null)
    .map((p) => ({
      value: p.id,
      label: p.name,
      caption: p.relationship ?? (p.phone && formatPhoneDisplay(p.phone)),
    }));
}

/** Occasion picker rows: "no occasion" first (value `''`), then active occasions only. */
export function occasionPickerOptions(
  occasions: readonly Occasion[],
  noOccasionLabel: string,
): OptionListItem<string>[] {
  return [
    { value: '', label: noOccasionLabel },
    ...occasions.filter((o) => o.archivedAt === null).map((o) => ({ value: o.id, label: o.title })),
  ];
}

/**
 * The selector's text: an active choice by its label; the stored archived reference of an edit
 * (US4 #3) by its name + `form.archivedSuffix`, until another active one is picked.
 */
export function selectorLabel(
  value: string,
  options: readonly OptionListItem<string>[],
  archived: { id: string; label: string } | null,
  suffix: string,
): string | null {
  if (archived && value === archived.id) return `${archived.label} ${suffix}`;
  return options.find((o) => o.value === value)?.label ?? null;
}

export interface TransactionFormProps {
  initialValues?: TransactionFormValues;
  persons: readonly Person[];
  occasions: readonly Occasion[];
  /** Edit: the stored person/occasion when it is archived (kept until changed). */
  archivedPerson?: { id: string; label: string } | null;
  archivedOccasion?: { id: string; label: string } | null;
  saveLabel: string;
  onSubmit: (input: TransactionInput) => void;
  pending: boolean;
  errorKey: TransactionsErrorKey | null;
  /** Told whether the form holds changes that are not saved (`useLeaveGuard`). */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * The one Record/Edit Transaction form: the shared `ReceiptForm` with the person and occasion rows
 * (`استلمت` default).
 * Every sheet first dismisses the keyboard. A failed save keeps every value (SC-009); errors show
 * inline under their field.
 */
export function TransactionForm({
  initialValues,
  persons,
  occasions,
  archivedPerson = null,
  archivedOccasion = null,
  saveLabel,
  onSubmit,
  pending,
  errorKey,
  onDirtyChange,
}: TransactionFormProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('transactions');

  const [sheet, setSheet] = useState<'person' | 'occasion' | 'date' | null>(null);
  const [personQuery, setPersonQuery] = useState('');
  const openSheet = (next: 'person' | 'occasion' | 'date') => {
    Keyboard.dismiss();
    setPersonQuery('');
    setSheet(next);
  };
  const closeSheet = () => setSheet(null);
  /** The add-person form over this one, starting with the name searched for; null = closed. */
  const [addingPerson, setAddingPerson] = useState<string | null>(null);

  const form = useForm<TransactionFormValues, unknown, TransactionInput>({
    resolver: transactionResolver,
    defaultValues: initialValues ?? transactionDefaultValues(),
  });

  const { control, handleSubmit, setValue } = form;
  const { isDirty } = useFormState({ control });
  useReportDirty(isDirty, onDirtyChange);

  // Built and folded once per list, not on every render or keystroke (review Dec 23, item 3).
  const personOptions = useMemo(() => personPickerOptions(persons), [persons]);
  const foldedNames = useMemo(
    () => personOptions.map((o) => normalizeForSearch(o.label)),
    [personOptions],
  );
  const foundPersons = useMemo(() => {
    const query = normalizeForSearch(personQuery);
    if (query === '') return personOptions;
    return personOptions.filter((_, i) => foldedNames[i].includes(query));
  }, [personOptions, foldedNames, personQuery]);
  const occasionOptions = occasionPickerOptions(occasions, t('form.noOccasion'));
  const fieldError = (message?: string) => (message ? t(message) : undefined);

  return (
    <FormProvider {...form}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior="padding"
        keyboardVerticalOffset={-insets.bottom}
      >
        <ReceiptForm
          onOpenDate={() => openSheet('date')}
          saveLabel={saveLabel}
          onSave={() => void handleSubmit(onSubmit)()}
          pending={pending}
          errorText={errorKey ? t(errorKey) : null}
        >
          <Controller
            control={control}
            name="personId"
            render={({ field, fieldState }) => (
              <>
                <ReceiptRow
                  label={t('form.person')}
                  placeholder={t('form.personPlaceholder')}
                  value={selectorLabel(
                    field.value,
                    personOptions,
                    archivedPerson,
                    t('form.archivedSuffix'),
                  )}
                  onPress={() => openSheet('person')}
                  errorText={fieldError(fieldState.error?.message)}
                />
                <CardSheet
                  compact
                  visible={sheet === 'person'}
                  title={t('form.person')}
                  closeAccessibilityLabel={t('form.close')}
                  onClose={closeSheet}
                  scrolls={false}
                  emptyText={foundPersons.length === 0 ? t('persons:noResults.title') : null}
                  above={
                    <PersonSearchRow
                      query={personQuery}
                      onQueryChange={setPersonQuery}
                      // Someone new, without leaving the transaction (improvement 7).
                      onAdd={(name) => {
                        setAddingPerson(name);
                        closeSheet();
                      }}
                    />
                  }
                >
                  <OptionList
                    virtualized
                    options={foundPersons}
                    selected={field.value || null}
                    onSelect={(id) => {
                      field.onChange(id);
                      closeSheet();
                    }}
                  />
                </CardSheet>
              </>
            )}
          />

          <Controller
            control={control}
            name="occasionId"
            render={({ field }) => (
              <>
                <ReceiptRow
                  label={t('form.occasion')}
                  placeholder={t('form.noOccasion')}
                  value={selectorLabel(
                    field.value,
                    occasionOptions,
                    archivedOccasion,
                    t('form.archivedSuffix'),
                  )}
                  onPress={() => openSheet('occasion')}
                />
                <CardSheet
                  compact
                  visible={sheet === 'occasion'}
                  title={t('form.occasion')}
                  closeAccessibilityLabel={t('form.close')}
                  onClose={closeSheet}
                  scrolls={false}
                >
                  <OptionList
                    virtualized
                    options={occasionOptions}
                    selected={field.value}
                    onSelect={(id) => {
                      field.onChange(id);
                      closeSheet();
                    }}
                  />
                </CardSheet>
              </>
            )}
          />
        </ReceiptForm>
        <ReceiptDateSheet visible={sheet === 'date'} onClose={closeSheet} />
        <AddPersonSheet
          visible={addingPerson !== null}
          initialName={addingPerson ?? undefined}
          onClose={() => setAddingPerson(null)}
          onAdded={(person) => {
            setValue('personId', person.id, { shouldDirty: true, shouldValidate: true });
            setAddingPerson(null);
          }}
        />
      </KeyboardAvoidingView>
    </FormProvider>
  );
}

const useStyles = createStyles(() => ({
  screen: {
    flex: 1,
  },
}));
