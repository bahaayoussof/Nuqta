import { PERSON_NAME_MAX_LENGTH, personSchema } from '@/features/persons/schemas';

/** T010 — data-model.md §Validation (name 1–100 trimmed; phone optional, normalized, 7–15 digits). */

function parse(name: string, phone = '') {
  return personSchema.safeParse({ name, phone });
}

function firstMessage(name: string, phone = '') {
  const result = parse(name, phone);
  return result.success ? null : result.error.issues[0]?.message;
}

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
