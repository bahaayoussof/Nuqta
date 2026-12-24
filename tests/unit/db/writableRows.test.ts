// The store refuses rows the table CHECKs can't catch (review Dec 24): a blank name or title and
// a date that isn't a real day.
import { createLocalStore, type LocalStore } from '@/services/db/localStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const T1 = 'cccccccc-cccc-4ccc-8ccc-000000000001';

let db: NodeSqliteDb;
let store: LocalStore;

const transaction = (transaction_date: string) => ({
  person_id: P1,
  occasion_id: null,
  direction: 'RECEIVED',
  amount_minor: 100,
  transaction_date,
  note: null,
});

beforeEach(async () => {
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  await store.writeChange('person', 'create', P1, {
    name: 'Ali',
    phone: null,
    relationship: null,
    notes: null,
  });
});

afterEach(() => db.close());

test('a transaction on an impossible or malformed day is refused', async () => {
  for (const day of ['2026-02-30', '30/01/2026', '']) {
    await expect(
      store.writeChange('transaction', 'create', T1, transaction(day)),
    ).rejects.toMatchObject({
      category: 'invalid_data',
    });
  }
  await store.writeChange('transaction', 'create', T1, transaction('2026-02-28'));
  await expect(
    store.writeChange('transaction', 'update', T1, { transaction_date: '2026-13-01' }),
  ).rejects.toMatchObject({ category: 'invalid_data' });
});

test('a blank person name or occasion title, or a bad occasion date, is refused', async () => {
  await expect(store.writeChange('person', 'update', P1, { name: '   ' })).rejects.toMatchObject({
    category: 'invalid_data',
  });
  await expect(
    store.writeChange('occasion', 'create', 'o1', {
      title: 'Wedding',
      type: 'wedding',
      occasion_date: '2026-04-31',
      notes: null,
    }),
  ).rejects.toMatchObject({ category: 'invalid_data' });
});
