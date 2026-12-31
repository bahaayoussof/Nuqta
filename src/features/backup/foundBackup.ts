import type { TFunction } from 'i18next';

import { countForm } from '@/lib/countForm';
import { formatDateTime } from '@/lib/dates';
import type { DriveBackup } from '@/services/backup/driveClient';

type BackupCounts = { persons?: number; occasions?: number; transactions?: number };

/**
 * "24 شخص و3 مناسبات و80 معاملة": what a copy holds, without the kinds it has none of. Empty when
 * nothing is known.
 */
export function backupCountsList(t: TFunction, counts: BackupCounts): string {
  const { persons, occasions, transactions } = counts;
  const parts = [
    persons ? t(`backup:start.foundPersons.${countForm(persons)}`, { n: persons }) : null,
    occasions ? t(`backup:start.foundOccasions.${countForm(occasions)}`, { n: occasions }) : null,
    transactions
      ? t(`backup:start.foundTransactions.${countForm(transactions)}`, { n: transactions })
      : null,
  ].filter((part): part is string => part !== null);
  const last = parts.pop() ?? '';
  return parts.length
    ? t('backup:conflict.listEnd', { list: parts.join(t('backup:conflict.listSeparator')), last })
    : last;
}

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
