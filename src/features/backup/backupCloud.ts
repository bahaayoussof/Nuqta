import type { IconName } from '@/components/Icon';

import type { BackupNoteTone } from './backupNote';

/** Owner's colours (Dec 18), the same in both themes. Only the icon has colour; the text is muted. */
export const BACKUP_NOTE_COLORS: Record<BackupNoteTone, string> = {
  ok: '#4ADE80',
  stale: '#F5B942',
  failed: '#F87171',
};

/** Solar clouds (the app's only icon set): with a check, plain, and crossed out. */
export const BACKUP_NOTE_ICONS: Record<BackupNoteTone, IconName> = {
  ok: 'cloudCheck',
  stale: 'cloud',
  failed: 'cloudOff',
};
