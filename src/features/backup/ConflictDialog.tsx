import { useTranslation } from 'react-i18next';

import { Dialog } from '@/design-system/Dialog';
import { formatDateTime } from '@/lib/dates';

import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
} from './useBackup';

/**
 * The one warning when Drive's newest copy came from another device and was never seen here:
 * merge both (recommended), restore Drive's copy, or keep this device's. Shown over any screen.
 */
export function ConflictDialog() {
  const { t, i18n } = useTranslation();
  const { data: state } = useBackupState();
  const actions = useBackupActions();
  const dismissed = useConflictSheet((s) => s.dismissed);
  const setDismissed = useConflictSheet((s) => s.setDismissed);
  const conflict = state?.conflict ?? null;
  const busy = actions.merge.isPending || actions.restore.isPending || actions.keepMine.isPending;
  const failed = actions.merge.error ?? actions.restore.error ?? actions.keepMine.error;
  const errorKey = busy ? null : backupActionErrorKey(failed);

  return (
    <Dialog
      visible={Boolean(conflict) && !dismissed}
      title={t('backup:conflict.title')}
      description={t('backup:conflict.body', {
        date: conflict ? formatDateTime(conflict.createdAt, i18n.language) : '',
      })}
      cancelLabel={t('backup:conflict.later')}
      onCancel={() => setDismissed(true)}
      errorText={errorKey ? t(errorKey) : null}
      extraActions={[
        {
          label: t('backup:conflict.merge'),
          hint: t('backup:conflict.mergeHint'),
          variant: 'primary',
          loading: actions.merge.isPending,
          onPress: () => !busy && actions.merge.mutate(),
        },
        {
          label: t('backup:conflict.restore'),
          hint: t('backup:conflict.restoreHint'),
          variant: 'secondary',
          loading: actions.restore.isPending,
          onPress: () => !busy && actions.restore.mutate(),
        },
        {
          label: t('backup:conflict.keepMine'),
          hint: t('backup:conflict.keepMineHint'),
          variant: 'secondary',
          loading: actions.keepMine.isPending,
          onPress: () => !busy && actions.keepMine.mutate(),
        },
      ]}
    />
  );
}
