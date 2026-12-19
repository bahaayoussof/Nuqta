import type { TFunction } from 'i18next';

import { formatDateTime } from '@/lib/dates';
import { type BackupWarning, backupHealth, reasonKey } from '@/services/backup/backupHealth';
import type { BackupState } from '@/services/backup/deviceState';

/**
 * The Settings backup row's line: the last success, or the last failed attempt with its reason
 * (never both), or "turn on" when Drive permission is missing. Null when there is nothing to say.
 */
export function backupStatusText(
  t: TFunction,
  state: BackupState,
  language: string,
): string | null {
  const health = backupHealth(state);
  switch (health.kind) {
    case 'needs_permission':
      return t('backup:status.enable');
    case 'failing':
      return t('backup:status.failing', {
        date: formatDateTime(health.at, language),
        reason: t(reasonKey(health.reason)),
      });
    case 'healthy':
      return t('backup:status.healthy', { date: formatDateTime(health.at, language) });
    default:
      return null;
  }
}

/** The warning's text, by its cause. */
export function backupWarningText(
  t: TFunction,
  warning: BackupWarning,
  state: BackupState,
  language: string,
): string {
  if (warning === 'permission') return t('backup:warning.permission');
  if (warning === 'offline') return t('backup:warning.offline');
  // An unexpected failure: the generic error text, not a "no internet" or Drive message.
  if (warning === 'error') return t('backup:errors.generic');
  if (state.lastSuccessAt === null) return t('backup:warning.driveNever');
  return t('backup:warning.drive', { date: formatDateTime(state.lastSuccessAt, language) });
}
