import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { loadLanguage } from '@/features/settings/language';
import i18n from '@/i18n';
import { countForm } from '@/lib/countForm';
import { withSystemScreen } from '@/lib/systemScreen';
import { readBackupState } from '@/services/backup/deviceState';
import { hasUnsavedChanges } from '@/services/backup/backupService';
import { currentStoreOrNull } from '@/services/db/localStore';

import { plannedReminders, type ReminderKind } from './backupReminder';
import {
  bookedReminderIds,
  cancelBookedReminders,
  inTurn,
  keepNewestReminder,
  REMINDER_ID,
  removeReminders,
} from './bookings';
import { loadNotificationPrefs, saveNotificationPrefs } from './notificationPrefs';

/**
 * Nuqta's two local notifications (1.2.0, Zaki Dec 26), with no server: a new APK on GitHub
 * Releases (posted by the background check, updateCheckTask.ts) and the backup reminder (booked
 * here ahead of time, while the notebook has changes Drive doesn't have). One Settings switch turns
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

async function readKind(): Promise<ReminderKind> {
  const state = await readBackupState();
  if (!state.linkedEmail && !state.linkLost) return 'unlinked';
  return state.lastError || state.linkLost ? 'failing' : 'pending';
}

/** What the reminders depend on: what waits for Drive, and why. */
interface Waiting {
  unsaved: boolean;
  kind: ReminderKind;
}

/**
 * Null when the app can't tell: the notebook is closed (a restore is replacing it) or a read
 * failed. That is not "nothing waiting", which would cancel the reminders and start the days again.
 */
async function readWaiting(): Promise<Waiting | null> {
  if (!currentStoreOrNull()) return null;
  try {
    return { unsaved: await hasUnsavedChanges(), kind: await readKind() };
  } catch {
    return null;
  }
}

/**
 * Books the next backup reminder for what the notebook holds now, or removes it, the one on screen
 * too: none while the switch is off, Android blocks notifications, or Drive already has everything.
 * Run once Home shows, each time the user leaves (after the automatic backup that leaving starts)
 * or returns, and when a backup, a restore or a change of account ends.
 *
 * The days count from the first time the app saw changes Drive doesn't have (`unsavedSince`), not
 * from the last backup: a notebook that is backed up and unchanged never gets one. After signing out
 * of Google they count from the sign-out (Zaki, Jan 2). While the app can't tell what waits,
 * everything stays as it is.
 */
export function syncBackupReminders(now?: number): Promise<void> {
  return inTurn(() => syncNow(now ?? Date.now()));
}

async function syncNow(now: number): Promise<void> {
  const prefs = await loadNotificationPrefs();
  const active = prefs.enabled && (await permissionState()) === 'granted';
  if (!active) await removeReminders();
  const waiting = await readWaiting();
  if (!waiting) return;

  const linked = waiting.kind !== 'unlinked';
  const signedOut = prefs.linked === true && !linked;
  const unsavedSince = !waiting.unsaved ? null : signedOut ? now : (prefs.unsavedSince ?? now);
  await saveNotificationPrefs({ unsavedSince, linked, plannedFrom: now });
  if (!active) return;
  if (unsavedSince === null) {
    await removeReminders();
    return;
  }
  await bookNext(unsavedSince, now, now, waiting.kind, await keepNewestReminder());
}

/** Books the first reminder still to come, in the place of the one on screen (`REMINDER_ID`). */
async function bookNext(
  since: number,
  plannedFrom: number,
  now: number,
  kind: ReminderKind,
  shown: string | undefined,
): Promise<void> {
  await cancelBookedReminders();
  const next = plannedReminders(since, plannedFrom, kind).find((r) => r.at > now);
  if (!next) return;
  await setUpChannels();
  await Notifications.scheduleNotificationAsync({
    identifier: shown ?? REMINDER_ID,
    content: reminderContent(kind, next.days),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: next.at,
      channelId: BACKUP_CHANNEL,
    },
  }).catch(() => undefined);
}

/**
 * The daily check's part, with the app closed and no notebook open: once a reminder has come, books
 * the one after it, up to the 8 that follow the last opening. Nothing is saved while the app is
 * closed, so what waited then still waits. One that is still to come stays as it is: Android can be
 * late with it, and booking again would skip it.
 */
export function continueReminders(now = Date.now()): Promise<void> {
  return inTurn(async () => {
    const shown = await keepNewestReminder();
    const { unsavedSince, plannedFrom } = await loadNotificationPrefs();
    if (unsavedSince === null || !(await notificationsActive())) return;
    const booked = await bookedReminderIds();
    if (!booked) return;
    // More than one, or one that would show beside the one on screen, is from 1.2.0.
    if (booked.length === 1 && (!shown || booked[0] === shown)) return;
    await loadLanguage();
    await bookNext(unsavedSince, plannedFrom ?? unsavedSince, now, await readKind(), shown);
  });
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
