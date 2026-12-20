// Every way a backup, restore or merge can fail, as the screens explain it (backup.json errors).
export type BackupErrorCode =
  | 'cancelled'
  | 'offline'
  | 'drive_full'
  | 'permission'
  /** The grant predates a scope the app now needs (drive.file): Google must ask again. */
  | 'reconsent'
  | 'setup'
  | 'unavailable'
  | 'newer_schema'
  | 'corrupt'
  | 'not_found'
  | 'storage_full'
  /** A backup encrypted with a key this device does not have (M1). */
  | 'key_missing'
  /** A backup or store whose records point at missing people or occasions (M5). */
  | 'orphaned_references'
  /** A backup or store row that breaks the app's limits (M5/L9). */
  | 'invalid_data'
  | 'generic';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    readonly cause?: unknown,
  ) {
    super(`backup: ${code}`);
    this.name = 'BackupError';
  }
}

const ERROR_KEYS: Record<BackupErrorCode, string> = {
  cancelled: 'backup:errors.cancelled',
  offline: 'backup:errors.offline',
  drive_full: 'backup:errors.driveFull',
  permission: 'backup:errors.permission',
  reconsent: 'backup:errors.reconsent',
  setup: 'backup:errors.setup',
  unavailable: 'backup:errors.unavailable',
  newer_schema: 'backup:errors.newerSchema',
  corrupt: 'backup:errors.corrupt',
  not_found: 'backup:errors.notFound',
  storage_full: 'backup:store.storageFull',
  key_missing: 'backup:errors.keyMissing',
  orphaned_references: 'backup:errors.orphanedReferences',
  invalid_data: 'backup:errors.invalidData',
  generic: 'backup:errors.generic',
};

export const backupErrorKey = (code: BackupErrorCode): string => ERROR_KEYS[code];

/**
 * A fetch that never reached the server throws `TypeError: Network request failed` on React
 * Native, and one that ran past its time limit `TypeError: Network request timed out`. Any other
 * TypeError is a bug in our code (reading a property of undefined, calling something that is not
 * a function, ...), not a failed connection — it must never be reported as "no internet", or the
 * bug hides behind the offline banner.
 */
const NETWORK_FAILURE = /network request (failed|timed out)/i;

/**
 * expo-file-system's legacy transfers (`downloadAsync`, `uploadAsync`) reject with this code, the
 * module's tag, only from OkHttp's `onFailure`: no connection, a DNS failure, a timeout or a
 * dropped connection. The error is not a TypeError, so the fetch check alone misses it.
 */
const FILE_TRANSFER_FAILURE = 'FileSystemLegacyModule';

/**
 * The app's `fetch` is Expo's (expo/fetch, also installed as the global fetch by Expo's runtime),
 * not React Native's: a request that never reached the server rejects with expo's `FetchError`,
 * a plain Error whose message is "fetch failed: " and the native OkHttp exception, such as
 * "fetch failed: java.net.UnknownHostException: Unable to resolve host …" (seen on a phone in
 * airplane mode, 2026-12-20). Native `onFailure` only ever passes an IOException, so a Java
 * network or I/O exception there is the connection, never a bug in our code — which would be a
 * JavaScript error thrown before the request starts.
 */
const EXPO_FETCH_NETWORK_FAILURE =
  /^fetch failed: (java\.net\.|java\.io\.|javax\.net\.ssl\.|okhttp3\.)/;

/** True when an error is a network failure, not a programming error. */
export const isNetworkFailure = (e: unknown): boolean =>
  (e instanceof TypeError && NETWORK_FAILURE.test(e.message)) ||
  (e instanceof Error && EXPO_FETCH_NETWORK_FAILURE.test(e.message)) ||
  (e as { code?: unknown } | null)?.code === FILE_TRANSFER_FAILURE;

export function toBackupError(e: unknown): BackupError {
  if (e instanceof BackupError) return e;
  if (isNetworkFailure(e)) return new BackupError('offline', e);
  if (e instanceof TypeError) return new BackupError('generic', e);
  const category = (e as { category?: string } | null)?.category;
  if (category === 'storage_full') return new BackupError('storage_full', e);
  if (category === 'newer_schema') return new BackupError('newer_schema', e);
  if (category === 'orphaned_references') return new BackupError('orphaned_references', e);
  if (category === 'invalid_data') return new BackupError('invalid_data', e);
  if (category === 'unreadable' || category === 'upgrade_failed')
    return new BackupError('corrupt', e);
  return new BackupError('generic', e);
}
