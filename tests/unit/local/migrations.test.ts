// T008: local schema + migrations (data-model §2, §5).
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LocalStoreError, OPEN_PRAGMAS } from '@/services/local/db';
import { createLocalStore } from '@/services/local/localStore';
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
  expect(tables.map((t) => t.name)).toEqual([
    'deleted_records',
    'meta',
    'occasions',
    'persons',
    'transactions',
  ]);
  await runMigrations(db); // idempotent at latest
  expect(await userVersion(db)).toBe(migrations.length);
  db.close();
});

test('a failing step rolls back, keeps data, and reports upgrade_failed', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  await db.runAsync(
    "INSERT INTO persons (id, name, created_at, updated_at) VALUES ('p1', 'Ali', 'c', 'u')",
  );
  const broken = [...migrations, 'ALTER TABLE persons ADD COLUMN extra TEXT; SELECT * FROM nope;'];

  const error = await runMigrations(db, broken).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('upgrade_failed');

  expect(await userVersion(db)).toBe(migrations.length);
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(persons)');
  expect(cols.map((c) => c.name)).not.toContain('extra');
  expect(await db.getAllAsync('SELECT id FROM persons')).toEqual([{ id: 'p1' }]);
  db.close();
});

// --- transactions table -----------------------------------------------------------------------

const insertTx = (db: ReturnType<typeof openNodeSqliteDb>, id: string, amount: unknown) =>
  db.runAsync(
    `INSERT INTO transactions (id, person_id, direction, amount_minor, transaction_date, created_at, updated_at)
     VALUES (?, 'p1', 'RECEIVED', ?, '2026-12-01', 'c', 'u')`,
    [id, amount as string | number],
  );

test('a function step runs in the same exclusive transaction with the same upgrade_failed mapping', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db, migrations.slice(0, 1));
  const seen: string[] = [];
  const ok = await runMigrations(db, [
    migrations[0],
    async (tx) => {
      await tx.execAsync('CREATE TABLE fn_step (x integer)');
      seen.push('ran');
    },
  ]);
  expect(ok).toBeUndefined();
  expect(seen).toEqual(['ran']);
  expect(await userVersion(db)).toBe(2);

  const db2 = openNodeSqliteDb();
  await runMigrations(db2, migrations.slice(0, 1));
  const error = await runMigrations(db2, [
    migrations[0],
    async (tx) => {
      await tx.execAsync('CREATE TABLE fn_step (x integer)');
      throw new Error('boom');
    },
  ]).catch((e: unknown) => e);
  expect((error as LocalStoreError).category).toBe('upgrade_failed');
  expect(await userVersion(db2)).toBe(1);
  expect(await db2.getAllAsync("SELECT name FROM sqlite_master WHERE name = 'fn_step'")).toEqual(
    [],
  );
  db.close();
  db2.close();
});

test('fresh database has the transactions indexes', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  const indexes = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  expect(indexes.map((i) => i.name)).toEqual(
    expect.arrayContaining([
      'transactions_person_idx',
      'transactions_occasion_idx',
      'transactions_order_idx',
    ]),
  );
  db.close();
});

test.each([0, 1000000001, 1.5, 'abc', '5x'])(
  'local amount CHECK rejects %p, nothing written',
  async (amount) => {
    const db = openNodeSqliteDb();
    await runMigrations(db);
    await expect(insertTx(db, 'bad', amount)).rejects.toThrow(/CHECK/);
    expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([]);
    db.close();
  },
);

test('local amount CHECK accepts 1 and 1000000000', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db);
  await insertTx(db, 'min', 1);
  await insertTx(db, 'max', 1000000000);
  expect(
    await db.getAllAsync('SELECT id, amount_minor FROM transactions ORDER BY amount_minor'),
  ).toEqual([
    { id: 'min', amount_minor: 1 },
    { id: 'max', amount_minor: 1000000000 },
  ]);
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

test('migration 2 deletes records the old delete only hid; a hidden person with transactions keeps the name only', async () => {
  const db = openNodeSqliteDb();
  await runMigrations(db, migrations.slice(0, 1));
  const t = '2026-10-01T10:00:00.000Z';
  await db.execAsync(`
    INSERT INTO persons (id, name, phone, relationship, notes, archived_at, created_at, updated_at) VALUES
      ('p-live', 'Live', '010', NULL, NULL, NULL, '${t}', '${t}'),
      ('p-kept', 'Kept', '011', 'friend', 'secret', '${t}', '${t}', '${t}'),
      ('p-gone', 'Gone', '012', NULL, 'secret', '${t}', '${t}', '${t}');
    INSERT INTO occasions (id, title, type, occasion_date, notes, archived_at, created_at, updated_at) VALUES
      ('o-gone', 'Old wedding', 'wedding', NULL, 'secret', '${t}', '${t}', '${t}');
    INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at) VALUES
      ('t-live', 'p-kept', 'o-gone', 'PAID', 100, '2026-10-01', NULL, NULL, '${t}', '${t}'),
      ('t-gone', 'p-live', NULL, 'PAID', 100, '2026-10-01', 'secret', '${t}', '${t}', '${t}');
  `);

  await runMigrations(db);

  expect(await userVersion(db)).toBe(migrations.length);
  const persons = await db.getAllAsync(
    'SELECT id, name, phone, relationship, notes FROM persons ORDER BY id',
  );
  expect(persons).toEqual([
    { id: 'p-kept', name: 'Kept', phone: null, relationship: null, notes: null },
    { id: 'p-live', name: 'Live', phone: '010', relationship: null, notes: null },
  ]);
  expect(await db.getAllAsync('SELECT id FROM occasions')).toEqual([]);
  const txs = await db.getAllAsync<{ id: string; occasion_id: string | null; updated_at: string }>(
    'SELECT id, occasion_id, updated_at FROM transactions',
  );
  expect(txs).toEqual([{ id: 't-live', occasion_id: null, updated_at: expect.any(String) }]);
  expect(txs[0].updated_at > t).toBe(true); // a merge with an older copy keeps the change
  const marks = await db.getAllAsync('SELECT id, record_table FROM deleted_records ORDER BY id');
  expect(marks).toEqual([
    { id: 'o-gone', record_table: 'occasions' },
    { id: 'p-gone', record_table: 'persons' },
    { id: 't-gone', record_table: 'transactions' },
  ]);
  db.close();
});

test('open pragmas: secure_delete on, so deleted text is overwritten in the file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nuqta-'));
  const file = join(dir, 'secure.db');
  const db = openNodeSqliteDb(file);
  await db.execAsync(OPEN_PRAGMAS);
  expect(await db.getAllAsync('PRAGMA secure_delete')).toEqual([{ secure_delete: 1 }]);
  const store = await createLocalStore(db);
  const secret = 'SECRET-NOTE-' + 'x'.repeat(40);
  await store.writeChange('person', 'create', 'p1', { name: 'Amal', notes: secret });
  await store.writeChange('person', 'create', 'p2', { name: 'Basma', notes: null });
  await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
  const has = () =>
    ['', '-wal']
      .filter((s) => existsSync(file + s))
      .some((s) => readFileSync(file + s).includes(secret));
  expect(has()).toBe(true);
  await store.remove('person', 'p1');
  expect(has()).toBe(false);
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
