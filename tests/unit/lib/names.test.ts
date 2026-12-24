// The name rule (review Dec 24): letters with their marks, spaces, digits and . - ' only, and at
// least 2 letters; invisible characters are dropped first.
import { cleanName, nameProblem } from '@/lib/names';

const problem = (typed: string) => nameProblem(cleanName(typed), 'user');
const personProblem = (typed: string) => nameProblem(cleanName(typed), 'person');

test("Arabic and English names with marks, digits and . - ' pass", () => {
  for (const name of [
    'مي',
    'Om',
    'علي',
    'محمّد',
    'د. أحمد',
    'Al-Sayed',
    "O'Neil",
    'أحمد 2',
    'Zaki',
  ]) {
    expect(problem(name)).toBeNull();
  }
});

test('fewer than 2 letters is too short; the tatweel and digits are not letters', () => {
  for (const name of ['أ', 'A', 'مــــ', 'a12', 'ـــ']) expect(problem(name)).toBe('tooShort');
});

test('symbols are refused', () => {
  for (const name of [
    'أحمد؟',
    'Ali!',
    'منى؛',
    '$amir',
    'علي #2',
    'أم/محمد',
    'أحمد (الجار)',
    'a@b.c',
  ]) {
    expect(problem(name)).toBe('symbols');
  }
});

test('invisible characters and extra spaces are removed; nothing left is required', () => {
  expect(cleanName('  أحمد\u200f   علي\u200b ')).toBe('أحمد علي');
  expect(problem('\u200e\u200b ')).toBe('required');
});

test("a person's name may hold / ( ) &, the user's own may not (improvement 6)", () => {
  for (const name of ['د/ أحمد', 'م/ محمد', 'أحمد (الشغل)', 'علي & منى']) {
    expect(personProblem(name)).toBeNull();
    expect(problem(name)).toBe('symbols');
  }
  for (const name of ['أحمد؟', '$amir', 'علي #2', 'a@b.c']) {
    expect(personProblem(name)).toBe('symbols');
  }
  expect(personProblem('(أ)')).toBe('tooShort');
});
