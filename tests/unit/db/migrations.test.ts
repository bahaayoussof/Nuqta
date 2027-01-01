// T008: local schema + migrations (data-model §2, §5).
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LocalStoreError, OPEN_PRAGMAS } from '@/services/db/db';
import { createLocalStore } from '@/services/db/localStore';
import { migrations, runMigrations, SCHEMA_VERSION } from '@/services/db/schema';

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
  // Schema 3 (M5): a transaction needs its person.
  await insertPerson(db, 'p1', 'Ali');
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

// --- migration 3: foreign keys and the limits (audit M5, L1, L9) --------------------------------

const T = '2026-10-01T10:00:00.000Z';

/** A schema-2 store: migrations 1–2 applied, nothing of migration 3 yet. */
async function schema2Db() {
  const db = openNodeSqliteDb();
  await runMigrations(db, migrations.slice(0, 2));
  return db;
}

const insertPerson = (db: ReturnType<typeof openNodeSqliteDb>, id: string, name: string) =>
  db.runAsync(
    `INSERT INTO persons (id, name, phone, relationship, notes, archived_at, created_at, updated_at)
     VALUES (?, ?, NULL, NULL, NULL, NULL, ?, ?)`,
    [id, name, T, T],
  );

const insertTxAt2 = (
  db: ReturnType<typeof openNodeSqliteDb>,
  id: string,
  personId: string,
  occasionId: string | null,
) =>
  db.runAsync(
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
       transaction_date, note, archived_at, created_at, updated_at)
     VALUES (?, ?, ?, 'RECEIVED', 100, '2026-10-01', NULL, NULL, ?, ?)`,
    [id, personId, occasionId, T, T],
  );

test('migration 3 refuses a store with orphaned references instead of losing data', async () => {
  const db = await schema2Db();
  await insertPerson(db, 'p1', 'Ali');
  await insertTxAt2(db, 't-orphan', 'ghost', null);

  const error = await runMigrations(db).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('orphaned_references');

  // The store is left at schema 2 with its rows intact, for the user to fix or restore.
  expect(await userVersion(db)).toBe(2);
  expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([{ id: 't-orphan' }]);
  expect(await db.getAllAsync('SELECT id FROM persons')).toEqual([{ id: 'p1' }]);
  db.close();
});

test('migration 3 refuses a store with a row that breaks the limits', async () => {
  const db = await schema2Db();
  await insertPerson(db, 'p1', ''); // an empty name: the forms never allow it

  const error = await runMigrations(db).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('invalid_data');

  expect(await userVersion(db)).toBe(2);
  expect(await db.getAllAsync('SELECT id FROM persons')).toEqual([{ id: 'p1' }]);
  db.close();
});

test('a clean store migrates to schema 3 with the foreign keys and CHECKs in place', async () => {
  const db = await schema2Db();
  await insertPerson(db, 'p1', 'Ali');
  await db.runAsync(
    `INSERT INTO occasions (id, title, type, occasion_date, notes, archived_at, created_at, updated_at)
     VALUES ('o1', 'Wedding', 'wedding', '2026-09-01', NULL, NULL, ?, ?)`,
    [T, T],
  );
  await insertTxAt2(db, 't1', 'p1', 'o1');

  await runMigrations(db);

  expect(await userVersion(db)).toBe(SCHEMA_VERSION);
  // The rows survived the rebuild.
  expect(await db.getAllAsync('SELECT id FROM persons')).toEqual([{ id: 'p1' }]);
  expect(await db.getAllAsync('SELECT id, person_id, occasion_id FROM transactions')).toEqual([
    { id: 't1', person_id: 'p1', occasion_id: 'o1' },
  ]);
  // The foreign keys are on the rebuilt table.
  const fks = await db.getAllAsync<{ table: string }>('PRAGMA foreign_key_list(transactions)');
  expect(fks.map((f) => f.table).sort()).toEqual(['occasions', 'persons']);
  // The CHECKs hold: an empty name and a zero amount are refused, nothing written.
  await expect(insertPerson(db, 'p2', '')).rejects.toThrow(/CHECK/);
  await expect(
    db.runAsync(
      `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
         transaction_date, note, archived_at, created_at, updated_at)
       VALUES ('t2', 'p1', NULL, 'RECEIVED', 0, '2026-10-01', NULL, NULL, ?, ?)`,
      [T, T],
    ),
  ).rejects.toThrow(/CHECK/);
  expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([{ id: 't1' }]);
  // And the foreign key itself: a transaction for a missing person is refused.
  await db.execAsync('PRAGMA foreign_keys = ON');
  await expect(
    db.runAsync(
      `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
         transaction_date, note, archived_at, created_at, updated_at)
       VALUES ('t3', 'ghost', NULL, 'RECEIVED', 100, '2026-10-01', NULL, NULL, ?, ?)`,
      [T, T],
    ),
  ).rejects.toThrow(/FOREIGN KEY/);
  expect(await db.getAllAsync('SELECT id FROM transactions')).toEqual([{ id: 't1' }]);
  db.close();
});

// --- migration 5: no occasion type (Zaki, Jan 1) ------------------------------------------------

test('migration 5 drops the occasion type and keeps every row, link, index and limit', async () => {
  const db = openNodeSqliteDb();
  await db.execAsync(OPEN_PRAGMAS); // foreign keys on, as the app opens it
  await runMigrations(db, migrations.slice(0, 4)); // what 1.1.0 left on a phone
  await insertPerson(db, 'p1', 'Ali');
  await db.runAsync(
    `INSERT INTO occasions (id, title, title_norm, type, occasion_date, notes, archived_at,
       created_at, updated_at)
     VALUES ('o1', 'فرح أحمد', 'فرح احمد', 'wedding', '2026-09-01', 'note', NULL, ?, ?),
            ('o2', 'سبوع', 'سبوع', 'newborn', NULL, NULL, NULL, ?, ?)`,
    [T, T, T, T],
  );
  await insertTxAt2(db, 't1', 'p1', 'o1');
  const occasions = () =>
    db.getAllAsync(
      `SELECT id, title, title_norm, occasion_date, notes, archived_at, created_at, updated_at
       FROM occasions ORDER BY id`,
    );
  const indexes = () =>
    db.getAllAsync(
      "SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' ORDER BY tbl_name, name",
    );
  const before = { occasions: await occasions(), indexes: await indexes() };

  await runMigrations(db, migrations.slice(0, 5));

  expect(await userVersion(db)).toBe(5);
  const columns = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM pragma_table_info('occasions')",
  );
  expect(columns.map((c) => c.name)).not.toContain('type');
  // The stamps too, so the next merge sees nothing as changed.
  expect({ occasions: await occasions(), indexes: await indexes() }).toEqual(before);
  expect(await db.getAllAsync('SELECT id, occasion_id FROM transactions')).toEqual([
    { id: 't1', occasion_id: 'o1' },
  ]);
  expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  await expect(
    db.runAsync("UPDATE transactions SET occasion_id = 'ghost' WHERE id = 't1'"),
  ).rejects.toThrow(/FOREIGN KEY/);
  await expect(db.runAsync("UPDATE occasions SET title = '' WHERE id = 'o1'")).rejects.toThrow(
    /CHECK/,
  );
  db.close();
});

// --- migration 6: indexes for big notebooks (audit Jan 1) ---------------------------------------

test('migration 6 only adds indexes: every row and stamp stays, the sums read the index alone', async () => {
  const db = openNodeSqliteDb();
  await db.execAsync(OPEN_PRAGMAS);
  await runMigrations(db, migrations.slice(0, 5)); // what 1.2.0 before this change leaves
  await insertPerson(db, 'p1', 'Ali');
  await db.runAsync(
    `INSERT INTO occasions (id, title, title_norm, occasion_date, notes, archived_at,
       created_at, updated_at)
     VALUES ('o1', 'فرح أحمد', 'فرح احمد', '2026-09-01', NULL, NULL, ?, ?)`,
    [T, T],
  );
  await insertTxAt2(db, 't1', 'p1', 'o1');
  const rows = async () => ({
    persons: await db.getAllAsync('SELECT * FROM persons ORDER BY id'),
    occasions: await db.getAllAsync('SELECT * FROM occasions ORDER BY id'),
    transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
  });
  const before = await rows();

  await runMigrations(db);

  expect(await userVersion(db)).toBe(6);
  expect(SCHEMA_VERSION).toBe(6);
  expect(await rows()).toEqual(before);
  const columns = async (index: string) =>
    (await db.getAllAsync<{ name: string }>('SELECT name FROM pragma_index_info(?)', [index])).map(
      (c) => c.name,
    );
  expect(await columns('transactions_person_idx')).toEqual([
    'person_id',
    'direction',
    'amount_minor',
    'archived_at',
  ]);
  expect(await columns('transactions_occasion_idx')).toEqual([
    'occasion_id',
    'transaction_date',
    'created_at',
    'id',
    'amount_minor',
    'archived_at',
  ]);
  expect(await columns('persons_name_idx')).toEqual(['name_norm', 'name', 'id']);
  const plan = async (sql: string) =>
    (await db.getAllAsync<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`))
      .map((r) => r.detail)
      .join(' | ');
  // A balance and an occasion's total never read the transactions' rows.
  expect(
    await plan(
      `SELECT person_id, sum(CASE WHEN direction = 'RECEIVED' THEN amount_minor ELSE 0 END)
         FROM transactions WHERE archived_at IS NULL GROUP BY person_id`,
    ),
  ).toMatch(/COVERING INDEX transactions_person_idx/);
  expect(
    await plan(
      `SELECT occasion_id, count(*), sum(amount_minor) FROM transactions
        WHERE archived_at IS NULL AND occasion_id IN ('o1') GROUP BY occasion_id`,
    ),
  ).toMatch(/COVERING INDEX transactions_occasion_idx/);
  expect(await db.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  db.close();
});
