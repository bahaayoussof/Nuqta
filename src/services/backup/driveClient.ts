// Google Drive REST v3 over fetch, in one "Nuqta" folder in the user's My Drive (drive.file):
// the app can see and touch only the folder and backups it made, nothing else in the user's Drive.
import * as FileSystem from 'expo-file-system/legacy';
import { fetch as expoFetch } from 'expo/fetch';

import { TimeoutError, withTimeout } from '@/lib/timeout';

import { BackupError, isNetworkFailure } from './errors';
import type { GoogleAuth } from './googleAuth';

const API = 'https://www.googleapis.com/drive/v3/files';
const RESUMABLE = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable';
const FIELDS = 'id,name,createdTime,size,md5Checksum,appProperties';

/**
 * The largest backup the app downloads: a Nuqta notebook is a few hundred kilobytes at most, so
 * a file past this is not one of ours (or not worth the memory). Refused before any network, and
 * checked again against what actually landed.
 */
export const MAX_BACKUP_DOWNLOAD_BYTES = 50 * 1024 * 1024;

/**
 * One chunk of a resumable upload: Drive requires every chunk but the last to be a multiple of
 * 256 KiB, so the upload reads the snapshot file in chunks of exactly this size.
 */
export const UPLOAD_CHUNK_BYTES = 256 * 1024;

/**
 * Time limits (audit Dec 24, #7): backup work waits in one queue, so a request that never answered
 * blocked every later backup, restore and update restart until the app was closed.
 */
export const REQUEST_TIMEOUT_MS = 30 * 1000;
export const CHUNK_TIMEOUT_MS = 60 * 1000;
export const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;

/** The downloaded backup, in expo-sqlite's directory, until `stageIncomingFile` takes it. */
export const DOWNLOAD_FILE = 'nuqta.download.db';
/** Far above Drive's error JSON; anything larger on a failed download isn't read. */
export const MAX_ERROR_BODY_BYTES = 64 * 1024;

export const FOLDER_NAME = 'Nuqta';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

/** Where the folder's id is remembered between runs (device state in the app). */
export type FolderIdStore = {
  get(): Promise<string | null>;
  set(id: string | null): Promise<void>;
};

const memoryFolderIds = (): FolderIdStore => {
  let id: string | null = null;
  return {
    get: async () => id,
    set: async (next) => {
      id = next;
    },
  };
};

/** `deleted`: records deleted for good. A backup where everything was deleted still counts. */
type BackupCounts = { persons: number; occasions: number; transactions: number; deleted: number };

/** What each backup carries in its Drive properties (strings on Drive). */
export type BackupProps = {
  schema: number;
  deviceId: string;
  createdAt: number;
  appVersion: string;
} & BackupCounts;

export type DriveBackup = BackupProps & {
  id: string;
  name: string;
  md5: string | null;
  /** The file's size in bytes as Drive reports it (0 when Drive does not say). */
  size: number;
};

/**
 * A file's bytes for a resumable upload, read in order one chunk at a time: `read` returns the
 * next chunk (up to `length` bytes, empty at the end of the file) and `close` releases the file.
 * The reader is sequential — chunks are always asked for from the start, in order.
 */
export type UploadSource = {
  size: number;
  read(length: number): Promise<Uint8Array>;
  close(): void;
};

export type DriveClient = {
  /** This app's backups in the Nuqta folder, newest first; none when the folder is missing. */
  list(): Promise<DriveBackup[]>;
  /**
   * Into the Nuqta folder, created first when missing, as a resumable upload: the file is read
   * in `UPLOAD_CHUNK_BYTES` chunks, so a backup of any size is uploaded with O(chunk) memory.
   * The source is closed before this returns, whatever happened.
   */
  uploadFile(source: UploadSource, props: BackupProps): Promise<DriveBackup>;
  /**
   * Downloads the backup to `DOWNLOAD_FILE` in expo-sqlite's directory (never into memory: a
   * backup is an unbounded file). Refuses a backup past `MAX_BACKUP_DOWNLOAD_BYTES` before any
   * network, and checks what actually landed afterwards.
   */
  download(backup: DriveBackup): Promise<void>;
  remove(id: string): Promise<void>;
  /** Whether that backup is still on Drive: false only on Drive's own answer (deleted, or binned). */
  exists(id: string): Promise<boolean>;
  /** Deletes every "Nuqta" folder the app made, trashed ones too, with the backups inside. */
  removeFolder(): Promise<void>;
  /**
   * True when the last folder lookup by name found more than one "Nuqta" folder (L6): the app
   * uses the oldest one, and the backup screen warns about the extras. False after a lookup by
   * the remembered id (that one is unambiguous) or after `removeFolder`.
   */
  wasFolderAmbiguous?(): boolean;
};

type DriveFile = {
  id: string;
  name: string;
  createdTime?: string;
  /** Drive reports the size as a string of bytes. */
  size?: string;
  md5Checksum?: string;
  appProperties?: Record<string, string>;
};

/** Minimal Response surface used here (both expo/fetch's and the test fake's). */
type FetchResponse = {
  ok: boolean;
  status: number;
  /** The session URI of a resumable upload comes back in the `Location` header. */
  headers?: { get(name: string): string | null };
  text(): Promise<string>;
};
type FetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
};
export type FetchLike = (
  url: string,
  init?: FetchInit & { signal?: AbortSignal },
) => Promise<FetchResponse>;

/** An answer whose body was already read, inside the request's time limit. */
type Answer = {
  status: number;
  location: string | null;
  range: string | null;
  text: string;
};

const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : 0);

function toBackup(f: DriveFile): DriveBackup {
  const p = f.appProperties ?? {};
  return {
    id: f.id,
    name: f.name,
    md5: f.md5Checksum ?? null,
    size: num(f.size),
    schema: num(p.schema),
    deviceId: p.deviceId ?? '',
    // Drive's clock first: the phone's was wrong once and put an old backup on top of the new one
    // (audit Dec 24, #1). The stamp the phone wrote is only for an answer without Drive's time.
    createdAt: (f.createdTime ? Date.parse(f.createdTime) : 0) || num(p.createdAt),
    appVersion: p.appVersion ?? '',
    persons: num(p.persons),
    occasions: num(p.occasions),
    transactions: num(p.transactions),
    deleted: num(p.deleted),
  };
}

/** A token granted before the scope change (drive.appdata): Drive refuses it for drive.file. */
const SCOPE_MISSING =
  /insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.?scope/i;

/** Too many requests for now, not a missing permission: Drive says so with a 403 too. */
const RATE_LIMITED = /rateLimitExceeded/i;

function failure(status: number, body: string): BackupError {
  if (status === 408 || status === 429 || status >= 500) return new BackupError('busy');
  if (status === 403 && RATE_LIMITED.test(body)) return new BackupError('busy');
  if (status === 401) return new BackupError('permission');
  if (status === 404) return new BackupError('not_found');
  if (status === 403 && /storageQuotaExceeded|quotaExceeded/.test(body)) {
    return new BackupError('drive_full');
  }
  if (status === 403 && SCOPE_MISSING.test(body)) return new BackupError('reconsent');
  if (status === 403) return new BackupError('permission');
  return new BackupError('generic', new Error(`Drive ${status}`));
}

/** A request that got no answer: no connection, no answer in time, or a bug in the request. */
function unanswered(e: unknown): BackupError {
  if (e instanceof TimeoutError) return new BackupError('busy', e);
  // A file download reports a full phone with the same code as a dropped connection.
  if (e instanceof Error && /ENOSPC|no space left/i.test(e.message)) {
    return new BackupError('storage_full', e);
  }
  return new BackupError(isNetworkFailure(e) ? 'offline' : 'generic', e);
}

export function createDriveClient(
  auth: Pick<GoogleAuth, 'accessToken' | 'invalidate'>,
  fetchImpl: FetchLike = expoFetch as unknown as FetchLike,
  folderIds: FolderIdStore = memoryFolderIds(),
): DriveClient {
  /** True when the last folder lookup by name found more than one "Nuqta" folder (L6). */
  let folderAmbiguous = false;

  /** A token without asking the user. Play Services gets the same time limit as a request. */
  const silentToken = async (): Promise<string> => {
    try {
      return await withTimeout(REQUEST_TIMEOUT_MS, () => auth.accessToken());
    } catch (e) {
      throw e instanceof TimeoutError ? new BackupError('busy', e) : e;
    }
  };

  /**
   * One request. A 401 drops the token and tries once more with a fresh one. A 403 for a missing
   * scope does the same once (a new silent token carries the new scope when the user granted it);
   * when that still fails it is `reconsent`, never a silent failure. A status in `accept` is
   * returned as-is instead of failing: 308 for a resumable-upload chunk Drive has but has not
   * finished with yet. Every request has a time limit, its body included.
   */
  const call = async (
    url: string,
    init: FetchInit = {},
    accept: number[] = [],
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<Answer> => {
    let retried401 = false;
    let retriedScope = false;
    for (;;) {
      let token: string;
      try {
        token = await silentToken();
      } catch (e) {
        // No silent token for the new scope: Google has to ask the user.
        if (retriedScope && e instanceof BackupError && e.code === 'permission') {
          throw new BackupError('reconsent', e);
        }
        throw e;
      }
      let res: Answer & { ok: boolean };
      try {
        res = await withTimeout(timeoutMs, async (signal) => {
          const answer = await fetchImpl(url, {
            ...init,
            headers: { ...init.headers, Authorization: `Bearer ${token}` },
            signal,
          });
          return {
            ok: answer.ok,
            status: answer.status,
            location: answer.headers?.get('location') ?? answer.headers?.get('Location') ?? null,
            range: answer.headers?.get('range') ?? answer.headers?.get('Range') ?? null,
            // An error's body only refines its code: a failed read of it is no other failure.
            text: answer.ok ? await answer.text() : await answer.text().catch(() => ''),
          };
        });
      } catch (e) {
        throw unanswered(e);
      }
      if (res.ok || accept.includes(res.status)) return res;
      if (res.status === 401 && !retried401) {
        retried401 = true;
        await auth.invalidate(token);
        continue;
      }
      const error = failure(res.status, res.text);
      if (error.code === 'reconsent' && !retriedScope) {
        retriedScope = true;
        await auth.invalidate(token);
        continue;
      }
      throw error;
    }
  };

  const json = <T>(res: Answer): T => {
    try {
      return JSON.parse(res.text) as T;
    } catch (e) {
      throw new BackupError('generic', e);
    }
  };

  /**
   * The Nuqta folder's id: the remembered one while it still exists (not deleted or in the bin),
   * else the app's folder found by name, else null. The name search asks for two folders: when
   * it finds more than one, the oldest is used and the flag is set (L6), so the backup screen can
   * warn that extra "Nuqta" folders should be deleted from Drive.
   */
  const findFolder = async (): Promise<string | null> => {
    folderAmbiguous = false;
    const cached = await folderIds.get();
    if (cached) {
      try {
        const res = await call(`${API}/${encodeURIComponent(cached)}?fields=id,trashed`);
        if (!json<{ trashed?: boolean }>(res).trashed) return cached;
      } catch (e) {
        if (!(e instanceof BackupError && e.code === 'not_found')) throw e;
      }
    }
    const q = new URLSearchParams({
      q: `name = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
      fields: 'files(id)',
      orderBy: 'createdTime',
      pageSize: '2',
    });
    const { files = [] } = json<{ files?: { id: string }[] }>(await call(`${API}?${q.toString()}`));
    folderAmbiguous = files.length > 1;
    const id = files[0]?.id ?? null;
    await folderIds.set(id);
    return id;
  };

  /** The Nuqta folder's id, creating the folder in My Drive when it is missing. */
  const folder = async (): Promise<string> => {
    const found = await findFolder();
    if (found) return found;
    const res = await call(`${API}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
    });
    const { id } = json<{ id: string }>(res);
    await folderIds.set(id);
    return id;
  };

  /** The upload itself; `uploadFile` closes the source whatever happens here. */
  const sendFile = async (source: UploadSource, props: BackupProps): Promise<DriveBackup> => {
    if (source.size === 0) throw new BackupError('generic', new Error('empty upload'));
    const metadata = {
      name: `nuqta-${props.createdAt}.db`,
      parents: [await folder()],
      mimeType: 'application/x-sqlite3',
      appProperties: Object.fromEntries(
        Object.entries(props).map(([k, v]) => [k, String(v)]),
      ) as Record<string, string>,
    };
    // A resumable upload: one session, then the file in 256 KiB chunks. Drive answers 308
    // ("resume incomplete") while more chunks are owed and 200/201 with the file once the last
    // chunk lands; a chunk that fails (network, 401) ends the upload here — the next attempt
    // starts a fresh session, and Drive drops a session that never completes without ever
    // creating a file. `call` retries a 401 / missing scope once, as for every request.
    const { location: session } = await call(`${RESUMABLE}&fields=${encodeURIComponent(FIELDS)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/x-sqlite3',
        'X-Upload-Content-Length': String(source.size),
      },
      body: JSON.stringify(metadata),
    });
    if (!session) throw new BackupError('generic', new Error('Drive gave no upload session'));
    let start = 0;
    for (;;) {
      const chunk = await source.read(UPLOAD_CHUNK_BYTES);
      if (chunk.length === 0) break;
      const end = start + chunk.length - 1;
      const res = await call(
        session,
        {
          method: 'PUT',
          headers: {
            'Content-Length': String(chunk.length),
            'Content-Range': `bytes ${start}-${end}/${source.size}`,
          },
          body: chunk,
        },
        [308],
        CHUNK_TIMEOUT_MS,
      );
      if (res.status !== 308) return toBackup(json<DriveFile>(res));
      // Drive says how far it got. Short of this chunk, the bytes after it would land in the
      // wrong place: stop, and the retry sends the file again in a fresh session (#23).
      if (res.range !== null && res.range !== `bytes=0-${end}`) throw new BackupError('busy');
      start = end + 1;
    }
    throw new BackupError('generic', new Error('upload ended before the last byte'));
  };

  return {
    wasFolderAmbiguous: () => folderAmbiguous,
    async list() {
      const parent = await findFolder();
      if (!parent) return [];
      // Paginated (L5): Drive returns at most `pageSize` files per call, and a folder with more
      // backups than that would otherwise silently lose the older ones.
      const files: DriveFile[] = [];
      let pageToken: string | undefined;
      do {
        const q = new URLSearchParams({
          q: `'${parent}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`,
          fields: `nextPageToken,files(${FIELDS})`,
          orderBy: 'createdTime desc',
          pageSize: '100',
        });
        if (pageToken) q.set('pageToken', pageToken);
        const page = json<{ files?: DriveFile[]; nextPageToken?: string }>(
          await call(`${API}?${q.toString()}`),
        );
        files.push(...(page.files ?? []));
        pageToken = page.nextPageToken;
      } while (pageToken);
      // Drive's own order, by the time Drive recorded: never sorted again by a phone's clock.
      return files.map(toBackup);
    },
    async uploadFile(source, props) {
      try {
        return await sendFile(source, props);
      } finally {
        // Whatever stopped it, also before the first chunk (audit Dec 24, #23).
        source.close();
      }
    },
    async download(backup) {
      if (backup.size > MAX_BACKUP_DOWNLOAD_BYTES) {
        throw new BackupError(
          'corrupt',
          new Error(`backup is ${backup.size} bytes, over ${MAX_BACKUP_DOWNLOAD_BYTES}`),
        );
      }
      // `fetch` would hold the whole file in memory (`arrayBuffer`); a file-system download writes
      // it straight to the file instead. The 401 retry mirrors `call()`: one fresh token, then the
      // error stands. A failed download leaves no file behind, and one past the time limit is
      // cancelled, so it can't write into the next one.
      if (!FileSystem.documentDirectory) {
        throw new BackupError('generic', new Error('no document directory'));
      }
      const uri = `${FileSystem.documentDirectory}SQLite/${DOWNLOAD_FILE}`;
      const discard = () =>
        FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
      let token = await silentToken();
      let retried401 = false;
      let md5: string | undefined;
      for (;;) {
        let result: { status: number; md5?: string };
        const task = FileSystem.createDownloadResumable(
          `${API}/${encodeURIComponent(backup.id)}?alt=media`,
          uri,
          { headers: { Authorization: `Bearer ${token}` }, md5: true },
        );
        try {
          const done = await withTimeout(DOWNLOAD_TIMEOUT_MS, () => task.downloadAsync());
          if (!done) throw new Error('download ended with no result');
          result = done;
        } catch (e) {
          if (e instanceof TimeoutError) await task.cancelAsync().catch(() => undefined);
          await discard();
          throw unanswered(e);
        }
        if (result.status === 401 && !retried401) {
          retried401 = true;
          await auth.invalidate(token);
          token = await silentToken();
          continue;
        }
        if (result.status < 200 || result.status >= 300) {
          // A failed download writes Drive's error JSON to the file: read that, not the backup.
          // Only an error's size is read: a part of the backup landed there is not loaded.
          const landed = await FileSystem.getInfoAsync(uri).catch(() => null);
          const small = landed?.exists && 'size' in landed && landed.size <= MAX_ERROR_BODY_BYTES;
          const body = small ? await FileSystem.readAsStringAsync(uri).catch(() => '') : '';
          await discard();
          throw failure(result.status, body);
        }
        md5 = result.md5;
        break;
      }
      // Drive's own checksum of the backup: bytes damaged on the way are thrown away here, before
      // anything opens them, and the user tries again (audit Dec 24, #23).
      if (md5 && backup.md5 && md5.toLowerCase() !== backup.md5.toLowerCase()) {
        await discard();
        throw new BackupError('busy', new Error('downloaded backup does not match'));
      }
      // The size Drive reported may be missing or wrong: check what actually landed.
      const info = await FileSystem.getInfoAsync(uri).catch(() => null);
      if (info?.exists && 'size' in info && info.size > MAX_BACKUP_DOWNLOAD_BYTES) {
        await discard();
        throw new BackupError(
          'corrupt',
          new Error(`downloaded backup is ${info.size} bytes, over ${MAX_BACKUP_DOWNLOAD_BYTES}`),
        );
      }
    },
    async remove(id) {
      await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async exists(id) {
      try {
        const res = await call(`${API}/${encodeURIComponent(id)}?fields=id,trashed`);
        return !json<{ trashed?: boolean }>(res).trashed;
      } catch (e) {
        if (e instanceof BackupError && e.code === 'not_found') return false;
        throw e;
      }
    },
    async removeFolder() {
      // drive.file lists only what the app made. Deleting a folder deletes what is inside it, so
      // a folder in the bin goes too (its backups would otherwise stay until the bin is emptied).
      // Every page first, then the deletes, so deleting never shifts what a later page holds.
      const ids: string[] = [];
      let pageToken: string | undefined;
      do {
        const q = new URLSearchParams({
          q: `name = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}'`,
          fields: 'nextPageToken,files(id)',
          pageSize: '100',
        });
        if (pageToken) q.set('pageToken', pageToken);
        const page = json<{ files?: { id: string }[]; nextPageToken?: string }>(
          await call(`${API}?${q.toString()}`),
        );
        ids.push(...(page.files ?? []).map((f) => f.id));
        pageToken = page.nextPageToken;
      } while (pageToken);
      for (const id of ids) {
        try {
          await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' });
        } catch (e) {
          if (!(e instanceof BackupError && e.code === 'not_found')) throw e;
        }
      }
      await folderIds.set(null);
      folderAmbiguous = false;
    },
  };
}
