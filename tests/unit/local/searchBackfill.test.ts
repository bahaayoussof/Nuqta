// backfillSearchText refolds the normalized search columns: it fixes values that differ (a
// damaged backup, an older folding) and leaves rows that are already right alone, so migration 4
// and every staged backup write only what changed.
import { normalizeForSearch } from '@/lib/search';
import type { SqlParam } from '@/services/local/db';
import { backfillSearchText } from '@/services/local/schema';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let local: LocalHarness;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(() => local.close());

/** The harness db, counting every UPDATE the backfill runs. */
function counting() {
  const updates: string[] = [];
  const db = local.db;
  const tx = {
    ...db,
    runAsync: (sql: string, params?: SqlParam[]) => {
      if (sql.startsWith('UPDATE')) updates.push(sql);
      return db.runAsync(sql, params);
    },
    getAllAsync: <T>(sql: string, params?: SqlParam[]) => db.getAllAsync<T>(sql, params),
  };
  return { tx, updates };
}

test('rows already folded right are not written again', async () => {
  await local.seedPerson({ name: 'أحمد' });
  await local.seedOccasion({ title: 'فرح سارة' });
  const { tx, updates } = counting();
  await backfillSearchText(tx);
  expect(updates).toEqual([]);
});

test('a wrong stored value is refolded from its text', async () => {
  const person = await local.seedPerson({ name: 'أحمد', relationship: 'أخ' });
  const occasion = await local.seedOccasion({ title: 'فرح سارة' });
  await local.db.runAsync('UPDATE persons SET name_norm = ?, relationship_norm = ? WHERE id = ?', [
    'garbage',
    null,
    person.id,
  ]);
  await local.db.runAsync('UPDATE occasions SET title_norm = ? WHERE id = ?', ['x', occasion.id]);

  const { tx, updates } = counting();
  await backfillSearchText(tx);
  expect(updates).toHaveLength(2);

  const [p] = await local.db.getAllAsync<{ name_norm: string; relationship_norm: string }>(
    'SELECT name_norm, relationship_norm FROM persons WHERE id = ?',
    [person.id],
  );
  expect(p).toEqual({
    name_norm: normalizeForSearch('أحمد'),
    relationship_norm: normalizeForSearch('أخ'),
  });
  const [o] = await local.db.getAllAsync<{ title_norm: string }>(
    'SELECT title_norm FROM occasions WHERE id = ?',
    [occasion.id],
  );
  expect(o.title_norm).toBe(normalizeForSearch('فرح سارة'));
});
