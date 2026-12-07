/**
 * 005 T004 (FR-025m tests, research R14): a realistic Feature 004 store — a real WAL file built
 * with migration 1 only and the 004 `accountStore` API (persons/occasions; v1 outbox CHECK). Never
 * a real user's or test account's device store. Test files declare the usual mocks (`expo-crypto`,
 * AsyncStorage, `supabaseClient`) before calling it.
 */
import { randomUUID } from 'node:crypto';

import type { AccountStore, ServerRow, SyncErrorCategory } from '@/services/local/accountStore';
import { type Db, OPEN_PRAGMAS } from '@/services/local/db';

import { type NodeSqliteDb, openNodeSqliteDb } from './nodeSqliteDb';

export const FIXTURE_OWNER = 'f0f0f0f0-0000-4000-8000-000000000004';

export const ERROR_CATEGORIES: SyncErrorCategory[] = [
  'network',
  'timeout',
  'server_error',
  'rate_limited',
  'validation',
  'forbidden',
  'conflict',
  'archived_remotely',
  'not_found',
  'auth_required',
  'unknown_error',
];

export type Store004Variant = 'default' | 'paused' | 'deletion_pending';

/** `createAccountStore` as the 004 build ran it: migrations limited to step 1 (v1 schema). */
export function createStore004(db: Db, userId: string): Promise<AccountStore> {
  let create!: (d: Db, u: string) => Promise<AccountStore>;
  jest.isolateModules(() => {
    jest.doMock('@/services/local/schema', () => {
      const actual = jest.requireActual('@/services/local/schema');
      return {
        ...actual,
        runMigrations: (d: Db) => actual.runMigrations(d, actual.migrations.slice(0, 1)),
      };
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    create = require('@/services/local/accountStore').createAccountStore;
  });
  jest.dontMock('@/services/local/schema');
  return create(db, userId);
}

const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });
const occasion = (title: string) => ({ title, type: 'wedding', occasion_date: null, notes: null });

let serverClock = 0;
const serverRow = (fields: Record<string, string | number | null>): ServerRow => {
  serverClock += 1;
  const at = new Date(Date.UTC(2026, 10, 1, 0, 0, serverClock)).toISOString();
  return {
    id: randomUUID(),
    version: 1,
    archived_at: null,
    created_at: at,
    updated_at: at,
    last_op_id: null,
    ...fields,
  };
};

/** Every state of spec FR-025m tests, written through the 004 store API into `path`. */
export async function buildStore004(
  path: string,
  { variant = 'default', userId = FIXTURE_OWNER }: { variant?: Store004Variant; userId?: string } = {},
): Promise<void> {
  const db = openNodeSqliteDb(path);
  await db.execAsync(OPEN_PRAGMAS);
  const s = await createStore004(db, userId);

  // Synced records (pulled), active and archived.
  const pulledPersons = [
    serverRow(person('Synced Ali')),
    serverRow({ ...person('Archived Sara'), archived_at: '2026-11-02T00:00:00.000Z' }),
    serverRow({ ...person('Synced Mona'), phone: '01012345678', relationship: 'friend' }),
  ];
  const pulledOccasions = [
    serverRow(occasion('Synced Wedding')),
    serverRow({ ...occasion('Archived Party'), archived_at: '2026-11-02T00:00:00.000Z' }),
  ];
  await s.initialize({ person: pulledPersons, occasion: pulledOccasions }, { id: userId, name: 'Fixture' });

  // Confirmed ops leave seq gaps.
  for (let i = 0; i < 3; i++) {
    const id = randomUUID();
    await s.writeChange('person', 'create', id, person(`Confirmed ${i}`));
    const [op] = await s.ops(id);
    await s.confirm(op, serverRow({ ...person(`Confirmed ${i}`), id }));
  }

  // Pending: create, field-scoped edit, archive — persons and occasions.
  await s.writeChange('person', 'create', randomUUID(), person('Pending create'));
  await s.writeChange('person', 'update', pulledPersons[0].id, { phone: '01099999999' });
  await s.writeChange('person', 'archive', pulledPersons[2].id, {});
  await s.writeChange('occasion', 'create', randomUUID(), occasion('Pending occasion'));
  await s.writeChange('occasion', 'update', pulledOccasions[0].id, { notes: 'edited' });

  // In flight (cut off mid-send).
  const inFlight = randomUUID();
  await s.writeChange('occasion', 'create', inFlight, occasion('In flight'));
  await s.markInFlight((await s.ops(inFlight))[0]);

  // Retried pending op with an error and backoff.
  const retried = randomUUID();
  await s.writeChange('person', 'create', retried, person('Retried'));
  await s.markRetry((await s.ops(retried))[0], 'network', 60_000);

  // Blocked with each error category; one with an op queued behind it.
  for (const category of ERROR_CATEGORIES) {
    const id = randomUUID();
    await s.writeChange('person', 'create', id, person(`Blocked ${category}`));
    await s.markBlocked((await s.ops(id))[0], category);
    if (category === 'validation') await s.writeChange('person', 'archive', id, {});
  }

  await s.appendLog({ at: 1, op_id: 'log-op', entity: 'person', kind: 'create', outcome: 'confirmed', http_status: 201 });
  await s.appendLog({ at: 2, op_id: null, entity: null, kind: 'pull', outcome: 'network', http_status: null });

  if (variant === 'paused') await s.pauseSync('auth_required');
  if (variant === 'deletion_pending') {
    await s.beginAccountDeletion({ requestId: randomUUID(), secret: 'fixture-secret' });
  }
  db.close();
}

export type StoreSnapshot = {
  user_version: number;
  sqlite_sequence: unknown[];
  tables: Record<string, unknown[]>;
};

const ORDER: Record<string, string> = { outbox: 'seq', sync_log: 'id', meta: 'id' };

/** Every table's rows (stable order), `sqlite_sequence` and `user_version`. */
export async function snapshotStore(db: Db): Promise<StoreSnapshot> {
  const names = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const tables: Record<string, unknown[]> = {};
  for (const { name } of names) {
    tables[name] = await db.getAllAsync(`SELECT * FROM ${name} ORDER BY ${ORDER[name] ?? 'id'}`);
  }
  return {
    user_version: (await db.getAllAsync<{ user_version: number }>('PRAGMA user_version'))[0].user_version,
    sqlite_sequence: await db.getAllAsync('SELECT name, seq FROM sqlite_sequence ORDER BY name'),
    tables,
  };
}

export function openFixture(path: string): NodeSqliteDb {
  return openNodeSqliteDb(path);
}
