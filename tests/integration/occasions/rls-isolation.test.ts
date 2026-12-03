import { createClient } from '@supabase/supabase-js';

// Relative, not `@/`: the Node integration runner (jest.integration.config.js) has no path alias.
import { OCCASION_TYPES } from '../../../src/types/occasions';
import { describeSyncGuarantees } from '../../helpers/liveSyncGuarantees';

describeSyncGuarantees('occasions', { title: 'G 0008', type: 'other' });

/**
 * T044 — verifies `supabase/migrations/0006_create_occasions.sql` + `0007_occasions_rls.sql`
 * against a real Supabase project (contracts/rls-policies.md G1–G12). RLS cannot be meaningfully
 * mocked. Needs the same two confirmed test accounts and env as the auth and persons suites
 * (publishable key only, no service role); without the env the suite is skipped.
 *
 * Every row created here is titled `RLS test …` and owned by test user A. Clients cannot delete
 * occasions (no delete policy), so rows are archived at the end, never removed.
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

describeIfConfigured('occasions RLS isolation (contracts/rls-policies.md)', () => {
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

  async function createAsA(title: string, type = 'wedding') {
    const { data, error } = await clientA
      .from('occasions')
      .insert({ title, type })
      .select('id, user_id, archived_at')
      .single();
    if (error || !data) {
      throw new Error(`Test setup failed: could not create occasion: ${error?.code}`);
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
        .from('occasions')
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

  it("G1/G2: A reads only A's rows; B cannot read A's occasion by id", async () => {
    const row = await createAsA('RLS test G1');

    const { data: own, error } = await clientA.from('occasions').select('id, user_id');
    expect(error).toBeNull();
    expect(own?.some((occasion) => occasion.id === row.id)).toBe(true);
    expect(own?.every((occasion) => occasion.user_id === userAId)).toBe(true);

    const { data: foreign, error: foreignError } = await clientB
      .from('occasions')
      .select('id')
      .eq('id', row.id)
      .maybeSingle();
    expect(foreignError).toBeNull();
    expect(foreign).toBeNull();
  });

  it("G3: B cannot update or archive A's occasion", async () => {
    const row = await createAsA('RLS test G3');

    const { data: renamed } = await clientB
      .from('occasions')
      .update({ title: 'Hijacked' })
      .eq('id', row.id)
      .select();
    expect(renamed).toEqual([]);

    const { data: archived } = await clientB
      .from('occasions')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', row.id)
      .select();
    expect(archived).toEqual([]);

    const { data: unchanged } = await clientA
      .from('occasions')
      .select('title, archived_at')
      .eq('id', row.id)
      .single();
    expect(unchanged).toEqual({ title: 'RLS test G3', archived_at: null });
  });

  it('G4: B cannot insert a row owned by A', async () => {
    const { error } = await clientB
      .from('occasions')
      .insert({ title: 'RLS test G4 forged', type: 'other', user_id: userAId });
    expect(error?.code).toBe('42501');
  });

  it('G6: an insert with archived_at set is rejected', async () => {
    const { error } = await clientA.from('occasions').insert({
      title: 'RLS test G6 pre-archived',
      type: 'other',
      archived_at: new Date().toISOString(),
    });
    expect(error?.code).toBe('42501');
  });

  it('G7: A cannot move own row to B', async () => {
    const row = await createAsA('RLS test G7');
    const { error } = await clientA.from('occasions').update({ user_id: userBId }).eq('id', row.id);
    expect(error?.code).toBe('42501');
  });

  it('G8: A cannot delete own occasion (no delete policy)', async () => {
    const row = await createAsA('RLS test G8');
    const { data, error } = await clientA.from('occasions').delete().eq('id', row.id).select();
    expect(error).toBeNull();
    expect(data).toEqual([]);

    const { data: stillThere } = await clientA
      .from('occasions')
      .select('id')
      .eq('id', row.id)
      .single();
    expect(stillThere?.id).toBe(row.id);
  });

  it('G9: archive is one-way — an archived row cannot be edited or un-archived', async () => {
    const row = await createAsA('RLS test G9');

    const { data: archived, error } = await clientA
      .from('occasions')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', row.id)
      .select('id');
    expect(error).toBeNull();
    expect(archived).toHaveLength(1);

    const { data: edited } = await clientA
      .from('occasions')
      .update({ title: 'Edited after archive' })
      .eq('id', row.id)
      .select();
    expect(edited).toEqual([]);

    const { data: restored } = await clientA
      .from('occasions')
      .update({ archived_at: null })
      .eq('id', row.id)
      .select();
    expect(restored).toEqual([]);

    // Archived rows stay readable by their owner (FR-022).
    const { data: readable } = await clientA
      .from('occasions')
      .select('title, archived_at')
      .eq('id', row.id)
      .single();
    expect(readable?.title).toBe('RLS test G9');
    expect(readable?.archived_at).not.toBeNull();
  });

  it('G10: an anonymous client sees nothing and cannot insert', async () => {
    const anonymous = createClient(supabaseUrl!, supabaseAnonKey!);
    const { data } = await anonymous.from('occasions').select('id');
    expect(data ?? []).toEqual([]);

    const { error } = await anonymous
      .from('occasions')
      .insert({ title: 'RLS test G10 anonymous', type: 'other' });
    expect(error).not.toBeNull();
  });

  it('G11: checks reject an empty, padded or 101-char title and 501-char notes', async () => {
    for (const payload of [
      { title: '', type: 'other' },
      { title: ' RLS test G11 padded ', type: 'other' },
      { title: 'ا'.repeat(101), type: 'other' },
      { title: 'RLS test G11 notes', type: 'other', notes: 'ا'.repeat(501) },
    ]) {
      const { error } = await clientA.from('occasions').insert(payload);
      expect(error?.code).toBe('23514');
    }
  });

  it('G12: an unknown or missing type is rejected; each valid type round-trips with date + notes', async () => {
    const { error: unknown } = await clientA
      .from('occasions')
      .insert({ title: 'RLS test G12 graduation', type: 'graduation' });
    expect(unknown?.code).toBe('23514');

    const { error: missing } = await clientA
      .from('occasions')
      .insert({ title: 'RLS test G12 no type' });
    expect(missing?.code).toBe('23502');

    for (const type of OCCASION_TYPES) {
      const payload = {
        title: `RLS test G12 ${type}`,
        type,
        occasion_date: '2025-07-12',
        notes: 'سطر ١\nسطر ٢',
      };
      const { data, error } = await clientA
        .from('occasions')
        .insert(payload)
        .select('id, title, type, occasion_date, notes')
        .single();
      expect(error).toBeNull();
      created.push(data!.id as string);
      expect(data).toMatchObject(payload);
    }
  });
});
