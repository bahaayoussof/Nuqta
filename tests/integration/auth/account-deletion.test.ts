import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { createClient } from '@supabase/supabase-js';

/**
 * T065: backend-api.md G11–G17 against the real `delete-account` function, with disposable users
 * only (never the standing T015 A/B users). Needs SUPABASE_SECRET_KEY from `.env.admin.local`.
 *
 * G17: a real `deleteUser` failure cannot be forced from outside, so the record it leaves behind is
 * written directly and aged past the attempt window. Skipped without the env.
 */

function adminKey() {
  try {
    return parseEnv(readFileSync(`${process.cwd()}/.env.admin.local`, 'utf8')).SUPABASE_SECRET_KEY;
  } catch {
    return undefined; // Missing file: the suite skips itself.
  }
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY ?? adminKey() ?? '';
const describeIfConfigured = url && anonKey && secretKey ? describe : describe.skip;

type Answer = { status: number; body: Record<string, unknown> };

async function call(payload: unknown, token: string = anonKey): Promise<Answer> {
  const response = await fetch(`${url}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

function newRequest() {
  const secret = randomBytes(32).toString('hex');
  return {
    request_id: randomUUID(),
    secret,
    verifier: createHash('sha256').update(secret).digest('hex'),
  };
}
const sendDelete = (r: ReturnType<typeof newRequest>, token: string) =>
  call({ op: 'delete', request_id: r.request_id, verifier: r.verifier }, token);
const askStatus = async (r: { request_id: string; secret: string }) =>
  (await call({ op: 'status', request_id: r.request_id, secret: r.secret })).body.status;

describeIfConfigured('delete-account §B5 (live, disposable users)', () => {
  const admin = createClient(url || 'http://skipped', secretKey || 'skipped', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const created: string[] = [];
  const requests: string[] = [];

  async function disposableUser() {
    const email = `disposable-${randomUUID()}@nuqta-test.invalid`;
    const password = randomBytes(24).toString('hex');
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    created.push(data.user.id);
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError || !signedIn.session) throw new Error(`sign-in failed: ${signInError?.message}`);
    return { id: data.user.id, token: signedIn.session.access_token, client };
  }
  const exists = async (id: string) => !(await admin.auth.admin.getUserById(id)).error;
  const row = async (requestId: string) =>
    (await admin.from('account_deletions').select('*').eq('request_id', requestId).single()).data;

  afterAll(async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    if (requests.length) await admin.from('account_deletions').delete().in('request_id', requests);
  });

  test('G11: anon and authenticated cannot touch the table', async () => {
    const user = await disposableUser();
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    const probe = { request_id: randomUUID(), verifier_hash: 'x' };
    for (const client of [anon, user.client]) {
      expect((await client.from('account_deletions').select('*')).error?.code).toBe('42501');
      expect((await client.from('account_deletions').insert(probe)).error?.code).toBe('42501');
      expect(
        (await client.from('account_deletions').update({ verifier_hash: 'y' }).eq('verifier_hash', 'x'))
          .error?.code,
      ).toBe('42501');
      expect(
        (await client.from('account_deletions').delete().eq('verifier_hash', 'x')).error?.code,
      ).toBe('42501');
    }
  });

  test('status cannot delete: a real session JWT on status leaves the user intact', async () => {
    const user = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);
    await expect(
      call({ op: 'status', request_id: r.request_id, secret: r.secret }, user.token),
    ).resolves.toEqual({ status: 200, body: { status: 'unknown' } });
    expect(await exists(user.id)).toBe(true);
    expect(await row(r.request_id)).toBeNull();
  });

  test('invalid input never deletes: no op, bad shape, unknown op → 400', async () => {
    const user = await disposableUser();
    const r = newRequest();
    for (const payload of [
      {},
      { op: 'delete' },
      { op: 'delete', request_id: 'nope', verifier: r.verifier },
      { op: 'delete', request_id: r.request_id, verifier: 'short' },
      { op: 'status', request_id: r.request_id },
      { op: 'purge', request_id: r.request_id, verifier: r.verifier },
    ]) {
      expect((await call(payload, user.token)).status).toBe(400);
    }
    expect(await exists(user.id)).toBe(true);
  });

  test('delete without a user JWT → 401, nothing recorded', async () => {
    const r = newRequest();
    requests.push(r.request_id);
    for (const token of [anonKey, 'garbage']) {
      expect((await sendDelete(r, token)).status).toBe(401);
    }
    expect(await row(r.request_id)).toBeNull();
  });

  test('G12 + G13 + G16: one deletion, row survives, status completed with the anon key', async () => {
    const user = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);

    await expect(sendDelete(r, user.token)).resolves.toEqual({
      status: 200,
      body: { deleted: true },
    });
    expect(await exists(user.id)).toBe(false);
    const after = await row(r.request_id);
    expect(after).toMatchObject({ user_id: null, verifier_hash: r.verifier });
    expect(after.completed_at).not.toBeNull();

    expect((await sendDelete(r, user.token)).status).toBe(401);
    await expect(askStatus(r)).resolves.toBe('completed');
  });

  test('006 G24: deletion cascades persons, occasions and transactions (incl. archived refs)', async () => {
    const user = await disposableUser();
    const c = user.client;
    const one = async (table: string, fields: Record<string, unknown>) => {
      const { data, error } = await c.from(table).insert(fields).select('id').single();
      if (error || !data) throw new Error(`setup ${table}: ${error?.code}`);
      return data.id as string;
    };
    const archive = async (table: string, id: string) => {
      const { error } = await c
        .from(table)
        .update({ archived_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error(`archive ${table}: ${error.code}`);
    };
    const { error: profileError } = await c
      .from('profiles')
      .upsert({ id: user.id, email: 'g24@nuqta-test.invalid', display_name: 'G24' }, { onConflict: 'id' });
    expect(profileError).toBeNull();
    const person = await one('persons', { name: 'G24' });
    const occasion = await one('occasions', { title: 'G24', type: 'other' });
    const oldPerson = await one('persons', { name: 'G24 archived' });
    const oldOccasion = await one('occasions', { title: 'G24 archived', type: 'other' });
    await archive('persons', oldPerson);
    await archive('occasions', oldOccasion);
    const tx = { direction: 'PAID', amount_minor: 100, transaction_date: '2026-12-07' };
    await one('transactions', { ...tx, person_id: person, occasion_id: occasion });
    await one('transactions', { ...tx, person_id: oldPerson });
    await one('transactions', { ...tx, person_id: person, occasion_id: oldOccasion });

    const r = newRequest();
    requests.push(r.request_id);
    await expect(sendDelete(r, user.token)).resolves.toEqual({ status: 200, body: { deleted: true } });
    expect(await exists(user.id)).toBe(false);
    for (const table of ['transactions', 'persons', 'occasions']) {
      const { count } = await admin
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id);
      expect(count).toBe(0);
    }
  });

  test('G14: another account\'s request_id → 409, that row and account unchanged', async () => {
    const owner = await disposableUser();
    const other = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);
    await admin
      .from('account_deletions')
      .insert({ request_id: r.request_id, user_id: owner.id, verifier_hash: r.verifier });
    const before = await row(r.request_id);

    expect((await sendDelete(r, other.token)).status).toBe(409);
    expect(await exists(other.id)).toBe(true);
    expect(await exists(owner.id)).toBe(true);
    expect(await row(r.request_id)).toEqual(before);
  });

  test('G15: wrong secret, random id, foreign id are all the same unknown', async () => {
    const owner = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);
    await admin.from('account_deletions').insert({
      request_id: r.request_id,
      user_id: owner.id,
      verifier_hash: r.verifier,
      requested_at: new Date(0).toISOString(),
    });
    const foreign = newRequest();

    const answers = await Promise.all([
      call({ op: 'status', request_id: r.request_id, secret: foreign.secret }),
      call({ op: 'status', request_id: foreign.request_id, secret: foreign.secret }),
      call({ op: 'status', request_id: foreign.request_id, secret: r.secret }),
    ]);
    for (const answer of answers) {
      expect(answer).toEqual({ status: 200, body: { status: 'unknown' } });
    }
  });

  test('G17 + race: a live account is unknown during the attempt window, then not_completed', async () => {
    const user = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);
    await admin
      .from('account_deletions')
      .insert({ request_id: r.request_id, user_id: user.id, verifier_hash: r.verifier });
    await expect(askStatus(r)).resolves.toBe('unknown');

    await admin
      .from('account_deletions')
      .update({ requested_at: new Date(Date.now() - 8 * 60 * 1000).toISOString() })
      .eq('request_id', r.request_id);
    await expect(askStatus(r)).resolves.toBe('not_completed');
    expect(await exists(user.id)).toBe(true);
  });

  test('status writes nothing', async () => {
    const user = await disposableUser();
    const r = newRequest();
    requests.push(r.request_id);
    await admin
      .from('account_deletions')
      .insert({ request_id: r.request_id, user_id: user.id, verifier_hash: r.verifier });
    const before = await row(r.request_id);
    await askStatus(r);
    await askStatus({ request_id: r.request_id, secret: 'a'.repeat(64) });
    expect(await row(r.request_id)).toEqual(before);
  });
});
