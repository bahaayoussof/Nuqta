import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/design-system/Dialog';
import { countedSyncKey } from '@/features/sync/useSyncStatus';
import { formatNumber } from '@/lib/money';

import {
  BLOCKED_SIGN_OUT_CHOICES,
  type ConfirmDialog,
  UNKNOWN_COUNT_CONFIRMATIONS,
  type useSignOutFlow,
} from './useSignOutFlow';

/**
 * 007: a run of confirmations shown one after another; only the last one's confirm runs
 * `onDone`. Cancel (also back) closes the run at any step.
 */
export function ConfirmSequence({
  dialogs,
  step,
  onStep,
  onDone,
  loading = false,
}: {
  dialogs: readonly ConfirmDialog[];
  step: number | null;
  onStep: (step: number | null) => void;
  onDone: () => void;
  loading?: boolean;
}) {
  const { t } = useTranslation('sync');
  const dialog = step === null ? null : dialogs[step];
  const last = step === dialogs.length - 1;
  // The confirm is a full-width stacked action (as in the D2 sign-out dialog): a long label such as
  // en "Remove for good" does not fit a half-width slot on one line (D6-007).
  return (
    <Dialog
      visible={dialog !== null}
      title={dialog ? t(dialog.title) : ''}
      description={dialog ? t(dialog.body) : undefined}
      cancelLabel={dialog ? t(dialog.cancel) : ''}
      onCancel={() => onStep(null)}
      extraActions={
        dialog
          ? [
              {
                label: t(dialog.confirm),
                variant: 'destructive-outline',
                loading: loading && last,
                onPress: () => (last ? onDone() : onStep((step ?? 0) + 1)),
              },
            ]
          : undefined
      }
    />
  );
}

/**
 * 007: sign out from the update-required state (spec §Copy flow rules). Keep deactivates the store
 * without touching its files; Remove runs the two unknown-count confirmations, then removes
 * `userId`'s files.
 */
export function BlockedSignOutDialogs({
  flow,
  userId,
  open,
  onClose,
}: {
  flow: ReturnType<typeof useSignOutFlow>;
  userId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('sync');
  const [confirmStep, setConfirmStep] = useState<number | null>(null);
  const choices = {
    keep: { label: t('signOut.signOutKeep'), hint: t('signOut.keepHint'), onPress: flow.keep, loading: flow.busy === 'keep' },
    remove: {
      label: t('signOut.signOutRemove'),
      variant: 'destructive-outline' as const,
      onPress: () => {
        onClose();
        setConfirmStep(0);
      },
    },
  };
  return (
    <>
      <Dialog
        visible={open}
        title={t('signOut.title')}
        cancelLabel={t('signOut.cancel')}
        onCancel={onClose}
        extraActions={BLOCKED_SIGN_OUT_CHOICES.map((c) => choices[c])}
      />
      <ConfirmSequence
        dialogs={UNKNOWN_COUNT_CONFIRMATIONS}
        step={confirmStep}
        onStep={setConfirmStep}
        loading={flow.busy === 'remove'}
        onDone={() => void flow.remove(userId).finally(() => setConfirmStep(null))}
      />
    </>
  );
}

/** T046: the D2 dialogs (contracts/ui-states.md §User sign-out). */
export function SignOutDialogs({ flow }: { flow: ReturnType<typeof useSignOutFlow> }) {
  const { t, i18n } = useTranslation('sync');
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const { step, note, busy } = flow;
  const noteText = note ? t(note) : null;

  return (
    <>
      <Dialog
        visible={step.kind === 'choose'}
        title={t('signOut.title')}
        description={t('signOut.chooseBody')}
        errorText={noteText}
        cancelLabel={t('signOut.cancel')}
        onCancel={flow.close}
        // Short labels, context in the hint under each button (labels stay on one line in Arabic).
        extraActions={[
          {
            label: t('signOut.signOutKeep'),
            hint: t('signOut.keepHint'),
            onPress: flow.keep,
            loading: busy === 'keep',
          },
          {
            label: t('signOut.signOutRemove'),
            hint: t('signOut.removeHint'),
            variant: 'destructive-outline',
            onPress: () => flow.remove(),
            loading: busy === 'remove',
          },
        ]}
      />
      <Dialog
        visible={step.kind === 'pending'}
        title={t('signOut.pendingTitle')}
        description={
          step.kind === 'pending'
            ? [
                t(countedSyncKey('signOut.pendingBody', step.n, lang), {
                  n: formatNumber(step.n, lang),
                }),
                step.blocked > 0
                  ? t(countedSyncKey('signOut.blockedNote', step.blocked, lang), {
                      b: formatNumber(step.blocked, lang),
                    })
                  : null,
              ]
                .filter(Boolean)
                .join('\n\n')
            : undefined
        }
        errorText={noteText}
        cancelLabel={t('signOut.cancel')}
        onCancel={flow.close}
        extraActions={[
          {
            label: t('signOut.syncNow'),
            variant: 'primary',
            onPress: flow.syncNow,
            loading: busy === 'sync',
          },
          {
            label: t('signOut.signOutKeep'),
            hint: t('signOut.keepHint'),
            onPress: flow.keep,
            loading: busy === 'keep',
          },
          // Full width: even the short Arabic label wraps in the half-width confirm slot.
          {
            label: t('signOut.signOutAnyway'),
            hint: t('signOut.anywayHint'),
            variant: 'destructive-outline',
            onPress: () => step.kind === 'pending' && flow.askRemove(step.n),
          },
        ]}
      />
      <Dialog
        visible={step.kind === 'confirmDelete'}
        title={t('signOut.title')}
        description={
          step.kind === 'confirmDelete'
            ? t(countedSyncKey('signOut.confirmDelete', step.n, lang), {
                n: formatNumber(step.n, lang),
              })
            : undefined
        }
        cancelLabel={t('signOut.cancel')}
        onCancel={() => void flow.start()}
        extraActions={[
          {
            label: t('signOut.signOutAnyway'),
            variant: 'destructive-outline',
            onPress: () => flow.remove(),
            loading: busy === 'remove',
          },
        ]}
      />
    </>
  );
}
