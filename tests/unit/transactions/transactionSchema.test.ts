import {
  TRANSACTION_NOTE_MAX_LENGTH,
  transactionDefaultValues,
  transactionSchema,
} from '@/features/transactions/schemas';
import { todayIso } from '@/lib/dates';

/** 005 T024 — data-model §3 validation rules. */

const valid = {
  direction: 'RECEIVED',
  amount: '1,000',
  personId: 'p1',
  occasionId: '',
  date: '2026-12-01',
  note: '',
};

const parse = (values: Partial<Record<keyof typeof valid, unknown>>) =>
  transactionSchema.safeParse({ ...valid, ...values });

const messages = (values: Partial<Record<keyof typeof valid, unknown>>) => {
  const r = parse(values);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('transactionSchema', () => {
  it('valid input → parsed output (amount in minor units, empty occasion/note → null)', () => {
    expect(parse({})).toEqual({
      success: true,
      data: {
        direction: 'RECEIVED',
        amountMinor: 100000,
        personId: 'p1',
        occasionId: null,
        date: '2026-12-01',
        note: null,
      },
    });
  });

  it('direction RECEIVED | PAID, default RECEIVED', () => {
    expect(transactionDefaultValues().direction).toBe('RECEIVED');
    expect(parse({ direction: 'PAID' }).success).toBe(true);
    expect(parse({ direction: 'GIFT' }).success).toBe(false);
  });

  it.each([
    ['', 'validation.amountRequired'],
    ['abc', 'validation.amountInvalid'],
    ['0', 'validation.amountTooSmall'],
    ['-5', 'validation.amountTooSmall'],
    ['10,000,000.01', 'validation.amountTooLarge'],
    ['1.234', 'validation.amountDecimals'],
  ])('amount %p → %p', (amount, key) => {
    expect(messages({ amount })).toEqual([key]);
  });

  it('amount bounds 0.01 and 10,000,000 accepted', () => {
    expect(parse({ amount: '0.01' })).toMatchObject({ data: { amountMinor: 1 } });
    expect(parse({ amount: '10000000' })).toMatchObject({ data: { amountMinor: 1000000000 } });
  });

  it('person required', () => {
    expect(messages({ personId: '' })).toEqual(['validation.personRequired']);
  });

  it('occasion optional (null allowed), kept when chosen', () => {
    expect(parse({ occasionId: 'o1' })).toMatchObject({ data: { occasionId: 'o1' } });
    expect(parse({ occasionId: '' })).toMatchObject({ data: { occasionId: null } });
  });

  it('date required YYYY-MM-DD, default today, future allowed', () => {
    expect(transactionDefaultValues().date).toBe(todayIso());
    expect(parse({ date: '2099-01-01' }).success).toBe(true);
    expect(parse({ date: '' }).success).toBe(false);
    expect(parse({ date: '2026-02-30' }).success).toBe(false);
    expect(parse({ date: '01/12/2026' }).success).toBe(false);
  });

  it('note trimmed, empty → null, ≤ 500', () => {
    expect(TRANSACTION_NOTE_MAX_LENGTH).toBe(500);
    expect(parse({ note: '  hi  ' })).toMatchObject({ data: { note: 'hi' } });
    expect(parse({ note: '   ' })).toMatchObject({ data: { note: null } });
    expect(parse({ note: 'ا'.repeat(500) }).success).toBe(true);
    expect(messages({ note: 'ا'.repeat(501) })).toEqual(['validation.noteTooLong']);
  });
});
