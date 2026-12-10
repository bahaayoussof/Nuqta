import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import type { IconName } from '@/design-system/Icon';
import { SettingsRow } from '@/design-system/SettingsRow';
import { requestReauthentication } from '@/features/auth/useAuth';
import { formatNumber } from '@/lib/money';

import { checkDeletion, useDeletionNotices } from './useDeletionCheck';
import {
  countedSyncKey,
  indicatorAction,
  INITIAL_ANNOUNCEMENT_TRACKER,
  nextSyncAnnouncement,
  type SyncIndicatorState,
  useSyncStatus,
} from './useSyncStatus';

const VIEW: Record<SyncIndicatorState, { key: string; icon: IconName }> = {
  synced: { key: 'status.synced', icon: 'cloudCheck' },
  offline_pending: { key: 'status.pending', icon: 'cloudOff' },
  waiting: { key: 'status.pending', icon: 'clock' },
  syncing: { key: 'status.syncing', icon: 'refresh' },
  attention: { key: 'status.attention', icon: 'alert' },
  sign_in_required: { key: 'status.signInRequired', icon: 'login' },
  deletion_pending: { key: 'deletion.pending', icon: 'clock' },
  account_deleted: { key: 'deletion.localOnly', icon: 'cloudOff' },
};

/** How long the synced confirmation stays after the state becomes synced (010 FR-004b). */
export const SYNCED_FLASH_MS = 2000;

/**
 * T042 / 010: the sync row, shown only on the Settings screen as a `SettingsRow` in its own
 * `FormGroup` (010 FR-004–FR-004e, contracts/settings-ui.md §3). Shown only when there is
 * something to say: pending, syncing and the problem states while they last; synced only for
 * `SYNCED_FLASH_MS` after it is reached from a shown state, then no row. Taps:
 * pending → foreground-only notice; attention → Needs Attention; sign-in required → help + Sign in
 * (same account → resume, T037); deletion pending → status check (T063); account deleted →
 * keep/remove (T047). The deletion states never offer an ordinary sign-in.
 */
export function SyncStatusIndicator() {
  const { t, i18n } = useTranslation('sync');
  const router = useRouter();
  const queryClient = useQueryClient();
  const indicator = useSyncStatus();
  const { state, n, percent } = indicator;
  const [dialog, setDialog] = useState<'foreground' | 'signIn' | 'needsConnection' | 'stillPending' | null>(null);
  const trackerRef = useRef(INITIAL_ANNOUNCEMENT_TRACKER);

  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const hiddenPending = (state === 'offline_pending' || state === 'waiting') && n <= 0;
  const effectiveState: SyncIndicatorState = hiddenPending ? 'synced' : state;

  // Synced confirmation: set while rendering the transition (no blank frame), cleared by a timer.
  const [prevState, setPrevState] = useState(effectiveState);
  const [flash, setFlash] = useState(false);
  if (prevState !== effectiveState) {
    setPrevState(effectiveState);
    setFlash(effectiveState === 'synced');
  }
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), SYNCED_FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);
  const rowVisible = effectiveState !== 'synced' || flash;
  const formattedCount = formatNumber(n, lang);
  const formattedPercent = formatNumber(percent ?? 0, lang);
  const view = VIEW[effectiveState];
  const text =
    effectiveState === 'synced'
      ? t('status.synced')
      : effectiveState === 'syncing'
        ? t(view.key, { percent: formattedPercent })
        : t(
            effectiveState === 'offline_pending' ||
              effectiveState === 'waiting' ||
              effectiveState === 'attention'
              ? countedSyncKey(view.key, n, lang)
              : view.key,
            { n: formattedCount },
          );

  useEffect(() => {
    const { next, announcement } = nextSyncAnnouncement(
      trackerRef.current,
      hiddenPending ? { state: 'synced', n: 0 } : indicator,
      lang,
      text,
    );
    trackerRef.current = next;
    if (announcement) {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [hiddenPending, indicator, lang, text]);

  const { icon } = view;
  const accessibilityLabel =
    effectiveState === 'syncing' ? (lang === 'ar' ? 'جارٍ المزامنة' : 'Syncing') : text;

  // effectiveState, not state: pending/waiting with nothing left render as synced (no tap, 010).
  const action = indicatorAction(effectiveState);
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
      {rowVisible ? (
        <FormGroup>
          <SettingsRow
            icon={icon}
            label={text}
            accessibilityLabel={accessibilityLabel}
            warning={effectiveState === 'attention'}
            progress={effectiveState === 'syncing' ? (percent ?? 0) : undefined}
            onPress={onPress}
          />
        </FormGroup>
      ) : null}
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
