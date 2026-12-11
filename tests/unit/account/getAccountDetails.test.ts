import { AuthRetryableFetchError, AuthSessionMissingError } from '@supabase/supabase-js';

import { AuthRepositoryError, getAccountDetails } from '@/services/auth/authRepository';
import type { Profile } from '@/types/auth';

/**
 * 012 T011 — getAccountDetails (research R6). Owner rule (2026-12-10): the profile-email sync writes
 * ONLY the confirmed `user.email`, never `user.new_email` (the pending address).
 */

const mockAuth = { getSession: jest.fn(), getUser: jest.fn() };
const mockUpdate = jest.fn();
const mockSingle = jest.fn();
// Getters: the factory runs at (hoisted) import time, before the consts above are initialized.
jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
    from: () => ({
      update: (payload: unknown) => {
        mockUpdate(payload);
        return { eq: () => ({ select: () => ({ single: mockSingle }) }) };
      },
    }),
  },
}));

const profile = (email: string): Profile => ({
  id: 'user-1',
  email,
  displayName: 'Ahmed',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

const row = (email: string) => ({
  id: 'user-1',
  email,
  display_name: 'Ahmed',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-12-10T00:00:00Z',
});

const user = (email: string, newEmail?: string) => ({
  id: 'user-1',
  email,
  new_email: newEmail,
  identities: [{ provider: 'email' }],
  app_metadata: {},
});

const signedIn = (stored: object) =>
  mockAuth.getSession.mockResolvedValue({ data: { session: { user: stored } }, error: null });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSingle.mockImplementation(async () => ({
    data: row((mockUpdate.mock.calls.at(-1)?.[0] as { email: string }).email),
    error: null,
  }));
});

describe('getAccountDetails (012 T011)', () => {
  it('(a) pending change, profile current: no profiles write; confirmed email kept; pending shown', async () => {
    const u = user('old@example.com', 'new@example.com');
    signedIn(u);
    mockAuth.getUser.mockResolvedValue({ data: { user: u }, error: null });

    const details = await getAccountDetails(profile('old@example.com'));

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(details.email).toBe('old@example.com');
    expect(details.pendingEmail).toBe('new@example.com');
    expect(details.profile).toBeUndefined();
  });

  it('(b) pending change, stale profile: writes the CONFIRMED address, never the pending one', async () => {
    const u = user('confirmed@example.com', 'pending@example.com');
    signedIn(u);
    mockAuth.getUser.mockResolvedValue({ data: { user: u }, error: null });

    const details = await getAccountDetails(profile('stale@example.com'));

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0][0]).toEqual(
      expect.objectContaining({ email: 'confirmed@example.com' }),
    );
    expect(JSON.stringify(mockUpdate.mock.calls)).not.toContain('pending@example.com');
    expect(details.profile?.email).toBe('confirmed@example.com');
    expect(details.pendingEmail).toBe('pending@example.com');
  });

  it('(c) change confirmed: profiles.email updated to the new address', async () => {
    const u = user('new@example.com');
    signedIn(user('old@example.com'));
    mockAuth.getUser.mockResolvedValue({ data: { user: u }, error: null });

    const details = await getAccountDetails(profile('old@example.com'));

    expect(mockUpdate.mock.calls[0][0]).toEqual(
      expect.objectContaining({ email: 'new@example.com' }),
    );
    expect(details.email).toBe('new@example.com');
    expect(details.profile?.email).toBe('new@example.com');
  });

  it('(d) offline: falls back to the stored session user, no throw', async () => {
    const stored = user('me@example.com');
    signedIn(stored);
    mockAuth.getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthRetryableFetchError('offline', 0),
    });

    const details = await getAccountDetails(profile('me@example.com'));

    expect(details.user).toBe(stored);
    expect(details.email).toBe('me@example.com');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('(e) no stored session (local mode): no provider call, user null', async () => {
    mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    const details = await getAccountDetails(profile('me@example.com'));

    expect(mockAuth.getUser).not.toHaveBeenCalled();
    expect(details).toEqual({ email: 'me@example.com', pendingEmail: null, user: null });
  });

  it('(f) the sync fails: details still returned, profile untouched', async () => {
    const u = user('new@example.com');
    signedIn(u);
    mockAuth.getUser.mockResolvedValue({ data: { user: u }, error: null });
    mockSingle.mockResolvedValue({ data: null, error: { code: '500' } });

    const details = await getAccountDetails(profile('old@example.com'));

    expect(details.email).toBe('new@example.com');
    expect(details.profile).toBeUndefined();
  });

  it('a session the provider rejects is invalid_session', async () => {
    signedIn(user('me@example.com'));
    mockAuth.getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthSessionMissingError(),
    });

    await expect(getAccountDetails(profile('me@example.com'))).rejects.toEqual(
      expect.objectContaining({ category: 'invalid_session' }),
    );
    await expect(getAccountDetails(profile('me@example.com'))).rejects.toBeInstanceOf(
      AuthRepositoryError,
    );
  });
});
