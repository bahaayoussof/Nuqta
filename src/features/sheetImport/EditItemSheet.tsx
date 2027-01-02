import { useState } from 'react';
import { Controller, FormProvider, type Resolver, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';
import { z } from 'zod';

import { BottomSheet } from '@/components/BottomSheet';
import { ReceiptRow } from '@/components/ReceiptCard';
import { PERSON_NAME_MAX_LENGTH } from '@/features/persons/schemas';
import {
  ReceiptDateSheet,
  ReceiptForm,
  type ReceiptFormValues,
  ReceiptTextInput,
} from '@/features/transactions/ReceiptForm';
import { receiptFields } from '@/features/transactions/schemas';
import { formatAmountInput } from '@/lib/money';
import { cleanName } from '@/lib/names';
import { zodFormResolver } from '@/lib/zodFormResolver';

import { amountInputText, type ImportItem } from './plan';

/**
 * The transaction form's checks, with a typed name in place of a chosen person. The date is empty
 * while the sheet's can't be read: saved so, the row still waits for one.
 */
const rowSchema = z.object({
  ...receiptFields,
  date: z.literal('').or(receiptFields.date),
  name: z
    .string()
    .transform(cleanName)
    .pipe(
      z
        .string()
        .min(1, 'settings:sheetImport.edit.nameRequired')
        .max(PERSON_NAME_MAX_LENGTH, 'settings:sheetImport.edit.nameTooLong'),
    ),
});
/** A person with no amount can stay so: the amount is checked once there's one. */
const settledSchema = rowSchema.extend({
  amount: z.string().transform((value, ctx) => {
    if (value.trim() === '') return null;
    const typed = receiptFields.amount.safeParse(value);
    if (typed.success) return typed.data;
    ctx.addIssue({ code: 'custom', message: typed.error.issues[0].message });
    return z.NEVER;
  }),
});
type RowValues = ReceiptFormValues & { name: string };
type RowInput = z.output<typeof settledSchema>;
type RowResolver = Resolver<RowValues, unknown, RowInput>;
const rowResolver = zodFormResolver(rowSchema) as unknown as RowResolver;
const settledResolver = zodFormResolver(settledSchema) as unknown as RowResolver;

interface EditItemSheetProps {
  item: ImportItem | null;
  onClose: () => void;
  onSave: (item: ImportItem) => void;
}

/**
 * Step 4 (owner spec, figure 7): one review row in the add-transaction form itself (`ReceiptForm`;
 * Zaki, Dec 25), on a sheet. Two rows differ, because of what an import row is: the person is a
 * typed name, who may not exist yet, and there is no occasion. A row the sheet left unreadable is
 * fixed here, and a person with no amount gets one, or only another name.
 */
export function EditItemSheet({ item, onClose, onSave }: EditItemSheetProps) {
  // Every opening is a new form; the last one stays while its sheet slides out.
  const [last, setLast] = useState({ item, open: item !== null, opening: 0 });
  if (item !== null && !(last.open && last.item === item)) {
    setLast({ item, open: true, opening: last.opening + 1 });
  } else if (item === null && last.open) {
    setLast({ ...last, open: false });
  }
  return last.item ? (
    <RowSheet
      key={last.opening}
      item={last.item}
      visible={last.open}
      onClose={onClose}
      onSave={onSave}
    />
  ) : null;
}

function RowSheet({
  item,
  visible,
  onClose,
  onSave,
}: {
  item: ImportItem;
  visible: boolean;
  onClose: () => void;
  onSave: (item: ImportItem) => void;
}) {
  const { t } = useTranslation();
  /** The calendar replaces this sheet while it is open (two sheets can't stack). */
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(false);
  const form = useForm<RowValues, unknown, RowInput>({
    resolver: item.settled ? settledResolver : rowResolver,
    defaultValues: {
      direction: item.direction,
      amount: formatAmountInput(amountInputText(item.amountMinor)),
      name: item.name,
      date: item.dateProblem ? '' : item.date,
      note: item.note,
    },
  });

  const save = ({ direction, amount, name, date, note }: RowInput) =>
    onSave({
      // The user's own tick stays as it is; without one the edited row is judged afresh.
      ...item,
      direction,
      amountMinor: amount,
      settled: amount === null ? true : undefined,
      amountProblem: null,
      name,
      date: date || item.date,
      dateProblem: item.dateProblem === true && date === '',
      dateAssumed: item.dateAssumed && !picked,
      note: note ?? '',
    });

  return (
    <FormProvider {...form}>
      <BottomSheet
        fill="content"
        card={false}
        visible={visible && !picking}
        title={t('settings:sheetImport.edit.title')}
        closeAccessibilityLabel={t('settings:sheetImport.close')}
        onClose={onClose}
      >
        <ReceiptForm
          onOpenDate={() => {
            Keyboard.dismiss();
            setPicking(true);
          }}
          saveLabel={t('settings:sheetImport.edit.save')}
          onSave={() => void form.handleSubmit(save)()}
        >
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <ReceiptRow
                label={t('transactions:form.person')}
                errorText={fieldState.error?.message ? t(fieldState.error.message) : undefined}
              >
                <ReceiptTextInput
                  placeholder={t('settings:sheetImport.edit.personPlaceholder')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  accessibilityLabel={t('transactions:form.person')}
                />
              </ReceiptRow>
            )}
          />
        </ReceiptForm>
      </BottomSheet>
      <ReceiptDateSheet
        visible={visible && picking}
        onClose={() => setPicking(false)}
        onPick={() => setPicked(true)}
      />
    </FormProvider>
  );
}
