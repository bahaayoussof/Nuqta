import { readFileSync } from 'fs';
import { join } from 'path';

import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';

/**
 * T068, updated for 012 (T015): the Account screen shows the identity (hero + card), sign-out and
 * delete, and still no language, theme or currency control. Editing moved to its own routes
 * (012 FR-011+), so the screen itself has no input of any kind. The rendered screen is covered by
 * tests/integration/account/account-screen.test.tsx.
 */

// Code only: the doc comment names the controls that are deliberately absent.
const screen = readFileSync(join(__dirname, '../../../src/app/(app)/account/index.tsx'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

describe('Account/Profile view (T068, 012 T015)', () => {
  it('shows the display name and the confirmed email in the hero and the card', () => {
    expect(screen).toMatch(/profile\?\.displayName/);
    expect(screen).toMatch(/<ProfileHero name=\{name\} email=\{email\} \/>/);
    expect(screen).toMatch(/<ProfileCard\s+name=\{name\}\s+email=\{email\}/);
  });

  it('has no input or toggle of any kind', () => {
    expect(screen).not.toMatch(/TextInput|Switch|SegmentedControl|Picker|onChangeText/);
  });

  it('has no language, theme or currency control', () => {
    expect(screen).not.toMatch(/locale|theme|currency/i);
  });

  it('offers sign-out and delete account, with Arabic and English copy', () => {
    expect(screen).toMatch(/signOutFlow\.start\(\)/);
    expect(screen).toMatch(/onPress=\{requestDeletion\}/);
    for (const locale of [authEn, authAr]) {
      for (const copy of [
        locale.account.title,
        locale.account.displayName,
        locale.account.email,
        locale.account.signOut,
        locale.account.delete.action,
      ]) {
        expect(copy.trim()).toBeTruthy();
      }
    }
  });
});
