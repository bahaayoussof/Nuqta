import { fade } from '@/theme/fade';

test('takes a colour to 0.45 of its strength', () => {
  expect(fade('#0F172A')).toBe('rgba(15,23,42, 0.45)');
  expect(fade('rgba(242,109,109,0.55)')).toBe('rgba(242,109,109, 0.248)');
  expect(fade('rgb(1, 2, 3)')).toBe('rgba(1,2,3, 0.45)');
  expect(fade('transparent')).toBe('transparent');
});
