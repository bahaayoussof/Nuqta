// Export: the first time asks for a folder and remembers it; later exports save there at once;
// a folder that's gone opens the picker again; the file goes back through the import whole.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory } from 'expo-file-system';

import { EXPORT_FOLDER_KEY } from '@/features/sheetExport/exportFolder';
import {
  buildReview,
  detectColumns,
  existingPeople,
  reviewEntries,
  summarize,
} from '@/features/sheetImport/plan';
import {
  firstTicks,
  groupTabs,
  peopleWithoutRows,
  reviewTabs,
  settledPeople,
} from '@/features/sheetImport/tabs';
import { workbookTables } from '@/features/sheetImport/workbookTables';
import { readXlsx, type XlsxSheet } from '@/features/sheetImport/xlsxReader';
import { systemScreenOpen } from '@/lib/systemScreen';
import { workUnfinished } from '@/lib/unfinishedWork';
import { createLocalStore, type LocalStore, setCurrentStore } from '@/services/db/localStore';
import * as sentry from '@/services/diagnostics/sentry';
import { exportNotebook, SheetExportError } from '@/services/sheetExport/sheetExportService';
import { importSheet, listRecorded } from '@/services/sheetImport/sheetImportRepository';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
let mockRegion = 'EG';
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: mockRegion }] }));

const mockFolders = new Map<string, { name: string; mime: string | null; bytes: Uint8Array }[]>();
const mockBroken = new Set<string>();
const mockGone = new Set<string>();
/** Folders that take the file but not what goes in it, and what Android says then. */
const mockUnwritable = new Map<string, string>();
const mockDisk = { free: 1e9 };
jest.mock('expo-file-system', () => {
  class MockDirectory {
    static pickDirectoryAsync = jest.fn();
    uri: string;
    constructor(mockUri: string) {
      this.uri = mockUri;
    }
    get exists() {
      return !mockGone.has(this.uri);
    }
    createFile(name: string, mime: string | null) {
      if (mockBroken.has(this.uri))
        throw new Error('Missing WRITE permission for accessing the file.');
      const files = mockFolders.get(this.uri) ?? [];
      mockFolders.set(this.uri, files);
      const taken = files.some((f) => f.name === name);
      const real = taken ? name.replace(/\.xlsx$/, ' (1).xlsx') : name;
      // As on Android: the file is there, empty, before anything is written in it.
      const file = { name: real, mime, bytes: new Uint8Array() };
      files.push(file);
      const problem = mockUnwritable.get(this.uri);
      return {
        uri: `${this.uri}/document/${encodeURIComponent(`primary:Documents/${real}`)}`,
        write: async (bytes: Uint8Array) => {
          if (problem) throw new Error(problem);
          file.bytes = bytes;
        },
        delete: () => void files.splice(files.indexOf(file), 1),
      };
    }
  }
  const Paths = {
    get availableDiskSpace() {
      return mockDisk.free;
    },
  };
  return { Directory: MockDirectory, File: class {}, Paths };
});

const pick = Directory.pickDirectoryAsync as unknown as jest.Mock;
const DOCS = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments';
const NUQTA = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FNuqta';
const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';

let db: NodeSqliteDb;
let store: LocalStore;

beforeEach(async () => {
  mockRegion = 'EG';
  await AsyncStorage.clear();
  mockFolders.clear();
  mockBroken.clear();
  mockGone.clear();
  mockUnwritable.clear();
  mockDisk.free = 1e9;
  pick.mockReset();
  pick.mockImplementation(async () => ({ uri: DOCS }));
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);
  await store.writeChange('person', 'create', P1, {
    name: 'هدى',
    phone: '+201012345678',
    relationship: 'بنت خالتي',
    notes: 'جارتنا القديمة',
  });
  await store.writeChange('person', 'create', P2, {
    name: 'سامي',
    phone: null,
    relationship: null,
    notes: null,
  });
  await store.writeChange('transaction', 'create', 'cccccccc-cccc-4ccc-8ccc-000000000001', {
    person_id: P1,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 50000,
    transaction_date: '2026-06-01',
    note: 'نقطة الفرح, بالإيد',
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

it('the first export asks for a folder and remembers it; the next saves there at once', async () => {
  const first = await exportNotebook('ar', '2026-12-25');
  expect(pick).toHaveBeenCalledTimes(1);
  expect(first).toMatchObject({
    status: 'saved',
    fileName: 'دفتر النقطة 2026-12-25.xlsx',
    folder: 'Documents',
    people: 2,
    transactions: 2,
  });
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(DOCS);
  expect(mockFolders.get(DOCS)![0].mime).toBe(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );

  // The same day again: a second file next to the first, never in its place.
  const second = await exportNotebook('ar', '2026-12-25');
  expect(pick).toHaveBeenCalledTimes(1);
  expect(second).toMatchObject({ status: 'saved', fileName: 'دفتر النقطة 2026-12-25 (1).xlsx' });
  expect(mockFolders.get(DOCS)!.map((f) => f.name)).toEqual([
    'دفتر النقطة 2026-12-25.xlsx',
    'دفتر النقطة 2026-12-25 (1).xlsx',
  ]);
});

it('no update may restart the app from the tap until the file is saved, or has failed', async () => {
  const during: boolean[] = [];
  const onStage = () => during.push(workUnfinished());
  const saving = exportNotebook('ar', '2026-12-25', { onStage });
  expect(workUnfinished()).toBe(true);
  await saving;
  expect(during).toEqual([true, true, true]);
  expect(workUnfinished()).toBe(false);

  mockBroken.add(DOCS);
  await expect(exportNotebook('ar', '2026-12-25', { into: DOCS })).rejects.toThrow();
  expect(workUnfinished()).toBe(false);
});

it('Change folder asks again and remembers the new one', async () => {
  await exportNotebook('en', '2026-12-25');
  pick.mockImplementation(async () => ({ uri: NUQTA }));
  const out = await exportNotebook('en', '2026-12-25', { pick: true });
  expect(pick).toHaveBeenLastCalledWith(DOCS);
  expect(out).toMatchObject({
    status: 'saved',
    folder: 'Nuqta',
    fileName: 'Nuqta notebook 2026-12-25.xlsx',
  });
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(NUQTA);
});

it('a remembered folder that is gone or no longer allowed opens the picker again', async () => {
  await AsyncStorage.setItem(EXPORT_FOLDER_KEY, NUQTA);
  mockBroken.add(NUQTA);
  const out = await exportNotebook('ar', '2026-12-25');
  expect(pick).toHaveBeenCalledTimes(1);
  expect(out).toMatchObject({ status: 'saved', folder: 'Documents' });
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(DOCS);
});

it('closing the picker saves nothing and remembers nothing', async () => {
  pick.mockRejectedValue(
    Object.assign(new Error('The file picker was cancelled by the user'), {
      code: 'ERR_PICKER_CANCELLED',
    }),
  );
  expect(await exportNotebook('ar', '2026-12-25')).toEqual({ status: 'canceled' });
  expect(mockFolders.size).toBe(0);
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBeNull();
});

it('a folder it can’t write to is a write failure that names it, and is not remembered', async () => {
  mockBroken.add(DOCS);
  await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
    category: 'write_failed',
    folder: 'Documents',
    folderUri: DOCS,
  });
  await expect(exportNotebook('ar', '2026-12-25')).rejects.toBeInstanceOf(SheetExportError);
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBeNull();
});

it('goes back through the import: on a fresh phone everything, with the people’s details', async () => {
  await exportNotebook('ar', '2026-12-25');
  const bytes = mockFolders.get(DOCS)![0].bytes;
  setCurrentStore(null);
  db.close();
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);

  const { table, people } = workbookTables(readXlsx(bytes));
  const review = buildReview(table!, detectColumns(table!), '2030-01-01');
  const { toAdd } = summarize(review, { existing: new Map(), recorded: new Set(), mode: 'add' });
  expect(await importSheet(toAdd, undefined, people!)).toEqual({ persons: 1, transactions: 2 });

  const hoda = (await store.list('person')).find((p) => p.name === 'هدى')!;
  expect([hoda.name, hoda.phone, hoda.relationship, hoda.notes]).toEqual([
    'هدى',
    '+201012345678',
    'بنت خالتي',
    'جارتنا القديمة',
  ]);
  const txs = await store.list('transaction');
  expect(txs.map((t) => [t.direction, t.amount_minor, t.transaction_date, t.note]).sort()).toEqual(
    [
      ['PAID', 30050, '2025-02-14', null],
      ['RECEIVED', 50000, '2026-06-01', 'نقطة الفرح, بالإيد'],
    ].sort(),
  );
});

it('on the same phone, every exported transaction starts unticked as already in the app', async () => {
  await exportNotebook('en', '2026-12-25');
  const { table } = workbookTables(readXlsx(mockFolders.get(DOCS)![0].bytes));
  const review = buildReview(table!, detectColumns(table!), '2030-01-01');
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

// The saving sheet's three lines follow these (Zaki, Dec 25, look 2 of export-saving-2-ideas.png).
it('reports its stages in order, with the folder it writes to, only after a folder is picked', async () => {
  const stages: string[] = [];
  await exportNotebook('ar', '2026-12-25', {
    onStage: (stage, folder) => stages.push(folder === undefined ? stage : `${stage}:${folder}`),
  });
  expect(stages).toEqual(['read', 'build', 'write:Documents']);
});

// "حاول تاني" on the failed sheet (Zaki, Dec 25): the same folder again, no folder screen.
it('Try again saves in the folder that failed, without the folder screen, and remembers it', async () => {
  mockBroken.add(DOCS);
  const failed = await exportNotebook('ar', '2026-12-25').catch((e: SheetExportError) => e);
  expect(pick).toHaveBeenCalledTimes(1);
  mockBroken.delete(DOCS);
  const stages: string[] = [];
  const out = await exportNotebook('ar', '2026-12-25', {
    into: (failed as SheetExportError).folderUri!,
    onStage: (s) => stages.push(s),
  });
  expect(pick).toHaveBeenCalledTimes(1);
  expect(out).toMatchObject({ status: 'saved', folder: 'Documents' });
  expect(stages).toEqual(['read', 'build', 'write']);
  expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(DOCS);
});

it('Try again that fails again names the same folder; a folder that is gone opens the folder screen', async () => {
  mockBroken.add(NUQTA);
  await expect(exportNotebook('ar', '2026-12-25', { into: NUQTA })).rejects.toMatchObject({
    category: 'write_failed',
    folder: 'Nuqta',
    folderUri: NUQTA,
  });
  expect(pick).not.toHaveBeenCalled();
  mockGone.add(NUQTA);
  const out = await exportNotebook('ar', '2026-12-25', { into: NUQTA });
  expect(pick).toHaveBeenCalledTimes(1);
  expect(out).toMatchObject({ status: 'saved', folder: 'Documents' });
});

// Spec 016, findings 1, 3 and 8.
describe('a save that fails', () => {
  const FULL = 'java.io.IOException: write failed: ENOSPC (No space left on device)';
  const canceled = Object.assign(new Error('The file picker was cancelled by the user'), {
    code: 'ERR_PICKER_CANCELLED',
  });
  let report: jest.SpyInstance;
  beforeEach(() => {
    report = jest.spyOn(sentry, 'reportError').mockReturnValue();
  });
  afterEach(() => report.mockRestore());

  it('closing the folder screen after the remembered folder failed ends with what failed', async () => {
    await AsyncStorage.setItem(EXPORT_FOLDER_KEY, NUQTA);
    mockBroken.add(NUQTA);
    mockGone.add(NUQTA);
    pick.mockRejectedValue(canceled);
    // No address: that folder is gone, so only another one is offered.
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'write_failed',
      folder: 'Nuqta',
      folderUri: null,
    });
    expect(pick).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBeNull();
    expect(report).not.toHaveBeenCalled();
  });

  it('a full phone says so, asks for no folder, keeps the remembered one and leaves no file', async () => {
    await AsyncStorage.setItem(EXPORT_FOLDER_KEY, NUQTA);
    mockUnwritable.set(NUQTA, FULL);
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'storage_full',
      folder: 'Nuqta',
      folderUri: NUQTA,
    });
    expect(pick).not.toHaveBeenCalled();
    expect(mockFolders.get(NUQTA)).toEqual([]);
    expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(NUQTA);
    expect(report).not.toHaveBeenCalled();

    // Room made: Try again saves in the same folder.
    mockUnwritable.clear();
    expect(await exportNotebook('ar', '2026-12-25', { into: NUQTA })).toMatchObject({
      status: 'saved',
      fileName: 'دفتر النقطة 2026-12-25.xlsx',
    });
  });

  it('a full phone in a folder just picked, also when Android does not say why', async () => {
    mockUnwritable.set(DOCS, 'Unable to create file or directory: file could not be created');
    mockDisk.free = 10;
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'storage_full',
      folderUri: DOCS,
    });
    expect(mockFolders.get(DOCS)).toEqual([]);
  });

  it('a failed save never takes an earlier export away', async () => {
    await exportNotebook('ar', '2026-12-25');
    mockUnwritable.set(DOCS, FULL);
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toBeInstanceOf(SheetExportError);
    expect(mockFolders.get(DOCS)!.map((f) => f.name)).toEqual(['دفتر النقطة 2026-12-25.xlsx']);
    expect(mockFolders.get(DOCS)![0].bytes.length).toBeGreaterThan(0);
  });

  it('any other failure keeps the folder and is reported, with no name of a file or folder', async () => {
    await AsyncStorage.setItem(EXPORT_FOLDER_KEY, NUQTA);
    mockUnwritable.set(
      NUQTA,
      `java.io.FileNotFoundException: open failed: EIO (I/O error): ${NUQTA}/دفتر النقطة.xlsx`,
    );
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'write_failed',
      folderUri: NUQTA,
    });
    expect(pick).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(EXPORT_FOLDER_KEY)).toBe(NUQTA);
    expect(report).toHaveBeenCalledTimes(1);
    const [scope, fault] = report.mock.calls[0] as [string, Error];
    expect(scope).toBe('sheet-export');
    expect(fault.message).toBe(
      'sheet export: write failed (Error, java.io.FileNotFoundException, EIO)',
    );
    expect(`${fault.stack}`).not.toMatch(/Documents|دفتر|content:/);
    expect(fault.cause).toBeUndefined();
  });

  it('a notebook that can’t be turned into a file is reported, with nothing of what it holds', async () => {
    jest.spyOn(store, 'listTransactionsWithNames').mockRejectedValue(new TypeError('هدى 50000'));
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'read_failed',
    });
    expect(report).toHaveBeenCalledTimes(1);
    const fault = report.mock.calls[0][1] as Error;
    expect(fault.message).toBe('sheet export: read failed (TypeError)');
    expect(`${fault.stack}`).not.toMatch(/هدى|50000/);
  });

  it('a folder screen that can’t open is reported; one the user closes is not', async () => {
    pick.mockRejectedValue(canceled);
    await exportNotebook('ar', '2026-12-25');
    expect(report).not.toHaveBeenCalled();
    pick.mockRejectedValue(new Error('No activity'));
    await expect(exportNotebook('ar', '2026-12-25')).rejects.toMatchObject({
      category: 'write_failed',
      folderUri: null,
    });
    expect(report).toHaveBeenCalledTimes(1);
  });
});

// Zaki, Dec 25: everyone comes back, people with no transactions too.
async function freshPhone() {
  setCurrentStore(null);
  db.close();
  db = openNodeSqliteDb();
  store = await createLocalStore(db);
  setCurrentStore(store);
}

/** The import as the screen runs it, everything ticked, people already here added to. */
async function importBack(
  bytes: Uint8Array,
  edit: (sheets: XlsxSheet[]) => XlsxSheet[] = (sheets) => sheets,
) {
  const { tabs, table, people } = workbookTables(edit(readXlsx(bytes)));
  const ticks = firstTicks(tabs);
  const groups = groupTabs(tabs.filter((tab) => ticks.has(tab.id)));
  const review = reviewTabs(groups, '2030-01-01', people);
  const existing = existingPeople(await store.list('person'));
  const context = { existing, recorded: await listRecorded(), mode: 'add' as const };
  const { toAdd, people: settled } = summarize(review, context);
  const alone = settledPeople(settled, people);
  return {
    table: table!,
    alone,
    result: await importSheet(toAdd, existing, people!, alone),
  };
}

const personRows = async () =>
  (await store.list('person'))
    .map((p) => [p.name, p.phone, p.relationship, p.notes])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
const transactionRows = async () => {
  const names = new Map((await store.list('person')).map((p) => [p.id, p.name]));
  return (await store.list('transaction'))
    .map((t) => [names.get(t.person_id), t.direction, t.amount_minor, t.transaction_date, t.note])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
};
const totals = async () => {
  const sum = { PAID: 0, RECEIVED: 0 };
  for (const t of await store.list('transaction')) sum[t.direction as 'PAID'] += t.amount_minor;
  return sum;
};

it.each(['ar', 'en'] as const)(
  'a full round trip (%s): on an empty phone the same people, details, transactions and totals',
  async (language) => {
    await store.writeChange('person', 'create', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003', {
      name: 'منى خالد',
      phone: '+966501234567',
      relationship: 'صاحبتي',
      notes: null,
    });
    const before = {
      people: await personRows(),
      txs: await transactionRows(),
      sums: await totals(),
    };
    await exportNotebook(language, '2026-12-25');
    const bytes = mockFolders.get(DOCS)![0].bytes;
    await freshPhone();

    const { alone, result } = await importBack(bytes);
    // سامي and منى have no transactions: they come back all the same.
    expect(alone.map((p) => p.name).sort()).toEqual(['سامي', 'منى خالد']);
    expect(result).toEqual({ persons: 3, transactions: 2 });
    expect(await personRows()).toEqual(before.people);
    expect(await transactionRows()).toEqual(before.txs);
    expect(await totals()).toEqual(before.sums);
  },
);

it('someone already in the notebook is never doubled or changed', async () => {
  await exportNotebook('ar', '2026-12-25');
  const bytes = mockFolders.get(DOCS)![0].bytes;
  await freshPhone();
  await store.writeChange('person', 'create', P2, {
    name: 'سامى',
    phone: null,
    relationship: 'زميلي',
    notes: null,
  });
  const { alone, result } = await importBack(bytes);
  expect(alone).toEqual([]);
  expect(result.persons).toBe(1);
  const people = await personRows();
  expect(people.map((p) => p[0])).toEqual(['سامى', 'هدى']);
  expect(people[0]).toEqual(['سامى', null, 'زميلي', null]);
});

it('a file with only people, no transactions, imports too', async () => {
  await freshPhone();
  await store.writeChange('person', 'create', P1, {
    name: 'هدى',
    phone: '+201012345678',
    relationship: 'بنت خالتي',
    notes: null,
  });
  await store.writeChange('person', 'create', P2, {
    name: 'سامي',
    phone: null,
    relationship: null,
    notes: null,
  });
  await exportNotebook('ar', '2026-12-25');
  const bytes = mockFolders.get(DOCS)![0].bytes;
  await freshPhone();
  const { table, alone, result } = await importBack(bytes);
  expect(table.rows).toHaveLength(0);
  expect(alone).toHaveLength(2);
  expect(result).toEqual({ persons: 2, transactions: 0 });
  expect(await personRows()).toEqual([
    ['سامي', null, null, null],
    ['هدى', '+201012345678', 'بنت خالتي', null],
  ]);
});

// Spec 015, finding 6 (Zaki, Jan 2): correcting a name in the file must not leave the old one too.
describe('a name corrected among the transactions of Nuqta’s own file', () => {
  const people: [string, string, string | null, string | null, string | null][] = [
    ['1', 'أحمد سامى', null, null, 'ساكن جنبنا'],
    ['2', 'بسمة علي', null, null, 'زميلة الشغل'],
    ['3', 'هاني فؤاد', '+201012345678', 'خالي', null],
    ['4', 'ياسر نبيل', null, 'صاحبي', null],
    ['5', 'يمنى خالد', null, null, null],
  ];
  // Everybody gave the same on the same day, and the last one has no transactions.
  const gifts = ['1', '2', '3', '3', '4'];
  const id = (n: string) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000010${n}`;

  const exported = async () => {
    await freshPhone();
    for (const [n, name, phone, relationship, notes] of people)
      await store.writeChange('person', 'create', id(n), { name, phone, relationship, notes });
    for (const [i, n] of gifts.entries())
      await store.writeChange('transaction', 'create', `bbbbbbbb-bbbb-4bbb-8bbb-00000000010${i}`, {
        person_id: id(n),
        occasion_id: null,
        direction: 'RECEIVED',
        amount_minor: 50000,
        transaction_date: '2026-06-01',
        note: null,
      });
    await exportNotebook('ar', '2026-12-25');
    const { bytes } = mockFolders.get(DOCS)![0];
    await freshPhone();
    return bytes;
  };
  /** Changes the transactions' rows only, as a user who corrects the first tab does. */
  const rows =
    (change: (rows: string[][]) => string[][]) =>
    ([transactions, ...rest]: XlsxSheet[]): XlsxSheet[] => {
      const [head, ...data] = transactions.rows;
      return [{ ...transactions, rows: [head, ...change(data)] }, ...rest];
    };
  const rename = (names: Record<string, string>) =>
    rows((data) => data.map(([name, ...cells]) => [names[name] ?? name, ...cells]));

  it('gives the person the new name once, with their details, and leaves the others alone', async () => {
    const bytes = await exported();
    const { alone, result } = await importBack(
      bytes,
      rename({ 'أحمد سامى': 'أحمد سالم', 'بسمة علي': 'بسمة علاء', 'هاني فؤاد': 'هاني فاروق' }),
    );
    expect(alone.map((p) => p.name)).toEqual(['يمنى خالد']);
    expect(result).toEqual({ persons: 5, transactions: 5 });
    expect(await personRows()).toEqual([
      ['أحمد سالم', null, null, 'ساكن جنبنا'],
      ['بسمة علاء', null, null, 'زميلة الشغل'],
      ['هاني فاروق', '+201012345678', 'خالي', null],
      ['ياسر نبيل', null, 'صاحبي', null],
      ['يمنى خالد', null, null, null],
    ]);
  });

  it('corrected to someone else in the file: one person, with the details either had', async () => {
    const bytes = await exported();
    const { result } = await importBack(bytes, rename({ 'ياسر نبيل': 'بسمة علي' }));
    expect(result).toEqual({ persons: 4, transactions: 5 });
    expect((await personRows())[1]).toEqual(['بسمة علي', null, 'صاحبي', 'زميلة الشغل']);
  });

  it.each([
    ['sorted another way', (data: string[][]) => [...data].reverse()],
    ['with a row taken out', (data: string[][]) => data.slice(1)],
  ])('a file %s: nobody is dropped on a guess', async (_, change) => {
    const bytes = await exported();
    const { alone } = await importBack(bytes, (sheets) =>
      rows(change)(rename({ 'ياسر نبيل': 'ياسر نبيه' })(sheets)),
    );
    expect(alone.map((p) => p.name)).toContain('ياسر نبيل');
  });

  it('a row that now belongs to somebody with another phone doesn’t take the old person’s', async () => {
    const bytes = await exported();
    const { alone } = await importBack(
      bytes,
      rows((data) =>
        data.map((row) =>
          row[0] === 'هاني فؤاد'
            ? row.map((c, i) => (i === 0 ? 'سيد عمر' : c === '010 12345678' ? '011 12345678' : c))
            : row,
        ),
      ),
    );
    expect(alone.map((p) => p.name)).toEqual(['هاني فؤاد', 'يمنى خالد']);
  });
});

// Spec 015, finding 4 (Zaki, Jan 2).
describe('phone numbers between phones set to different countries', () => {
  const NUMBERS = ['+201012345678', '+20221234567', '+966501234567', '+821012345678'];
  const between = async (from: string, to: string) => {
    await freshPhone();
    for (const [i, phone] of NUMBERS.entries())
      await store.writeChange('person', 'create', `aaaaaaaa-aaaa-4aaa-8aaa-00000000020${i}`, {
        name: `شخص رقم ${i}`,
        phone,
        relationship: null,
        notes: null,
      });
    mockRegion = from;
    await exportNotebook('ar', '2026-12-25');
    const { bytes } = mockFolders.get(DOCS)![0];
    await freshPhone();
    mockRegion = to;
    await importBack(bytes);
    return (await personRows()).map((p) => p[1]);
  };

  it.each([
    ['EG', 'SA'],
    ['EG', 'KR'],
    ['SA', 'EG'],
    ['KR', 'EG'],
    ['US', 'SA'],
  ])('exported on %s, imported on %s: every number is the same', async (from, to) => {
    expect(await between(from, to)).toEqual(NUMBERS);
  });

  it('a file exported before this on a Saudi phone still reads on one', async () => {
    mockRegion = 'SA';
    await importSheet([], undefined, undefined, [
      { name: 'منى خالد', phone: '050 123 4567', relationship: null, notes: null },
    ]);
    expect((await personRows()).find((p) => p[0] === 'منى خالد')![1]).toBe('+966501234567');
  });
});

it('a CSV or someone else’s sheet adds no one beyond its rows', () => {
  expect(peopleWithoutRows(null, [{ name: 'هدى' }])).toEqual([]);
});

it('the folder picker is a screen of ours: an update must not restart the app under it', async () => {
  let during = false;
  pick.mockImplementation(async () => {
    during = systemScreenOpen();
    return { uri: DOCS };
  });
  await exportNotebook('ar', '2026-12-25');
  expect(during).toBe(true);
  expect(systemScreenOpen()).toBe(false);
});

it('takes the occasions too, also one with no transactions', async () => {
  const O1 = 'dddddddd-dddd-4ddd-8ddd-000000000001';
  await store.writeChange('occasion', 'create', O1, {
    title: 'فرحي',
    occasion_date: '2026-06-01',
    notes: 'قاعة النيل',
  });
  await store.writeChange('occasion', 'create', 'dddddddd-dddd-4ddd-8ddd-000000000002', {
    title: 'سبوع',
    occasion_date: null,
    notes: null,
  });
  await store.writeChange('transaction', 'update', 'cccccccc-cccc-4ccc-8ccc-000000000001', {
    occasion_id: O1,
  });
  await exportNotebook('ar', '2026-12-27');
  const { occasions } = workbookTables(readXlsx(mockFolders.get(DOCS)![0].bytes));
  expect(occasions!.list).toEqual([
    { title: 'فرحي', date: '2026-06-01', notes: 'قاعة النيل', number: null },
    { title: 'سبوع', date: null, notes: null, number: null },
  ]);
  expect([...occasions!.byLine.values()]).toEqual([
    { title: 'فرحي', date: '2026-06-01', number: null },
  ]);
});
