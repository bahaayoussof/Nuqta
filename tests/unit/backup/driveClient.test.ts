// Drive backup trial: the Drive REST client over a fake fetch. Only the "Nuqta" folder (drive.file),
// created when missing; a 401 or a missing scope retried once with a fresh token; Drive's errors
// mapped to the codes the screens show.
import {
  createDriveClient,
  DOWNLOAD_FILE,
  MAX_BACKUP_DOWNLOAD_BYTES,
  type DriveBackup,
  type FetchLike,
  type FolderIdStore,
} from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';

const mockDownloadAsync = jest.fn(async () => ({ status: 200 }));
const mockGetInfoAsync = jest.fn(async () => ({ exists: true, size: 3 }));
const mockDeleteAsync = jest.fn(async () => undefined);
const mockReadAsStringAsync = jest.fn(async () => '');
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///document/',
  downloadAsync: (...args: unknown[]) => mockDownloadAsync(...args),
  getInfoAsync: (...args: unknown[]) => mockGetInfoAsync(...args),
  deleteAsync: (...args: unknown[]) => mockDeleteAsync(...args),
  readAsStringAsync: (...args: unknown[]) => mockReadAsStringAsync(...args),
}));

beforeEach(() => {
  mockDownloadAsync.mockClear();
  mockDownloadAsync.mockResolvedValue({ status: 200 });
  mockGetInfoAsync.mockClear();
  mockGetInfoAsync.mockResolvedValue({ exists: true, size: 3 });
  mockDeleteAsync.mockClear();
  mockDeleteAsync.mockResolvedValue(undefined);
  mockReadAsStringAsync.mockClear();
  mockReadAsStringAsync.mockResolvedValue('');
});

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };

const props = (createdAt: number) => ({
  schema: 1,
  deviceId: 'dev-a',
  createdAt,
  appVersion: '1.0.0',
  persons: 1,
  occasions: 0,
  transactions: 0,
  deleted: 0,
});

function setup(responses: { status: number; body?: unknown }[]) {
  return setupWith(responses);
}

function setupWith(responses: { status: number; body?: unknown }[], folderIds?: FolderIdStore) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    const next = responses.shift();
    if (!next) throw new TypeError('Network request failed');
    const text = typeof next.body === 'string' ? next.body : JSON.stringify(next.body ?? {});
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => JSON.parse(text),
      text: async () => text,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    };
  };
  let n = 0;
  const auth = {
    accessToken: jest.fn(async () => `token-${++n}`),
    invalidate: jest.fn(async () => undefined),
  };
  return { calls, auth, drive: createDriveClient(auth, fetchImpl, folderIds) };
}

const file = (id: string, createdAt: number, extra: Record<string, string> = {}) => ({
  id,
  name: `nuqta-${createdAt}.db`,
  size: '1234',
  md5Checksum: 'abc',
  appProperties: {
    schema: '1',
    deviceId: 'dev-a',
    createdAt: String(createdAt),
    appVersion: '1.0.0',
    persons: '2',
    occasions: '1',
    transactions: '5',
    ...extra,
  },
});

const FOLDER_FOUND = { status: 200, body: { files: [{ id: 'folder-1' }] } };
const NO_FOLDER = { status: 200, body: { files: [] } };
const query = (url: string) => new URL(url).searchParams.get('q') ?? '';

test('list reads the Nuqta folder, newest first, with the backup properties as numbers', async () => {
  const { calls, drive } = setup([
    FOLDER_FOUND,
    { status: 200, body: { files: [file('a', 100), file('b', 300)] } },
  ]);
  const list = await drive.list();
  expect(query(calls[0].url)).toContain("name = 'Nuqta'");
  expect(query(calls[1].url)).toContain("'folder-1' in parents");
  expect(calls.some((c) => c.url.includes('appDataFolder'))).toBe(false);
  expect(calls[0].headers.Authorization).toBe('Bearer token-1');
  expect(list.map((b) => b.id)).toEqual(['b', 'a']);
  expect(list[0]).toMatchObject({
    schema: 1,
    deviceId: 'dev-a',
    createdAt: 300,
    md5: 'abc',
    size: 1234,
    persons: 2,
    occasions: 1,
    transactions: 5,
  });
});

test('list: no Nuqta folder → no backups, and no folder is created', async () => {
  const { calls, drive } = setup([NO_FOLDER]);
  await expect(drive.list()).resolves.toEqual([]);
  expect(calls).toHaveLength(1);
  expect(calls[0].method).toBe('GET');
});

test('upload sends one multipart request into the Nuqta folder with the properties as strings', async () => {
  const { calls: all, drive } = setup([FOLDER_FOUND, { status: 200, body: file('new', 500) }]);
  const bytes = new Uint8Array([83, 81, 76]);
  const out = await drive.upload(bytes, {
    schema: 1,
    deviceId: 'dev-a',
    createdAt: 500,
    appVersion: '1.0.0',
    persons: 2,
    occasions: 1,
    transactions: 5,
  });
  expect(out.id).toBe('new');
  const calls = all.slice(1); // after the folder lookup
  expect(calls[0].method).toBe('POST');
  expect(calls[0].url).toContain('uploadType=multipart');
  expect(calls[0].headers['Content-Type']).toMatch(/^multipart\/related; boundary=/);
  const body = new TextDecoder().decode(calls[0].body as Uint8Array);
  const metadata = JSON.parse(body.split('\r\n')[3]);
  expect(metadata.parents).toEqual(['folder-1']);
  expect(metadata.name).toBe('nuqta-500.db');
  expect(metadata.appProperties).toMatchObject({
    deviceId: 'dev-a',
    createdAt: '500',
    persons: '2',
  });
  expect(body).toContain('SQL');
});

test('a missing folder is created in My Drive, remembered, and used for the upload', async () => {
  const ids = { id: null as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { calls, drive } = setupWith(
    [NO_FOLDER, { status: 200, body: { id: 'folder-new' } }, { status: 200, body: file('n', 1) }],
    folderIds,
  );
  await drive.upload(new Uint8Array([1]), props(1));
  expect(calls[1].method).toBe('POST');
  expect(JSON.parse(calls[1].body as string)).toEqual({
    name: 'Nuqta',
    mimeType: 'application/vnd.google-apps.folder',
  });
  expect(ids.id).toBe('folder-new');
  const body = new TextDecoder().decode(calls[2].body as Uint8Array);
  expect(JSON.parse(body.split('\r\n')[3]).parents).toEqual(['folder-new']);
});

test('a remembered folder id that 404s is looked up by name, and recreated when gone', async () => {
  const ids = { id: 'folder-deleted' as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { calls, drive } = setupWith(
    [
      { status: 404, body: '{}' }, // GET the remembered id
      NO_FOLDER, // search by name
      { status: 200, body: { id: 'folder-2' } }, // create
      { status: 200, body: file('n', 1) }, // upload
    ],
    folderIds,
  );
  await drive.upload(new Uint8Array([1]), props(1));
  expect(calls[0].url).toContain('/files/folder-deleted?fields=id,trashed');
  expect(ids.id).toBe('folder-2');
});

test('a remembered folder that still exists is used without a search', async () => {
  const folderIds = { get: async () => 'folder-1', set: jest.fn(async () => undefined) };
  const { calls, drive } = setupWith(
    [
      { status: 200, body: { id: 'folder-1', trashed: false } },
      { status: 200, body: { files: [file('a', 1)] } },
    ],
    folderIds,
  );
  await drive.list();
  expect(query(calls[1].url)).toContain("'folder-1' in parents");
  expect(folderIds.set).not.toHaveBeenCalled();
  expect(drive.wasFolderAmbiguous?.()).toBe(false);
});

test('removeFolder deletes every Nuqta folder the app made, the binned one too, and forgets the id', async () => {
  const ids = { id: 'folder-1' as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { calls, drive } = setupWith(
    [
      { status: 200, body: { files: [{ id: 'folder-1' }, { id: 'folder-old' }] } },
      { status: 204, body: '' },
      { status: 404, body: '{}' }, // already gone: nothing to do
    ],
    folderIds,
  );
  await drive.removeFolder();
  expect(query(calls[0].url)).toContain("name = 'Nuqta'");
  expect(query(calls[0].url)).not.toContain('trashed');
  expect(calls.slice(1).map((c) => [c.method, c.url.split('/files/')[1]])).toEqual([
    ['DELETE', 'folder-1'],
    ['DELETE', 'folder-old'],
  ]);
  expect(ids.id).toBeNull();
});

test('removeFolder follows every page of folders before deleting', async () => {
  const { calls, drive } = setup([
    { status: 200, body: { files: [{ id: 'a' }], nextPageToken: 'p2' } },
    { status: 200, body: { files: [{ id: 'b' }] } },
    { status: 204, body: '' },
    { status: 204, body: '' },
  ]);
  await drive.removeFolder();
  expect(new URL(calls[1].url).searchParams.get('pageToken')).toBe('p2');
  expect(calls.slice(2).map((c) => [c.method, c.url.split('/files/')[1]])).toEqual([
    ['DELETE', 'a'],
    ['DELETE', 'b'],
  ]);
});

test('removeFolder with no folder deletes nothing', async () => {
  const { calls, drive } = setup([NO_FOLDER]);
  await drive.removeFolder();
  expect(calls).toHaveLength(1);
});

test('removeFolder offline → offline, and the folder id is kept', async () => {
  const ids = { id: 'folder-1' as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { drive } = setupWith([{ status: 200, body: { files: [{ id: 'folder-1' }] } }], folderIds);
  await expect(drive.removeFolder()).rejects.toMatchObject({ code: 'offline' });
  expect(ids.id).toBe('folder-1');
});

test('a 401 drops the token and retries once with a fresh one', async () => {
  const { calls, auth, drive } = setup([{ status: 401 }, NO_FOLDER]);
  await expect(drive.list()).resolves.toEqual([]);
  expect(auth.invalidate).toHaveBeenCalledWith('token-1');
  expect(calls.map((c) => c.headers.Authorization)).toEqual(['Bearer token-1', 'Bearer token-2']);
});

test('a second 401 is a permission error (link again)', async () => {
  const { drive } = setup([{ status: 401 }, { status: 401 }]);
  await expect(drive.list()).rejects.toMatchObject({ code: 'permission' });
});

const SCOPE_403 = {
  status: 403,
  body: '{"error":{"errors":[{"reason":"insufficientPermissions"}],"status":"PERMISSION_DENIED"}}',
};

test('a 403 for a missing scope drops the token once and retries the call', async () => {
  const { calls, auth, drive } = setup([SCOPE_403, NO_FOLDER]);
  await expect(drive.list()).resolves.toEqual([]);
  expect(auth.invalidate).toHaveBeenCalledTimes(1);
  expect(calls.map((c) => c.headers.Authorization)).toEqual(['Bearer token-1', 'Bearer token-2']);
});

test('the missing scope again after the retry → reconsent (never silent)', async () => {
  const { auth, drive } = setup([SCOPE_403, SCOPE_403]);
  await expect(drive.list()).rejects.toMatchObject({ code: 'reconsent' });
  expect(auth.invalidate).toHaveBeenCalledTimes(1);
});

test('no silent token for the new scope after the retry → reconsent', async () => {
  const { auth, drive } = setup([SCOPE_403]);
  auth.accessToken
    .mockImplementationOnce(async () => 'token-old')
    .mockImplementationOnce(async () => {
      throw new BackupError('permission');
    });
  await expect(drive.list()).rejects.toMatchObject({ code: 'reconsent' });
});

test.each([
  [403, 'drive_full', '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}'],
  [403, 'permission', '{"error":{"errors":[{"reason":"forbidden"}]}}'],
  [404, 'not_found', '{}'],
  [500, 'generic', '{}'],
])('status %i → %s', async (status, code, body) => {
  const { drive } = setup([]);
  mockDownloadAsync.mockResolvedValueOnce({ status });
  mockReadAsStringAsync.mockResolvedValueOnce(body);
  const error = await drive
    .download({ id: 'x', size: 0 } as DriveBackup)
    .catch((e: unknown) => e);
  expect(error).toBeInstanceOf(BackupError);
  expect((error as BackupError).code).toBe(code);
});

// --- download to a file (never into memory) --------------------------------------------------

const DOWNLOAD_URI = `file:///document/SQLite/${DOWNLOAD_FILE}`;

test('download writes the backup to the SQLite directory, with the token', async () => {
  const { auth, drive } = setup([]);
  await drive.download({ id: 'abc', size: 3 } as DriveBackup);
  expect(mockDownloadAsync).toHaveBeenCalledWith(
    'https://www.googleapis.com/drive/v3/files/abc?alt=media',
    DOWNLOAD_URI,
    { headers: { Authorization: 'Bearer token-1' } },
  );
  expect(auth.invalidate).not.toHaveBeenCalled();
  expect(mockDeleteAsync).not.toHaveBeenCalled();
});

test('a backup past 50MB is refused before any network', async () => {
  const { drive } = setup([]);
  await expect(
    drive.download({ id: 'abc', size: MAX_BACKUP_DOWNLOAD_BYTES + 1 } as DriveBackup),
  ).rejects.toMatchObject({ code: 'corrupt' });
  expect(mockDownloadAsync).not.toHaveBeenCalled();
});

test('a download that lands past 50MB is deleted and refused', async () => {
  const { drive } = setup([]);
  mockGetInfoAsync.mockResolvedValueOnce({ exists: true, size: MAX_BACKUP_DOWNLOAD_BYTES + 1 });
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toMatchObject({
    code: 'corrupt',
  });
  expect(mockDeleteAsync).toHaveBeenCalledWith(DOWNLOAD_URI, { idempotent: true });
});

test('download: a 401 drops the token and retries once with a fresh one', async () => {
  const { auth, drive } = setup([]);
  mockDownloadAsync.mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({ status: 200 });
  await drive.download({ id: 'abc', size: 3 } as DriveBackup);
  expect(auth.invalidate).toHaveBeenCalledWith('token-1');
  expect(mockDownloadAsync).toHaveBeenCalledTimes(2);
  expect(mockDownloadAsync.mock.calls[1][2]).toEqual({
    headers: { Authorization: 'Bearer token-2' },
  });
});

test('download: no connection → offline, and the partial file is deleted', async () => {
  const { drive } = setup([]);
  mockDownloadAsync.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toMatchObject({
    code: 'offline',
  });
  expect(mockDeleteAsync).toHaveBeenCalledWith(DOWNLOAD_URI, { idempotent: true });
});

test('no connection → offline', async () => {
  const { drive } = setup([]);
  await expect(drive.remove('x')).rejects.toMatchObject({ code: 'offline' });
});

test('a fetch that throws a non-network TypeError is generic, not offline', async () => {
  const auth = {
    accessToken: jest.fn(async () => 'token-1'),
    invalidate: jest.fn(async () => undefined),
  };
  const fetchImpl: FetchLike = async () => {
    throw new TypeError("Cannot read properties of null (reading 'id')");
  };
  const drive = createDriveClient(auth, fetchImpl);
  await expect(drive.remove('x')).rejects.toMatchObject({ code: 'generic' });
});

// --- list pagination (L5) and folder ambiguity (L6) ----------------------------------------------

test('list follows nextPageToken across pages (L5)', async () => {
  const { calls, drive } = setup([
    FOLDER_FOUND,
    { status: 200, body: { files: [file('a', 100)], nextPageToken: 'p2' } },
    { status: 200, body: { files: [file('b', 300)] } },
  ]);
  const list = await drive.list();
  expect(list.map((b) => b.id)).toEqual(['b', 'a']);
  expect(calls).toHaveLength(3);
  expect(new URL(calls[2].url).searchParams.get('pageToken')).toBe('p2');
});

test('a name search that finds two Nuqta folders marks the folder ambiguous and uses the oldest (L6)', async () => {
  const { calls, drive } = setup([
    { status: 200, body: { files: [{ id: 'folder-old' }, { id: 'folder-new' }] } },
    { status: 200, body: { files: [file('a', 100)] } },
  ]);
  const list = await drive.list();
  expect(list.map((b) => b.id)).toEqual(['a']);
  expect(query(calls[1].url)).toContain("'folder-old' in parents");
  expect(drive.wasFolderAmbiguous?.()).toBe(true);
});

test('wasFolderAmbiguous is false after removeFolder (L6)', async () => {
  const { drive } = setup([
    { status: 200, body: { files: [{ id: 'folder-old' }, { id: 'folder-new' }] } },
    { status: 200, body: { files: [] } },
    { status: 200, body: { files: [{ id: 'folder-old' }, { id: 'folder-new' }] } },
    { status: 204, body: '' },
    { status: 204, body: '' },
  ]);
  await drive.list();
  expect(drive.wasFolderAmbiguous?.()).toBe(true);
  await drive.removeFolder();
  expect(drive.wasFolderAmbiguous?.()).toBe(false);
});
