// The user's own name (asked on the start screen, edited on the backup screen) follows the name
// rule; the name the sheet opened with saves unchanged (review Dec 24).
import { displayNameErrorKey } from '@/features/profile/NameSheet';

test('a typed name is held to the rule', () => {
  expect(displayNameErrorKey('زكي')).toBeNull();
  expect(displayNameErrorKey('')).toBeNull(); // the button waits instead
  expect(displayNameErrorKey('زك')).toBeNull();
  expect(displayNameErrorKey('ز')).toBe('backup:start.nameTooShort');
  expect(displayNameErrorKey('Zaki!')).toBe('backup:start.nameSymbols');
  expect(displayNameErrorKey('ا'.repeat(101))).toBe('backup:start.nameTooLong');
});

test('the name it opened with (a Google account name, an older one) saves unchanged', () => {
  expect(displayNameErrorKey('Zaki (Work)', 'Zaki (Work)')).toBeNull();
  expect(displayNameErrorKey('Zaki (Home)', 'Zaki (Work)')).toBe('backup:start.nameSymbols');
});
