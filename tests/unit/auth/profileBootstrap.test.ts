import * as WebBrowser from 'expo-web-browser';

import { signInWithGoogle } from '@/services/auth/authRepository';

import { fake, googleUser } from '../../helpers/fakeAuthBackend';

/** T030 — the create-if-missing profile bootstrap is idempotent on retry (FR-005/FR-006). */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

beforeEach(() => {
  fake.reset();
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
    type: 'success',
    url: 'nuqta://callback?code=auth-code',
  });
});

describe('profile bootstrap idempotency (T030)', () => {
  it('repeated sign-ins create exactly one row and return the same profile', async () => {
    const first = await signInWithGoogle();
    const second = await signInWithGoogle();
    const third = await signInWithGoogle();

    expect(fake.rows.size).toBe(1);
    expect(second.profile).toEqual(first.profile);
    expect(third.profile).toEqual(first.profile);
  });

  it('every attempt is a do-nothing-on-conflict insert, never an update', async () => {
    await signInWithGoogle();
    await signInWithGoogle();

    expect(fake.upsert).toHaveBeenCalledTimes(2);
    for (const [, options] of fake.upsert.mock.calls) {
      expect(options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
    }
  });

  it('a retry with different Google data leaves the existing row untouched', async () => {
    const first = await signInWithGoogle();

    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'access', user: googleUser({ name: 'Someone Else' }) } },
      error: null,
    });
    const second = await signInWithGoogle();

    expect(second.profile).toEqual(first.profile);
    expect(second.profile.displayName).toBe('Google Person');
  });

  it('different users get separate rows', async () => {
    await signInWithGoogle();
    fake.auth.exchangeCodeForSession.mockResolvedValue({
      data: {
        session: { access_token: 'access', user: googleUser({ id: 'user-2', email: 'two@example.com' }) },
      },
      error: null,
    });
    await signInWithGoogle();

    expect([...fake.rows.keys()]).toEqual(['user-1', 'user-2']);
  });
});
