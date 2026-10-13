/**
 * In-memory stand-in for the Supabase client used by the Google sign-in tests (ADR-020: Jest
 * mocks, no real project). `profiles` behaves like the real table for the two calls the
 * repository makes: an `ON CONFLICT DO NOTHING` insert that applies the database defaults, and a
 * select by id.
 */

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  locale: string;
  theme: string;
  currency: string;
  created_at: string;
  updated_at: string;
}

type ProfileInsert = Pick<ProfileRow, 'id' | 'email' | 'display_name'> & Partial<ProfileRow>;

export const AUTHORIZE_URL =
  'https://project.invalid/auth/v1/authorize?provider=google&code_challenge=abc&code_challenge_method=s256';

const rows = new Map<string, ProfileRow>();

const upsert = jest.fn(async (row: ProfileInsert, _options?: unknown) => {
  if (!rows.has(row.id)) {
    rows.set(row.id, {
      locale: 'ar',
      theme: 'system',
      currency: 'EGP',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      ...row,
    });
  }
  return { error: null, status: 201 };
});

const from = jest.fn((_table: string) => ({
  upsert,
  select: () => ({
    eq: (_column: string, id: string) => ({
      maybeSingle: async () => ({ data: rows.get(id) ?? null, error: null, status: 200 }),
    }),
  }),
}));

const auth = {
  signInWithOAuth: jest.fn(),
  exchangeCodeForSession: jest.fn(),
  signOut: jest.fn(),
  getSession: jest.fn(),
  refreshSession: jest.fn(),
};

export function googleUser(overrides: { id?: string; email?: string; name?: string | null } = {}) {
  const { id = 'user-1', email = 'person@example.com', name = 'Google Person' } = overrides;
  return { id, email, user_metadata: name === null ? {} : { full_name: name } };
}

export const fake = {
  supabase: { auth, from },
  auth,
  from,
  upsert,
  rows,
  /** Clears all state and restores the happy path: OAuth URL issued, code exchanged for `user`. */
  reset(user = googleUser()) {
    rows.clear();
    jest.clearAllMocks();
    auth.signInWithOAuth.mockResolvedValue({ data: { provider: 'google', url: AUTHORIZE_URL }, error: null });
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'access', user }, user },
      error: null,
    });
    auth.signOut.mockResolvedValue({ error: null });
  },
};
