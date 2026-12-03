import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/design-system/Dialog';
import { forgetSignedInUser } from '@/features/auth/useAuth';
import { useAccountDeletedNotice } from '@/features/auth/useDeleteAccount';
import { currentStoreOrNull, removeAccountStore } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

import { useDeletionNotices } from './useDeletionCheck';

/**
 * T047 (contracts/ui-states.md): a confirmed deletion asks keep/remove. Removal needs a second
 * confirmation and is offered only in `account_deleted`; it is never shown as proof of anything.
 * Also tells the user when a deletion did not complete.
 */
export function AccountDeletedDialog() {
  const { t } = useTranslation('sync');
  const queryClient = useQueryClient();
  const { confirmed, notCompleted, set } = useDeletionNotices();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    const store = currentStoreOrNull();
    if (!store || (await store.status()).paused !== 'account_deleted') {
      setConfirmingRemove(false);
      return;
    }
    setRemoving(true);
    try {
      syncEngine.stop();
      await removeAccountStore(store.userId, { signOut: true });
      useAccountDeletedNotice.getState().setVisible(true);
      forgetSignedInUser(queryClient);
    } finally {
      setRemoving(false);
      setConfirmingRemove(false);
    }
  };

  return (
    <>
      <Dialog
        visible={confirmed && !confirmingRemove}
        title={t('deletion.confirmedTitle')}
        description={t('deletion.confirmedBody')}
        // Short button labels: the half-width buttons wrapped (clipped) in Arabic; the body explains.
        cancelLabel={t('deletion.keepAction')}
        confirmLabel={t('deletion.removeAction')}
        onCancel={() => set({ confirmed: false })}
        onConfirm={() => {
          set({ confirmed: false });
          setConfirmingRemove(true);
        }}
      />
      <Dialog
        visible={confirmingRemove}
        title={t('deletion.remove')}
        description={t('deletion.removeConfirm')}
        cancelLabel={t('issues.cancel')}
        confirmLabel={t('deletion.removeAction')}
        confirmLoading={removing}
        onCancel={() => setConfirmingRemove(false)}
        onConfirm={() => void remove()}
      />
      <Dialog
        visible={notCompleted}
        title={t('deletion.notCompleted')}
        cancelLabel={t('status.close')}
        onCancel={() => set({ notCompleted: false })}
      />
    </>
  );
}
