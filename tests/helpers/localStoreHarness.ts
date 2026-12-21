/**
 * A real local store over in-memory `node:sqlite`, installed as the repositories' current store.
 * Test files still declare their own `jest.mock`s (hoisting): `expo-crypto` (`randomUUID` via
 * `node:crypto`) and AsyncStorage's jest mock.
 */
import { randomUUID } from 'node:crypto';

import { normalizeForSearch } from '@/lib/search';
import {
  createLocalStore,
  type LocalRecord,
  type LocalStore,
  setCurrentStore,
} from '@/services/local/localStore';
import { TABLE_COLUMNS } from '@/services/local/schema';

import { type NodeSqliteDb, openNodeSqliteDb } from './nodeSqliteDb';

type Fields = Record<string, string | number | null>;

export type LocalHarness = {
  db: NodeSqliteDb;
  store: LocalStore;
  /** Every saved change, oldest first (what the repositories asked the store to write). */
  writes: () => Promise<{ entity: string; entity_id: string; kind: string; payload: string }[]>;
  /** A saved record written straight to the table (as if made earlier on this device). */
  seedPerson: (fields: Fields & { name: string }) => Promise<LocalRecord>;
  seedOccasion: (fields: Fields & { title: string }) => Promise<LocalRecord>;
  /** Makes this harness's store the repositories' current store again. */
  activate: () => void;
  close: () => void;
};

export async function openLocalHarness(_unused?: string, path?: string): Promise<LocalHarness> {
  const db = openNodeSqliteDb(path);
  const store = await createLocalStore(db);
  const log: { entity: string; entity_id: string; kind: string; payload: string }[] = [];
  const write = store.writeChange;
  store.writeChange = async (entity, kind, id, values) => {
    // An update records only the fields it changes, as the store writes them.
    const before = kind === 'update' ? await store.get(entity, id) : null;
    const out = await write(entity, kind, id, values);
    const changed = before
      ? Object.fromEntries(
          Object.entries(values).filter(
            ([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(before[k] ?? null),
          ),
        )
      : values;
    log.push({ entity, entity_id: id, kind, payload: JSON.stringify(changed) });
    return out;
  };
  const remove = store.remove;
  store.remove = async (entity, id, options) => {
    const out = await remove(entity, id, options);
    log.push({ entity, entity_id: id, kind: 'delete', payload: JSON.stringify(options ?? {}) });
    return out;
  };
  setCurrentStore(store);
  let seeded = 0;
  const seed = async (
    entity: 'person' | 'occasion',
    table: 'persons' | 'occasions',
    defaults: Fields,
    fields: Fields,
  ) => {
    seeded += 1;
    // Later seeds are newer, so "newest created first" is observable.
    const stamp = new Date(Date.UTC(2026, 9, 20, 0, 0, seeded)).toISOString();
    const row: Fields = {
      id: randomUUID(),
      archived_at: null,
      created_at: stamp,
      updated_at: stamp,
      ...defaults,
      ...fields,
    };
    const cols = TABLE_COLUMNS[table];
    // Seeded rows are written straight to the table, past `applyChange`, so their normalized
    // search columns are folded here — a seed without them would be invisible to the tab pages.
    if (table === 'persons') {
      row.name_norm = normalizeForSearch(String(row.name));
      row.relationship_norm =
        row.relationship === null ? null : normalizeForSearch(String(row.relationship));
    } else {
      row.title_norm = normalizeForSearch(String(row.title));
    }
    await db.runAsync(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((c) => row[c] ?? null),
    );
    return (await store.get(entity, String(row.id)))!;
  };
  return {
    db,
    store,
    writes: async () => [...log],
    seedPerson: (fields) =>
      seed('person', 'persons', { phone: null, relationship: null, notes: null }, fields),
    seedOccasion: (fields) =>
      seed('occasion', 'occasions', { type: 'wedding', occasion_date: null, notes: null }, fields),
    activate: () => setCurrentStore(store),
    close: () => {
      setCurrentStore(null);
      db.close();
    },
  };
}
