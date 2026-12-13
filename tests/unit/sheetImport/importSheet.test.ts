// Sheet import saves a plan in one transaction: new people, notes on existing people and one
// transaction per amount; a failing write saves nothing.
import { parseCsv } from '@/features/sheetImport/csv';
import { buildPlan, guessMapping, toTable } from '@/features/sheetImport/plan';
import { importSheet, planChanges } from '@/services/import/sheetImportRepository';
import { createLocalStore, type LocalStore, setCurrentStore } from '@/services/local/localStore';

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

async function planFor(csv: string) {
  const table = toTable(parseCsv(csv))!;
  const persons = (await store.list('person')).map((p) => ({
    id: p.id,
    name: String(p.name),
    notes: (p.notes as string | null) ?? null,
  }));
  return buildPlan(table, guessMapping(table.headers), persons);
}

it('creates people and transactions and updates existing notes', async () => {
  const plan = await planFor(
    'الاسم,دفعت,استلمت,ملاحظات\nسامي,500,250,\nهدى,,1000,من الفرح\nليلى,x,,\nالاجمالي,500,1250,',
  );
  const result = await importSheet(plan, '2026-12-13');
  expect(result).toEqual({ persons: 1, transactions: 3 });

  const persons = await store.list('person');
  expect(persons.map((p) => p.name).sort()).toEqual(['سامي', 'هدى']);
  expect(persons.find((p) => p.id === EXISTING)?.notes).toBe('جارتنا\nمن الفرح');

  const balances = await store.balances();
  const sami = persons.find((p) => p.name === 'سامي')!;
  expect(balances.get(sami.id)?.balanceMinor).toBe(-25000n);
  expect(balances.get(EXISTING)?.balanceMinor).toBe(100000n);

  const txs = await store.list('transaction');
  expect(txs.every((t) => t.transaction_date === '2026-12-13' && t.occasion_id === null)).toBe(
    true,
  );
});

it('saves nothing when one write fails', async () => {
  const plan = await planFor('الاسم,دفعت,استلمت\nسامي,500,\nكريم,100,');
  const { changes } = planChanges(plan, '2026-12-13');
  // The last write breaks the table's amount check, after the others ran.
  changes[changes.length - 1].values.amount_minor = 0;
  await expect(store.writeMany(changes)).rejects.toThrow();
  expect(await store.counts()).toEqual({ persons: 1, occasions: 0, transactions: 0 });
});
