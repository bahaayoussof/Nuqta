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
const title = (id: string) =>
  (notificationsState.scheduled.get(id)!.content as { title: string }).title;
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

test('changes that Drive lacks: 8 evenings are booked; once Drive has them, none', async () => {
  await link();
  await syncBackupReminders(START);
  expect(booked()).toHaveLength(8);
  expect(booked()[0]).toEqual({ id: 'backup-reminder-1', at: evening(7) });
  // Later looks replace them and keep the first date.
  await syncBackupReminders(START + 3 * DAY);
  expect(booked()).toHaveLength(8);
  expect(booked()[0].at).toBe(evening(7));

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
  expect(booked()).toHaveLength(8);
  for (const r of booked()) {
    const d = new Date(r.at);
    expect([d.getHours(), d.getMinutes()]).toEqual([20, 0]);
  }
  expect(booked()[0].at).toBe(evening(6));
  expect((await loadNotificationPrefs()).unsavedSince).toBe(since);
});

describe('Finding 1: "Delete account"', () => {
  test('nothing stays booked or on screen, the daily check stops, and the last tap is forgotten', async () => {
    await syncUpdateCheck(true);
    await syncBackupReminders(START);
    deliverDue(evening(7));
    notificationsState.shown.set('update-9.9.9', { content: {}, date: START });
    notificationsState.lastResponse = { notification: {} };
    expect([booked().length, shown().length, notificationsState.tasks.size]).toEqual([7, 2, 1]);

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

  test('of three that came with the app closed, the daily check leaves the newest', async () => {
    deliverDue(evening(21));
    expect(shown()).toHaveLength(4);
    await notificationsState.definitions.get('nuqta-update-check')!();
    expect(shown()).toEqual(['update-9.9.9', 'backup-reminder-3']);
  });

  test('opening the app does too, while the changes still wait', async () => {
    deliverDue(evening(14));
    await syncBackupReminders(evening(14) + 1000);
    expect(shown()).toEqual(['update-9.9.9', 'backup-reminder-2']);
    expect(booked()[0].at).toBe(evening(21));
  });
});

describe('Finding 4: the app can’t tell whether changes wait', () => {
  beforeEach(async () => {
    await syncBackupReminders(START);
  });
  const untouched = async () => {
    expect(booked()).toHaveLength(8);
    expect(booked()[0].at).toBe(evening(7));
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
  test('weekly three times, then every 30 days, and the same words each time', async () => {
    await syncBackupReminders(START);
    expect(booked().map((r) => r.at)).toEqual([7, 14, 21, 51, 81, 111, 141, 171].map(evening));
    expect(title('backup-reminder-5')).toBe('Your notebook is only on this phone');
  });

  test('after a sign-out, the three count from that day, not from the first change', async () => {
    await link();
    await syncBackupReminders(START);
    await syncBackupReminders(START + 40 * DAY);
    await writeBackupState({ linkedEmail: null });
    await syncBackupReminders(START + 40 * DAY);
    expect(booked().map((r) => r.at)).toEqual([47, 54, 61, 91, 121, 151, 181, 211].map(evening));
    // Only the sign-out moves it: later looks keep that day.
    await syncBackupReminders(START + 42 * DAY);
    expect(booked()[0].at).toBe(evening(47));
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

test('several asked for at once: never more than the 8', async () => {
  await Promise.all([
    syncBackupReminders(START),
    syncBackupReminders(START),
    syncBackupReminders(START),
  ]);
  expect(booked()).toHaveLength(8);
});
