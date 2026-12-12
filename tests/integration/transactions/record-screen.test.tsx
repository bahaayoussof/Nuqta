// 005 T041 (US1): Add transaction — the form's real React Hook Form pipeline, the save mutation
// behind the screen and the screen's view-model helpers (repo precedent: no rendered screens).
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { createFormControl, type FieldErrors } from 'react-hook-form';

import { guardedMutate } from '@/features/persons/usePersons';
import {
  initialOccasionId,
  initialPersonId,
  transactionDefaultValues,
  transactionResolver,
  type TransactionFormValues,
} from '@/features/transactions/schemas';
import {
  directionView,
  occasionPickerOptions,
  personPickerOptions,
  recordScreenState,
} from '@/features/transactions/TransactionForm';
import { saveTransactionMutationOptions } from '@/features/transactions/useTransactions';
import type { Occasion } from '@/types/occasions';
import type { Person } from '@/types/persons';
import type { TransactionInput } from '@/types/transactions';

import { openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const person = (id: string, over: Partial<Person> = {}): Person =>
  ({
    id,
    name: `P ${id}`,
    phone: null,
    relationship: null,
    notes: null,
    archivedAt: null,
    createdAt: 'c',
    updatedAt: 'u',
    ...over,
  }) as Person;

const occasion = (id: string, over: Partial<Occasion> = {}): Occasion => ({
  id,
  title: `O ${id}`,
  type: 'wedding',
  date: null,
  notes: null,
  archivedAt: null,
  createdAt: 'c',
  updatedAt: 'u',
  ...over,
});

async function submit(values: Partial<TransactionFormValues>) {
  const form = createFormControl<TransactionFormValues, unknown, TransactionInput>({
    resolver: transactionResolver,
    defaultValues: { ...transactionDefaultValues(), ...values },
  });
  const onValid = jest.fn();
  let errors: FieldErrors<TransactionFormValues> = {};
  await form.handleSubmit(onValid, (e) => {
    errors = e;
  })();
  return { form, onValid, errors };
}

test('default direction is RECEIVED (استلمت)', () => {
  expect(transactionDefaultValues().direction).toBe('RECEIVED');
});

test('switching direction changes only the tone and helper text', () => {
  expect(directionView('RECEIVED')).toEqual({ tone: 'received', helperKey: 'form.helperReceived' });
  expect(directionView('PAID')).toEqual({ tone: 'paid', helperKey: 'form.helperPaid' });
  expect(Object.keys(directionView('RECEIVED'))).toEqual(Object.keys(directionView('PAID')));
});

test('invalid amount / no person → inline localized error keys, nothing saved, values kept (SC-009)', async () => {
  const { form, onValid, errors } = await submit({
    amount: '12abc',
    personId: '',
    note: 'keep me',
  });
  expect(onValid).not.toHaveBeenCalled();
  expect(errors.amount?.message).toBe('validation.amountInvalid');
  expect(errors.personId?.message).toBe('validation.personRequired');
  expect(form.getValues()).toMatchObject({ amount: '12abc', personId: '', note: 'keep me' });
});

test('valid values reach onSubmit as minor units', async () => {
  const { onValid } = await submit({ amount: '١٢٥٫٥', personId: 'p1' });
  expect(onValid.mock.calls[0][0]).toMatchObject({
    amountMinor: 12550,
    personId: 'p1',
    occasionId: null,
  });
});

test('double tap on save → one transaction (US1 #10)', async () => {
  const local = await openLocalHarness();
  const personId = (await local.seedPerson({ name: 'Ali' })).id;
  const qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  const observer = new MutationObserver(qc, saveTransactionMutationOptions(qc));
  const input: TransactionInput = {
    direction: 'PAID',
    amountMinor: 500,
    personId,
    occasionId: null,
    date: '2026-12-01',
    note: null,
  };
  const mutation = {
    get isPending() {
      return observer.getCurrentResult().isPending;
    },
    mutate: (v: { input: TransactionInput }) => void observer.mutate(v),
  };
  guardedMutate(mutation, { input });
  guardedMutate(mutation, { input });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(await local.store.list('transaction')).toHaveLength(1);
  expect((await local.outbox()).filter((o) => o.entity === 'transaction')).toHaveLength(1);
  local.close();
});

test('no active persons → noPersons state; any active person → form', () => {
  expect(recordScreenState([])).toBe('noPersons');
  expect(recordScreenState([person('a', { archivedAt: 'x' })])).toBe('noPersons');
  expect(recordScreenState([person('a')])).toBe('form');
});

test('?personId= pre-selects only an active person', () => {
  const persons = [person('a'), person('b', { archivedAt: 'x' })];
  expect(initialPersonId(persons, 'a')).toBe('a');
  expect(initialPersonId(persons, 'b')).toBe('');
  expect(initialPersonId(persons, 'zzz')).toBe('');
  expect(initialPersonId(persons)).toBe('');
  expect(transactionDefaultValues('a').personId).toBe('a');
});

test('?occasionId= pre-selects only an active occasion', () => {
  const occasions = [occasion('x'), occasion('y', { archivedAt: 'z' })];
  expect(initialOccasionId(occasions, 'x')).toBe('x');
  expect(initialOccasionId(occasions, 'y')).toBe('');
  expect(initialOccasionId(occasions, 'zzz')).toBe('');
  expect(initialOccasionId(occasions)).toBe('');
  expect(transactionDefaultValues('', 'x').occasionId).toBe('x');
});

test('person picker: active persons only, relationship (or phone) second line', () => {
  const options = personPickerOptions([
    person('a', { name: 'Ali', relationship: 'Friend', phone: '010' }),
    person('b', { name: 'Sara', phone: '011' }),
    person('c', { name: 'Gone', archivedAt: 'x' }),
  ]);
  expect(options).toEqual([
    { value: 'a', label: 'Ali', caption: 'Friend' },
    { value: 'b', label: 'Sara', caption: '011' },
  ]);
});

test('occasion picker: "no occasion" first, then active occasions only', () => {
  expect(
    occasionPickerOptions([occasion('x'), occasion('y', { archivedAt: 'z' })], 'بدون مناسبة'),
  ).toEqual([
    { value: '', label: 'بدون مناسبة' },
    { value: 'x', label: 'O x' },
  ]);
});
