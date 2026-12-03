/**
 * 004 US1: a real account store over in-memory `node:sqlite`, installed as the repositories'
 * current store. Test files still declare their own `jest.mock`s (hoisting): `expo-crypto`
 * (`randomUUID` via `node:crypto`), AsyncStorage's jest mock, and `supabaseClient`.
 */
import { randomUUID } from 'node:crypto';

import {
  type AccountStore,
  createAccountStore,
  type LocalRecord,
  setCurrentStore,
} from '@/services/local/accountStore';

import { type NodeSqliteDb, openNodeSqliteDb } from './nodeSqliteDb';

type Fields = Record<string, string | null>;

export type LocalHarness = {
  db: NodeSqliteDb;
  store: AccountStore;
  outbox: () => Promise<{ entity: string; entity_id: string; kind: string; payload: string }[]>;
  /** A synced row as if pulled from the server (no queued op). */
  seedPerson: (fields: Fields & { name: string }) => Promise<LocalRecord>;
  seedOccasion: (fields: Fields & { title: string }) => Promise<LocalRecord>;
  /** Makes this harness's store the repositories' current store again. */
  activate: () => void;
  close: () => void;
};

const SERVER = { archived_at: null, created_at: '2026-10-20T00:00:00Z', updated_at: '2026-10-20T00:00:00Z', version: 1 };

export async function openLocalHarness(userId = 'user-a', path?: string): Promise<LocalHarness> {
  const db = openNodeSqliteDb(path);
  const store = await createAccountStore(db, userId);
  setCurrentStore(store);
  let seeded = 0;
  const seed = async (entity: 'person' | 'occasion', defaults: Fields, fields: Fields) => {
    seeded += 1;
    // Later seeds are newer, like the fakes, so "newest created first" is observable.
    const created_at = new Date(Date.UTC(2026, 9, 20, 0, 0, seeded)).toISOString();
    const row = { id: randomUUID(), ...SERVER, created_at, ...defaults, ...fields };
    await store.applyPull(entity, [row]);
    return (await store.get(entity, row.id))!;
  };
  return {
    db,
    store,
    outbox: () => db.getAllAsync('SELECT * FROM outbox ORDER BY seq'),
    seedPerson: (fields) =>
      seed('person', { phone: null, relationship: null, notes: null }, fields),
    seedOccasion: (fields) =>
      seed('occasion', { type: 'wedding', occasion_date: null, notes: null }, fields),
    activate: () => setCurrentStore(store),
    close: () => {
      setCurrentStore(null);
      db.close();
    },
  };
}
