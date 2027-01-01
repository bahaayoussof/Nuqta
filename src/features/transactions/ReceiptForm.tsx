import { type ReactNode, useContext } from 'react';
import { Controller, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  TextInput as RNTextInput,
  Text,
  type TextInputProps as RNTextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { SaveAttempts } from '@/components/errorInView';
import {
  ReceiptAmountInput,
  ReceiptCard,
  ReceiptDirectionTab,
  ReceiptRow,
  useDirectionColor,
} from '@/components/ReceiptCard';
import { formatCalendarDate } from '@/lib/dates';
import { createStyles, SheetScope, spacing, useColors, useElevationScheme } from '@/theme/tokens';

/** The fields every receipt form has. */
export interface ReceiptFormValues {
  direction: 'RECEIVED' | 'PAID';
  amount: string;
  date: string;
  note: string;
}

export interface ReceiptFormProps {
  /** The rows between the amount and the date: whose it is, and the occasion. */
  children: ReactNode;
  onOpenDate: () => void;
  saveLabel: string;
  onSave: () => void;
  pending?: boolean;
  /** A failed save, above the button. */
  errorText?: string | null;
  /** Turns true once: the keyboard opens on the amount. */
  focusAmount?: boolean;
}

/**
 * The transaction form's receipt and its pinned save button, for a form in a `FormProvider` whose
 * values include `ReceiptFormValues`: the amount in the direction's colour with the direction tab
 * under it (the card washes red or green with it), the caller's rows, date and note. One component
 * for adding, editing and an import row, so their looks can't drift apart (Zaki, Dec 25). In a
 * `BottomSheet` (`fill="content"`, `card={false}`) it is as tall as the form until the sheet's cap.
 */
export function ReceiptForm({
  children,
  onOpenDate,
  saveLabel,
  onSave,
  pending = false,
  errorText,
  focusAmount,
}: ReceiptFormProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const inSheet = useContext(SheetScope);
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('transactions');
  const { control } = useFormContext<ReceiptFormValues>();
  const { submitCount } = useFormState({ control });
  const direction = useWatch({ control, name: 'direction' });
  const directionColor = useDirectionColor(direction);
  const fieldError = (message?: string) => (message ? t(message) : undefined);

  return (
    <View style={inSheet ? styles.inSheet : styles.onPage}>
      <AppScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <SaveAttempts.Provider value={submitCount}>
          <View style={inSheet && styles.sheetCard}>
            <Controller
              control={control}
              name="amount"
              render={({ field: amountField, fieldState: amountFieldState }) => (
                <ReceiptCard
                  amountLabel={t('form.amount')}
                  currencyLabel={t('form.currency')}
                  tone={direction === 'RECEIVED' ? 'received' : 'paid'}
                  amountSlot={
                    <ReceiptAmountInput
                      value={amountField.value}
                      onChangeText={amountField.onChange}
                      color={directionColor}
                      placeholderColor={colors.textMuted}
                      accessibilityLabel={`${t('form.amount')}, ${t('form.currency')}`}
                      focusNow={focusAmount}
                    />
                  }
                  amountError={fieldError(amountFieldState.error?.message)}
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
                  {children}

                  <Controller
                    control={control}
                    name="date"
                    render={({ field }) => (
                      <ReceiptRow
                        label={t('form.date')}
                        placeholder={t('form.date')}
                        value={field.value ? formatCalendarDate(field.value, i18n.language) : null}
                        onPress={onOpenDate}
                      />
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
                        <ReceiptTextInput
                          multiline
                          placeholder={t('form.notePlaceholder')}
                          value={field.value}
                          onChangeText={field.onChange}
                          onBlur={field.onBlur}
                          accessibilityLabel={t('form.note')}
                        />
                      </ReceiptRow>
                    )}
                  />
                </ReceiptCard>
              )}
            />
          </View>
        </SaveAttempts.Provider>
      </AppScrollView>

      {/* A sheet clears the phone's own bar itself. */}
      <View style={[styles.footer, { paddingBottom: (inSheet ? 0 : insets.bottom) + 16 }]}>
        {errorText && !pending ? (
          <Text accessibilityRole="alert" style={[styles.footerError, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : null}
        <Button
          label={saveLabel}
          loading={pending}
          onPress={onSave}
          borderRadius={16}
          gradientColors={isDark ? ['#FFFFFF', '#E8EEF6'] : undefined}
          textColor={isDark ? '#0B0F17' : undefined}
        />
      </View>
    </View>
  );
}

/** Typed text in a `ReceiptRow` (a note, a name), looking like a row's value. */
export function ReceiptTextInput(props: RNTextInputProps & { value: string }) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();
  return (
    <RNTextInput
      {...props}
      placeholderTextColor={colors.textMuted}
      style={[
        styles.input,
        // Android draws its hint at the input's own size, so an empty field takes the
        // placeholder's.
        !props.value && styles.emptyInput,
        {
          color: isDark ? '#F4F7FB' : colors.textPrimary,
          textAlign: i18n.dir() === 'rtl' ? 'right' : 'left',
          fontWeight: props.value ? '500' : '400',
        },
      ]}
    />
  );
}

/** The calendar of a receipt form's date row; a sheet of its own, so it goes beside the form. */
export function ReceiptDateSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  /** A day was chosen, the one already there included. */
  onPick?: () => void;
}) {
  const { t } = useTranslation('transactions');
  const { control } = useFormContext<ReceiptFormValues>();
  return (
    <Controller
      control={control}
      name="date"
      render={({ field }) => (
        <DatePickerSheet
          visible={visible}
          title={t('form.date')}
          closeAccessibilityLabel={t('form.close')}
          onClose={onClose}
          selected={field.value || null}
          onSelect={(iso) => {
            field.onChange(iso);
            onPick?.();
            onClose();
          }}
          navigationLabels={{
            prevMonth: t('occasions:date.prevMonth'),
            nextMonth: t('occasions:date.nextMonth'),
            prevYear: t('occasions:date.prevYear'),
            nextYear: t('occasions:date.nextYear'),
          }}
          todayLabel={t('occasions:date.today')}
        />
      )}
    />
  );
}

const useStyles = createStyles((t) => ({
  onPage: {
    flex: 1,
  },
  inSheet: {
    flexShrink: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.space4,
  },
  // The receipt brings its own top margin, and the sheet's header already leaves a gap.
  sheetCard: {
    marginTop: -spacing.space4,
  },
  input: {
    marginTop: 4,
    padding: 0,
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    lineHeight: 20,
  },
  emptyInput: {
    fontSize: t.typography.secondary.fontSize,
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
