// Transactions list query (FR-012, FR-015): one local query joins the person name and occasion
// title, keeps archived references resolvable, drops archived transactions and sorts newest
// transaction date first, then newest created first.
import { createLocalStore, type LocalStore } from '@/services/local/localStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';
const O1 = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001';
const tx = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;

let db: NodeSqliteDb;
let store: LocalStore;

const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });
const occasion = (title: string) => ({ title, type: 'wedding', occasion_date: null, notes: null });
const transaction = (person_id: string, occasion_id: string | null, transaction_date: string) => ({
  person_id,
  occasion_id,
  direction: 'RECEIVED',
  amount_minor: 100,
  transaction_date,
  note: null,
});

beforeEach(async () => {
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  await store.writeChange('person', 'create', P1, person('Ali'));
  await store.writeChange('person', 'create', P2, person('Mona'));
  await store.writeChange('occasion', 'create', O1, occasion('Wedding'));
});

afterEach(() => db.close());

test('names joined; a person deleted but kept by name still resolves; deleted transactions and occasions are gone', async () => {
  await store.writeChange('transaction', 'create', tx(1), transaction(P1, O1, '2026-05-01'));
  await store.writeChange('transaction', 'create', tx(2), transaction(P2, null, '2026-06-01'));
  await store.writeChange('transaction', 'create', tx(3), transaction(P1, null, '2026-04-01'));
  await store.remove('transaction', tx(3));
  await store.remove('person', P2, { keepTransactions: true });
  await store.remove('occasion', O1);

  const rows = await store.listTransactionsWithNames();
  expect(rows.map((r) => [r.id, r.person_name, r.occasion_title])).toEqual([
    [tx(2), 'Mona', null],
    [tx(1), 'Ali', null],
  ]);
  expect(rows[0]).toMatchObject({
    person_id: P2,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 100,
    transaction_date: '2026-06-01',
    archived_at: null,
  });
});

test('same date: newest created first', async () => {
  await store.writeChange('transaction', 'create', tx(1), transaction(P1, null, '2026-05-01'));
  await new Promise((r) => setTimeout(r, 5)); // distinct created_at (ms resolution)
  await store.writeChange('transaction', 'create', tx(2), transaction(P1, null, '2026-05-01'));
  await store.writeChange('transaction', 'create', tx(3), transaction(P1, null, '2026-04-30'));

  expect((await store.listTransactionsWithNames()).map((r) => r.id)).toEqual([tx(2), tx(1), tx(3)]);
});

test('a reference with no local row resolves to null (the repository shows an empty name)', async () => {
  // Schema 3's foreign keys (M5) keep such a row out of the store; the query still has to cope
  // with one, so it is written here with the check switched off.
  await db.execAsync('PRAGMA foreign_keys = OFF');
  await store.writeChange(
    'transaction',
    'create',
    tx(1),
    transaction('aaaaaaaa-aaaa-4aaa-8aaa-00000000ffff', null, '2026-05-01'),
  );
  const [row] = await store.listTransactionsWithNames();
  expect(row.person_name).toBeNull();
});

test("one person's or one occasion's history reads only its own rows, in the same order", async () => {
  await store.writeChange('transaction', 'create', tx(1), transaction(P1, O1, '2026-05-01'));
  await store.writeChange('transaction', 'create', tx(2), transaction(P2, O1, '2026-06-01'));
  await store.writeChange('transaction', 'create', tx(3), transaction(P1, null, '2026-07-01'));

  expect((await store.listTransactionsWithNames({ personId: P1 })).map((r) => r.id)).toEqual([
    tx(3),
    tx(1),
  ]);
  expect((await store.listTransactionsWithNames({ occasionId: O1 })).map((r) => r.id)).toEqual([
    tx(2),
    tx(1),
  ]);
  const [row] = await store.listTransactionsWithNames({ personId: P2 });
  expect([row.person_name, row.occasion_title]).toEqual(['Mona', 'Wedding']);
});
