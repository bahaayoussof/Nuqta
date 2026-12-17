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
  generic: 'backup:errors.generic',
};

export const backupErrorKey = (code: BackupErrorCode): string => ERROR_KEYS[code];

export function toBackupError(e: unknown): BackupError {
  if (e instanceof BackupError) return e;
  if (e instanceof TypeError) return new BackupError('offline', e); // fetch: no connection
  const category = (e as { category?: string } | null)?.category;
  if (category === 'storage_full') return new BackupError('storage_full', e);
  if (category === 'newer_schema') return new BackupError('newer_schema', e);
  if (category === 'unreadable' || category === 'upgrade_failed')
    return new BackupError('corrupt', e);
  return new BackupError('generic', e);
}
