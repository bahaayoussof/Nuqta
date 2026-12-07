import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  describeLive,
  disposableUsers,
  liveAnonKey,
  liveUrl,
} from '../../helpers/liveSyncGuarantees';

/**
 * 006 T065: contracts/backend-api.md G18–G23, G25, G26 and C1-live against DEV after migrations
 * 0010/0011. Disposable users only; clients cannot delete rows, so cleanup is `admin.deleteUser`
 * (cascade via profiles), then verified: 0 users, 0 rows. C1-live proves the guarded request shape
 * works on real PostgREST, not that the server enforces it. Run: `npm run test:integration -- -t "0010"`.
 */

type Row = Record<string, unknown> & { id: string };

describeLive(
  'transactions 0010 guarantees G18–G23, G25, G26, C1-live (live, disposable users)',
  () => {
    const { admin, users, disposable } = disposableUsers();
    let a: SupabaseClient;
    let b: SupabaseClient;
    let aId: string;
    const ref: Record<'pA' | 'oA' | 'pArch' | 'oArch' | 'pB' | 'oB', string> = {} as never;

    const mk = async (c: SupabaseClient, table: 'persons' | 'occasions', archive = false) => {
      const fields = table === 'persons' ? { name: 'T 0010' } : { title: 'T 0010', type: 'other' };
      const { data, error } = await c.from(table).insert(fields).select('id').single();
      if (error || !data) throw new Error(`setup ${table}: ${error?.code}`);
      if (archive) {
        const { error: e } = await c
          .from(table)
          .update({ archived_at: new Date().toISOString() })
          .eq('id', data.id);
        if (e) throw new Error(`archive ${table}: ${e.code}`);
      }
      return data.id as string;
    };
    const base = () => ({
      person_id: ref.pA,
      direction: 'RECEIVED',
      amount_minor: 1000,
      transaction_date: '2026-12-07',
    });
    const insert = async (fields: Record<string, unknown> = {}) => {
      const { data, error } = await a
        .from('transactions')
        .insert({ ...base(), ...fields })
        .select('*')
        .single();
      expect(error).toBeNull();
      return data as Row;
    };
    const read = async (id: string) =>
      (await a.from('transactions').select('*').eq('id', id).single()).data as Row;
    const code = async (fields: Record<string, unknown>) =>
      (await a.from('transactions').insert({ ...base(), ...fields })).error?.code;

    beforeAll(async () => {
      a = await disposable();
      b = await disposable();
      aId = users[0]!;
      ref.pA = await mk(a, 'persons');
      ref.oA = await mk(a, 'occasions');
      ref.pArch = await mk(a, 'persons', true);
      ref.oArch = await mk(a, 'occasions', true);
      ref.pB = await mk(b, 'persons');
      ref.oB = await mk(b, 'occasions');
    });

    afterAll(async () => {
      for (const id of users) await admin.auth.admin.deleteUser(id);
      // Cleanup verified: 0 users, 0 rows in all three tables.
      for (const id of users) expect((await admin.auth.admin.getUserById(id)).error).not.toBeNull();
      for (const table of ['transactions', 'persons', 'occasions']) {
        const { count, error } = await admin
          .from(table)
          .select('id', { count: 'exact', head: true })
          .in('user_id', users);
        expect(error).toBeNull();
        expect(count).toBe(0);
      }
    });

    test('G18: own rows only; B cannot see, update or forge; anon gets nothing', async () => {
      const row = await insert({ occasion_id: ref.oA });
      expect(row).toMatchObject({ user_id: aId, version: 1, archived_at: null });
      const { data: own } = await a.from('transactions').select('id, user_id');
      expect(own?.every((r) => r.user_id === aId)).toBe(true);

      expect(
        (await b.from('transactions').select('id').eq('id', row.id).maybeSingle()).data,
      ).toBeNull();
      const { data: updated } = await b
        .from('transactions')
        .update({ amount_minor: 1 })
        .eq('id', row.id)
        .select();
      expect(updated).toEqual([]);
      const forged = await b.from('transactions').insert({ ...base(), user_id: aId });
      expect(forged.error?.code).toBe('42501');

      const anon = createClient(liveUrl, liveAnonKey, { auth: { persistSession: false } });
      expect((await anon.from('transactions').select('id')).data ?? []).toEqual([]);
      expect((await anon.from('transactions').insert(base())).error).not.toBeNull();
      expect(await read(row.id)).toEqual(row);
    });

    test("G19: another user's or a missing person/occasion → 23503 (insert and update)", async () => {
      expect(await code({ person_id: ref.pB })).toBe('23503');
      expect(await code({ occasion_id: ref.oB })).toBe('23503');
      expect(await code({ person_id: randomUUID() })).toBe('23503');
      expect(await code({ occasion_id: randomUUID() })).toBe('23503');

      const row = await insert();
      for (const patch of [{ person_id: ref.pB }, { occasion_id: ref.oB }]) {
        const { error } = await a.from('transactions').update(patch).eq('id', row.id);
        expect(error?.code).toBe('23503');
      }
      expect(await read(row.id)).toEqual(row);
    });

    test('G20: archived own person and occasion are accepted references', async () => {
      const row = await insert({ person_id: ref.pArch, occasion_id: ref.oArch });
      expect(row).toMatchObject({ person_id: ref.pArch, occasion_id: ref.oArch });
      const { data } = await a
        .from('transactions')
        .update({ amount_minor: 2000 })
        .eq('id', row.id)
        .select('person_id, occasion_id, amount_minor');
      expect(data).toEqual([{ person_id: ref.pArch, occasion_id: ref.oArch, amount_minor: 2000 }]);
    });

    test('G21: every update bumps version by 1; client version overwritten', async () => {
      const { id } = await insert();
      await a.from('transactions').update({ amount_minor: 1001 }).eq('id', id);
      expect((await read(id)).version).toBe(2);
      await a.from('transactions').update({ amount_minor: 1002, version: 99 }).eq('id', id);
      expect((await read(id)).version).toBe(3);
    });

    test('G22: archived row cannot be edited, restored or re-archived (no version filter)', async () => {
      const { id } = await insert();
      const { data: archived } = await a
        .from('transactions')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', id)
        .select('id');
      expect(archived).toHaveLength(1);
      const before = await read(id);
      for (const patch of [
        { amount_minor: 5 },
        { archived_at: null },
        { archived_at: new Date().toISOString() },
        { last_op_id: randomUUID() },
      ]) {
        const { data, error } = await a.from('transactions').update(patch).eq('id', id).select();
        expect(error).toBeNull();
        expect(data).toEqual([]);
      }
      expect(await read(id)).toEqual(before);
    });

    test('G23: client delete affects 0 rows', async () => {
      const row = await insert();
      const { data, error } = await a.from('transactions').delete().eq('id', row.id).select();
      expect(error).toBeNull();
      expect(data).toEqual([]);
      expect(await read(row.id)).toEqual(row);
    });

    test('G25: amount, direction and note checks → 23514; bounds accepted', async () => {
      for (const fields of [
        { amount_minor: 0 },
        { amount_minor: 1_000_000_001 },
        { direction: 'GIFT' },
        { note: '' },
        { note: ' padded ' },
        { note: 'ا'.repeat(501) },
      ]) {
        expect(await code(fields)).toBe('23514');
      }
      for (const fields of [
        { amount_minor: 1, direction: 'PAID' },
        { amount_minor: 1_000_000_000, note: 'ا'.repeat(500) },
      ]) {
        expect(await code(fields)).toBeUndefined();
      }
    });

    test('G26: duplicate client id → 23505; lost-response retry leaves one row', async () => {
      const id = randomUUID();
      const row = await insert({ id });
      expect(await code({ id, amount_minor: 7 })).toBe('23505');
      const { data } = await a.from('transactions').select('*').eq('id', id);
      expect(data).toEqual([row]);
    });

    test('C1-live: stale version → 0 rows; current version → 1 row, version + 1', async () => {
      const { id } = await insert();
      const guarded = (version: number, amount: number) =>
        a
          .from('transactions')
          .update({ amount_minor: amount, last_op_id: randomUUID() })
          .eq('id', id)
          .eq('version', version)
          .is('archived_at', null)
          .select('version, amount_minor');
      const { data: ok } = await guarded(1, 1111);
      expect(ok).toEqual([{ version: 2, amount_minor: 1111 }]);
      const { data: stale, error } = await guarded(1, 2222);
      expect(error).toBeNull();
      expect(stale).toEqual([]);
      expect(await read(id)).toMatchObject({ version: 2, amount_minor: 1111 });
    });
  },
);
