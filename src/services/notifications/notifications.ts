import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import i18n from '@/i18n';
import { countForm } from '@/lib/countForm';
import { withSystemScreen } from '@/lib/systemScreen';
import { readBackupState } from '@/services/backup/deviceState';
import { hasUnsavedChanges } from '@/services/backup/backupService';

import { bookedReminders, REMINDERS_AHEAD, reminderId, type ReminderKind } from './backupReminder';
import { loadNotificationPrefs, saveNotificationPrefs } from './notificationPrefs';

/**
 * Nuqta's two local notifications (1.2.0, Zaki Dec 26), with no server: a new APK on GitHub
 * Releases (posted by the background check, updateCheckTask.ts) and the backup reminder (booked
 * here, every 7 days while the notebook has changes Drive doesn't have). One Settings switch turns
 * both on and off; Android's own settings can still turn off either channel alone.
 */

export const UPDATE_CHANNEL = 'updates';
export const BACKUP_CHANNEL = 'backup';

/** Where a tap on each notification goes. */
export type NotificationTarget = 'home' | 'backup';

export type PermissionState =
  /** Allowed (always the case before Android 13). */
  | 'granted'
  /** Not asked yet, or asked and refused once: asking again shows Android's prompt. */
  | 'ask'
  /** Refused for good: only Android's settings can allow it now. */
  | 'blocked';

/** Shown while the app is open too: the user may be on another screen. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let channelsReady: Promise<void> | null = null;

/** The two Android channels, named in the app's language (Android lists them under Nuqta). */
export function setUpChannels(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelsReady ??= Promise.all([
    Notifications.setNotificationChannelAsync(UPDATE_CHANNEL, {
      name: i18n.t('settings:notifications.channels.updates'),
      importance: AndroidImportance.DEFAULT,
    }),
    Notifications.setNotificationChannelAsync(BACKUP_CHANNEL, {
      name: i18n.t('settings:notifications.channels.backup'),
      importance: AndroidImportance.DEFAULT,
    }),
  ])
    .then(() => undefined)
    .catch(() => {
      channelsReady = null;
    });
  return channelsReady;
}

/** Renames the channels after a language switch. */
export function renameChannels(): Promise<void> {
  channelsReady = null;
  return setUpChannels();
}

export async function permissionState(): Promise<PermissionState> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'ask' : 'blocked';
  } catch {
    return 'blocked';
  }
}

/** Android's own prompt (Android 13 and later; earlier versions answer at once). */
export async function requestPermission(): Promise<PermissionState> {
  try {
    await setUpChannels();
    const p = await withSystemScreen(() => Notifications.requestPermissionsAsync());
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'ask' : 'blocked';
  } catch {
    return 'blocked';
  }
}

/** The switch is on and Android allows notifications. */
export async function notificationsActive(): Promise<boolean> {
  const prefs = await loadNotificationPrefs();
  return prefs.enabled && (await permissionState()) === 'granted';
}

// ---------------------------------------------------------------------------
// Backup reminder
// ---------------------------------------------------------------------------

async function cancelBackupReminders(): Promise<void> {
  await Promise.all(
    Array.from({ length: REMINDERS_AHEAD }, (_, i) =>
      Notifications.cancelScheduledNotificationAsync(reminderId(i + 1)).catch(() => undefined),
    ),
  );
}

/** The reminder's title by Arabic count form (`countForm`): 7 → few, 14, 21… → many. */
const DAYS_TITLE = {
  one: 'settings:notifications.backup.daysTitle.one',
  two: 'settings:notifications.backup.daysTitle.two',
  few: 'settings:notifications.backup.daysTitle.few',
  many: 'settings:notifications.backup.daysTitle.many',
} as const;

export function reminderContent(
  kind: ReminderKind,
  days: number,
): Notifications.NotificationContentInput {
  const title =
    kind === 'unlinked'
      ? i18n.t('settings:notifications.backup.unlinkedTitle')
      : i18n.t(DAYS_TITLE[countForm(days)], { count: days });
  const body =
    kind === 'unlinked'
      ? i18n.t('settings:notifications.backup.unlinkedBody')
      : kind === 'failing'
        ? i18n.t('settings:notifications.backup.failingBody')
        : i18n.t('settings:notifications.backup.pendingBody');
  return { title, body, data: { target: 'backup' satisfies NotificationTarget } };
}

/**
 * Books the backup reminders for what the notebook holds now, or cancels them: none while the
 * switch is off, Android blocks notifications, or Drive already has everything. Run at start and
 * each time the app goes to the background, after the automatic backup that leaving starts. The
 * 7-day steps count from the first time the app saw changes Drive doesn't have (`unsavedSince`),
 * not from the last backup: a notebook that is backed up and unchanged never gets one.
 */
export async function syncBackupReminders(now: number = Date.now()): Promise<void> {
  const unsaved = await hasUnsavedChanges().catch(() => false);
  const prefs = await loadNotificationPrefs();
  if (!unsaved) {
    if (prefs.unsavedSince !== null) await saveNotificationPrefs({ unsavedSince: null });
    await cancelBackupReminders();
    return;
  }
  const since = prefs.unsavedSince ?? now;
  if (prefs.unsavedSince === null) await saveNotificationPrefs({ unsavedSince: since });
  if (!prefs.enabled || (await permissionState()) !== 'granted') {
    await cancelBackupReminders();
    return;
  }
  const state = await readBackupState();
  const kind: ReminderKind =
    !state.linkedEmail && !state.linkLost
      ? 'unlinked'
      : state.lastError || state.linkLost
        ? 'failing'
        : 'pending';
  await setUpChannels();
  await cancelBackupReminders();
  for (const r of bookedReminders(since, now)) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: reminderContent(kind, r.days),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        channelId: BACKUP_CHANNEL,
      },
    }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// New version
// ---------------------------------------------------------------------------

/** Megabytes, rounded up so it never reads smaller than it is; null when the size is unknown. */
export const apkMegabytes = (bytes: number): number | null =>
  bytes > 0 ? Math.ceil(bytes / (1024 * 1024)) : null;

/** Posts "Nuqta X is available" now. A tap opens Home, where the card offers the download. */
export async function postUpdateNotification(version: string, sizeBytes: number): Promise<void> {
  await setUpChannels();
  const size = apkMegabytes(sizeBytes);
  await Notifications.scheduleNotificationAsync({
    identifier: `update-${version}`,
    content: {
      title: i18n.t('settings:notifications.update.title', { version }),
      body:
        size !== null
          ? i18n.t('settings:notifications.update.body', { size })
          : i18n.t('settings:notifications.update.bodyNoSize'),
      data: { target: 'home' satisfies NotificationTarget },
    },
    trigger: { channelId: UPDATE_CHANNEL },
  });
}

/** Where a tapped notification asks to go, or null for anything else. */
export function targetOf(
  response: Notifications.NotificationResponse | null,
): NotificationTarget | null {
  const target = response?.notification.request.content.data?.target;
  return target === 'home' || target === 'backup' ? target : null;
}
