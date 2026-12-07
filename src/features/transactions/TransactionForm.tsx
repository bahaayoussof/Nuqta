import { CalendarDays, PartyPopper, SquarePen, User } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { DatePickerSheet } from '@/design-system/DatePickerSheet';
import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { FormSelector } from '@/design-system/FormSelector';
import { MoneyInput } from '@/design-system/MoneyInput';
import { OptionList, type OptionListItem } from '@/design-system/OptionList';
import { SearchInput } from '@/design-system/SearchInput';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { TextInput } from '@/design-system/TextInput';
import { spacing } from '@/design-system/tokens';
import { matchesSearch } from '@/features/persons/search';
import { formatCalendarDate } from '@/lib/dates';
import type { Occasion } from '@/types/occasions';
import type { Person } from '@/types/persons';
import type { TransactionInput } from '@/types/transactions';

import { transactionDefaultValues, transactionResolver, type TransactionFormValues } from './schemas';
import type { TransactionsErrorKey } from './useTransactions';

/** What the direction changes in the form: only the MoneyInput tone and helper (US1 #2). */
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
    .map((p) => ({ value: p.id, label: p.name, caption: p.relationship ?? p.phone }));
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
}

/**
 * The one Record/Edit Transaction form (DESIGN.md §26, Stitch `add_transaction`): direction
 * segmented control (`استلمت` default), MoneyInput, grouped person / occasion / date selectors,
 * note, pinned save. Every sheet first dismisses the keyboard (cerebrum bug-034). A failed save
 * keeps every value (SC-009); errors show inline under their field.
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
}: TransactionFormProps) {
  const { t, i18n } = useTranslation('transactions');
  const [sheet, setSheet] = useState<'person' | 'occasion' | 'date' | null>(null);
  const [personQuery, setPersonQuery] = useState('');
  const openSheet = (next: 'person' | 'occasion' | 'date') => {
    Keyboard.dismiss();
    setPersonQuery('');
    setSheet(next);
  };
  const closeSheet = () => setSheet(null);
  const { control, handleSubmit } = useForm<TransactionFormValues, unknown, TransactionInput>({
    resolver: transactionResolver,
    defaultValues: initialValues ?? transactionDefaultValues(),
  });
  const direction = useWatch({ control, name: 'direction' });
  const personOptions = personPickerOptions(persons);
  const occasionOptions = occasionPickerOptions(occasions, t('form.noOccasion'));
  const fieldError = (message?: string) => (message ? t(message) : undefined);

  return (
    <FormScreen
      saveLabel={saveLabel}
      onSave={handleSubmit(onSubmit)}
      pending={pending}
      errorText={errorKey ? t(errorKey) : null}
    >
      <Controller
        control={control}
        name="direction"
        render={({ field }) => (
          <SegmentedControl
            options={[
              { value: 'RECEIVED', label: t('direction.received'), dot: 'received' },
              { value: 'PAID', label: t('direction.paid'), dot: 'paid' },
            ]}
            selected={field.value}
            onSelect={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="amount"
        render={({ field, fieldState }) => (
          <MoneyInput
            value={field.value}
            onChangeText={field.onChange}
            direction={direction}
            label={t('form.amount')}
            currency={t('form.currency')}
            helper={t(directionView(direction).helperKey)}
            error={fieldError(fieldState.error?.message)}
          />
        )}
      />
      <FormGroup>
        <Controller
          control={control}
          name="personId"
          render={({ field, fieldState }) => (
            <>
              <FormSelector
                icon={User}
                label={t('form.person')}
                placeholder={t('form.personPlaceholder')}
                value={selectorLabel(field.value, personOptions, archivedPerson, t('form.archivedSuffix'))}
                onPress={() => openSheet('person')}
                errorText={fieldError(fieldState.error?.message)}
              />
              <BottomSheet
                visible={sheet === 'person'}
                title={t('form.person')}
                icon={User}
                closeAccessibilityLabel={t('form.close')}
                onClose={closeSheet}
              >
                <View style={styles.sheet}>
                  <SearchInput
                    value={personQuery}
                    onChangeText={setPersonQuery}
                    placeholder={t('form.personSearch')}
                    clearAccessibilityLabel={t('form.close')}
                  />
                  <OptionList
                    options={personOptions.filter((o) => matchesSearch(o.label, personQuery))}
                    selected={field.value || null}
                    onSelect={(id) => {
                      field.onChange(id);
                      closeSheet();
                    }}
                  />
                </View>
              </BottomSheet>
            </>
          )}
        />
        <Controller
          control={control}
          name="occasionId"
          render={({ field }) => (
            <>
              <FormSelector
                icon={PartyPopper}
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
              <BottomSheet
                visible={sheet === 'occasion'}
                title={t('form.occasion')}
                icon={PartyPopper}
                closeAccessibilityLabel={t('form.close')}
                onClose={closeSheet}
              >
                <OptionList
                  options={occasionOptions}
                  selected={field.value}
                  onSelect={(id) => {
                    field.onChange(id);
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
                placeholder={t('form.date')}
                value={field.value ? formatCalendarDate(field.value, i18n.language) : null}
                onPress={() => openSheet('date')}
              />
              <DatePickerSheet
                visible={sheet === 'date'}
                title={t('form.date')}
                closeAccessibilityLabel={t('form.close')}
                onClose={closeSheet}
                selected={field.value || null}
                onSelect={(iso) => {
                  field.onChange(iso);
                  closeSheet();
                }}
                // The date is required: "clear" returns to today (approved occasions copy reused).
                clearLabel={t('occasions:date.today')}
                onClear={() => {
                  field.onChange(transactionDefaultValues().date);
                  closeSheet();
                }}
                navigationLabels={{
                  prevMonth: t('occasions:date.prevMonth'),
                  nextMonth: t('occasions:date.nextMonth'),
                  prevYear: t('occasions:date.prevYear'),
                  nextYear: t('occasions:date.nextYear'),
                }}
                todayLabel={t('occasions:date.today')}
              />
            </>
          )}
        />
        <Controller
          control={control}
          name="note"
          render={({ field, fieldState }) => (
            <TextInput
              presentation="grouped"
              leadingIcon={SquarePen}
              multiline
              label={t('form.note')}
              placeholder={t('form.notePlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              errorText={fieldError(fieldState.error?.message)}
            />
          )}
        />
      </FormGroup>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: spacing.space3,
  },
});

export default TransactionForm;
