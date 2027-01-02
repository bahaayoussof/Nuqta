// The daily check for a new version (spec 020, US3): one notification for each version, none while
// notifications are off or the version was already offered, in the app's saved language.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';

import i18n from '@/i18n';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
} from '@/services/notifications/notificationPrefs';
import { runUpdateCheck, syncUpdateCheck } from '@/services/notifications/updateCheckTask';

import { notificationsState, resetNotificationsMock } from '../../mocks/notifications';

let mockEnabled = true;
jest.mock('@/features/updates/apkUpdate', () => ({
  ...jest.requireActual('@/features/updates/apkUpdate'),
  apkUpdatesEnabled: () => mockEnabled,
  installedVersion: () => '1.2.0',
}));

const release = (version: string) => ({
  tag_name: `v${version}`,
  draft: false,
  prerelease: false,
  assets: [
    {
      name: `nuqta-v${version}.apk`,
      size: 25 * 1024 * 1024,
      browser_download_url: `https://github.com/o/r/releases/download/v${version}/nuqta-v${version}.apk`,
    },
  ],
});
const fetchMock = jest.fn();
const answer = (body: unknown) => fetchMock.mockResolvedValue({ ok: true, json: async () => body });
const sent = () => [...notificationsState.scheduled.keys()];

const originalFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});
beforeEach(async () => {
  mockEnabled = true;
  delete process.env.EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION;
  await AsyncStorage.clear();
  resetNotificationsMock();
  notificationsState.permission = { granted: true, canAskAgain: true, status: 'granted' };
  fetchMock.mockReset();
  answer([release('1.3.0'), release('1.2.0')]);
  await saveNotificationPrefs({ enabled: true, asked: true });
});

test('a newer version is announced once', async () => {
  await runUpdateCheck();
  await runUpdateCheck();
  expect(sent()).toEqual(['update-1.3.0']);
  notificationsState.scheduled.clear();
  await runUpdateCheck();
  expect(sent()).toEqual([]);
  expect((await loadNotificationPrefs()).lastUpdateVersion).toBe('1.3.0');
});

test('one that Home already offered, or the version installed, is not', async () => {
  await saveNotificationPrefs({ lastUpdateVersion: '1.3.0' });
  await runUpdateCheck();
  answer([release('1.2.0')]);
  await runUpdateCheck();
  expect(sent()).toEqual([]);
});

test('the switch off, no permission, or an app that doesn’t update this way: GitHub isn’t asked', async () => {
  await saveNotificationPrefs({ enabled: false });
  await runUpdateCheck();
  await saveNotificationPrefs({ enabled: true });
  notificationsState.permission.granted = false;
  await runUpdateCheck();
  notificationsState.permission.granted = true;
  mockEnabled = false;
  await runUpdateCheck();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('no connection: nothing shows, and the next day’s check tries again', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline'));
  const run = notificationsState.definitions.get('nuqta-update-check')!;
  await run();
  expect(sent()).toEqual([]);
  await run();
  expect(sent()).toEqual(['update-1.3.0']);
});

test('it speaks the saved language', async () => {
  await i18n.changeLanguage('ar');
  await AsyncStorage.setItem('nuqta.language', 'en');
  await runUpdateCheck();
  expect(notificationsState.scheduled.get('update-1.3.0')!.content).toMatchObject({
    title: 'Nuqta 1.3.0 is available',
  });
});

test('the debug setting still makes the newest release look new in a debug build', async () => {
  mockEnabled = false;
  answer([release('1.2.0')]);
  process.env.EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION = '1';
  await runUpdateCheck();
  expect(sent()).toEqual(['update-1.2.0']);
});

test('it is registered while notifications are on, and only then', async () => {
  await syncUpdateCheck(true);
  await syncUpdateCheck(true);
  expect([...notificationsState.tasks]).toEqual(['nuqta-update-check']);
  await syncUpdateCheck(false);
  await syncUpdateCheck(false);
  expect(notificationsState.tasks.size).toBe(0);
});

test('the reminders’ debug setting brings it every minute, or a phone test would wait a day', async () => {
  const every = () =>
    jest.mocked(BackgroundTask.registerTaskAsync).mock.lastCall![1]!.minimumInterval;
  await syncUpdateCheck(true);
  expect(every()).toBe(24 * 60);
  await syncUpdateCheck(false);
  process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES = '5';
  await syncUpdateCheck(true);
  delete process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES;
  expect(every()).toBe(1);
});
