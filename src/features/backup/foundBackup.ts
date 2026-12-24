import type { TFunction } from 'i18next';

import { countForm } from '@/lib/countForm';
import { formatDateTime } from '@/lib/dates';
import type { DriveBackup } from '@/services/backup/driveClient';

/** A found backup's date and counts, for the sentence that offers to bring it back. */
export function foundBackupWords(t: TFunction, language: string, found: DriveBackup) {
  // Each count picks its own form ("1 person", "شخصين", "3 أشخاص"): `n`, not `count`, since
  // i18next plurals need Intl.PluralRules (cerebrum).
  return {
    date: formatDateTime(found.createdAt, language),
    persons: t(`backup:start.foundPersons.${countForm(found.persons)}`, { n: found.persons }),
    occasions: t(`backup:start.foundOccasions.${countForm(found.occasions)}`, {
      n: found.occasions,
    }),
    transactions: t(`backup:start.foundTransactions.${countForm(found.transactions)}`, {
      n: found.transactions,
    }),
  };
}
