import { readFileSync } from 'fs';
import { join } from 'path';

import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { deleteAccountMutationOptions } from '@/features/auth/useDeleteAccount';
import authAr from '@/i18n/locales/ar/auth.json';
import authEn from '@/i18n/locales/en/auth.json';
import { deleteAccount } from '@/services/auth/authRepository';

import { fake } from '../../helpers/fakeAuthBackend';

/**
 * T071 — deletion waits for the explicit confirmation and cancelling deletes nothing (spec.md US7
 * scenarios 1 and 3, FR-014). No component renderer is installed (ADR-020), so this checks the
 * wiring in the screen's source and the use case's inputs; the rendered Dialog itself is checked
 * on a device.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const screen = readFileSync(join(__dirname, '../../../src/app/(app)/account/index.tsx'), 'utf8');
const hook = readFileSync(join(__dirname, '../../../src/features/auth/useDeleteAccount.ts'), 'utf8');

beforeEach(() => {
  fake.reset();
});

describe('delete-account confirmation (T071)', () => {
  it('the delete button only opens the Dialog; only its confirm action deletes', () => {
    expect(screen).toMatch(/onPress=\{requestDeletion\}/);
    expect(screen).toMatch(/onConfirm=\{confirm\}/);
    expect(screen).toMatch(/onCancel=\{cancel\}/);
    // `requestDeletion` and `cancel` only toggle the Dialog; `confirm` is the one mutate call.
    expect(hook.match(/deletion\.mutate\(/g)).toHaveLength(1);
    expect(hook).toMatch(/confirm: \(\) => deletion\.mutate\(/);
  });

  it('creating the use case deletes nothing until it is run', () => {
    const client = new QueryClient();
    new MutationObserver(client, deleteAccountMutationOptions(client));

    expect(fake.functions.invoke).not.toHaveBeenCalled();
  });

  it('no re-authentication: deletion takes no credential of any kind', () => {
    expect(deleteAccount.length).toBe(1); // the optional §B5 request id + verifier, not a credential
    // 012: the screen now links to the password route, so the credential check is on the use case.
    expect(hook).not.toMatch(/password|signInWith/i);
    expect(screen).not.toMatch(/signInWith/i);
  });

  it('the confirmation says the action is permanent, in Arabic and English', () => {
    expect(authEn.account.delete.confirmBody).toMatch(/for good.*can't be undone/);
    expect(authAr.account.delete.confirmBody).toMatch(/نهائيًا.*مش هتقدر ترجّعه تاني/);
  });
});
