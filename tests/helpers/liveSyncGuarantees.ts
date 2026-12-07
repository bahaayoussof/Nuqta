import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * T053: backend-api.md G1–G8 + G10 (migration 0008: client ids, server-owned `version`,
 * `last_op_id`) against the live DEV project. Two disposable users per suite, never the standing
 * A/B users: client rows cannot be deleted, so cleanup is `admin.deleteUser` (cascade via
 * profiles). Needs SUPABASE_SECRET_KEY (`.env.admin.local`); skipped without it.
 * Run alone: `npm run test:integration -- -t "0008"`.
 */

function adminKey() {
  try {
    return parseEnv(readFileSync(`${process.cwd()}/.env.admin.local`, 'utf8')).SUPABASE_SECRET_KEY;
  } catch {
    return undefined;
  }
}

type Table = 'persons' | 'occasions';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const secretKey = process.env.SUPABASE_SECRET_KEY ?? adminKey() ?? '';
export const liveUrl = url;
export const liveAnonKey = anonKey;
export const describeLive = url && anonKey && secretKey ? describe : describe.skip;

/** Disposable users with a profile (app's first sign-in); `users` collects ids for cleanup. */
export function disposableUsers() {
  const admin = createClient(url || 'http://skipped', secretKey || 'skipped', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const users: string[] = [];
  async function disposable() {
    const email = `disposable-${randomUUID()}@nuqta-test.invalid`;
    const password = randomBytes(24).toString('hex');
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    users.push(data.user.id);
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);
    const { error: profileError } = await client
      .from('profiles')
      .upsert({ id: data.user.id, email, display_name: email }, { onConflict: 'id' });
    if (profileError) throw new Error(`profile failed: ${profileError.message}`);
    return client;
  }
  return { admin, users, disposable };
}

export function describeSyncGuarantees(table: Table, base: Record<string, string>) {
  const label = Object.keys(base)[0]!; // `name` / `title`

  describeLive(`${table} 0008 sync guarantees G1–G8, G10 (live, disposable users)`, () => {
    const { admin, users, disposable } = disposableUsers();
    let a: SupabaseClient;
    let b: SupabaseClient;

    const read = async (id: string) =>
      (await a.from(table).select('*').eq('id', id).single()).data as Record<string, unknown>;
    const insert = async (fields: Record<string, unknown> = {}) => {
      const { data, error } = await a
        .from(table)
        .insert({ ...base, ...fields })
        .select('*')
        .single();
      expect(error).toBeNull();
      return data as Record<string, unknown> & { id: string };
    };

    beforeAll(async () => {
      a = await disposable();
      b = await disposable();
    });

    afterAll(async () => {
      for (const id of users) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    });

    test('G1–G3: client id insert; duplicate → 23505, row unchanged and readable', async () => {
      const id = randomUUID();
      const row = await insert({ id });
      expect(row).toMatchObject({ id, version: 1, last_op_id: null });

      const { error } = await a.from(table).insert({ ...base, id, [label]: 'G2 dup' });
      expect(error?.code).toBe('23505');
      expect(await read(id)).toMatchObject({ id, [label]: base[label], version: 1 });
    });

    test('G4: every update bumps version by exactly 1, client version ignored', async () => {
      const { id } = await insert();
      await a
        .from(table)
        .update({ [label]: 'G4 one' })
        .eq('id', id);
      expect((await read(id)).version).toBe(2);
      await a
        .from(table)
        .update({ [label]: 'G4 two', version: 99 })
        .eq('id', id);
      expect((await read(id)).version).toBe(3);
    });

    test('G5: stale version → 0 rows, no error, row unchanged', async () => {
      const { id } = await insert();
      await a
        .from(table)
        .update({ [label]: 'G5 fresh' })
        .eq('id', id);
      const { data, error, status } = await a
        .from(table)
        .update({ [label]: 'G5 stale' })
        .eq('id', id)
        .eq('version', 1)
        .select();
      expect(error).toBeNull();
      expect(status).toBe(200);
      expect(data).toEqual([]);
      expect(await read(id)).toMatchObject({ [label]: 'G5 fresh', version: 2 });
    });

    test('G6: last_op_id is stored and readable by the owner', async () => {
      const { id } = await insert();
      const op = randomUUID();
      await a.from(table).update({ last_op_id: op }).eq('id', id);
      expect((await read(id)).last_op_id).toBe(op);
    });

    test('G7: archived rows stay non-updatable, incl. last_op_id', async () => {
      const { id } = await insert();
      await a.from(table).update({ archived_at: new Date().toISOString() }).eq('id', id);
      const before = await read(id);
      const { data } = await a
        .from(table)
        .update({ last_op_id: randomUUID() })
        .eq('id', id)
        .select();
      expect(data).toEqual([]);
      expect(await read(id)).toEqual(before);
    });

    test("G8: B cannot see, update or insert over A's row by its id", async () => {
      const row = await insert({ id: randomUUID() });
      const { data: seen } = await b.from(table).select('id').eq('id', row.id).maybeSingle();
      expect(seen).toBeNull();
      const { data: updated } = await b
        .from(table)
        .update({ [label]: 'G8 hijack', last_op_id: randomUUID() })
        .eq('id', row.id)
        .select();
      expect(updated).toEqual([]);
      const { error } = await b.from(table).insert({ ...base, id: row.id, [label]: 'G8 forged' });
      expect(error).not.toBeNull();
      expect(await read(row.id)).toEqual(row);
    });

    test('G10: old-build writes (no id, no last_op_id) still work', async () => {
      const row = await insert();
      expect(row.id).toEqual(expect.any(String));
      expect(row.version).toBe(1);
      const { data, error } = await a
        .from(table)
        .update({ [label]: 'G10 old' })
        .eq('id', row.id)
        .select('*')
        .single();
      expect(error).toBeNull();
      expect(data).toMatchObject({ [label]: 'G10 old', version: 2, last_op_id: null });
    });
  });
}
