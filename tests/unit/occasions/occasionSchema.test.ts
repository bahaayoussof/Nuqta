import {
  OCCASION_NOTES_MAX_LENGTH,
  OCCASION_TITLE_MAX_LENGTH,
  occasionFormOptions,
  occasionSchema,
} from '@/features/occasions/schemas';
import { OCCASION_TYPES } from '@/types/occasions';

/** T010 — data-model.md §Validation (title 1–100 trimmed; type required; date optional; notes ≤ 500). */

const valid = { title: 'فرح إسلام', type: 'wedding', date: '', notes: '' };

function parse(values: Partial<typeof valid>) {
  return occasionSchema.safeParse({ ...valid, ...values });
}

function messages(values: Partial<typeof valid>) {
  const result = parse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('occasionSchema title', () => {
  it.each(['', '   '])('empty or spaces-only %p → form.titleRequired', (title) => {
    expect(messages({ title })).toEqual(['form.titleRequired']);
  });

  it('accepts 100 characters (trimmed), rejects 101', () => {
    expect(OCCASION_TITLE_MAX_LENGTH).toBe(100);
    expect(parse({ title: `  ${'ا'.repeat(100)}  ` })).toMatchObject({
      success: true,
      data: { title: 'ا'.repeat(100) },
    });
    expect(messages({ title: 'ا'.repeat(101) })).toEqual(['form.titleTooLong']);
  });
});

describe('occasionSchema type', () => {
  it('unselected → form.typeRequired', () => {
    expect(messages({ type: '' })).toEqual(['form.typeRequired']);
  });

  it('unknown type is rejected', () => {
    expect(messages({ type: 'graduation' })).toEqual(['form.typeRequired']);
  });

  it.each(OCCASION_TYPES)('accepts %s', (type) => {
    expect(parse({ type })).toMatchObject({ success: true, data: { type } });
  });
});

describe('occasionSchema date', () => {
  it('empty → null', () => {
    expect(parse({ date: '' })).toMatchObject({ success: true, data: { date: null } });
  });

  it('a real day is kept', () => {
    expect(parse({ date: '2025-07-12' })).toMatchObject({ data: { date: '2025-07-12' } });
  });

  it('an impossible day is rejected', () => {
    expect(parse({ date: '2025-02-30' }).success).toBe(false);
  });
});

describe('occasionSchema notes', () => {
  it('trims, keeping inner line breaks; empty → null', () => {
    expect(parse({ notes: '  a\nb  ' })).toMatchObject({ data: { notes: 'a\nb' } });
    expect(parse({ notes: '' })).toMatchObject({ data: { notes: null } });
  });

  it('accepts 500 characters, rejects 501', () => {
    expect(OCCASION_NOTES_MAX_LENGTH).toBe(500);
    expect(parse({ notes: 'ا'.repeat(500) }).success).toBe(true);
    expect(messages({ notes: 'ا'.repeat(501) })).toEqual(['form.notesTooLong']);
  });
});

describe('occasionFormOptions', () => {
  it('starts with the type unselected and the date empty (FR-005a)', () => {
    expect(occasionFormOptions.defaultValues).toEqual({ title: '', type: '', date: '', notes: '' });
  });
});
