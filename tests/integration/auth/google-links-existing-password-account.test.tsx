import * as WebBrowser from 'expo-web-browser';

import { signInWithGoogle } from '@/services/auth/authRepository';

import { fake, googleUser } from '../../helpers/fakeAuthBackend';

/**
 * T034 — reverse identity-linking direction (spec.md FR-024, research.md §Cross-method identity
 * collision): an existing, confirmed email/password account then signs in with Google using the
 * same verified email. Supabase links the Google identity onto the existing user, so the exchange
 * returns that user's id; this checks the app then resolves to the same profile and adds no merge
 * logic of its own. Against Jest mocks (ADR-020) — that Supabase really links needs the real
 * project.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const passwordProfile = {
  id: 'user-2',
  email: 'new@example.com',
  display_name: 'Form Name',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  // Linked: the Google exchange yields the existing email/password user id.
  fake.reset(googleUser({ id: 'user-2', email: 'new@example.com', name: 'Google Name' }));
  fake.rows.set('user-2', { ...passwordProfile });
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
    type: 'success',
    url: 'nuqta://callback?code=auth-code',
  });
});

describe('Google sign-in onto an existing email/password account (T034)', () => {
  it('resolves to the same profile, unchanged, with no second row', async () => {
    const result = await signInWithGoogle();

    expect(result.session.user.id).toBe('user-2');
    expect(fake.rows.size).toBe(1);
    expect(fake.rows.get('user-2')).toEqual(passwordProfile);
    expect(result.profile).toMatchObject({ id: 'user-2', displayName: 'Form Name' });
  });
});
