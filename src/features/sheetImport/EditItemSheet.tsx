import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput as RNTextInput, Text, View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { DatePickerSheet } from '@/design-system/DatePickerSheet';
import {
  ReceiptAmountInput,
  ReceiptCard,
  ReceiptRow,
  TransactionDirectionSegment,
} from '@/design-system/ReceiptCard';
import { createStyles, spacing, useColors, useElevationScheme } from '@/design-system/tokens';
import { PERSON_NAME_MAX_LENGTH } from '@/features/persons/schemas';
import { TRANSACTION_NOTE_MAX_LENGTH } from '@/features/transactions/schemas';
import { formatCalendarDate, todayIso } from '@/lib/dates';
import { type AmountError, amountInputChange, formatAmountInput, parseAmount } from '@/lib/money';

import { amountInputText, type Direction, type ImportItem } from './plan';

const AMOUNT_MESSAGE: Record<AmountError, string> = {
  required: 'transactions:validation.amountRequired',
  invalid: 'transactions:validation.amountInvalid',
  tooSmall: 'transactions:validation.amountTooSmall',
  tooLarge: 'transactions:validation.amountTooLarge',
  decimals: 'transactions:validation.amountDecimals',
};

interface Draft {
  direction: Direction;
  amount: string;
  name: string;
  date: string;
  note: string;
}

const draftOf = (item: ImportItem | null): Draft | null =>
  item
    ? {
        direction: item.direction,
        amount:
          item.amountMinor !== null ? formatAmountInput(amountInputText(item.amountMinor)) : '',
        name: item.name,
        date: item.date,
        note: item.note,
      }
    : null;

interface EditItemSheetProps {
  item: ImportItem | null;
  onClose: () => void;
  onSave: (item: ImportItem) => void;
}

/**
 * Step 4 (owner spec, figure 7): one review row in the transaction card's language — the type
 * segment, the big amount with ج.م, then الشخص، التاريخ، ملاحظة — and حفظ. A row the sheet left
 * unreadable is fixed here; saving checks it the way the transaction form does. The date picker
 * replaces this sheet while it is open (two sheets can't stack), and the draft stays.
 */
export function EditItemSheet({ item, onClose, onSave }: EditItemSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { t, i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';
  const [draft, setDraft] = useState<Draft | null>(() => draftOf(item));
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  // A new row starts a fresh draft (state reset while rendering, not in an effect).
  const [draftFor, setDraftFor] = useState(item);
  if (draftFor !== item) {
    setDraftFor(item);
    setDraft(draftOf(item));
    setPicking(false);
    setTried(false);
  }

  const primaryTextColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const placeholderColor = isDark ? '#5C6678' : colors.textMuted;

  const parsed = draft ? parseAmount(draft.amount) : null;
  const name = draft?.name.trim() ?? '';
  const nameError =
    name === ''
      ? t('settings:sheetImport.edit.nameRequired')
      : name.length > PERSON_NAME_MAX_LENGTH
        ? t('settings:sheetImport.edit.nameTooLong')
        : undefined;
  const amountError = parsed && !parsed.ok ? t(AMOUNT_MESSAGE[parsed.error]) : undefined;
  const noteError =
    (draft?.note.trim().length ?? 0) > TRANSACTION_NOTE_MAX_LENGTH
      ? t('transactions:validation.noteTooLong')
      : undefined;
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const save = () => {
    setTried(true);
    if (!item || !draft || !parsed?.ok || nameError || noteError) return;
    onSave({
      ...item,
      direction: draft.direction,
      amountMinor: parsed.minor,
      amountProblem: null,
      name: name.replace(/\s+/g, ' '),
      date: draft.date,
      note: draft.note.trim(),
      included: true,
    });
  };

  const show = (error?: string) => (tried ? error : undefined);

  return (
    <>
      <BottomSheet
        visible={item !== null && draft !== null && !picking}
        title={t('settings:sheetImport.edit.title')}
        icon="pen"
        closeAccessibilityLabel={t('settings:sheetImport.close')}
        onClose={onClose}
      >
        {draft ? (
          <View style={styles.body}>
            <TransactionDirectionSegment
              value={draft.direction}
              onChange={(direction) => set({ direction })}
              receivedLabel={t('transactions:direction.received')}
              paidLabel={t('transactions:direction.paid')}
            />
            <ReceiptCard
              amountLabel={t('transactions:form.amount')}
              currencyLabel={t('transactions:form.currency')}
              currencyColor={draft.amount ? primaryTextColor : placeholderColor}
              amountSlot={
                <ReceiptAmountInput
                  value={draft.amount}
                  onChangeText={(text) => set({ amount: amountInputChange(draft.amount, text) })}
                  color={primaryTextColor}
                  placeholderColor={placeholderColor}
                  accessibilityLabel={`${t('transactions:form.amount')}, ${t('transactions:form.currency')}`}
                />
              }
              amountFooter={
                show(amountError) ? (
                  <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                    {amountError}
                  </Text>
                ) : null
              }
            >
              <ReceiptRow label={t('transactions:form.person')} errorText={show(nameError)}>
                <RNTextInput
                  placeholder={t('settings:sheetImport.edit.personPlaceholder')}
                  placeholderTextColor={placeholderColor}
                  value={draft.name}
                  onChangeText={(text) => set({ name: text })}
                  accessibilityLabel={t('transactions:form.person')}
                  style={[
                    styles.input,
                    { color: primaryTextColor, textAlign: rtl ? 'right' : 'left' },
                  ]}
                />
              </ReceiptRow>
              <ReceiptRow
                label={t('transactions:form.date')}
                value={formatCalendarDate(draft.date, i18n.language)}
                onPress={() => setPicking(true)}
              />
              <ReceiptRow label={t('transactions:form.note')} isLast errorText={show(noteError)}>
                <RNTextInput
                  multiline
                  placeholder={t('transactions:form.notePlaceholder')}
                  placeholderTextColor={placeholderColor}
                  value={draft.note}
                  onChangeText={(text) => set({ note: text })}
                  accessibilityLabel={t('transactions:form.note')}
                  style={[
                    styles.input,
                    { color: primaryTextColor, textAlign: rtl ? 'right' : 'left' },
                  ]}
                />
              </ReceiptRow>
            </ReceiptCard>
            <Button
              label={t('settings:sheetImport.edit.save')}
              onPress={save}
              borderRadius={16}
              gradientColors={isDark ? ['#FFFFFF', '#E8EEF6'] : undefined}
              textColor={isDark ? '#0B0F17' : undefined}
            />
          </View>
        ) : null}
      </BottomSheet>

      <DatePickerSheet
        visible={picking}
        title={t('transactions:form.date')}
        closeAccessibilityLabel={t('settings:sheetImport.close')}
        onClose={() => setPicking(false)}
        selected={draft?.date ?? null}
        onSelect={(iso) => {
          set({ date: iso });
          setPicking(false);
        }}
        clearLabel={t('occasions:date.today')}
        onClear={() => {
          set({ date: todayIso() });
          setPicking(false);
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
  );
}

const useStyles = createStyles((t) => ({
  body: { gap: spacing.space4 },
  error: {
    marginTop: 8,
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  input: {
    marginTop: 4,
    padding: 0,
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '500',
  },
}));
