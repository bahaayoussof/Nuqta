// Drive backup trial: the Drive REST client over a fake fetch. Only the "Nuqta" folder (drive.file),
// created when missing; a 401 or a missing scope retried once with a fresh token; Drive's errors
// mapped to the codes the screens show.
import {
  CHUNK_TIMEOUT_MS,
  createDriveClient,
  DOWNLOAD_SILENCE_MS,
  REQUEST_TIMEOUT_MS,
  DOWNLOAD_FILE,
  MAX_ERROR_BODY_BYTES,
  UPLOAD_CHUNK_BYTES,
  type DriveBackup,
  type FetchLike,
  type FolderIdStore,
  type UploadSource,
} from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';

const mockDownloadAsync = jest.fn(async () => ({ status: 200 }));
const mockCancelAsync = jest.fn(async () => undefined);
const mockGetInfoAsync = jest.fn(async () => ({ exists: true, size: 3 }));
const mockDeleteAsync = jest.fn(async () => undefined);
const mockReadAsStringAsync = jest.fn(async () => '');
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///document/',
  createDownloadResumable: (...args: unknown[]) => ({
    downloadAsync: () => mockDownloadAsync(...args),
    cancelAsync: () => mockCancelAsync(),
  }),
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

type FakeResponse = { status: number; body?: unknown; headers?: Record<string, string> };

function setup(responses: FakeResponse[]) {
  return setupWith(responses);
}

function setupWith(responses: FakeResponse[], folderIds?: FolderIdStore) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    const next = responses.shift();
    if (!next) throw new TypeError('Network request failed');
    const text = typeof next.body === 'string' ? next.body : JSON.stringify(next.body ?? {});
    const headers = next.headers ?? {};
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      headers: {
        get: (name: string) => {
          const found = Object.entries(headers).find(
            ([k]) => k.toLowerCase() === name.toLowerCase(),
          );
          return found ? found[1] : null;
        },
      },
      text: async () => text,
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
/** A resumable session started: Drive answers the initiation with a `Location` header. */
const SESSION = { status: 200, body: {}, headers: { Location: 'https://upload.example/session' } };

/** An UploadSource over bytes in memory (the production one reads a file in chunks). */
const source = (bytes: Uint8Array): UploadSource & { closed: boolean } => {
  let offset = 0;
  const src: UploadSource & { closed: boolean } = {
    size: bytes.length,
    read: async (length: number) => {
      const chunk = bytes.slice(offset, offset + length);
      offset += chunk.length;
      return chunk;
    },
    close: () => {
      src.closed = true;
    },
    closed: false,
  };
  return src;
};

test('list reads the Nuqta folder, newest first, with the backup properties as numbers', async () => {
  const { calls, drive } = setup([
    FOLDER_FOUND,
    { status: 200, body: { files: [file('b', 300), file('a', 100)] } },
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

test('uploadFile starts a resumable session and uploads the file in chunks', async () => {
  const bytes = new Uint8Array(2 * UPLOAD_CHUNK_BYTES + 10).map((_, i) => i % 251);
  const { calls: all, drive } = setup([
    FOLDER_FOUND,
    SESSION,
    { status: 308, body: '' },
    { status: 308, body: '' },
    { status: 200, body: file('new', 500) },
  ]);
  const src = source(bytes);
  const out = await drive.uploadFile(src, {
    schema: 1,
    deviceId: 'dev-a',
    createdAt: 500,
    appVersion: '1.0.0',
    persons: 2,
    occasions: 1,
    transactions: 5,
  });
  expect(out.id).toBe('new');
  expect(src.closed).toBe(true);
  const calls = all.slice(1); // after the folder lookup
  expect(calls[0].method).toBe('POST');
  expect(calls[0].url).toContain('uploadType=resumable');
  expect(calls[0].headers['X-Upload-Content-Length']).toBe(String(bytes.length));
  const metadata = JSON.parse(calls[0].body as string);
  expect(metadata.parents).toEqual(['folder-1']);
  expect(metadata.name).toBe('nuqta-500.db');
  expect(metadata.appProperties).toMatchObject({
    deviceId: 'dev-a',
    createdAt: '500',
    persons: '2',
  });
  // Three chunks: two full 256 KiB ones, then the 10-byte tail — every byte, in order.
  expect(calls.slice(1).map((c) => [c.method, c.url, c.headers['Content-Range']])).toEqual([
    ['PUT', 'https://upload.example/session', `bytes 0-${UPLOAD_CHUNK_BYTES - 1}/${bytes.length}`],
    [
      'PUT',
      'https://upload.example/session',
      `bytes ${UPLOAD_CHUNK_BYTES}-${2 * UPLOAD_CHUNK_BYTES - 1}/${bytes.length}`,
    ],
    [
      'PUT',
      'https://upload.example/session',
      `bytes ${2 * UPLOAD_CHUNK_BYTES}-${bytes.length - 1}/${bytes.length}`,
    ],
  ]);
  const sent = new Uint8Array(bytes.length);
  let at = 0;
  for (const c of calls.slice(1)) {
    const chunk = c.body as Uint8Array;
    sent.set(chunk, at);
    at += chunk.length;
  }
  expect(at).toBe(bytes.length);
  expect(sent).toEqual(bytes);
});

test('uploadFile: a 401 on a chunk drops the token and retries that chunk once', async () => {
  const { calls, auth, drive } = setup([
    FOLDER_FOUND,
    SESSION,
    { status: 401, body: '{}' },
    { status: 200, body: file('n', 1) },
  ]);
  const out = await drive.uploadFile(source(new Uint8Array([1, 2, 3])), props(1));
  expect(out.id).toBe('n');
  expect(auth.invalidate).toHaveBeenCalledWith('token-3');
  expect(calls[2].headers.Authorization).toBe('Bearer token-3');
  expect(calls[3].headers.Authorization).toBe('Bearer token-4');
  expect(calls[3].headers['Content-Range']).toBe('bytes 0-2/3');
  expect(calls[3].body).toEqual(new Uint8Array([1, 2, 3]));
});

test('uploadFile: a session start without a Location is a generic error, not offline', async () => {
  const { drive } = setup([FOLDER_FOUND, { status: 200, body: {} }]);
  await expect(drive.uploadFile(source(new Uint8Array([1])), props(1))).rejects.toMatchObject({
    code: 'generic',
  });
});

test('uploadFile: no connection on a chunk → offline, and the source is closed', async () => {
  const { drive } = setup([FOLDER_FOUND, SESSION]);
  const src = source(new Uint8Array([1]));
  await expect(drive.uploadFile(src, props(1))).rejects.toMatchObject({ code: 'offline' });
  expect(src.closed).toBe(true);
});

test('uploadFile: a failed chunk → busy, and the source is closed', async () => {
  const { drive } = setup([FOLDER_FOUND, SESSION, { status: 500, body: '{}' }]);
  const src = source(new Uint8Array([1]));
  await expect(drive.uploadFile(src, props(1))).rejects.toMatchObject({ code: 'busy' });
  expect(src.closed).toBe(true);
});

test('a missing folder is created in My Drive, remembered, and used for the upload', async () => {
  const ids = { id: null as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { calls, drive } = setupWith(
    [
      NO_FOLDER,
      { status: 200, body: { id: 'folder-new' } }, // create
      SESSION, // start the session
      { status: 200, body: file('n', 1) }, // upload
    ],
    folderIds,
  );
  await drive.uploadFile(source(new Uint8Array([1])), props(1));
  expect(calls[1].method).toBe('POST');
  expect(JSON.parse(calls[1].body as string)).toEqual({
    name: 'Nuqta',
    mimeType: 'application/vnd.google-apps.folder',
  });
  expect(ids.id).toBe('folder-new');
  expect(JSON.parse(calls[2].body as string).parents).toEqual(['folder-new']);
  expect(calls[3].method).toBe('PUT');
  expect(calls[3].headers['Content-Range']).toBe('bytes 0-0/1');
});

test('a remembered folder id that 404s is looked up by name, and recreated when gone', async () => {
  const ids = { id: 'folder-deleted' as string | null };
  const folderIds = { get: async () => ids.id, set: async (v: string | null) => void (ids.id = v) };
  const { calls, drive } = setupWith(
    [
      { status: 404, body: '{}' }, // GET the remembered id
      NO_FOLDER, // search by name
      { status: 200, body: { id: 'folder-2' } }, // create
      SESSION, // start the session
      { status: 200, body: file('n', 1) }, // upload
    ],
    folderIds,
  );
  await drive.uploadFile(source(new Uint8Array([1])), props(1));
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

test('exists: false only when Drive says the file is deleted or binned', async () => {
  const { calls, drive } = setup([
    { status: 200, body: { id: 'f1', trashed: false } },
    { status: 200, body: { id: 'f1', trashed: true } },
    { status: 404 },
    { status: 503 },
  ]);
  expect(await drive.exists('f1')).toBe(true);
  expect(calls[0].url).toContain('/files/f1?fields=id,trashed');
  expect(await drive.exists('f1')).toBe(false);
  expect(await drive.exists('f1')).toBe(false);
  await expect(drive.exists('f1')).rejects.toMatchObject({ code: 'busy' });
  await expect(drive.exists('f1')).rejects.toMatchObject({ code: 'offline' }); // no answer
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
  [400, 'generic', '{}'],
  // Drive is busy, not a bug and not a missing permission (audit Dec 24, #10).
  [500, 'busy', '{}'],
  [503, 'busy', '{}'],
  [429, 'busy', '{}'],
  [403, 'busy', '{"error":{"errors":[{"reason":"userRateLimitExceeded"}]}}'],
  [403, 'busy', '{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}'],
])('status %i → %s', async (status, code, body) => {
  const { drive } = setup([]);
  mockDownloadAsync.mockResolvedValueOnce({ status });
  mockReadAsStringAsync.mockResolvedValueOnce(body);
  const error = await drive.download({ id: 'x', size: 0 } as DriveBackup).catch((e: unknown) => e);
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
    { headers: { Authorization: 'Bearer token-1' }, md5: true },
    expect.any(Function),
  );
  expect(auth.invalidate).not.toHaveBeenCalled();
  expect(mockDeleteAsync).not.toHaveBeenCalled();
});

test('a big backup is downloaded like any other: what was saved can be restored', async () => {
  const { drive } = setup([]);
  const size = 200 * 1024 * 1024;
  mockGetInfoAsync.mockResolvedValue({ exists: true, size });
  await drive.download({ id: 'abc', size } as DriveBackup);
  expect(mockDownloadAsync).toHaveBeenCalledTimes(1);
  expect(mockDeleteAsync).not.toHaveBeenCalled();
});

test('a failed download reads only an error-sized file, never a part of the backup', async () => {
  const { drive } = setup([]);
  mockDownloadAsync.mockResolvedValueOnce({ status: 500 });
  mockGetInfoAsync.mockResolvedValueOnce({ exists: true, size: MAX_ERROR_BODY_BYTES + 1 });
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toBeInstanceOf(
    BackupError,
  );
  expect(mockReadAsStringAsync).not.toHaveBeenCalled();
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
    md5: true,
  });
});

test('download: no connection → offline, and the partial file is deleted', async () => {
  const { drive } = setup([]);
  // What expo-file-system's legacy downloadAsync really rejects with (OkHttp's onFailure): not a
  // TypeError, so the fetch check alone would call it a bug.
  mockDownloadAsync.mockRejectedValueOnce(
    Object.assign(new Error('Unable to resolve host "www.googleapis.com"'), {
      code: 'FileSystemLegacyModule',
    }),
  );
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toMatchObject({
    code: 'offline',
  });
  expect(mockDeleteAsync).toHaveBeenCalledWith(DOWNLOAD_URI, { idempotent: true });
});

test('download: a bug in the download is generic, not offline', async () => {
  const { drive } = setup([]);
  mockDownloadAsync.mockRejectedValueOnce(new TypeError('Cannot read properties of undefined'));
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toMatchObject({
    code: 'generic',
  });
});

test('an expo/fetch connection failure (the real phone) → offline', async () => {
  const auth = {
    accessToken: jest.fn(async () => 'token-1'),
    invalidate: jest.fn(async () => undefined),
  };
  const fetchImpl: FetchLike = async () => {
    throw new Error(
      'fetch failed: java.net.UnknownHostException: Unable to resolve host "www.googleapis.com": No address associated with hostname',
    );
  };
  const drive = createDriveClient(auth, fetchImpl);
  await expect(drive.list()).rejects.toMatchObject({ code: 'offline' });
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
    { status: 200, body: { files: [file('b', 300)], nextPageToken: 'p2' } },
    { status: 200, body: { files: [file('a', 100)] } },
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

// --- The phone's clock (audit Dec 24, #1) ---------------------------------------------------------

test("the list keeps Drive's order and Drive's times, whatever clock the phone stamped them with", async () => {
  const DAY = 24 * 60 * 60 * 1000;
  const real = Date.UTC(2026, 11, 24, 10);
  const { drive } = setup([
    FOLDER_FOUND,
    {
      status: 200,
      body: {
        files: [
          { ...file('new', real), createdTime: new Date(real).toISOString() },
          // Made a day earlier by a phone whose clock was a year ahead.
          { ...file('old', real + 365 * DAY), createdTime: new Date(real - DAY).toISOString() },
        ],
      },
    },
  ]);
  const list = await drive.list();
  expect(list.map((b) => [b.id, b.createdAt])).toEqual([
    ['new', real],
    ['old', real - DAY],
  ]);
});

// --- Time limits (audit Dec 24, #7) ---------------------------------------------------------------

describe('a request that never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const silent = () => new Promise<never>(() => undefined);
  const auth = {
    accessToken: jest.fn(async () => 'token'),
    invalidate: jest.fn(async () => undefined),
  };

  test('is given up on after the time limit, and its connection is aborted', async () => {
    let signal: AbortSignal | undefined;
    const drive = createDriveClient(auth, (_url, init) => {
      signal = init?.signal;
      return silent();
    });
    const result = expect(drive.list()).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await result;
    expect(signal?.aborted).toBe(true);
  });

  test('counts the body too: headers alone are not an answer', async () => {
    const drive = createDriveClient(auth, async () => ({ ok: true, status: 200, text: silent }));
    const result = expect(drive.list()).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await result;
  });

  test('counts the wait for a Google token too', async () => {
    const drive = createDriveClient({ ...auth, accessToken: silent }, async () => silent());
    const result = expect(drive.list()).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await result;
  });

  test('an upload chunk gets longer, then the source is closed', async () => {
    const answers = [FOLDER_FOUND, SESSION];
    const drive = createDriveClient(auth, async () => {
      const next = answers.shift() as FakeResponse | undefined;
      if (!next) return silent();
      return {
        ok: true,
        status: next.status,
        headers: { get: (name) => next.headers?.[name] ?? null },
        text: async () => JSON.stringify(next.body),
      };
    });
    const src = source(new Uint8Array([1, 2, 3]));
    const result = expect(drive.uploadFile(src, props(1))).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(CHUNK_TIMEOUT_MS);
    await result;
    expect(src.closed).toBe(true);
  });

  test('a download goes on as long as bytes keep coming, however long it takes', async () => {
    mockCancelAsync.mockClear();
    let finish = (_: { status: number }) => {};
    let progress = () => {};
    mockDownloadAsync.mockImplementationOnce(((...args: unknown[]) => {
      progress = args[3] as () => void;
      return new Promise((resolve) => {
        finish = resolve;
      });
    }) as never);
    const { drive } = setup([]);
    const result = drive.download({ id: 'abc', size: 3 } as DriveBackup);
    for (let i = 0; i < 10; i++) {
      await jest.advanceTimersByTimeAsync(DOWNLOAD_SILENCE_MS - 1);
      progress();
    }
    finish({ status: 200 });
    await expect(result).resolves.toBeUndefined();
    expect(mockCancelAsync).not.toHaveBeenCalled();
    progress(); // a late event leaves no timer behind
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a download that stops halfway is cancelled too', async () => {
    mockCancelAsync.mockClear();
    let progress = () => {};
    mockDownloadAsync.mockImplementationOnce(((...args: unknown[]) => {
      progress = args[3] as () => void;
      return silent();
    }) as never);
    const { drive } = setup([]);
    const result = expect(
      drive.download({ id: 'abc', size: 3 } as DriveBackup),
    ).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(1000);
    progress();
    await jest.advanceTimersByTimeAsync(DOWNLOAD_SILENCE_MS - 1);
    expect(mockCancelAsync).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await result;
    expect(mockCancelAsync).toHaveBeenCalledTimes(1);
  });

  test('a silent download is cancelled and its file deleted', async () => {
    mockCancelAsync.mockClear();
    mockDownloadAsync.mockImplementationOnce(silent);
    const { drive } = setup([]);
    const result = expect(
      drive.download({ id: 'abc', size: 3 } as DriveBackup),
    ).rejects.toMatchObject({ code: 'busy' });
    await jest.advanceTimersByTimeAsync(DOWNLOAD_SILENCE_MS);
    await result;
    expect(mockCancelAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsync).toHaveBeenCalledWith(DOWNLOAD_URI, { idempotent: true });
  });
});

// --- Small gaps (audit Dec 24, #23) ---------------------------------------------------------------

test('a download whose bytes do not match the checksum on Drive is deleted, never opened', async () => {
  const { drive } = setup([]);
  mockDownloadAsync.mockResolvedValueOnce({ status: 200, md5: 'damaged' } as { status: number });
  await expect(
    drive.download({ id: 'abc', size: 3, md5: 'abc' } as DriveBackup),
  ).rejects.toMatchObject({ code: 'busy' });
  expect(mockDeleteAsync).toHaveBeenCalledWith(DOWNLOAD_URI, { idempotent: true });
});

test('a full phone during the download says so, not "no internet"', async () => {
  const { drive } = setup([]);
  mockDownloadAsync.mockRejectedValueOnce(
    Object.assign(new Error('write failed: ENOSPC (No space left on device)'), {
      code: 'FileSystemLegacyModule',
    }),
  );
  await expect(drive.download({ id: 'abc', size: 3 } as DriveBackup)).rejects.toMatchObject({
    code: 'storage_full',
  });
});

test('Drive keeping less of a chunk than was sent stops the upload instead of shifting the rest', async () => {
  const bytes = new Uint8Array(2 * UPLOAD_CHUNK_BYTES);
  const { calls, drive } = setup([
    FOLDER_FOUND,
    SESSION,
    { status: 308, body: '', headers: { Range: 'bytes=0-99' } },
  ]);
  const src = source(bytes);
  await expect(drive.uploadFile(src, props(1))).rejects.toMatchObject({ code: 'busy' });
  expect(calls).toHaveLength(3); // no second chunk
  expect(src.closed).toBe(true);
});

test('an upload that fails before its first chunk still closes the snapshot file', async () => {
  const { drive } = setup([{ status: 503, body: '{}' }]);
  const src = source(new Uint8Array([1]));
  await expect(drive.uploadFile(src, props(1))).rejects.toMatchObject({ code: 'busy' });
  expect(src.closed).toBe(true);
});
