// Zaki, Dec 31: the flag, the country and its code all on the highlight's middle.
import { inkMiddleEm } from '@/components/opticalCentring';

// Read from the Tajawal file with a text shaper: (highest + lowest point) / 2, less the middle of
// its line, per 1000 of the font size.
test.each([
  ['مصر', -191, 440],
  ['إثيوبيا', -236, 739],
  ['أرمينيا', -191, 800],
  ['المملكة المتحدة', -20, 647],
  ['المغرب', -191, 645],
  ['+20', -12, 646],
  ['\u2066+251\u2069', -12, 646],
])('%s sits where the font draws it', (words, low, high) => {
  expect(inkMiddleEm(words)).toBeCloseTo((low + high) / 2000 - 0.143, 2);
});

test('nothing drawn moves nothing', () => {
  expect(inkMiddleEm(' ')).toBe(0);
});
