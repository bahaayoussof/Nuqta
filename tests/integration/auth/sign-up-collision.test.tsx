import { AuthApiError } from '@supabase/supabase-js';

import { completeSignUpConfirmation, signUpWithPassword } from '@/services/auth/authRepository';

import { emailUser, fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T033 — sign-up on an email already verified via Google (spec.md US2 scenario 7, FR-024/FR-029),
 * against Jest mocks per ADR-020. The answer must be indistinguishable from a fresh sign-up, and
 * confirming must resolve to the existing Google-linked profile. Supabase's automatic identity
 * linking itself is not exercised here (it needs the real project, T042).
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const googleProfile = {
  id: 'user-1',
  email: 'person@example.com',
  display_name: 'Google Person',
  locale: 'en',
  theme: 'dark',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const form = { email: 'person@example.com', password: 'secret1', displayName: 'Typed Name' };

beforeEach(() => {
  fake.reset();
  fake.rows.set('user-1', { ...googleProfile });
});

describe('sign-up collision with a verified Google email (T033)', () => {
  it('answers exactly like a fresh sign-up', async () => {
    const fresh = await signUpWithPassword({ ...form, email: 'new@example.com' });

    // Supabase's obfuscated answer for an existing verified user: a fake user, no identities.
    fake.auth.signUp.mockResolvedValue({
      data: { user: { ...googleUser(), identities: [] }, session: null },
      error: null,
    });
    const obfuscated = await signUpWithPassword(form);

    // A project without obfuscation answers "already registered"; that is reported the same way.
    fake.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError('User already registered', 422, 'user_already_exists'),
    });
    const explicit = await signUpWithPassword(form);

    expect(obfuscated).toStrictEqual(fresh);
    expect(explicit).toStrictEqual(fresh);
    expect(fresh).toStrictEqual({ status: 'pending_confirmation' });
  });

  it('confirming resolves to the existing Google-linked profile, untouched, no duplicate', async () => {
    await signUpWithPassword(form);
    // After linking, the confirmed session belongs to the existing user id.
    fake.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'access',
          user: emailUser({ id: 'user-1', email: 'person@example.com', displayName: 'Typed Name' }),
        },
      },
      error: null,
    });

    const result = await completeSignUpConfirmation();

    expect(fake.rows.size).toBe(1);
    expect(fake.rows.get('user-1')).toEqual(googleProfile);
    expect(result.profile).toMatchObject({
      id: 'user-1',
      displayName: 'Google Person',
      locale: 'en',
      theme: 'dark',
    });
  });
});
