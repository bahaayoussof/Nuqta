import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The notification choices on this phone (1.2.0, Zaki Dec 26). Stored in AsyncStorage, read by the
 * app and by the background update check (which runs with no screen).
 * - `enabled`: the one Settings switch, for both notifications. Off until the user turns it on.
 * - `asked`: the "Can we send you notifications?" sheet was shown once (any answer).
 * - `lastUpdateVersion`: the newest APK version already told about, by a notification or Home's
 *   card, so each version is announced once.
 * - `unsavedSince`: when the app first saw changes that Drive doesn't have yet; the backup reminders
 *   count their days from it. Null while everything is backed up.
 * - `linked`: whether a Google account was linked at the last look, so a sign-out is noticed and the
 *   days count from it. Null before the first look, and on a phone that had 1.2.0 before this.
 * - `plannedFrom`: the app's last look at the reminders while open. The 8 that come with the app
 *   closed are the 8 after it, and the daily check books them one by one. Null as for `linked`.
 */
export interface NotificationPrefs {
  enabled: boolean;
  asked: boolean;
  lastUpdateVersion: string | null;
  unsavedSince: number | null;
  linked: boolean | null;
  plannedFrom: number | null;
}

export const NOTIFICATION_PREFS_KEY = 'nuqta.notifications';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  asked: false,
  lastUpdateVersion: null,
  unsavedSince: null,
  linked: null,
  plannedFrom: null,
};

const timeOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Missing, unreadable or malformed → the defaults (switch off, never asked). */
export function parseNotificationPrefs(raw: string | null): NotificationPrefs {
  if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof NotificationPrefs, unknown>>;
    return {
      enabled: v.enabled === true,
      asked: v.asked === true,
      lastUpdateVersion: typeof v.lastUpdateVersion === 'string' ? v.lastUpdateVersion : null,
      unsavedSince: timeOrNull(v.unsavedSince),
      linked: typeof v.linked === 'boolean' ? v.linked : null,
      plannedFrom: timeOrNull(v.plannedFrom),
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export async function loadNotificationPrefs(): Promise<NotificationPrefs> {
  try {
    return parseNotificationPrefs(await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY));
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

let writing: Promise<unknown> = Promise.resolve();

/**
 * Merges `patch` into the stored choices and returns the result. Writes run one after another, so
 * two quick changes (the switch, then the reminder clock) never undo each other. Never rejects.
 */
export function saveNotificationPrefs(
  patch: Partial<NotificationPrefs>,
): Promise<NotificationPrefs> {
  const next = writing.then(async () => {
    const merged = { ...(await loadNotificationPrefs()), ...patch };
    try {
      await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(merged));
    } catch (error) {
      if (__DEV__) console.warn('saveNotificationPrefs failed', error);
    }
    return merged;
  });
  writing = next.catch(() => undefined);
  return next;
}
