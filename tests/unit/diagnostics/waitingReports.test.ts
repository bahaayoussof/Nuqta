// "Delete account" and the crash reports waiting for a connection (spec 018, finding 8).
import { eraseDevice } from '@/services/backup/eraseDevice';
import { deleteWaitingReports } from '@/services/diagnostics/waitingReports';

const mockFiles = new Set<string>();
const mockStuck = new Set<string>();
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  readDirectoryAsync: async (dir: string) => {
    const inside = [...mockFiles].filter((file) => file.startsWith(dir));
    if (!inside.length) throw new Error('not a folder');
    return [...new Set(inside.map((file) => file.slice(dir.length).split('/')[0]))];
  },
  deleteAsync: async (uri: string) => {
    if (mockStuck.has(uri)) throw new Error('not deleted');
    mockFiles.delete(uri);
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

// As sentry-android 8.67.0 lays them out, under a folder named after the project.
const PROJECT = 'file:///cache/sentry/0a1b2c/';
const REPORTS = [`${PROJECT}one.envelope`, `${PROJECT}two.envelope`, `${PROJECT}outbox/three`];
const KEPT = [
  `${PROJECT}session.json`,
  `${PROJECT}scope-cache/breadcrumbs.json`,
  'file:///cache/sentry/app_start_config',
  'file:///cache/http-cache/a.envelope',
];

beforeEach(() => {
  mockFiles.clear();
  mockStuck.clear();
  for (const file of [...REPORTS, ...KEPT]) mockFiles.add(file);
});

test('delete account removes the waiting reports, and not what the running SDK needs', async () => {
  await eraseDevice();
  expect([...mockFiles]).toEqual(KEPT);
});

test('a report that can’t be deleted stops neither the others nor the erase', async () => {
  mockStuck.add(REPORTS[0]);
  await expect(eraseDevice()).resolves.toBeUndefined();
  expect([...mockFiles]).toEqual([REPORTS[0], ...KEPT]);
});

test('with no reports folder there is nothing to do', async () => {
  mockFiles.clear();
  await expect(deleteWaitingReports()).resolves.toBeUndefined();
});
