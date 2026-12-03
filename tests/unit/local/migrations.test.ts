// T008: local schema + migrations (data-model §2, §5).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LocalStoreError, OPEN_PRAGMAS } from '@/services/local/db';
import { migrations, runMigrations } from '@/services/local/schema';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const userVersion = async (db: ReturnType<typeof openNodeSqliteDb>) =>
  (await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version;

test('fresh database reaches the latest user_version with every table', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  expect(await userVersion(db)).toBe(migrations.length);
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  expect(tables.map((t) => t.name)).toEqual(['meta', 'occasions', 'outbox', 'persons', 'sync_log']);
  await runMigrations(db); // idempotent at latest
  expect(await userVersion(db)).toBe(migrations.length);
  db.close();
});

test('a failing step rolls back, keeps data and outbox, and reports upgrade_failed', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  await db.runAsync(
    "INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at) VALUES ('op1', 'person', 'p1', 'create', '{}', 'pending', 0, 0)",
  );
  const broken = [...migrations, 'ALTER TABLE persons ADD COLUMN extra TEXT; SELECT * FROM nope;'];

  const error = await runMigrations(db, broken).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('upgrade_failed');

  expect(await userVersion(db)).toBe(migrations.length);
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(persons)');
  expect(cols.map((c) => c.name)).not.toContain('extra');
  expect(await db.getAllAsync('SELECT op_id FROM outbox')).toEqual([{ op_id: 'op1' }]);
  db.close();
});

test('sync_log keeps only the newest 200 rows', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  for (let i = 0; i < 205; i++) {
    await db.runAsync(
      "INSERT INTO sync_log (at, op_id, entity, kind, outcome, http_status) VALUES (?, 'o', 'person', 'update', 'confirmed', 200)",
      [i],
    );
  }
  const rows = await db.getAllAsync<{ n: number; first: number }>(
    'SELECT count(*) AS n, min(at) AS first FROM sync_log',
  );
  expect(rows[0]).toEqual({ n: 200, first: 5 });
  db.close();
});

test('open pragmas: WAL journal and foreign keys on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nuqta-'));
  const db = openNodeSqliteDb(join(dir, 'pragmas.db'));
  await db.execAsync(OPEN_PRAGMAS);
  expect(await db.getAllAsync('PRAGMA journal_mode')).toEqual([{ journal_mode: 'wal' }]);
  expect(await db.getAllAsync('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
  expect(await db.getAllAsync('PRAGMA synchronous')).toEqual([{ synchronous: 2 }]); // FULL
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
