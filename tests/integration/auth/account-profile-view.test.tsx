import { readFileSync } from 'fs';
import { join } from 'path';

import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';

/**
 * T068 — Account/Profile is view-only: display name and email, sign-out and delete, and no
 * editing or preference controls (spec.md US6, FR-022/FR-023). No component renderer is installed
 * (ADR-020), so this checks the screen's source; the rendered screen is checked on a device.
 */

// Code only: the doc comment names the controls that are deliberately absent.
const screen = readFileSync(join(__dirname, '../../../src/app/(app)/account/index.tsx'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

describe('Account/Profile view (T068)', () => {
  it('shows the stored display name and email', () => {
    expect(screen).toMatch(/\{profile\?\.displayName\}/);
    expect(screen).toMatch(/\{profile\?\.email\}/);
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
