import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { expectSystemScreen } from '@/lib/systemScreen';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
} from '@/services/notifications/notificationPrefs';
import {
  permissionState,
  requestPermission,
  syncBackupReminders,
  type PermissionState,
} from '@/services/notifications/notifications';
import { syncUpdateCheck } from '@/services/notifications/updateCheckTask';

/** What the Settings row shows: on, off, or off because Android blocks Nuqta's notifications. */
export type NotificationsStatus = 'on' | 'off' | 'blocked';

export interface NotificationsState {
  status: NotificationsStatus;
  enabled: boolean;
  permission: PermissionState;
  asked: boolean;
}

export const notificationsKey = ['notifications'] as const;

export async function readNotificationsState(): Promise<NotificationsState> {
  const [prefs, permission] = await Promise.all([loadNotificationPrefs(), permissionState()]);
  const status: NotificationsStatus =
    permission === 'blocked' ? 'blocked' : prefs.enabled && permission === 'granted' ? 'on' : 'off';
  return { status, enabled: prefs.enabled, permission, asked: prefs.asked };
}

export function useNotificationsState() {
  return useQuery({
    queryKey: notificationsKey,
    queryFn: readNotificationsState,
    networkMode: 'always',
    retry: false,
  });
}

/** After any change: book or cancel the reminders, start or stop the daily check. */
export async function applyNotificationsState(): Promise<NotificationsState> {
  const state = await readNotificationsState();
  await syncUpdateCheck(state.status === 'on');
  await syncBackupReminders().catch(() => undefined);
  return state;
}

/**
 * Turns notifications on or off. On: Android's prompt when it can still ask, Android's settings
 * for Nuqta when it can't (the switch is remembered as on, so allowing them there is enough). A
 * refusal just given is an answer: the choice goes back to off, and nothing else opens.
 * Either way the sheet that asks after the first transaction never shows again.
 */
export async function setNotifications(on: boolean): Promise<NotificationsState> {
  if (!on) {
    await saveNotificationPrefs({ enabled: false, asked: true });
    return applyNotificationsState();
  }
  await saveNotificationPrefs({ enabled: true, asked: true });
  const permission = await permissionState();
  if (permission === 'ask') {
    if ((await requestPermission()) !== 'granted') await saveNotificationPrefs({ enabled: false });
  } else if (permission === 'blocked') {
    expectSystemScreen();
    await Linking.openSettings().catch(() => undefined);
  }
  return applyNotificationsState();
}

export function useSetNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: setNotifications,
    networkMode: 'always',
    onSuccess: (state) => qc.setQueryData(notificationsKey, state),
  });
}

/** The sheet that asks once, after the first transaction is saved (Zaki, Dec 26). */
export const useNotificationsAsk = create<{ visible: boolean }>(() => ({ visible: false }));

/**
 * Called after a new transaction is saved: shows the sheet if it was never shown and notifications
 * aren't on already. Never throws.
 */
export async function askForNotificationsOnce(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const state = await readNotificationsState();
    if (state.asked || state.status === 'on') return;
    useNotificationsAsk.setState({ visible: true });
  } catch {
    // Asking can wait; the Settings switch is always there.
  }
}
