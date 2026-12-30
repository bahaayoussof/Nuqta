import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { useAfterHome } from '@/features/startup/afterHome';
import { checkApkUpdate, useApkUpdate } from '@/features/updates/apkUpdate';
import { backupsSettled } from '@/services/backup/backupQueue';
import { saveNotificationPrefs } from '@/services/notifications/notificationPrefs';
import {
  renameChannels,
  setUpChannels,
  targetOf,
  type NotificationTarget,
} from '@/services/notifications/notifications';
import { runUpdateCheckForTesting } from '@/services/notifications/updateCheckTask';

import { NotificationsAskSheet } from './NotificationsAskSheet';
import { applyNotificationsState, notificationsKey } from './useNotifications';

/**
 * The app side of the notifications (1.2.0), from the app's layout: books the backup reminders
 * once Home shows (`useAfterHome`) and again each time the app goes to the background (after the
 * automatic backup that leaving starts), reads Android's permission again when the app comes back
 * (it may have been changed in Android's settings), opens what a tapped notification points to, and
 * counts a version shown on Home's card as announced. Holds the sheet that asks after the first
 * transaction.
 */
export function NotificationsRunner() {
  const qc = useQueryClient();
  const router = useRouter();
  const { i18n } = useTranslation();

  const afterHome = useAfterHome();

  const refresh = useCallback(
    () =>
      applyNotificationsState()
        .then((state) => qc.setQueryData(notificationsKey, state))
        .catch(() => undefined),
    [qc],
  );

  useEffect(() => {
    if (afterHome) void setUpChannels().then(refresh);
  }, [afterHome, refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        void backupsSettled().then(refresh);
        runUpdateCheckForTesting();
      } else if (next === 'active') {
        void refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  // The channels carry the app's language in Android's settings.
  useEffect(() => {
    if (afterHome) void renameChannels();
  }, [afterHome, i18n.language]);

  // A tap on a notification: Home for a new version (with a fresh check, so the card is there),
  // the account and backup screen for a backup reminder.
  useEffect(() => {
    const open = (target: NotificationTarget | null) => {
      if (target === 'home') {
        router.navigate('/(app)/(tabs)' as Href);
        void checkApkUpdate(Date.now(), true);
      } else if (target === 'backup') {
        router.push('/(app)/backup' as Href);
      }
    };
    // The tap that opened the app.
    try {
      const first = Notifications.getLastNotificationResponse();
      if (first) {
        open(targetOf(first));
        Notifications.clearLastNotificationResponse();
      }
    } catch {
      // Not available here (tests, older native side).
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) =>
      open(targetOf(response)),
    );
    return () => sub.remove();
  }, [router]);

  // A version shown on Home's card while the app is open needs no notification later.
  const apkPhase = useApkUpdate((s) => s.phase);
  const apkVersion = useApkUpdate((s) => s.release?.version ?? null);
  useEffect(() => {
    if (apkPhase === 'available' && apkVersion) {
      void saveNotificationPrefs({ lastUpdateVersion: apkVersion });
    }
  }, [apkPhase, apkVersion]);

  return <NotificationsAskSheet />;
}
