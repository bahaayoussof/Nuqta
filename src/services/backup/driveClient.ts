// Google Drive REST v3 over fetch, limited to the app's hidden appDataFolder (drive.appdata):
// the app can see and touch only the backups it made, nothing else in the user's Drive.
import { fetch as expoFetch } from 'expo/fetch';

import { BackupError } from './errors';
import type { GoogleAuth } from './googleAuth';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
const FIELDS = 'id,name,createdTime,size,md5Checksum,appProperties';

/** `deleted`: records deleted for good. A backup where everything was deleted still counts. */
type BackupCounts = { persons: number; occasions: number; transactions: number; deleted: number };

/** What each backup carries in its Drive properties (strings on Drive). */
export type BackupProps = {
  schema: number;
  deviceId: string;
  createdAt: number;
  appVersion: string;
} & BackupCounts;

export type DriveBackup = BackupProps & { id: string; name: string; md5: string | null };

export type DriveClient = {
  /** This app's backups, newest first. */
  list(): Promise<DriveBackup[]>;
  upload(bytes: Uint8Array, props: BackupProps): Promise<DriveBackup>;
  download(id: string): Promise<Uint8Array>;
  remove(id: string): Promise<void>;
};

type DriveFile = {
  id: string;
  name: string;
  createdTime?: string;
  md5Checksum?: string;
  appProperties?: Record<string, string>;
};

/** Minimal Response surface used here (both expo/fetch's and the test fake's). */
type FetchResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
};
export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: Uint8Array | string },
) => Promise<FetchResponse>;

const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : 0);

function toBackup(f: DriveFile): DriveBackup {
  const p = f.appProperties ?? {};
  return {
    id: f.id,
    name: f.name,
    md5: f.md5Checksum ?? null,
    schema: num(p.schema),
    deviceId: p.deviceId ?? '',
    createdAt: num(p.createdAt) || (f.createdTime ? Date.parse(f.createdTime) : 0),
    appVersion: p.appVersion ?? '',
    persons: num(p.persons),
    occasions: num(p.occasions),
    transactions: num(p.transactions),
    deleted: num(p.deleted),
  };
}

async function failure(res: FetchResponse): Promise<BackupError> {
  if (res.status === 401) return new BackupError('permission');
  if (res.status === 404) return new BackupError('not_found');
  const body = await res.text().catch(() => '');
  if (res.status === 403 && /storageQuotaExceeded|quotaExceeded/.test(body)) {
    return new BackupError('drive_full');
  }
  if (res.status === 403) return new BackupError('permission');
  return new BackupError('generic', new Error(`Drive ${res.status}`));
}

const encoder = new TextEncoder();

function multipart(metadata: object, bytes: Uint8Array): { body: Uint8Array; type: string } {
  const boundary = `nuqta-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const head = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/x-sqlite3\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  return { body, type: `multipart/related; boundary=${boundary}` };
}

export function createDriveClient(
  auth: Pick<GoogleAuth, 'accessToken' | 'invalidate'>,
  fetchImpl: FetchLike = expoFetch as unknown as FetchLike,
): DriveClient {
  /** One request; a 401 drops the token and tries once more with a fresh one. */
  const call = async (
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: Uint8Array | string } = {},
  ): Promise<FetchResponse> => {
    for (let attempt = 0; ; attempt++) {
      const token = await auth.accessToken();
      let res: FetchResponse;
      try {
        res = await fetchImpl(url, {
          ...init,
          headers: { ...init.headers, Authorization: `Bearer ${token}` },
        });
      } catch (e) {
        throw new BackupError('offline', e);
      }
      if (res.status === 401 && attempt === 0) {
        await auth.invalidate(token);
        continue;
      }
      if (!res.ok) throw await failure(res);
      return res;
    }
  };

  return {
    async list() {
      const q = new URLSearchParams({
        spaces: 'appDataFolder',
        fields: `files(${FIELDS})`,
        orderBy: 'createdTime desc',
        pageSize: '100',
      });
      const res = await call(`${API}?${q.toString()}`);
      const { files = [] } = (await res.json()) as { files?: DriveFile[] };
      return files.map(toBackup).sort((a, b) => b.createdAt - a.createdAt);
    },
    async upload(bytes, props) {
      const metadata = {
        name: `nuqta-${props.createdAt}.db`,
        parents: ['appDataFolder'],
        mimeType: 'application/x-sqlite3',
        appProperties: Object.fromEntries(
          Object.entries(props).map(([k, v]) => [k, String(v)]),
        ) as Record<string, string>,
      };
      const { body, type } = multipart(metadata, bytes);
      const res = await call(`${UPLOAD}&fields=${encodeURIComponent(FIELDS)}`, {
        method: 'POST',
        headers: { 'Content-Type': type },
        body,
      });
      return toBackup((await res.json()) as DriveFile);
    },
    async download(id) {
      const res = await call(`${API}/${encodeURIComponent(id)}?alt=media`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async remove(id) {
      await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
}
