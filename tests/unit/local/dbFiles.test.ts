// 007 T008 (FR-025l, research R2; replaces deleteDb.test.ts): removal is file-level — the main
// file and its three side files are deleted without ever opening the database; missing files are
// already removed (repeatable); any surviving file fails the removal so its marker stays.
import * as SQLite from 'expo-sqlite';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LocalStoreError } from '@/services/local/db';
import { deleteDbFiles } from '@/services/local/dbFiles';

const mockDir = mkdtempSync(join(tmpdir(), 'nuqta-dbfiles-'));

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn() }));
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);

const faults = () =>
  jest.requireMock('expo-file-system').__faults as Record<string, RegExp | undefined>;
const NAME = 'nuqta-x.db';
const OTHER = 'nuqta-y.db';
const ALL = ['', '-wal', '-journal', '-shm'];
const write = (name: string, suffixes: string[]) =>
  suffixes.forEach((s) => writeFileSync(join(mockDir, name + s), 'x'));
const left = () => readdirSync(mockDir).sort();

beforeEach(() => {
  for (const f of readdirSync(mockDir)) rmSync(join(mockDir, f));
  for (const k of Object.keys(faults())) delete faults()[k];
});
afterAll(() => {
  expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
  expect(SQLite.deleteDatabaseAsync).not.toHaveBeenCalled();
  rmSync(mockDir, { recursive: true, force: true });
});

test('removes main, -wal, -journal and -shm; other files untouched', async () => {
  write(NAME, ALL);
  write(OTHER, ALL);
  await deleteDbFiles(NAME);
  expect(left()).toEqual(ALL.map((s) => OTHER + s).sort());
});

test.each([[[]], [['']], [['-wal', '-shm']], [['-journal']], [['-wal']]])(
  'subset %j present → succeeds and is repeatable',
  async (present) => {
    write(NAME, present);
    await deleteDbFiles(NAME);
    await deleteDbFiles(NAME);
    expect(left()).toEqual([]);
  },
);

test('a surviving file → LocalStoreError(io)', async () => {
  write(NAME, ALL);
  faults().survive = /-shm$/;
  const error = await deleteDbFiles(NAME).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('io');
  expect(existsSync(join(mockDir, `${NAME}-shm`))).toBe(true);
});

test('a failing delete → LocalStoreError(io)', async () => {
  write(NAME, ALL);
  faults().delete = /\.db$/;
  await expect(deleteDbFiles(NAME)).rejects.toMatchObject({ category: 'io' });
  expect(existsSync(join(mockDir, NAME))).toBe(true);
});
