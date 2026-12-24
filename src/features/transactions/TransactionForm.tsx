import { useMemo, useState } from 'react';
import { Controller, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, KeyboardAvoidingView, Text, TextInput as RNTextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from '@/components/AppScrollView';
import { CardSheet } from '@/components/CardSheet';
import { Button } from '@/components/Button';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { OptionList, type OptionListItem } from '@/components/OptionList';
import {
  ReceiptAmountInput,
  ReceiptCard,
  ReceiptDirectionTab,
  ReceiptRow,
  useDirectionColor,
} from '@/components/ReceiptCard';
import { SearchInput } from '@/components/SearchInput';
import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';
import { AddPersonSheet } from '@/features/persons/AddPersonSheet';
import { useReportDirty } from '@/hooks/useLeaveGuard';
import { normalizeForSearch } from '@/features/persons/search';
import { formatCalendarDate } from '@/lib/dates';
import { amountInputChange } from '@/lib/money';
import { formatPhoneDisplay } from '@/lib/phone';
import type { Occasion } from '@/types/occasions';
import type { Person } from '@/types/persons';
import type { TransactionInput } from '@/types/transactions';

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
 * The one Record/Edit Transaction form on the shared ReceiptCard: editable amount in the receipt
 * header, in the direction's colour, with the direction tab under it (`استلمت` default; the card
 * washes red or green with it), person / occasion / date / note rows, and pinned save button.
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
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('transactions');
  const rtl = i18n.dir() === 'rtl';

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

  const { control, handleSubmit, setValue } = useForm<
    TransactionFormValues,
    unknown,
    TransactionInput
  >({
    resolver: transactionResolver,
    defaultValues: initialValues ?? transactionDefaultValues(),
  });

  useReportDirty(useFormState({ control }).isDirty, onDirtyChange);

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

  const primaryTextColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const placeholderColor = colors.textMuted;
  const direction = useWatch({ control, name: 'direction' });
  const directionColor = useDirectionColor(direction);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={-insets.bottom}
    >
      <AppScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Controller
          control={control}
          name="amount"
          render={({ field: amountField, fieldState: amountFieldState }) => (
            <ReceiptCard
              amountLabel={t('form.amount')}
              currencyLabel={t('form.currency')}
              tone={directionView(direction).tone}
              amountSlot={
                <ReceiptAmountInput
                  value={amountField.value}
                  onChangeText={(text) =>
                    amountField.onChange(amountInputChange(amountField.value, text))
                  }
                  color={directionColor}
                  placeholderColor={placeholderColor}
                  accessibilityLabel={`${t('form.amount')}, ${t('form.currency')}`}
                />
              }
              amountFooter={
                amountFieldState.error?.message ? (
                  <Text
                    accessibilityRole="alert"
                    style={[styles.amountError, { color: colors.error }]}
                  >
                    {fieldError(amountFieldState.error.message)}
                  </Text>
                ) : null
              }
              directionTab={
                <Controller
                  control={control}
                  name="direction"
                  render={({ field }) => (
                    <ReceiptDirectionTab
                      value={field.value}
                      onChange={field.onChange}
                      receivedLabel={t('direction.received')}
                      paidLabel={t('direction.paid')}
                    />
                  )}
                />
              }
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
                      visible={sheet === 'person'}
                      title={t('form.person')}
                      closeAccessibilityLabel={t('form.close')}
                      onClose={closeSheet}
                      scrolls={false}
                      emptyText={foundPersons.length === 0 ? t('persons:noResults.title') : null}
                      above={
                        <SearchInput
                          value={personQuery}
                          onChangeText={setPersonQuery}
                          placeholder={t('form.personSearch')}
                          clearAccessibilityLabel={t('form.close')}
                        />
                      }
                      // Someone new, without leaving the transaction (improvement 7).
                      secondaryAction={{
                        label:
                          foundPersons.length === 0 && personQuery.trim() !== ''
                            ? t('form.addPersonNamed', { name: personQuery.trim() })
                            : t('persons:form.addTitle'),
                        onPress: () => {
                          setAddingPerson(personQuery.trim());
                          closeSheet();
                        },
                      }}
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

              <Controller
                control={control}
                name="date"
                render={({ field }) => (
                  <>
                    <ReceiptRow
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
                  <ReceiptRow
                    label={t('form.note')}
                    isLast
                    errorText={fieldError(fieldState.error?.message)}
                  >
                    <RNTextInput
                      multiline
                      placeholder={t('form.notePlaceholder')}
                      placeholderTextColor={placeholderColor}
                      value={field.value}
                      onChangeText={field.onChange}
                      onBlur={field.onBlur}
                      accessibilityLabel={t('form.note')}
                      style={[
                        styles.noteInput,
                        {
                          color: primaryTextColor,
                          textAlign: rtl ? 'right' : 'left',
                          fontWeight: field.value ? '500' : '400',
                        },
                      ]}
                    />
                  </ReceiptRow>
                )}
              />
            </ReceiptCard>
          )}
        />
      </AppScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {errorKey && !pending ? (
          <Text accessibilityRole="alert" style={[styles.footerError, { color: colors.error }]}>
            {t(errorKey)}
          </Text>
        ) : null}
        <Button
          label={saveLabel}
          loading={pending}
          onPress={() => void handleSubmit(onSubmit)()}
          borderRadius={16}
          gradientColors={isDark ? ['#FFFFFF', '#E8EEF6'] : undefined}
          textColor={isDark ? '#0B0F17' : undefined}
        />
      </View>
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
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.space4,
  },
  amountError: {
    marginTop: 8,
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  noteInput: {
    marginTop: 4,
    padding: 0,
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    lineHeight: 20,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: spacing.space2,
  },
  footerError: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));
