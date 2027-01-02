// Zaki, Dec 25: "تعديل الصف" has the add-transaction form's look, from the same component, on a
// sheet; no card in a card (Dec 24).
import * as RN from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Stop } from 'react-native-svg';

import { BottomSheet } from '@/components/BottomSheet';
import { Card } from '@/components/Card';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import {
  ReceiptAmountInput,
  ReceiptCard,
  ReceiptDirectionTab,
  ReceiptRow,
} from '@/components/ReceiptCard';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import type { ImportItem } from '@/features/sheetImport/plan';
import { ReceiptForm } from '@/features/transactions/ReceiptForm';
import { TransactionForm } from '@/features/transactions/TransactionForm';
import i18n from '@/i18n';
import { colorsDark, colorsLight } from '@/theme/tokens';

// The page form's pickers save people and occasions; this test never opens them.
jest.mock('@/features/transactions/PersonPickerSheet', () => ({ PersonPickerSheet: () => null }));
jest.mock('@/features/transactions/OccasionPickerSheet', () => ({
  OccasionPickerSheet: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const item: ImportItem = {
  id: '1',
  line: 2,
  name: 'أحمد',
  direction: 'RECEIVED',
  amountMinor: 50000,
  amountProblem: null,
  amountText: '500',
  date: '2026-01-05',
  note: '',
  included: true,
};
const t = (key: string) => String(i18n.t(key));

let tree: ReactTestRenderer;
const onClose = jest.fn();
const onSave = jest.fn();
const sheet = (shown: ImportItem | null) => (
  <EditItemSheet item={shown} onClose={onClose} onSave={onSave} />
);
const show = (el: React.ReactElement) =>
  act(async () => {
    tree = create(el);
  });
const rows = () => tree.root.findAllByType(ReceiptRow).map((r) => r.props.label);
const row = (key: string) =>
  tree.root.findAllByType(ReceiptRow).find((r) => r.props.label === t(`transactions:form.${key}`))!;
const type = (label: string, text: string) =>
  act(async () =>
    tree.root
      .findAll((n) => n.props.accessibilityLabel === label && n.props.onChangeText)[0]
      .props.onChangeText(text),
  );
const save = () => act(async () => tree.root.findByType(ReceiptForm).props.onSave());

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.restoreAllMocks();
});

test.each([
  ['light', colorsLight],
  ['dark', colorsDark],
] as const)(
  '%s: the receipt has the sheet card colour, its wash, and no card around it',
  async (scheme, colors) => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
    await show(sheet(item));
    expect(tree.root.findAllByType(Card)).toEqual([]);
    const receipt = tree.root.findByType(ReceiptCard);
    await act(async () =>
      receipt
        .findAll((n) => typeof n.props.onLayout === 'function')[0]
        .props.onLayout({ nativeEvent: { layout: { width: 354, height: 400 } } }),
    );
    const stops = receipt.findAllByType(Stop).map((n) => n.props.stopColor);
    expect(stops.slice(0, 2)).toEqual([colors.sheetCard, colors.sheetCard]);
    expect(stops).toHaveLength(6);
  },
);

test('the same form as add transaction: no occasion, and a typed name for the person', async () => {
  const look = () => {
    const { tone, amountLabel, currencyLabel } = tree.root.findByType(ReceiptCard).props;
    const amount = tree.root.findByType(ReceiptAmountInput).props.color;
    const tab = tree.root.findByType(ReceiptDirectionTab).props.value;
    return { tone, amountLabel, currencyLabel, amount, tab };
  };
  const values = { amount: '500', personId: '', occasionId: '', date: '2026-01-05', note: '' };
  await show(
    <TransactionForm
      initialValues={{ direction: 'PAID', ...values }}
      persons={[]}
      occasions={[]}
      saveLabel="حفظ"
      onSubmit={jest.fn()}
      pending={false}
      errorKey={null}
    />,
  );
  const page = look();
  const pageRows = rows();
  await act(async () => tree.unmount());

  await show(sheet({ ...item, direction: 'PAID' }));
  expect(look()).toEqual(page);
  expect(rows()).toEqual(pageRows.filter((r) => r !== t('transactions:form.occasion')));
  expect(row('person').props.onPress).toBeUndefined();
  await act(async () => tree.root.findByType(ReceiptDirectionTab).props.onChange('RECEIVED'));
  expect(look().tone).toBe('received');
  expect(look().amount).not.toBe(page.amount);
});

test('a row the file left unreadable: nothing is saved until it is right', async () => {
  const bad: ImportItem = {
    ...item,
    name: ' ',
    amountMinor: null,
    amountProblem: 'badAmount',
    dateProblem: true,
    included: null,
  };
  await show(sheet(bad));
  expect(tree.root.findByType(ReceiptAmountInput).props.value).toBe('');
  expect(row('person').props.errorText).toBeUndefined();
  await save();
  expect(tree.root.findByType(ReceiptCard).props.amountError).toBe(
    t('transactions:validation.amountRequired'),
  );
  expect(row('person').props.errorText).toBe(t('settings:sheetImport.edit.nameRequired'));
  expect(onSave).not.toHaveBeenCalled();

  await act(async () => tree.root.findByType(ReceiptAmountInput).props.onChangeText('100.5'));
  await type(t('transactions:form.person'), 'م'.repeat(101));
  expect(row('person').props.errorText).toBe(t('settings:sheetImport.edit.nameTooLong'));
  await type(t('transactions:form.person'), ' منى ');
  await type(t('transactions:form.note'), ' نقطة ');
  // The calendar takes the sheet's place, and the typed values stay.
  await act(async () => row('date').props.onPress());
  expect(tree.root.findAllByType(BottomSheet)[0].props.visible).toBe(false);
  await act(async () => tree.root.findByType(DatePickerSheet).props.onSelect('2026-02-01'));
  expect(tree.root.findAllByType(BottomSheet)[0].props.visible).toBe(true);
  await save();
  expect(onSave).toHaveBeenCalledWith({
    ...bad,
    name: 'منى',
    amountMinor: 10050,
    amountProblem: null,
    date: '2026-02-01',
    dateProblem: false,
    note: 'نقطة',
    // Ticked again, unless it is in Nuqta already.
    included: null,
  });
});

test('a day counts as given once it is picked, the same day included', async () => {
  const assumed = { ...item, dateAssumed: true };
  await show(sheet(assumed));
  await save();
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dateAssumed: true }));
  await act(async () => row('date').props.onPress());
  await act(async () => tree.root.findByType(DatePickerSheet).props.onSelect(item.date));
  await save();
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ dateAssumed: false }));
});

test('closed without saving, the same row opens again as it was', async () => {
  await show(sheet(item));
  await type(t('transactions:form.person'), 'سامي');
  await act(async () => tree.update(sheet(null)));
  expect(tree.root.findAllByType(BottomSheet)[0].props.visible).toBe(false);
  await act(async () => tree.update(sheet(item)));
  expect(tree.root.findAllByType(BottomSheet)[0].props.visible).toBe(true);
  expect(row('person').findByType(RN.TextInput).props.value).toBe('أحمد');
  expect(onSave).not.toHaveBeenCalled();
});

// Spec 015, finding 1: today stood in the form as if the file said so, and saving cleared the problem.
test('a date the file left unreadable is empty here, and stays a problem until one is picked', async () => {
  const unread: ImportItem = { ...item, dateProblem: true, included: null };
  await show(sheet(unread));
  expect(row('date').props.value).toBeNull();
  await type(t('transactions:form.person'), 'منى');
  await save();
  expect(onSave).toHaveBeenLastCalledWith({ ...unread, name: 'منى', dateProblem: true });
  await act(async () => row('date').props.onPress());
  await act(async () => tree.root.findByType(DatePickerSheet).props.onSelect('2026-02-01'));
  await save();
  expect(onSave).toHaveBeenLastCalledWith(
    expect.objectContaining({ date: '2026-02-01', dateProblem: false }),
  );
});

// Spec 015, finding 4 (Zaki, Jan 2).
test.each([true, false, null])('an edit leaves the row’s tick as it was: %s', async (included) => {
  await show(sheet({ ...item, included }));
  await type(t('transactions:form.person'), 'منى');
  await save();
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'منى', included }));
});

// Zaki, Jan 2: a person with no amount comes in settled; the pen can give them one.
describe('a person with no amount', () => {
  const settled: ImportItem = {
    ...item,
    amountMinor: null,
    amountText: '',
    settled: true,
    included: null,
  };
  const amount = (text: string) =>
    act(async () => tree.root.findByType(ReceiptAmountInput).props.onChangeText(text));

  test('can get another name and still have none', async () => {
    await show(sheet(settled));
    await type(t('transactions:form.person'), 'منى');
    await save();
    expect(onSave).toHaveBeenCalledWith({
      ...settled,
      name: 'منى',
      dateProblem: false,
      dateAssumed: undefined,
    });
  });

  test('becomes a transaction with a right amount only', async () => {
    await show(sheet(settled));
    await amount('0');
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(tree.root.findByType(ReceiptCard).props.amountError).toBe(
      t('transactions:validation.amountTooSmall'),
    );
    await amount('75');
    await save();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 7500, settled: undefined, included: null }),
    );
  });
});
