// "Delete account" and the app's cache: what the user's own files left there goes too (spec 016,
// finding 6). The rest of the erase is in backupService.test.ts, on real files.
import { eraseDevice } from '@/services/backup/eraseDevice';
import { SHARE_DIR } from '@/services/sheetExport/shareDir';

const CACHE = 'file:///cache/';
const mockCached = new Set<string>();
const mockStuck = new Set<string>();
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  deleteAsync: async (uri: string) => {
    if (mockStuck.has(uri)) throw new Error('not deleted');
    mockCached.delete(uri);
  },
}));
jest.mock('@/services/db/localStore', () => ({
  STORE_FILE: 'nuqta.db',
  closeLocalStore: async (then: () => Promise<void>) => then(),
}));
jest.mock('@/services/db/dbFiles', () => ({
  NEXT_SUFFIX: '.next',
  brokenStoreFiles: () => [],
  deleteDbFiles: async () => undefined,
}));
jest.mock('@/services/db/legacyStore', () => ({ legacyStoreFiles: () => [] }));

beforeEach(() => {
  mockCached.clear();
  mockStuck.clear();
  for (const dir of ['ImagePicker', SHARE_DIR, 'http-cache']) mockCached.add(CACHE + dir);
});

test('the copy of a shared sheet goes, as the picked photos do; nothing else of the cache', async () => {
  await eraseDevice();
  expect([...mockCached]).toEqual([`${CACHE}http-cache`]);
});

test('one that can’t be deleted stops neither the other nor the erase', async () => {
  mockStuck.add(`${CACHE}ImagePicker`);
  await expect(eraseDevice()).resolves.toBeUndefined();
  expect(mockCached.has(CACHE + SHARE_DIR)).toBe(false);
});
