import { createClient } from '@supabase/supabase-js';

/**
 * Resolves G1 (tasks.md T015). Verifies the RLS policies in
 * `supabase/migrations/0002_profiles_rls.sql` against a real Supabase project — RLS behavior
 * cannot be meaningfully mocked, so this test needs two pre-provisioned, already-confirmed
 * email/password test accounts and runs against the project identified by
 * EXPO_PUBLIC_SUPABASE_URL/EXPO_PUBLIC_SUPABASE_ANON_KEY (see .env.example).
 *
 * If the required env vars aren't set, the suite is skipped rather than failing the run — the
 * same pattern used by T042/T060's real-project verification tasks.
 */

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const userAEmail = process.env.SUPABASE_TEST_USER_A_EMAIL;
const userAPassword = process.env.SUPABASE_TEST_USER_A_PASSWORD;
const userBEmail = process.env.SUPABASE_TEST_USER_B_EMAIL;
const userBPassword = process.env.SUPABASE_TEST_USER_B_PASSWORD;

const hasLiveProjectConfig = Boolean(
  supabaseUrl && supabaseAnonKey && userAEmail && userAPassword && userBEmail && userBPassword,
);

const describeIfConfigured = hasLiveProjectConfig ? describe : describe.skip;

describeIfConfigured('profiles RLS isolation (contracts/rls-policies.md)', () => {
  let clientA: ReturnType<typeof createClient>;
  let clientB: ReturnType<typeof createClient>;
  let userAId: string;
  let userBId: string;

  beforeAll(async () => {
    clientA = createClient(supabaseUrl!, supabaseAnonKey!);
    clientB = createClient(supabaseUrl!, supabaseAnonKey!);

    const { data: authA, error: errA } = await clientA.auth.signInWithPassword({
      email: userAEmail!,
      password: userAPassword!,
    });
    if (errA || !authA.session) {
      throw new Error(`Test setup failed: could not sign in test user A: ${errA?.message}`);
    }
    userAId = authA.session.user.id;

    const { data: authB, error: errB } = await clientB.auth.signInWithPassword({
      email: userBEmail!,
      password: userBPassword!,
    });
    if (errB || !authB.session) {
      throw new Error(`Test setup failed: could not sign in test user B: ${errB?.message}`);
    }
    userBId = authB.session.user.id;

    // Idempotent bootstrap of each user's own row — same create-if-missing pattern as
    // authRepository, RLS-permitted since each insert targets the caller's own id.
    // A failed bootstrap must stop the suite: without both rows, (b)–(d) would pass vacuously.
    const { error: upsertErrA } = await clientA
      .from('profiles')
      .upsert({ id: userAId, email: userAEmail, display_name: 'Test User A' });
    if (upsertErrA) {
      throw new Error(`Test setup failed: could not bootstrap profile A: ${upsertErrA.code}`);
    }
    const { error: upsertErrB } = await clientB
      .from('profiles')
      .upsert({ id: userBId, email: userBEmail, display_name: 'Test User B' });
    if (upsertErrB) {
      throw new Error(`Test setup failed: could not bootstrap profile B: ${upsertErrB.code}`);
    }
  });

  it('(a) user A can read their own profile', async () => {
    const { data, error } = await clientA.from('profiles').select('*').eq('id', userAId).maybeSingle();
    expect(error).toBeNull();
    expect(data?.id).toBe(userAId);
  });

  it("(b) user A cannot read user B's profile", async () => {
    const { data, error } = await clientA.from('profiles').select('*').eq('id', userBId).maybeSingle();
    // RLS filters non-owned rows out of the result set rather than raising an error.
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it("(c) user A cannot update user B's profile", async () => {
    const { data, error } = await clientA
      .from('profiles')
      .update({ display_name: 'Hijacked' })
      .eq('id', userBId)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);

    const { data: unchanged, error: readBackError } = await clientB
      .from('profiles')
      .select('display_name')
      .eq('id', userBId)
      .maybeSingle();
    expect(readBackError).toBeNull();
    expect(unchanged).not.toBeNull();
    expect(unchanged?.display_name).not.toBe('Hijacked');
  });

  it('(d) user A cannot insert a row with an id other than their own', async () => {
    const { error } = await clientA
      .from('profiles')
      .insert({ id: userBId, email: 'attacker@example.com', display_name: 'Attacker' });

    // userBId already has a row, so any error alone proves nothing: without the insert policy
    // this fails on the primary key (23505). Postgres checks RLS WITH CHECK before the unique
    // index, so only 42501 shows the insert policy rejected the row.
    expect(error?.code).toBe('42501');
  });
});
