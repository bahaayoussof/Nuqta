// Drive backup trial: the Drive REST client over a fake fetch. Only the hidden appDataFolder, a
// 401 retried once with a fresh token, and Drive's errors mapped to the codes the screens show.
import { createDriveClient, type FetchLike } from '@/services/backup/driveClient';
import { BackupError } from '@/services/backup/errors';

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };

function setup(responses: { status: number; body?: unknown }[]) {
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
  return { calls, auth, drive: createDriveClient(auth, fetchImpl) };
}

const file = (id: string, createdAt: number, extra: Record<string, string> = {}) => ({
  id,
  name: `nuqta-${createdAt}.db`,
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

test('list reads only appDataFolder, newest first, with the backup properties as numbers', async () => {
  const { calls, drive } = setup([
    { status: 200, body: { files: [file('a', 100), file('b', 300)] } },
  ]);
  const list = await drive.list();
  expect(calls[0].url).toContain('spaces=appDataFolder');
  expect(calls[0].headers.Authorization).toBe('Bearer token-1');
  expect(list.map((b) => b.id)).toEqual(['b', 'a']);
  expect(list[0]).toMatchObject({
    schema: 1,
    deviceId: 'dev-a',
    createdAt: 300,
    md5: 'abc',
    persons: 2,
    occasions: 1,
    transactions: 5,
  });
});

test('upload sends one multipart request into appDataFolder with the properties as strings', async () => {
  const { calls, drive } = setup([{ status: 200, body: file('new', 500) }]);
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
  expect(calls[0].method).toBe('POST');
  expect(calls[0].url).toContain('uploadType=multipart');
  expect(calls[0].headers['Content-Type']).toMatch(/^multipart\/related; boundary=/);
  const body = new TextDecoder().decode(calls[0].body as Uint8Array);
  const metadata = JSON.parse(body.split('\r\n')[3]);
  expect(metadata.parents).toEqual(['appDataFolder']);
  expect(metadata.appProperties).toMatchObject({
    deviceId: 'dev-a',
    createdAt: '500',
    persons: '2',
  });
  expect(body).toContain('SQL');
});

test('a 401 drops the token and retries once with a fresh one', async () => {
  const { calls, auth, drive } = setup([{ status: 401 }, { status: 200, body: { files: [] } }]);
  await expect(drive.list()).resolves.toEqual([]);
  expect(auth.invalidate).toHaveBeenCalledWith('token-1');
  expect(calls.map((c) => c.headers.Authorization)).toEqual(['Bearer token-1', 'Bearer token-2']);
});

test('a second 401 is a permission error (link again)', async () => {
  const { drive } = setup([{ status: 401 }, { status: 401 }]);
  await expect(drive.list()).rejects.toMatchObject({ code: 'permission' });
});

test.each([
  [403, 'drive_full', '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}'],
  [403, 'permission', '{"error":{"errors":[{"reason":"insufficientPermissions"}]}}'],
  [404, 'not_found', '{}'],
  [500, 'generic', '{}'],
])('status %i → %s', async (status, code, body) => {
  const { drive } = setup([{ status, body }]);
  const error = await drive.download('x').catch((e: unknown) => e);
  expect(error).toBeInstanceOf(BackupError);
  expect((error as BackupError).code).toBe(code);
});

test('no connection → offline', async () => {
  const { drive } = setup([]);
  await expect(drive.remove('x')).rejects.toMatchObject({ code: 'offline' });
});
