/**
 * In-memory stand-in for the Supabase client used by the Google sign-in and sign-up tests
 * (ADR-020: Jest mocks, no real project). `profiles` behaves like the real table for the two calls the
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
  signUp: jest.fn(),
  resend: jest.fn(),
  signInWithPassword: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updateUser: jest.fn(),
  // Present only so tests can assert the app never subscribes to it (FR-008).
  onAuthStateChange: jest.fn(),
};

const functions = { invoke: jest.fn() };

/** Registered email/password accounts the fake `signInWithPassword` accepts. */
const passwordAccounts = new Map<string, { password: string; user: ReturnType<typeof emailUser> }>();

export function googleUser(overrides: { id?: string; email?: string; name?: string | null } = {}) {
  const { id = 'user-1', email = 'person@example.com', name = 'Google Person' } = overrides;
  return { id, email, user_metadata: name === null ? {} : { full_name: name } };
}

/** A user who signed up with email/password; `display_name` is the name entered in the form. */
export function emailUser(overrides: { id?: string; email?: string; displayName?: string } = {}) {
  const { id = 'user-2', email = 'new@example.com', displayName = 'Form Name' } = overrides;
  return { id, email, user_metadata: { display_name: displayName } };
}

export const fake = {
  supabase: { auth, from, functions },
  auth,
  from,
  functions,
  upsert,
  rows,
  passwordAccounts,
  /** Clears all state and restores the happy path: OAuth URL issued, code exchanged for `user`. */
  reset(user = googleUser()) {
    rows.clear();
    passwordAccounts.clear();
    jest.clearAllMocks();
    // Like Supabase: one 400 `invalid_credentials` for an unknown email and a wrong password alike.
    auth.signInWithPassword.mockImplementation(
      async ({ email, password }: { email: string; password: string }) => {
        const account = passwordAccounts.get(email);
        if (!account || account.password !== password) {
          const { AuthApiError } = jest.requireActual('@supabase/supabase-js');
          return {
            data: { user: null, session: null },
            error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
          };
        }
        return {
          data: { user: account.user, session: { access_token: 'access', user: account.user } },
          error: null,
        };
      },
    );
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    auth.updateUser.mockResolvedValue({ data: { user: emailUser() }, error: null });
    functions.invoke.mockResolvedValue({ data: { deleted: true }, error: null });
    auth.signInWithOAuth.mockResolvedValue({
      data: { provider: 'google', url: AUTHORIZE_URL },
      error: null,
    });
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'access', user }, user },
      error: null,
    });
    auth.signOut.mockResolvedValue({ error: null });
    // With email confirmation on, sign-up answers with an unconfirmed user and no session.
    auth.signUp.mockResolvedValue({ data: { user: emailUser(), session: null }, error: null });
    auth.resend.mockResolvedValue({ data: { user: null, session: null }, error: null });
  },
};
