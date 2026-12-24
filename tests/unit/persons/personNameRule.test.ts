// The person name rule in the Add/Edit form (review Dec 24): a new name needs 2 letters and no
// symbols; editing a person keeps an older stored name that breaks it.
import { makePersonSchema, personSchema } from '@/features/persons/schemas';

const values = (name: string) => ({
  name,
  phone: '',
  phoneCountry: 'EG',
  relationship: '',
  notes: '',
});
const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => i.message);

test('a new name with symbols or under 2 letters is refused with its own message', () => {
  expect(messages(personSchema.safeParse(values('أحمد؟')))).toEqual(['form.nameSymbols']);
  expect(messages(personSchema.safeParse(values('م')))).toEqual(['form.nameTooShort']);
  expect(messages(personSchema.safeParse(values('   ')))).toEqual(['form.nameRequired']);
});

test('the ways contacts are really saved pass (improvement 6)', () => {
  for (const name of ['د/ أحمد', 'أحمد (الشغل)', 'علي & منى']) {
    expect(personSchema.parse(values(name)).name).toBe(name);
  }
});

test('a valid name is cleaned and saved', () => {
  const parsed = personSchema.parse(values('  أحمد\u200f   علي '));
  expect(parsed.name).toBe('أحمد علي');
});

test('editing keeps the stored name even when it breaks the rule, but not a new bad one', () => {
  const edit = makePersonSchema('أم محمد #1');
  expect(edit.parse(values('أم محمد #1')).name).toBe('أم محمد #1');
  expect(messages(edit.safeParse(values('أم محمد #2')))).toEqual(['form.nameSymbols']);
  expect(messages(edit.safeParse(values('')))).toEqual(['form.nameRequired']);
});
