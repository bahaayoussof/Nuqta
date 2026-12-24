// Sheet import saves the chosen items in one transaction: new people (one per name) and one
// transaction per item with its own date and note; existing people are never touched; a failing
// write saves nothing.
import { parseCsv } from '@/features/sheetImport/csv';
import {
  buildReview,
  detectColumns,
  type DuplicateMode,
  existingNameSet,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import { importSheet, planChanges } from '@/services/sheetImport/sheetImportRepository';
import { createLocalStore, type LocalStore, setCurrentStore } from '@/services/db/localStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const EXISTING = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';

let db: NodeSqliteDb;
let store: LocalStore;

beforeEach(async () => {
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);
  await store.writeChange('person', 'create', EXISTING, {
    name: 'هدى',
    phone: null,
    relationship: null,
    notes: 'جارتنا',
  });
});

afterEach(() => {
  setCurrentStore(null);
  db.close();
});

async function itemsFor(csv: string, mode: DuplicateMode = 'skip') {
  const table = toTable(parseCsv(csv))!;
  const review = buildReview(table, detectColumns(table), '2026-12-14');
  const people = (await store.list('person')).map((p) => ({ name: String(p.name) }));
  return summarize(review, existingNameSet(people), mode).toAdd;
}

it('creates people and dated transactions, skipping names that exist', async () => {
  const items = await itemsFor(
    'الاسم,دفعت,استلمت,التاريخ,ملاحظات\nسامي,500,250,05/11/2026,فرح\nهدى,,1000,,\nليلى,x,,,\nسامى,100,,,\nالاجمالي,600,1250,,',
  );
  const result = await importSheet(items);
  expect(result).toEqual({ persons: 1, transactions: 3 });

  const persons = await store.list('person');
  expect(persons.map((p) => p.name).sort()).toEqual(['سامي', 'هدى']);
  expect(persons.find((p) => p.id === EXISTING)?.notes).toBe('جارتنا');

  const sami = persons.find((p) => p.name === 'سامي')!;
  const balances = await store.balances();
  expect(balances.get(sami.id)?.balanceMinor).toBe(-35000n);
  expect(balances.has(EXISTING)).toBe(false);

  const txs = await store.list('transaction');
  expect(txs.map((t) => [t.direction, t.amount_minor, t.transaction_date, t.note]).sort()).toEqual(
    [
      ['PAID', 10000, '2026-12-14', null],
      ['PAID', 50000, '2026-11-05', 'فرح'],
      ['RECEIVED', 25000, '2026-11-05', 'فرح'],
    ].sort(),
  );
  expect(txs.every((t) => t.occasion_id === null)).toBe(true);
});

it('makes a new person for an existing name when asked', async () => {
  const items = await itemsFor('الاسم,استلمت\nهدى,300', 'create');
  expect(await importSheet(items)).toEqual({ persons: 1, transactions: 1 });
  const persons = await store.list('person');
  expect(persons.filter((p) => p.name === 'هدى')).toHaveLength(2);
});

it('saves nothing when one write fails', async () => {
  const items = await itemsFor('الاسم,دفعت,استلمت\nسامي,500,\nكريم,100,');
  const { changes } = planChanges(items);
  // The last write breaks the table's amount check, after the others ran.
  changes[changes.length - 1].values.amount_minor = 0;
  await expect(store.writeMany(changes)).rejects.toThrow();
  expect(await store.counts()).toEqual({ persons: 1, occasions: 0, transactions: 0 });
});
