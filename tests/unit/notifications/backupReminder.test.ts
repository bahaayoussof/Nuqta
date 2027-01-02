// When the backup reminders come (spec 020): at 20:00 on the phone's clock (DC-001), every 7 days,
// and with no Google account weekly for the first 3 and then every 30 days (DC-002).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';

import {
  bookedReminders,
  REMINDERS_AHEAD,
  reminderTestStepMs,
} from '@/services/notifications/backupReminder';

const at = (month: number, day: number, hour = 0, minute = 0) =>
  new Date(2027, month - 1, day, hour, minute).getTime();
const read = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const times = (since: number, now: number, kind: 'pending' | 'failing' | 'unlinked') =>
  bookedReminders(since, now, kind, null).map((r) => read(r.at));

test.each([
  ['in the morning', at(1, 2, 9, 30)],
  ['at 20:00 itself', at(1, 2, 20)],
  ['after 20:00', at(1, 2, 23, 45)],
  ['just after midnight', at(1, 2, 0, 1)],
])('a change noticed %s: 20:00 on the same weekday', (_, since) => {
  expect(times(since, since, 'pending').slice(0, 3)).toEqual([
    '1/9 20:00',
    '1/16 20:00',
    '1/23 20:00',
  ]);
});

test('only what is still to come, and the days it counts stay a multiple of 7', () => {
  const since = at(1, 2, 9);
  const before = bookedReminders(since, at(1, 9, 19, 59), 'pending', null);
  expect([read(before[0].at), before[0].days]).toEqual(['1/9 20:00', 7]);
  const after = bookedReminders(since, at(1, 9, 20), 'pending', null);
  expect([read(after[0].at), after[0].days]).toEqual(['1/16 20:00', 14]);
  // Always the same 8 places, so a new booking replaces the old one, a released build's too.
  for (const list of [before, after]) {
    expect(list.map((r) => r.id)).toEqual(
      Array.from({ length: REMINDERS_AHEAD }, (_, i) => `backup-reminder-${i + 1}`),
    );
  }
});

test('with no account linked: weekly for the first 3, then every 30 days', () => {
  const since = at(1, 2, 9);
  const booked = bookedReminders(since, since, 'unlinked', null);
  expect(booked.map((r) => r.days)).toEqual([7, 14, 21, 51, 81, 111, 141, 171]);
  expect(booked.map((r) => read(r.at)).slice(2, 5)).toEqual([
    '1/23 20:00',
    '2/22 20:00',
    '3/24 20:00',
  ]);
  // Opened in the second month: still monthly, not weekly again.
  expect(times(since, at(2, 25), 'unlinked').slice(0, 2)).toEqual(['3/24 20:00', '4/23 20:00']);
});

test.each(['pending', 'failing'] as const)('linked (%s): every 7 days all along', (kind) => {
  const since = at(1, 2, 9);
  expect(bookedReminders(since, since, kind, null).map((r) => r.days)).toEqual([
    7, 14, 21, 28, 35, 42, 49, 56,
  ]);
});

test('a first change dated in the future (a wrong clock) counts as now', () => {
  expect(times(at(6, 1), at(1, 2, 9), 'pending')[0]).toBe('1/9 20:00');
});

// A process reads its zone as it starts, and Jest can't change its own: another one answers.
test('it stays 20:00 in the weeks after the clock changes', () => {
  const file = join(__dirname, '../../../src/services/notifications/backupReminder.ts');
  const { outputText } = transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  });
  const script = `${outputText}
    const since = new Date(2027, 3, 10, 9).getTime();
    const dates = exports.bookedReminders(since, since, 'pending', null).map((r) => new Date(r.at));
    console.log(JSON.stringify(dates.map((d) => [d.getTimezoneOffset(), d.getHours()])));`;
  const out = execFileSync(process.execPath, ['-e', script], {
    env: { ...process.env, TZ: 'Africa/Cairo' },
    encoding: 'utf8',
  });
  const read = JSON.parse(out) as [number, number][];
  expect(new Set(read.map(([offset]) => offset)).size).toBe(2); // the change really is among them
  expect(read.map(([, hour]) => hour)).toEqual(Array(REMINDERS_AHEAD).fill(20));
});

describe('the debug setting', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES;
  });
  test('each 7 days becomes its minutes, with no waiting for 20:00', () => {
    process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES = '1';
    const since = at(1, 2, 9);
    expect(reminderTestStepMs()).toBe(60_000);
    const minutes = (kind: 'pending' | 'unlinked') =>
      bookedReminders(since, since, kind).map((r) => (r.at - since) / 60_000);
    expect(minutes('pending')).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(minutes('unlinked').slice(0, 3)).toEqual([1, 2, 3]);
    expect(minutes('unlinked')[3]).toBeCloseTo(51 / 7);
  });
  test('anything that is no number of minutes is ignored', () => {
    for (const value of ['', '0', '-1', 'soon']) {
      process.env.EXPO_PUBLIC_BACKUP_REMINDER_MINUTES = value;
      expect(reminderTestStepMs()).toBeNull();
    }
  });
});
