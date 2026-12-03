// SC-002 fix: the persons list sorts with one cached Intl.Collator per language (not
// localeCompare per comparison). Order must stay exactly what localeCompare gave.
import { toPersonListItems } from '@/features/persons/usePersons';
import type { Person } from '@/types/persons';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

const NAMES = ['يوسف', 'أحمد', 'Bob', 'alice', 'إبراهيم', 'Zed', 'سارة', 'آدم', 'émile', 'Ahmed', 'ياسر'];
const people = (names: string[]) =>
  names.map((name, i) => ({ id: String(i), name, phone: null, relationship: null, notes: null }) as unknown as Person);

test.each(['ar', 'en'])('%s: same order as localeCompare', (language) => {
  const expected = [...NAMES].sort((a, b) => a.localeCompare(b, language));
  expect(toPersonListItems(people(NAMES), language).map((p) => p.name)).toEqual(expected);
});

test('one collator per language, reused across calls and comparisons', () => {
  toPersonListItems(people(NAMES), 'ar'); // start from a known cached language
  const spy = jest.spyOn(Intl, 'Collator');
  toPersonListItems(people(NAMES), 'en');
  toPersonListItems(people(NAMES), 'en');
  toPersonListItems(people([...NAMES, 'Carl']), 'en');
  expect(spy).toHaveBeenCalledTimes(1);
  toPersonListItems(people(NAMES), 'ar');
  expect(spy).toHaveBeenCalledTimes(2);
  spy.mockRestore();
});

test('input array is not mutated', () => {
  const input = people(NAMES);
  toPersonListItems(input, 'ar');
  expect(input.map((p) => p.name)).toEqual(NAMES);
});
