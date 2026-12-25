// Audit Dec 24, #34: 103–110 (and 203–210 …) take the plural, like 3–10.
import { countForm } from '@/lib/countForm';

test.each([
  [0, 'few'],
  [1, 'one'],
  [2, 'two'],
  [3, 'few'],
  [10, 'few'],
  [11, 'many'],
  [99, 'many'],
  [100, 'many'],
  [101, 'many'],
  [102, 'many'],
  [103, 'few'],
  [110, 'few'],
  [111, 'many'],
  [203, 'few'],
  [1000, 'many'],
  [1005, 'few'],
] as const)('%i → %s', (n, form) => {
  expect(countForm(n)).toBe(form);
});
