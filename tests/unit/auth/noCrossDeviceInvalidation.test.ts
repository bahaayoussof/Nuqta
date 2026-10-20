import { readFileSync } from 'fs';
import { join } from 'path';

import * as WebBrowser from 'expo-web-browser';

import { signInWithGoogle, signInWithPassword, signOut } from '@/services/auth/authRepository';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T067 — signing in never revokes sessions, so other devices stay signed in (FR-009). Both
 * sign-in methods run against the fake client and must not touch sign-out; the only sign-out the
 * repository has is scoped to this device.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

beforeEach(() => {
  fake.reset();
});

describe('no cross-device invalidation (T067)', () => {
  it('Google sign-in calls no session-revocation API', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'nuqta://callback?code=abc',
    });

    await signInWithGoogle();

    expect(fake.auth.signOut).not.toHaveBeenCalled();
  });

  it('email/password sign-in calls no session-revocation API', async () => {
    fake.passwordAccounts.set('a@example.com', { password: 'secret1', user: emailUser() });

    await signInWithPassword({ email: 'a@example.com', password: 'secret1' });

    expect(fake.auth.signOut).not.toHaveBeenCalled();
  });

  it('the repository only ever signs out this device', async () => {
    await signOut();
    expect(fake.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });

    const source = readFileSync(
      join(__dirname, '../../../src/services/auth/authRepository.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/scope:\s*'(global|others)'/);
    expect(source.match(/supabase\.auth\.signOut\(/g)).toHaveLength(1);
  });
});
