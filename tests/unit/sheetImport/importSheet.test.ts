// Sheet import saves the chosen items in one transaction: new people (one per name) and one
// transaction per item with its own date and note; existing people are never touched; a failing
// write saves nothing.
import { parseCsv } from '@/features/sheetImport/csv';
import {
  buildReview,
  detectColumns,
  type DuplicateMode,
  existingPeople,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import {
  importSheet,
  listRecorded,
  planChanges,
} from '@/services/sheetImport/sheetImportRepository';
import { LocalStoreError } from '@/services/db/db';
import * as sentry from '@/services/diagnostics/sentry';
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

const people = async () =>
  existingPeople((await store.list('person')).map((p) => ({ id: p.id, name: String(p.name) })));

async function itemsFor(csv: string, mode: DuplicateMode = 'add', today = '2026-12-14') {
  const table = toTable(parseCsv(csv))!;
  const review = buildReview(table, detectColumns(table), today);
  return summarize(review, { existing: await people(), recorded: await listRecorded(), mode })
    .toAdd;
}

it('creates people and dated transactions', async () => {
  const items = await itemsFor(
    'الاسم,دفعت,استلمت,التاريخ,ملاحظات\nسامي,500,250,05/11/2026,فرح\nليلى,x,,,\nسامى,100,,,\nالاجمالي,600,1250,,',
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

it('refuses an item with no amount before writing anything', () => {
  const item = {
    line: 2,
    name: 'سعاد',
    date: '2026-12-01',
    direction: 'PAID' as const,
    amountMinor: null,
    note: '',
  };
  expect(() => planChanges([item as never])).toThrow('failed');
});

it('saves nothing when one write fails', async () => {
  const items = await itemsFor('الاسم,دفعت,استلمت\nسامي,500,\nكريم,100,');
  const { changes } = planChanges(items);
  // The last write breaks the table's amount check, after the others ran.
  changes[changes.length - 1].values.amount_minor = 0;
  await expect(store.writeMany(changes)).rejects.toThrow();
  expect(await store.counts()).toEqual({ persons: 1, occasions: 0, transactions: 0 });
});

it('reports a save that failed for an unknown reason, and not a full phone', async () => {
  const report = jest.spyOn(sentry, 'reportError').mockImplementation(() => {});
  const items = await itemsFor('الاسم,دفعت\nسامي,500');
  const write = jest.spyOn(store, 'writeMany');
  write.mockRejectedValueOnce(new LocalStoreError('storage_full'));
  await expect(importSheet(items)).rejects.toMatchObject({ category: 'storage_full' });
  expect(report).not.toHaveBeenCalled();
  const fault = new LocalStoreError('io');
  write.mockRejectedValueOnce(fault);
  await expect(importSheet(items)).rejects.toMatchObject({ category: 'failed' });
  expect(report.mock.calls).toEqual([['sheet-import', fault]]);
  report.mockRestore();
});

it('the same file a second time: every row is already there, a deleted one is not', async () => {
  const csv = 'الاسم,دفعت,استلمت\nسامي,500,250\nهدى,,1000';
  await importSheet(await itemsFor(csv), await people());
  expect(await itemsFor(csv)).toEqual([]);
  // No date in the file: on another day it is still the same file.
  expect(await itemsFor(csv, 'add', '2026-12-20')).toEqual([]);
  expect(await itemsFor(csv, 'create')).toHaveLength(3);

  const gone = (await store.list('transaction')).find((t) => t.amount_minor === 25000)!;
  await store.remove('transaction', gone.id);
  expect((await itemsFor(csv)).map((i) => [i.name, i.amountMinor])).toEqual([['سامي', 25000]]);
});

describe('adding to people who are already there (improvement 5)', () => {
  it('gives them the transactions, changes nothing else, and still makes the new people', async () => {
    const items = await itemsFor('الاسم,دفعت,استلمت\nهدي,,1000\nهدى,300,\nسامي,50,', 'add');
    expect(await importSheet(items, await people())).toEqual({ persons: 1, transactions: 3 });
    const persons = await store.list('person');
    expect(persons.map((p) => p.name).sort()).toEqual(['سامي', 'هدى']);
    expect(persons.find((p) => p.id === EXISTING)?.notes).toBe('جارتنا');
    expect((await store.balances()).get(EXISTING)?.balanceMinor).toBe(70000n);
  });

  it('leaves out a name that several people share: nobody can tell whose they are', async () => {
    await store.writeChange('person', 'create', EXISTING.replace('1', '2'), { name: 'هدي' });
    expect(await itemsFor('الاسم,دفعت,استلمت\nهدى,,1000\nسامي,50,', 'add')).toMatchObject([
      { name: 'سامي' },
    ]);
  });
});
