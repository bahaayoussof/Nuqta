// A binary built before expo-localization: importing the module throws. The phone helpers must
// still load and never throw (crash 2026-12-17).
jest.mock('expo-localization', () => {
  throw new Error("Cannot find native module 'ExpoLocalization'");
});

import { defaultCountry, formatPhoneDisplay } from '@/lib/phone';

test('defaultCountry falls back to Egypt', () => {
  expect(defaultCountry()).toBe('EG');
});

test('formatPhoneDisplay still formats, and returns anything else exactly as stored', () => {
  expect(formatPhoneDisplay('01012345678')).toBe('+20 10 12345678');
  expect(formatPhoneDisplay('abc')).toBe('abc');
  expect(formatPhoneDisplay('')).toBe('');
});
