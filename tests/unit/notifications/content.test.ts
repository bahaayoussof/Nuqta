// What a notification can say (spec 020, contracts/notification-content.md): only a number of days,
// a version and a size are filled in, in both languages, with the right Arabic word after a number.
import * as Notifications from 'expo-notifications';

import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/settings.json';
import en from '@/i18n/locales/en/settings.json';
import { postUpdateNotification, reminderContent } from '@/services/notifications/notifications';

import { resetNotificationsMock } from '../../mocks/notifications';

beforeEach(resetNotificationsMock);

/** Every `{{name}}` in a group of texts. */
const filledIn = (texts: object) =>
  [...JSON.stringify(texts).matchAll(/{{\s*(\w+)\s*}}/g)].map(([, name]) => name);

test.each([
  ['ar', ar],
  ['en', en],
])('%s: nothing but days, a version and a size is filled in', (_, texts) => {
  const { backup, update } = texts.notifications;
  expect(new Set(filledIn(backup))).toEqual(new Set(['count']));
  expect(new Set(filledIn(update))).toEqual(new Set(['version', 'size']));
});

test('Arabic: the word after the number of days', async () => {
  await i18n.changeLanguage('ar');
  // Without the marks that keep a number in its place inside Arabic text.
  const titles = [7, 14, 21, 105].map((days) =>
    reminderContent('pending', days).title?.replace(/[\u2066-\u2069]/g, ''),
  );
  expect(titles[0]).toContain('7 أيام');
  expect(titles[1]).toContain('14 يوم');
  expect(titles[2]).toContain('21 يوم');
  expect(titles[3]).toContain('105 أيام');
});

test.each(['ar', 'en'])(
  '%s: each state has its own words, and a tap’s screen',
  async (language) => {
    await i18n.changeLanguage(language);
    const all = (['unlinked', 'failing', 'pending'] as const).map((kind) =>
      reminderContent(kind, 14),
    );
    expect(new Set(all.map((c) => c.body)).size).toBe(3);
    for (const c of all) {
      expect(c.data).toEqual({ target: 'backup' });
      expect(`${c.title} ${c.body}`).not.toMatch(/{{|notifications\./);
    }
  },
);

test('a new version: its number and size, or no size when it isn’t known', async () => {
  await i18n.changeLanguage('en');
  await postUpdateNotification('1.3.0', 24.2 * 1024 * 1024);
  await postUpdateNotification('1.3.1', 0);
  const sent = jest.mocked(Notifications.scheduleNotificationAsync).mock.calls.slice(-2);
  expect(sent[0][0]).toMatchObject({
    identifier: 'update-1.3.0',
    content: {
      title: 'Nuqta 1.3.0 is available',
      body: 'Tap to download it, about 25 MB. Your notebook stays as it is.',
      data: { target: 'home' },
    },
  });
  expect(sent[1][0].content.body).toBe('Tap to download it. Your notebook stays as it is.');
});
