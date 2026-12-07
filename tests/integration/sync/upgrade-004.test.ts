// 005 T018 (FR-025a–e, SC-007): upgrading a realistic Feature 004 store to schema v2 keeps every
// queued op byte-for-byte, the numbering high-water mark and all other content; a failure or a
// kill leaves the store fully v1 or fully v2.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AppState } from 'react-native';

import { createAccountStore } from '@/services/local/accountStore';
import { type Db, LocalStoreError, type SqlParam } from '@/services/local/db';
import { migrations, runMigrations } from '@/services/local/schema';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';
import {
  buildStore004,
  createStore004,
  FIXTURE_OWNER,
  snapshotStore,
  type StoreSnapshot,
} from '../../helpers/store004Fixture';

const mockRequests: string[] = [];

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        mockRequests.push(table);
        const backend = table === 'occasions' ? occasions : persons;
        const builder = backend.supabase.from(table);
        return {
          ...builder,
          select: builder.select,
          insert: (payload: { id: string }) => {
            mockRequests.push(`insert ${payload.id}`);
            return builder.insert(payload);
          },
          update: builder.update,
        };
      },
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'f0f0f0f0-0000-4000-8000-000000000004' } } },
          error: null,
        }),
      },
    },
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const fresh = () => mkdtempSync(join(tmpdir(), 'nuqta-up004-'));

async function fixture(variant: 'default' | 'paused' | 'deletion_pending' = 'default') {
  const file = join(fresh(), 'store.db');
  await buildStore004(file, { variant });
  return file;
}

async function snapshotOf(file: string): Promise<StoreSnapshot> {
  const db = openNodeSqliteDb(file);
  try {
    return await snapshotStore(db);
  } finally {
    db.close();
  }
}

const seqOf = (s: StoreSnapshot) =>
  (s.sqlite_sequence as { name: string; seq: number }[]).find((r) => r.name === 'outbox')?.seq ?? 0;

/** Records every statement migration 2 runs (for replay in a child process). */
function recording(tx: Db, log: { kind: string; sql: string; params: SqlParam[] }[]): Db {
  return {
    execAsync: (sql) => (log.push({ kind: 'exec', sql, params: [] }), tx.execAsync(sql)),
    runAsync: (sql, params = []) => (log.push({ kind: 'run', sql, params }), tx.runAsync(sql, params)),
    getAllAsync: (sql, params = []) => (log.push({ kind: 'all', sql, params }), tx.getAllAsync(sql, params)),
    withExclusiveTransactionAsync: tx.withExclusiveTransactionAsync,
  };
}

test.each(['default', 'paused', 'deletion_pending'] as const)(
  '%s 004 store → v2: outbox identical (every column, order), sequence kept, other tables equal',
  async (variant) => {
    const file = await fixture(variant);
    const before = await snapshotOf(file);
    expect(before.user_version).toBe(1);
    expect(before.tables.outbox.length).toBeGreaterThan(15);

    const db = openNodeSqliteDb(file);
    await runMigrations(db);
    const after = await snapshotStore(db);

    expect(after.user_version).toBe(2);
    expect(after.tables.outbox).toEqual(before.tables.outbox);
    expect(seqOf(after)).toBeGreaterThanOrEqual(seqOf(before));
    for (const t of ['persons', 'occasions', 'meta', 'sync_log']) {
      expect(after.tables[t]).toEqual(before.tables[t]);
    }
    expect(after.tables.transactions).toEqual([]);

    // Constraints and defaults carried over.
    const [one] = before.tables.outbox as { op_id: string }[];
    await expect(
      db.runAsync(
        "INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at) VALUES (?, 'person', 'x', 'create', '{}', 'pending', 0, 0)",
        [one.op_id],
      ),
    ).rejects.toThrow(/UNIQUE/);
    await expect(
      db.runAsync(
        "INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at) VALUES ('k', 'person', 'x', 'remove', '{}', 'pending', 0, 0)",
      ),
    ).rejects.toThrow(/CHECK/);
    await expect(
      db.runAsync(
        "INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at) VALUES ('s', 'person', 'x', 'create', '{}', 'done', 0, 0)",
      ),
    ).rejects.toThrow(/CHECK/);
    const { lastInsertRowId } = await db.runAsync(
      "INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at) VALUES ('new', 'transaction', 'x', 'create', '{}', 'pending', 0, 0)",
    );
    expect(lastInsertRowId).toBeGreaterThan(seqOf(before)); // above every number ever issued
    expect(
      await db.getAllAsync<{ attempts: number }>("SELECT attempts FROM outbox WHERE op_id = 'new'"),
    ).toEqual([{ attempts: 0 }]);
    expect(
      await db.getAllAsync("SELECT name FROM sqlite_master WHERE name = 'outbox_entity_seq_idx'"),
    ).toHaveLength(1);
    db.close();
  },
);

test('sequence high-water mark above every live op (confirmed ops left gaps) survives', async () => {
  const before = await snapshotOf(await fixture());
  const maxLive = Math.max(...(before.tables.outbox as { seq: number }[]).map((o) => o.seq));
  const minLive = Math.min(...(before.tables.outbox as { seq: number }[]).map((o) => o.seq));
  expect(minLive).toBeGreaterThan(1); // confirmed ops 1..3 are gone
  expect(seqOf(before)).toBeGreaterThanOrEqual(maxLive);
});

test('a failure inside the step → user_version 1, content unchanged, upgrade_failed', async () => {
  const file = await fixture();
  const before = await snapshotOf(file);
  const db = openNodeSqliteDb(file);
  const step2 = migrations[1] as (tx: Db) => Promise<void>;
  const error = await runMigrations(db, [
    migrations[0],
    async (tx) => {
      await step2(tx);
      throw new Error('forced failure after the rebuild');
    },
  ]).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('upgrade_failed');
  expect(await snapshotStore(db)).toEqual(before);
  db.close();
});

test.each([
  ['before', 1],
  ['after', 2],
] as const)('SIGKILL %s COMMIT → store fully v%i', async (mode, version) => {
  const file = await fixture();
  const before = await snapshotOf(file);

  // Record the statements the real step runs, on a copy.
  const probe = join(fresh(), 'probe.db');
  copyFileSync(file, probe);
  const log: { kind: string; sql: string; params: SqlParam[] }[] = [];
  const probeDb = openNodeSqliteDb(probe);
  await probeDb.withExclusiveTransactionAsync((tx) =>
    (migrations[1] as (tx: Db) => Promise<void>)(recording(tx, log)),
  );
  probeDb.close();

  const child = spawnSync(
    process.execPath,
    ['--no-warnings', join(__dirname, '../../helpers/killDuringUpgrade.js'), file, mode],
    { input: JSON.stringify(log) },
  );
  // POSIX reports the signal; Windows terminates the process with a non-zero status instead.
  expect(String(child.stdout)).toContain('KILLING');
  expect(child.signal === 'SIGKILL' || (child.status !== 0 && child.status !== null)).toBe(true);

  const after = await snapshotOf(file);
  expect(after.user_version).toBe(version);
  if (version === 1) {
    expect(after).toEqual(before);
  } else {
    expect(after.tables.outbox).toEqual(before.tables.outbox);
    expect(after.tables.transactions).toEqual([]);
    expect(seqOf(after)).toBeGreaterThanOrEqual(seqOf(before));
  }
});

test('after the upgrade the engine sends the preserved ops exactly once, in original order', async () => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
  fakePersons.reset();
  fakeOccasions.reset();
  fakePersons.signInAs(FIXTURE_OWNER);
  fakeOccasions.signInAs(FIXTURE_OWNER);
  const file = join(fresh(), 'small.db');
  const v1 = openNodeSqliteDb(file);
  const s1 = await createStore004(v1, FIXTURE_OWNER);
  const ids = [
    'aaaaaaaa-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000002',
    'aaaaaaaa-0000-4000-8000-000000000003',
  ];
  await s1.writeChange('person', 'create', ids[0], { name: 'A', phone: null, relationship: null, notes: null });
  await s1.writeChange('occasion', 'create', ids[1], { title: 'O', type: 'wedding', occasion_date: null, notes: null });
  await s1.writeChange('person', 'create', ids[2], { name: 'C', phone: null, relationship: null, notes: null });
  v1.close();

  const db = openNodeSqliteDb(file);
  const store = await createAccountStore(db, FIXTURE_OWNER); // runs migration 2
  expect((await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version).toBe(2);
  mockRequests.length = 0;
  const engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle();
  engine.stop();

  expect(mockRequests.filter((r) => r.startsWith('insert'))).toEqual(ids.map((id) => `insert ${id}`));
  // 006 lifted the 005 hold: the pull reads `transactions` too; nothing else is inserted (above).
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  db.close();
});
