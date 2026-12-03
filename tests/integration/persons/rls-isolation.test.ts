import { createClient } from '@supabase/supabase-js';

import { describeSyncGuarantees } from '../../helpers/liveSyncGuarantees';

describeSyncGuarantees('persons', { name: 'G 0008' });

/**
 * T025 — verifies `supabase/migrations/0004_persons_rls.sql` against a real Supabase project
 * (contracts/rls-policies.md G1–G12). RLS cannot be meaningfully mocked. Needs the same two
 * confirmed test accounts and env as `tests/integration/auth/rls-isolation.test.ts`, and the
 * persons migrations applied; without the env the suite is skipped.
 *
 * Clients cannot delete persons (no delete policy), so rows created here are archived at the end,
 * never removed.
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

describeIfConfigured('persons RLS isolation (contracts/rls-policies.md)', () => {
  let clientA: ReturnType<typeof createClient>;
  let clientB: ReturnType<typeof createClient>;
  let userAId: string;
  let userBId: string;
  const created: string[] = [];

  async function signIn(email: string, password: string) {
    const client = createClient(supabaseUrl!, supabaseAnonKey!);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new Error(`Test setup failed: could not sign in ${email}: ${error?.message}`);
    }
    return { client, userId: data.session.user.id };
  }

  async function createAsA(name: string, phone: string | null = null) {
    const { data, error } = await clientA
      .from('persons')
      .insert({ name, phone })
      .select('id, user_id, archived_at')
      .single();
    if (error || !data) {
      throw new Error(`Test setup failed: could not create person: ${error?.code}`);
    }
    created.push(data.id as string);
    return data as { id: string; user_id: string; archived_at: string | null };
  }

  beforeAll(async () => {
    ({ client: clientA, userId: userAId } = await signIn(userAEmail!, userAPassword!));
    ({ client: clientB, userId: userBId } = await signIn(userBEmail!, userBPassword!));
  });

  afterAll(async () => {
    if (created.length > 0) {
      await clientA
        .from('persons')
        .update({ archived_at: new Date().toISOString() })
        .in('id', created)
        .is('archived_at', null);
    }
  });

  it('G5: an insert without user_id is owned by the caller', async () => {
    const row = await createAsA('RLS test G5');
    expect(row.user_id).toBe(userAId);
    expect(row.archived_at).toBeNull();
  });

  it("G1/G2: A reads only A's rows; B cannot read A's person by id", async () => {
    const row = await createAsA('RLS test G1');

    const { data: own, error } = await clientA.from('persons').select('id, user_id');
    expect(error).toBeNull();
    expect(own?.length).toBeGreaterThan(0);
    expect(own?.every((person) => person.user_id === userAId)).toBe(true);

    const { data: foreign, error: foreignError } = await clientB
      .from('persons')
      .select('id')
      .eq('id', row.id)
      .maybeSingle();
    expect(foreignError).toBeNull();
    expect(foreign).toBeNull();
  });

  it("G3: B cannot update or archive A's person", async () => {
    const row = await createAsA('RLS test G3');

    const { data: renamed } = await clientB
      .from('persons')
      .update({ name: 'Hijacked' })
      .eq('id', row.id)
      .select();
    expect(renamed).toEqual([]);

    const { data: archived } = await clientB
      .from('persons')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', row.id)
      .select();
    expect(archived).toEqual([]);

    const { data: unchanged } = await clientA
      .from('persons')
      .select('name, archived_at')
      .eq('id', row.id)
      .single();
    expect(unchanged).toEqual({ name: 'RLS test G3', archived_at: null });
  });

  it('G4: B cannot insert a row owned by A', async () => {
    const { error } = await clientB.from('persons').insert({ name: 'Forged', user_id: userAId });
    expect(error?.code).toBe('42501');
  });

  it('G6: an insert with archived_at set is rejected', async () => {
    const { error } = await clientA
      .from('persons')
      .insert({ name: 'Pre-archived', archived_at: new Date().toISOString() });
    expect(error?.code).toBe('42501');
  });

  it('G7: A cannot move own row to B', async () => {
    const row = await createAsA('RLS test G7');
    const { error } = await clientA.from('persons').update({ user_id: userBId }).eq('id', row.id);
    expect(error?.code).toBe('42501');
  });

  it('G8: A cannot delete own person (no delete policy)', async () => {
    const row = await createAsA('RLS test G8');
    const { data, error } = await clientA.from('persons').delete().eq('id', row.id).select();
    expect(error).toBeNull();
    expect(data).toEqual([]);

    const { data: stillThere } = await clientA
      .from('persons')
      .select('id')
      .eq('id', row.id)
      .single();
    expect(stillThere?.id).toBe(row.id);
  });

  it('G9: archive is one-way — an archived row cannot be edited or un-archived', async () => {
    const row = await createAsA('RLS test G9');

    const { data: archived, error } = await clientA
      .from('persons')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', row.id)
      .select('id');
    expect(error).toBeNull();
    expect(archived).toHaveLength(1);

    const { data: edited } = await clientA
      .from('persons')
      .update({ name: 'Edited after archive' })
      .eq('id', row.id)
      .select();
    expect(edited).toEqual([]);

    const { data: restored } = await clientA
      .from('persons')
      .update({ archived_at: null })
      .eq('id', row.id)
      .select();
    expect(restored).toEqual([]);

    // Archived rows stay readable by their owner (FR-021).
    const { data: readable } = await clientA
      .from('persons')
      .select('name, archived_at')
      .eq('id', row.id)
      .single();
    expect(readable?.name).toBe('RLS test G9');
    expect(readable?.archived_at).not.toBeNull();
  });

  it('G10: an anonymous client sees nothing and cannot insert', async () => {
    const anonymous = createClient(supabaseUrl!, supabaseAnonKey!);
    const { data } = await anonymous.from('persons').select('id');
    expect(data ?? []).toEqual([]);

    const { error } = await anonymous.from('persons').insert({ name: 'Anonymous' });
    expect(error).not.toBeNull();
  });

  it('G11: check constraints reject an empty name, a 101-char name and a malformed phone', async () => {
    for (const payload of [
      { name: '' },
      { name: 'ا'.repeat(101) },
      { name: 'Bad phone', phone: '12ab' },
    ]) {
      const { error } = await clientA.from('persons').insert(payload);
      expect(error?.code).toBe('23514');
    }
  });

  // Needs 0005_persons_relationship_notes.sql applied.
  it('G12: relationship/notes checks reject over-long or padded text; valid values round-trip', async () => {
    for (const payload of [
      { name: 'Long relationship', relationship: 'ا'.repeat(51) },
      { name: 'Long notes', notes: 'ا'.repeat(501) },
      { name: 'Padded relationship', relationship: ' صديق ' },
    ]) {
      const { error } = await clientA.from('persons').insert(payload);
      expect(error?.code).toBe('23514');
    }

    const { data, error } = await clientA
      .from('persons')
      .insert({ name: 'G12', relationship: 'صديق مقرب', notes: 'سطر ١\nسطر ٢' })
      .select('id, relationship, notes')
      .single();
    expect(error).toBeNull();
    created.push(data!.id as string);
    expect(data).toMatchObject({ relationship: 'صديق مقرب', notes: 'سطر ١\nسطر ٢' });
  });
});
