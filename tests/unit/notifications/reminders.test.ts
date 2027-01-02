// The backup reminders as Android holds them (spec 020, Findings 1, 2 and 4, DC-002): the app's own
// code over a real store, with Android's side simulated (tests/mocks/notifications.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import i18n from '@/i18n';
import * as backupService from '@/services/backup/backupService';
import { resetDeviceIdCache, writeBackupState } from '@/services/backup/deviceState';
import { eraseDevice } from '@/services/backup/eraseDevice';
import { setCurrentStore } from '@/services/db/localStore';
import {
  loadNotificationPrefs,
  NOTIFICATION_PREFS_KEY,
  saveNotificationPrefs,
} from '@/services/notifications/notificationPrefs';
import { syncBackupReminders } from '@/services/notifications/notifications';
import { syncUpdateCheck } from '@/services/notifications/updateCheckTask';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';
import { deliverDue, notificationsState, resetNotificationsMock } from '../../mocks/notifications';
import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  deleteAsync: async () => undefined,
}));
jest.mock('@/services/db/dbFiles', () => ({
  ...jest.requireActual('@/services/db/dbFiles'),
  brokenStoreFiles: () => [],
  deleteDbFiles: async () => undefined,
}));
jest.mock('@/services/db/legacyStore', () => ({ legacyStoreFiles: () => [] }));

const DAY = 24 * 60 * 60 * 1000;
const START = new Date(2027, 0, 2, 9).getTime();
const evening = (days: number) => new Date(2027, 0, 2 + days, 20).getTime();

let h: LocalHarness;

const booked = () =>
  [...notificationsState.scheduled.entries()].map(([id, { trigger }]) => ({
    id,
    at: (trigger as { date: number }).date,
  }));
const shown = () => [...notificationsState.shown.keys()];
const titleOf = (held: { content: unknown }) => (held.content as { title: string }).title;
const title = (id: string) => titleOf(notificationsState.scheduled.get(id)!);
const reminders = () => shown().filter((id) => id.startsWith('backup-reminder'));
const dailyCheck = async (now: number) => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
  await notificationsState.definitions.get('nuqta-update-check')!();
  clock.mockRestore();
};
/**
 * The phone from day `from` to day `to` with Nuqta closed: each evening Android shows what is due,
 * and the daily check runs the next morning unless the phone holds it back. Answers the days a
 * reminder came on, its title, and how many were on screen that evening.
 */
async function appClosed(from: number, to: number, checks = true) {
  const came: [day: number, title: string, onScreen: number][] = [];
  for (let day = from; day <= to; day++) {
    const due = booked().filter((b) => b.at <= evening(day));
    deliverDue(evening(day));
    for (const { id } of due) {
      came.push([day, titleOf(notificationsState.shown.get(id)!), reminders().length]);
    }
    if (checks) await dailyCheck(evening(day) + 12 * 60 * 60 * 1000);
  }
  return came;
}
const everythingOnDrive = async () =>
  writeBackupState({ lastStamp: await h.store.changeStamp(), lastError: null });
const link = () => writeBackupState({ linkedEmail: 'me@example.com' });

beforeEach(async () => {
  await i18n.changeLanguage('en');
  await AsyncStorage.clear();
  resetSecureStoreMock();
  resetDeviceIdCache();
  resetNotificationsMock();
  notificationsState.permission = { granted: true, canAskAgain: true, status: 'granted' };
  h = await openLocalHarness();
  await h.seedPerson({ name: 'Amal' });
  await saveNotificationPrefs({ enabled: true, asked: true });
});
afterEach(() => {
  jest.restoreAllMocks();
  h.close();
});

test('changes that Drive lacks: the next evening is booked; once Drive has them, none', async () => {
  await link();
  await syncBackupReminders(START);
  expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(7) }]);
  // Later looks replace it and keep the first date.
  await syncBackupReminders(START + 3 * DAY);
  expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(7) }]);

  await everythingOnDrive();
  await syncBackupReminders(START + 4 * DAY);
  expect(booked()).toEqual([]);
  expect((await loadNotificationPrefs()).unsavedSince).toBeNull();
});

test('what 1.2.0 booked, at its own times, is replaced, and its count goes on', async () => {
  const since = new Date(2027, 0, 1, 13, 17).getTime();
  // 1.2.0's saved choices, with no `linked`, and its bookings at 13:17.
  await AsyncStorage.setItem(
    NOTIFICATION_PREFS_KEY,
    JSON.stringify({ enabled: true, asked: true, lastUpdateVersion: null, unsavedSince: since }),
  );
  for (let i = 1; i <= 8; i++) {
    notificationsState.scheduled.set(`backup-reminder-${i}`, {
      content: {},
      trigger: { type: 'date', date: since + i * 7 * DAY, channelId: 'backup' },
    });
  }
  await syncBackupReminders(START);
  expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(6) }]);
  expect((await loadNotificationPrefs()).unsavedSince).toBe(since);
});

describe('Nuqta stays closed: never two reminders on screen', () => {
  test('linked: each takes the place of the one before, every 7 days, 8 in all', async () => {
    await link();
    await syncBackupReminders(START);
    const came = await appClosed(0, 90);
    expect(came).toEqual(
      [7, 14, 21, 28, 35, 42, 49, 56].map((day) => [
        day,
        `${day} days of changes aren't backed up`,
        1,
      ]),
    );
    expect(booked()).toEqual([]);
  });

  test('no account: 3 weekly, then every 30 days, 8 in all', async () => {
    await syncBackupReminders(START);
    const came = await appClosed(0, 230);
    expect(came.map(([day]) => day)).toEqual([7, 14, 21, 51, 81, 111, 141, 171]);
    expect(came.every(([, , onScreen]) => onScreen === 1)).toBe(true);
  });

  test('a phone that holds the daily check back: the one on screen stays alone', async () => {
    await link();
    await syncBackupReminders(START);
    expect(await appClosed(0, 30, false)).toHaveLength(1);
    expect(reminders()).toHaveLength(1);
    // The check runs at last, or the app is opened: the days go on from the same first change.
    await dailyCheck(evening(30) + 1000);
    expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(35) }]);
  });

  test('a reminder that Android is late with is not skipped', async () => {
    await link();
    await syncBackupReminders(START);
    await dailyCheck(evening(7) + 1000);
    expect(booked()[0].at).toBe(evening(7));
  });

  test('opening the app counts 8 more from there', async () => {
    await link();
    await syncBackupReminders(START);
    await appClosed(0, 20);
    await syncBackupReminders(START + 21 * DAY);
    expect((await appClosed(21, 120)).map(([day]) => day)).toEqual([
      21, 28, 35, 42, 49, 56, 63, 70,
    ]);
  });

  test('the eight that 1.2.0 booked, one of them on screen, before the app is opened again', async () => {
    await link();
    await saveNotificationPrefs({ unsavedSince: START });
    for (let i = 1; i <= 8; i++) {
      notificationsState.scheduled.set(`backup-reminder-${i}`, {
        content: { title: 'old' },
        trigger: { type: 'date', date: START + i * 7 * DAY, channelId: 'backup' },
      });
    }
    deliverDue(evening(8));
    await dailyCheck(evening(8) + 1000);
    expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(14) }]);
    notificationsState.shown.clear();
    notificationsState.shown.set('backup-reminder-3', { content: {}, date: evening(8) });
    const came = await appClosed(9, 21);
    expect(came[came.length - 1]).toEqual([21, "21 days of changes aren't backed up", 1]);
  });

  test('it speaks the saved language', async () => {
    await link();
    await syncBackupReminders(START);
    deliverDue(evening(7));
    await i18n.changeLanguage('ar');
    await AsyncStorage.setItem('nuqta.language', 'en');
    await dailyCheck(evening(8));
    expect(title('backup-reminder-1')).toBe("14 days of changes aren't backed up");
  });

  test('the switch off, or nothing waiting: the check books nothing', async () => {
    await link();
    await syncBackupReminders(START);
    deliverDue(evening(7));
    await saveNotificationPrefs({ enabled: false });
    await dailyCheck(evening(8));
    await saveNotificationPrefs({ enabled: true, unsavedSince: null });
    await dailyCheck(evening(9));
    expect(booked()).toEqual([]);
  });
});

describe('Finding 1: "Delete account"', () => {
  test('nothing stays booked or on screen, the daily check stops, and the last tap is forgotten', async () => {
    await syncUpdateCheck(true);
    await syncBackupReminders(START);
    deliverDue(evening(7));
    await syncBackupReminders(evening(7) + 1000);
    notificationsState.shown.set('update-9.9.9', { content: {}, date: START });
    notificationsState.lastResponse = { notification: {} };
    expect([booked().length, shown().length, notificationsState.tasks.size]).toEqual([1, 2, 1]);

    await eraseDevice();
    expect(booked()).toEqual([]);
    expect(shown()).toEqual([]);
    expect(notificationsState.tasks.size).toBe(0);
    expect(notificationsState.lastResponse).toBeNull();
    expect((await loadNotificationPrefs()).enabled).toBe(false);
  });

  test('a booking under way as it starts leaves nothing behind either', async () => {
    await syncBackupReminders(START);
    const booking = syncBackupReminders(START + DAY);
    await Promise.all([booking, eraseDevice()]);
    expect(booked()).toEqual([]);
    expect(await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY)).toBeNull();
  });

  test('a phone whose notifications fail is erased all the same', async () => {
    const fail = async () => Promise.reject(new Error('no'));
    jest.mocked(Notifications.cancelAllScheduledNotificationsAsync).mockImplementationOnce(fail);
    jest.mocked(Notifications.dismissAllNotificationsAsync).mockImplementationOnce(fail);
    await expect(eraseDevice()).resolves.toBeUndefined();
    expect(await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY)).toBeNull();
  });
});

describe('Finding 2: what is on screen', () => {
  beforeEach(async () => {
    await link();
    await syncBackupReminders(START);
    notificationsState.shown.set('update-9.9.9', { content: {}, date: START });
  });

  test('a reminder on screen goes once Drive has everything; "new version" stays', async () => {
    deliverDue(evening(7));
    expect(shown()).toContain('backup-reminder-1');
    await everythingOnDrive();
    await syncBackupReminders(evening(7) + 1000);
    expect(shown()).toEqual(['update-9.9.9']);
  });

  test('and when the switch is turned off', async () => {
    deliverDue(evening(7));
    await saveNotificationPrefs({ enabled: false });
    await syncBackupReminders(evening(7) + 1000);
    expect(shown()).toEqual(['update-9.9.9']);
    expect(booked()).toEqual([]);
  });

  test.each(['the daily check', 'opening the app'])(
    'of three that 1.2.0 left there, %s keeps the newest, and the next takes its place',
    async (how) => {
      for (const i of [1, 2, 3]) {
        notificationsState.shown.set(`backup-reminder-${i}`, {
          content: {},
          date: evening(i * 7),
        });
      }
      const now = evening(21) + 1000;
      await (how === 'opening the app' ? syncBackupReminders(now) : dailyCheck(now));
      expect(shown()).toEqual(['update-9.9.9', 'backup-reminder-3']);
      expect(booked()).toEqual([{ id: 'backup-reminder-3', at: evening(28) }]);
    },
  );
});

describe('Finding 4: the app can’t tell whether changes wait', () => {
  beforeEach(async () => {
    await syncBackupReminders(START);
  });
  const untouched = async () => {
    expect(booked()).toEqual([{ id: 'backup-reminder-1', at: evening(7) }]);
    expect((await loadNotificationPrefs()).unsavedSince).toBe(START);
  };

  test('a failed read leaves the reminders and the first date', async () => {
    jest.spyOn(h.store, 'changeStamp').mockRejectedValueOnce(new Error('disk I/O error'));
    await syncBackupReminders(START + 3 * DAY);
    await untouched();
  });

  test('so does a closed notebook, as in a restore', async () => {
    setCurrentStore(null);
    await syncBackupReminders(START + 3 * DAY);
    await untouched();
  });

  test('the switch still turns them off', async () => {
    setCurrentStore(null);
    await saveNotificationPrefs({ enabled: false });
    await syncBackupReminders(START + 3 * DAY);
    expect(booked()).toEqual([]);
  });
});

describe('DC-002: with no Google account', () => {
  test('the same words each time', async () => {
    await syncBackupReminders(START);
    const came = await appClosed(0, 100);
    expect(new Set(came.map(([, words]) => words))).toEqual(
      new Set(['Your notebook is only on this phone']),
    );
  });

  test('after a sign-out, the three count from that day, not from the first change', async () => {
    await link();
    await syncBackupReminders(START);
    await syncBackupReminders(START + 40 * DAY);
    await writeBackupState({ linkedEmail: null });
    await syncBackupReminders(START + 40 * DAY);
    // Only the sign-out moves it: later looks keep that day.
    await syncBackupReminders(START + 42 * DAY);
    const came = await appClosed(42, 250);
    expect(came.map(([day]) => day)).toEqual([47, 54, 61, 91, 121, 151, 181, 211]);
  });

  test('a phone signed out after a full backup counts from the sign-out too', async () => {
    await link();
    await everythingOnDrive();
    await syncBackupReminders(START);
    await writeBackupState({ linkedEmail: null, lastStamp: null });
    await syncBackupReminders(START + 5 * DAY);
    expect(booked()[0].at).toBe(evening(12));
  });

  test('a link that is lost is not a sign-out', async () => {
    await link();
    await syncBackupReminders(START);
    jest.spyOn(backupService, 'hasUnsavedChanges').mockResolvedValue(true);
    resetSecureStoreMock(); // the Keystore lost the account; the phone still knows it was linked
    resetDeviceIdCache();
    await syncBackupReminders(START + 3 * DAY);
    expect(booked()[0].at).toBe(evening(7));
    expect(title('backup-reminder-1')).toBe("7 days of changes aren't backed up");
  });
});

test('several asked for at once: never more than one', async () => {
  await Promise.all([
    syncBackupReminders(START),
    syncBackupReminders(START),
    syncBackupReminders(START),
  ]);
  expect(booked()).toHaveLength(1);
});
