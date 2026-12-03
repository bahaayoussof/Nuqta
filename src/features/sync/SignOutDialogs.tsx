import { useTranslation } from 'react-i18next';

import { Dialog } from '@/design-system/Dialog';

import { type useSignOutFlow } from './useSignOutFlow';

/** T046: the D2 dialogs (contracts/ui-states.md §User sign-out). */
export function SignOutDialogs({ flow }: { flow: ReturnType<typeof useSignOutFlow> }) {
  const { t } = useTranslation('sync');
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
            onPress: flow.remove,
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
                t('signOut.pendingBody', { n: step.n }),
                step.blocked > 0 ? t('signOut.blockedNote', { b: step.blocked }) : null,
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
          step.kind === 'confirmDelete' ? t('signOut.confirmDelete', { n: step.n }) : undefined
        }
        cancelLabel={t('signOut.cancel')}
        onCancel={() => void flow.start()}
        extraActions={[
          {
            label: t('signOut.signOutAnyway'),
            variant: 'destructive-outline',
            onPress: flow.remove,
            loading: busy === 'remove',
          },
        ]}
      />
    </>
  );
}
