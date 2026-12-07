import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { AlertTriangle, Clock, CloudOff, LogIn, RefreshCw, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/design-system/Dialog';
import { SyncStatusBar } from '@/design-system/SyncStatusBar';
import { requestReauthentication } from '@/features/auth/useAuth';
import { formatNumber } from '@/lib/money';

import { checkDeletion, useDeletionNotices } from './useDeletionCheck';
import {
  countedSyncKey,
  indicatorAction,
  type SyncIndicatorState,
  useSyncStatus,
} from './useSyncStatus';

const VIEW: Record<Exclude<SyncIndicatorState, 'synced'>, { key: string; icon: LucideIcon }> = {
  offline_pending: { key: 'status.pending', icon: CloudOff },
  waiting: { key: 'status.pending', icon: Clock },
  syncing: { key: 'status.syncing', icon: RefreshCw },
  attention: { key: 'status.attention', icon: AlertTriangle },
  sign_in_required: { key: 'status.signInRequired', icon: LogIn },
  deletion_pending: { key: 'deletion.pending', icon: Clock },
  account_deleted: { key: 'deletion.localOnly', icon: CloudOff },
};

/**
 * T042: the app-wide indicator under a tab screen's header (contracts/ui-states.md). Taps:
 * pending → foreground-only notice; attention → Needs Attention; sign-in required → help + Sign in
 * (same account → resume, T037); deletion pending → status check (T063); account deleted →
 * keep/remove (T047). The deletion states never offer an ordinary sign-in.
 */
export function SyncStatusIndicator() {
  const { t, i18n } = useTranslation('sync');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { state, n, percent } = useSyncStatus();
  const [dialog, setDialog] = useState<'foreground' | 'signIn' | 'needsConnection' | 'stillPending' | null>(null);

  if (state === 'synced') return null;
  if ((state === 'offline_pending' || state === 'waiting') && n <= 0) return null;
  const { key, icon } = VIEW[state];
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const formattedCount = formatNumber(n, lang);
  const formattedPercent = formatNumber(percent ?? 0, lang);
  const text =
    state === 'syncing'
      ? t(key, { percent: formattedPercent })
      : t(
          state === 'offline_pending' || state === 'waiting' || state === 'attention'
            ? countedSyncKey(key, n, lang)
            : key,
          { n: formattedCount },
        );

  const action = indicatorAction(state);
  const onPress =
    action === 'issues'
      ? () => router.push('/sync-issues' as Href)
      : action === 'retryDeletion'
        ? () =>
            void checkDeletion(queryClient).then((outcome) => {
              if (outcome === 'offline') setDialog('needsConnection');
              else if (outcome === 'unknown' || outcome === null) setDialog('stillPending');
            })
        : action === 'keepOrRemove'
          ? () => useDeletionNotices.getState().set({ confirmed: true })
          : action
            ? () => setDialog(action)
            : undefined;

  const close = () => setDialog(null);

  return (
    <>
      <SyncStatusBar
        text={text}
        icon={icon}
        warning={state === 'attention'}
        progress={state === 'syncing' ? (percent ?? 0) : undefined}
        onPress={onPress}
      />
      <Dialog
        visible={dialog === 'foreground'}
        title={text}
        description={t('status.foregroundOnlyInfo')}
        cancelLabel={t('status.close')}
        onCancel={close}
      />
      <Dialog
        visible={dialog === 'needsConnection'}
        title={text}
        description={t('errors.needsConnection')}
        cancelLabel={t('status.close')}
        onCancel={close}
      />
      <Dialog
        visible={dialog === 'stillPending'}
        title={text}
        description={t('deletion.stillPending')}
        cancelLabel={t('status.close')}
        onCancel={close}
      />
      <Dialog
        visible={dialog === 'signIn'}
        title={t('status.signInRequired')}
        description={t('status.signInRequiredHelp')}
        cancelLabel={t('status.close')}
        confirmLabel={t('status.signIn')}
        confirmVariant="primary"
        onCancel={close}
        onConfirm={() => {
          close();
          requestReauthentication(queryClient);
          router.push('/(auth)/welcome' as Href);
        }}
      />
    </>
  );
}
