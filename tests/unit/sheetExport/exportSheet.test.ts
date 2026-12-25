// Export to a sheet: picks a folder, writes everything active in the store as one CSV there, and
// that file brings the same transactions back through the sheet import on a fresh device.
import { Directory } from 'expo-file-system';

import { parseCsv } from '@/features/sheetImport/csv';
import {
  buildReview,
  detectColumns,
  existingPeople,
  reviewEntries,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import { exportSheet, SheetExportError } from '@/services/sheetExport/sheetExportService';
import { importSheet, listRecorded } from '@/services/sheetImport/sheetImportRepository';
import { createLocalStore, type LocalStore, setCurrentStore } from '@/services/db/localStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

jest.mock('expo-file-system', () => ({
  Directory: { pickDirectoryAsync: jest.fn() },
}));

const pick = Directory.pickDirectoryAsync as jest.Mock;

const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';
const O1 = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001';

let db: NodeSqliteDb;
let store: LocalStore;

beforeEach(async () => {
  pick.mockReset();
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);
  await store.writeChange('person', 'create', P1, {
    name: 'هدى',
    phone: '01012345678',
    relationship: 'بنت خالتي',
    notes: null,
  });
  await store.writeChange('person', 'create', P2, {
    name: 'سامي',
    phone: null,
    relationship: null,
    notes: null,
  });
  await store.writeChange('occasion', 'create', O1, {
    title: 'فرح أحمد',
    type: 'wedding',
    occasion_date: '2026-06-01',
    notes: null,
  });
  await store.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-000000000001', {
    person_id: P1,
    occasion_id: O1,
    direction: 'RECEIVED',
    amount_minor: 50000,
    transaction_date: '2026-06-01',
    note: 'نقطة الفرح',
  });
  await store.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-000000000002', {
    person_id: P1,
    occasion_id: null,
    direction: 'PAID',
    amount_minor: 30050,
    transaction_date: '2025-02-14',
    note: null,
  });
});

afterEach(() => {
  setCurrentStore(null);
  db.close();
});

function folder() {
  const written: { name: string; mime: string | null; text: string }[] = [];
  const dir = {
    createFile: jest.fn((name: string, mime: string | null) => ({
      write: jest.fn(async (text: string) => {
        written.push({ name, mime, text });
      }),
    })),
  };
  pick.mockResolvedValue(dir);
  return written;
}

it('saves one CSV in the picked folder and brings it back through the import', async () => {
  const written = folder();
  const outcome = await exportSheet('ar', '2026-12-22');

  expect(outcome).toMatchObject({
    status: 'saved',
    fileName: 'nuqta-2026-12-22.csv',
    result: { people: 2, transactions: 2 },
  });
  expect(written).toHaveLength(1);
  expect(written[0].name).toBe('nuqta-2026-12-22.csv');
  expect(written[0].mime).toBe('text/csv');
  expect(parseCsv(written[0].text).slice(1)).toEqual([
    ['سامي', '', '', '', '', '', '', '', ''],
    ['هدى', '300.50', '', '2025-02-14', '', '', 'بنت خالتي', '01012345678', ''],
    ['هدى', '', '500', '2026-06-01', 'فرح أحمد', 'نقطة الفرح', 'بنت خالتي', '01012345678', ''],
  ]);

  // A fresh device: the file gives back both transactions with their dates and notes.
  setCurrentStore(null);
  db.close();
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);
  const table = toTable(parseCsv(written[0].text))!;
  const review = buildReview(table, detectColumns(table), '2030-01-01');
  const { toAdd } = summarize(review, { existing: new Map(), recorded: new Set(), mode: 'add' });
  expect(await importSheet(toAdd)).toEqual({ persons: 1, transactions: 2 });
  const txs = await store.list('transaction');
  expect(txs.map((t) => [t.direction, t.amount_minor, t.transaction_date, t.note]).sort()).toEqual(
    [
      ['PAID', 30050, '2025-02-14', null],
      ['RECEIVED', 50000, '2026-06-01', 'نقطة الفرح'],
    ].sort(),
  );
});

it('on the same phone, every exported transaction starts unticked as already in the app', async () => {
  const written = folder();
  await exportSheet('ar', '2026-12-22');
  const table = toTable(parseCsv(written[0].text))!;
  const review = buildReview(table, detectColumns(table), '2030-01-01');
  const people = (await store.list('person')).map((p) => ({ id: p.id, name: String(p.name) }));
  const context = {
    existing: existingPeople(people),
    recorded: await listRecorded(),
    mode: 'add' as const,
  };
  const rows = reviewEntries(review.items, context).filter((e) => e.kind === 'row');
  expect(
    rows.map((e) => e.kind === 'row' && [e.state.group, e.state.recorded, e.state.ticked]),
  ).toEqual([
    ['existing', 'same', false],
    ['existing', 'same', false],
  ]);
  expect(summarize(review, context).toAdd).toEqual([]);
});

it('leaves out what was deleted', async () => {
  await store.remove('person', P2);
  const written = folder();
  await exportSheet('en', '2026-12-22');
  const names = parseCsv(written[0].text)
    .slice(1)
    .map((r) => r[0]);
  expect(names).toEqual(['هدى', 'هدى']);
});

it('writes nothing when the folder picker is closed', async () => {
  pick.mockRejectedValue(
    Object.assign(new Error('The file picker was cancelled by the user'), {
      code: 'ERR_PICKER_CANCELLED',
    }),
  );
  expect(await exportSheet('ar', '2026-12-22')).toEqual({ status: 'canceled' });
});

it('reports a folder it could not write to', async () => {
  pick.mockResolvedValue({
    createFile: () => {
      throw new Error('Unable to create file or directory: file could not be created');
    },
  });
  await expect(exportSheet('ar', '2026-12-22')).rejects.toMatchObject({
    category: 'write_failed',
  });
  await expect(exportSheet('ar', '2026-12-22')).rejects.toBeInstanceOf(SheetExportError);
});
