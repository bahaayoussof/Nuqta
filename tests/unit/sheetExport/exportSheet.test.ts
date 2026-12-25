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
import { workbookTables } from '@/features/sheetImport/workbookTables';
import { readXlsx } from '@/features/sheetImport/xlsxReader';
import { createLocalStore, type LocalStore, setCurrentStore } from '@/services/db/localStore';
import { exportNotebook, SheetExportError } from '@/services/sheetExport/sheetExportService';
import { importSheet, listRecorded } from '@/services/sheetImport/sheetImportRepository';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'EG' }] }));

const mockFolders = new Map<string, { name: string; mime: string | null; bytes: Uint8Array }[]>();
const mockBroken = new Set<string>();
const mockGone = new Set<string>();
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
      return {
        uri: `${this.uri}/document/${encodeURIComponent(`primary:Documents/${real}`)}`,
        write: async (bytes: Uint8Array) => {
          files.push({ name: real, mime, bytes });
        },
      };
    }
  }
  return { Directory: MockDirectory, File: class {}, Paths: {} };
});

const pick = Directory.pickDirectoryAsync as unknown as jest.Mock;
const DOCS = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments';
const NUQTA = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FNuqta';
const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';

let db: NodeSqliteDb;
let store: LocalStore;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockFolders.clear();
  mockBroken.clear();
  mockGone.clear();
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

  const [hoda] = await store.list('person');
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
