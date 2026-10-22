import {
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_RELATIONSHIP_MAX_LENGTH,
  personSchema,
} from '@/features/persons/schemas';

/**
 * T010/T072 — data-model.md §Validation (name 1–100 trimmed; phone optional, normalized, 7–15
 * digits; relationship ≤ 50 and notes ≤ 500, optional, trimmed).
 */

function parse(name: string, phone = '', relationship = '', notes = '') {
  return personSchema.safeParse({ name, phone, relationship, notes });
}

function firstMessage(name: string, phone = '', relationship = '', notes = '') {
  const result = parse(name, phone, relationship, notes);
  return result.success ? null : result.error.issues[0]?.message;
}

describe('personSchema relationship and notes', () => {
  it('empty or whitespace → null', () => {
    expect(parse('محمد', '', '  ', '\n ')).toMatchObject({
      success: true,
      data: { relationship: null, notes: null },
    });
  });

  it('trims, keeping inner line breaks in notes', () => {
    expect(parse('محمد', '', ' صديق مقرب ', '  سطر ١\nسطر ٢  ')).toMatchObject({
      data: { relationship: 'صديق مقرب', notes: 'سطر ١\nسطر ٢' },
    });
  });

  it('accepts the maximum, rejects one more', () => {
    expect(PERSON_RELATIONSHIP_MAX_LENGTH).toBe(50);
    expect(PERSON_NOTES_MAX_LENGTH).toBe(500);
    expect(parse('محمد', '', 'ا'.repeat(50), 'ا'.repeat(500)).success).toBe(true);
    expect(firstMessage('محمد', '', 'ا'.repeat(51))).toBe('form.relationshipTooLong');
    expect(firstMessage('محمد', '', '', 'ا'.repeat(501))).toBe('form.notesTooLong');
  });
});

describe('personSchema name', () => {
  it('trims the name', () => {
    expect(parse('  محمد طارق  ')).toMatchObject({ success: true, data: { name: 'محمد طارق' } });
  });

  it('rejects empty and whitespace-only names', () => {
    expect(firstMessage('')).toBe('form.nameRequired');
    expect(firstMessage('   ')).toBe('form.nameRequired');
  });

  it('accepts 100 characters, rejects 101', () => {
    expect(PERSON_NAME_MAX_LENGTH).toBe(100);
    expect(parse('ا'.repeat(100)).success).toBe(true);
    expect(firstMessage('ا'.repeat(101))).toBe('form.nameTooLong');
  });
});

describe('personSchema phone', () => {
  it('empty or spaces → null', () => {
    expect(parse('محمد', '')).toMatchObject({ success: true, data: { phone: null } });
    expect(parse('محمد', '  ')).toMatchObject({ success: true, data: { phone: null } });
  });

  it('converts Arabic-Indic digits to ASCII', () => {
    expect(parse('محمد', '٠١٠١٢٣٤٥٦٧٨')).toMatchObject({ data: { phone: '01012345678' } });
    expect(parse('محمد', '۰۱۰۱۲۳۴۵۶۷۸')).toMatchObject({ data: { phone: '01012345678' } });
  });

  it('removes spaces, dashes and parentheses, keeps a leading +', () => {
    expect(parse('محمد', '+20 (10) 123-4567')).toMatchObject({ data: { phone: '+20101234567' } });
  });

  it('rejects letters, too short (6) and too long (16)', () => {
    expect(firstMessage('محمد', '12ab')).toBe('form.phoneInvalid');
    expect(firstMessage('محمد', '123456')).toBe('form.phoneInvalid');
    expect(firstMessage('محمد', '1'.repeat(16))).toBe('form.phoneInvalid');
  });

  it('accepts 7 and 15 digits', () => {
    expect(parse('محمد', '1234567').success).toBe(true);
    expect(parse('محمد', '1'.repeat(15)).success).toBe(true);
  });
});
