import { AuthApiError } from '@supabase/supabase-js';

import {
  getAccountDetails,
  requestEmailChange,
  signInWithPassword,
} from '@/services/auth/authRepository';
import type { Profile } from '@/types/auth';

/**
 * 012 US4, the three checks the DEV mail limit kept off the phone (PR #33): the two-link
 * confirmation, a second request replacing the pending address, and the old address refused after
 * the change. Run against a small in-memory stand-in for the provider's "Secure email change": a
 * request mails one link to the current and one to the new address, the change lands only once
 * both links of the LATEST request are opened, and a new request voids the earlier links.
 *
 * What this proves is the app's side: what it sends, what it shows and what it writes to
 * `profiles` at each step. That the real provider behaves like this stand-in is still a phone check.
 */

interface Link {
  request: number;
  opened: boolean;
}

const mockProvider = {
  email: 'old@example.com',
  password: 'secret-123',
  pending: null as string | null,
  request: 0,
  links: new Map<string, Link>(),
  profileEmail: 'old@example.com',

  user() {
    return {
      id: 'user-1',
      email: this.email,
      new_email: this.pending ?? undefined,
      identities: [{ provider: 'email' }],
      app_metadata: { providers: ['email'] },
      user_metadata: {},
    };
  },
  requestChange(email: string) {
    this.request += 1;
    this.pending = email;
    this.links.set(`current-${this.request}`, { request: this.request, opened: false });
    this.links.set(`new-${this.request}`, { request: this.request, opened: false });
  },
  open(token: string) {
    const link = this.links.get(token);
    // A link from a replaced request no longer does anything.
    if (!link || link.request !== this.request || !this.pending) return;
    link.opened = true;
    const both = [`current-${this.request}`, `new-${this.request}`].every(
      (key) => this.links.get(key)?.opened,
    );
    if (both) {
      this.email = this.pending;
      this.pending = null;
    }
  },
};

const mockSession = () => ({ user: mockProvider.user(), access_token: 'token' });

const mockAuth = {
  getSession: jest.fn(async () => ({ data: { session: mockSession() }, error: null })),
  getUser: jest.fn(async () => ({ data: { user: mockProvider.user() }, error: null })),
  updateUser: jest.fn(async ({ email }: { email: string }) => {
    mockProvider.requestChange(email);
    return { data: { user: mockProvider.user() }, error: null };
  }),
  signInWithPassword: jest.fn(async ({ email, password }: { email: string; password: string }) =>
    email === mockProvider.email && password === mockProvider.password
      ? { data: { session: mockSession(), user: mockProvider.user() }, error: null }
      : {
          data: { session: null, user: null },
          error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
        },
  ),
  signOut: jest.fn(async () => ({ error: null })),
};

const mockProfileRow = () => ({
  id: 'user-1',
  email: mockProvider.profileEmail,
  display_name: 'Ahmed',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-12-11T00:00:00Z',
});
const mockProfileWrites: { email?: string }[] = [];

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
    from: () => ({
      // ensureProfile: create-if-missing never touches an existing row.
      upsert: async () => ({ error: null, status: 201 }),
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockProfileRow(), error: null, status: 200 }),
        }),
      }),
      update: (payload: { email?: string }) => {
        mockProfileWrites.push(payload);
        if (payload.email) mockProvider.profileEmail = payload.email;
        return {
          eq: () => ({
            select: () => ({ single: async () => ({ data: mockProfileRow(), error: null }) }),
          }),
        };
      },
    }),
  },
  createPasswordCheckClient: jest.fn(),
}));

jest.mock('@/services/local/accountStore', () => ({
  blockedStoreState: jest.fn(async () => null),
  completePendingRemovals: jest.fn(async () => {}),
  getActiveLocalAccount: jest.fn(async () => null),
  openAccountStore: jest.fn(async () => ({})),
}));

const profile = (): Profile => ({
  id: 'user-1',
  email: mockProvider.profileEmail,
  displayName: 'Ahmed',
  locale: 'ar',
  theme: 'system',
  currency: 'EGP',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockProvider, {
    email: 'old@example.com',
    pending: null,
    request: 0,
    links: new Map(),
    profileEmail: 'old@example.com',
  });
  mockProfileWrites.length = 0;
});

it('1. two-link confirmation: nothing changes after one link; both links change the email and profiles.email', async () => {
  await requestEmailChange('new@example.com');

  mockProvider.open('new-1');
  let details = await getAccountDetails(profile());
  expect(details).toMatchObject({ email: 'old@example.com', pendingEmail: 'new@example.com' });
  expect(mockProfileWrites).toEqual([]);

  mockProvider.open('current-1');
  details = await getAccountDetails(profile());
  expect(details).toMatchObject({ email: 'new@example.com', pendingEmail: null });
  expect(details.profile?.email).toBe('new@example.com');
  expect(mockProvider.profileEmail).toBe('new@example.com');
  // Only the confirmed address was ever written, and only once.
  expect(mockProfileWrites.map((w) => w.email)).toEqual(['new@example.com']);
});

it('2. a second request replaces the pending address; the replaced links change nothing', async () => {
  await requestEmailChange('first@example.com');
  await requestEmailChange('second@example.com');

  let details = await getAccountDetails(profile());
  expect(details.pendingEmail).toBe('second@example.com');

  mockProvider.open('current-1');
  mockProvider.open('new-1');
  details = await getAccountDetails(profile());
  expect(details).toMatchObject({ email: 'old@example.com', pendingEmail: 'second@example.com' });
  expect(mockProfileWrites).toEqual([]);

  mockProvider.open('current-2');
  mockProvider.open('new-2');
  details = await getAccountDetails(profile());
  expect(details).toMatchObject({ email: 'second@example.com', pendingEmail: null });
  expect(mockProfileWrites.map((w) => w.email)).toEqual(['second@example.com']);
});

it('3. after the change, signing in with the old address is refused and the new one works', async () => {
  await requestEmailChange('new@example.com');
  mockProvider.open('current-1');
  mockProvider.open('new-1');
  await getAccountDetails(profile());

  await expect(
    signInWithPassword({ email: 'old@example.com', password: 'secret-123' }),
  ).rejects.toEqual(expect.objectContaining({ category: 'invalid_credentials' }));

  const result = await signInWithPassword({ email: 'new@example.com', password: 'secret-123' });
  expect(result.session.user.email).toBe('new@example.com');
  expect(result.profile?.email).toBe('new@example.com');
});

it('a Google-linked account is refused before any request is sent (FR-014)', async () => {
  mockAuth.getSession.mockResolvedValueOnce({
    data: {
      session: {
        ...mockSession(),
        user: {
          ...mockProvider.user(),
          identities: [{ provider: 'google' }, { provider: 'email' }],
        },
      },
    },
    error: null,
  });
  await expect(requestEmailChange('new@example.com')).rejects.toEqual(
    expect.objectContaining({ category: 'not_allowed' }),
  );
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
});
