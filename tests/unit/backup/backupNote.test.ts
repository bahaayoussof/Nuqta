// The Settings backup note (owner, Dec 18): relative wording, the full date past 7 days, amber
// only with data that is not on Drive yet, and failed (permission included) in red.
import i18n from '@/i18n';
import { backupNote } from '@/features/backup/backupNote';
import { calendarDaysBetween, formatLocalDate, formatTime } from '@/lib/dates';
import { EMPTY_BACKUP_STATE, type BackupState } from '@/services/backup/deviceState';

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 18, 10, 0);
const state = (patch: Partial<BackupState>): BackupState => ({
  ...EMPTY_BACKUP_STATE,
  linkedEmail: 'me@example.com',
  ...patch,
});

const note = (patch: Partial<BackupState>, language = 'en', unsaved = false) =>
  backupNote(i18n.getFixedT(language), state(patch), NOW, language, unsaved);

// English copy loads on first use (src/i18n/index.ts); the app starts in Arabic.
beforeAll(async () => {
  await i18n.loadLanguages('en');
});

describe('calendarDaysBetween', () => {
  test('counts calendar days, not 24-hour spans', () => {
    expect(calendarDaysBetween(at(2026, 12, 17, 23, 50), at(2026, 12, 18, 0, 5))).toBe(1);
    expect(calendarDaysBetween(at(2026, 12, 18, 0, 5), at(2026, 12, 18, 23, 50))).toBe(0);
    expect(calendarDaysBetween(NOW + 60_000, NOW)).toBe(0);
  });
});

describe('backupNote', () => {
  test('no account, or linked with nothing backed up: no note', () => {
    expect(note({ linkedEmail: null })).toBeNull();
    expect(note({})).toBeNull();
  });

  test('today and yesterday: green, with the time', () => {
    const today = at(2026, 12, 18, 8, 11);
    expect(note({ lastSuccessAt: today })).toEqual({
      tone: 'ok',
      text: `Last backup: today, ${formatTime(today, 'en')}`,
      short: `Today, ${formatTime(today, 'en')}`,
    });
    const yesterday = at(2026, 12, 17, 20, 11);
    expect(note({ lastSuccessAt: yesterday })).toEqual({
      tone: 'ok',
      text: `Last backup: yesterday, ${formatTime(yesterday, 'en')}`,
      short: `Yesterday, ${formatTime(yesterday, 'en')}`,
    });
  });

  test('nothing new since: green however old it is', () => {
    expect(note({ lastSuccessAt: at(2026, 12, 16, 9) })).toEqual({
      tone: 'ok',
      text: 'Last backup: 2 days ago',
      short: '2 days ago',
    });
    expect(note({ lastSuccessAt: at(2026, 12, 15, 9) })).toEqual({
      tone: 'ok',
      text: 'Last backup: 3 days ago',
      short: '3 days ago',
    });
    expect(note({ lastSuccessAt: at(2026, 12, 11, 9) })?.text).toBe('Last backup: 7 days ago');
  });

  test('past 7 days: the full date', () => {
    const old = at(2026, 12, 10, 9);
    expect(note({ lastSuccessAt: old })).toEqual({
      tone: 'ok',
      text: `Last backup: ${formatLocalDate(old, 'en')}`,
      short: formatLocalDate(old, 'en'),
    });
  });

  // Zaki, Dec 25: syncing goes by changes, not by time.
  test('data that is not on Drive yet: amber, even after a backup today', () => {
    const today = at(2026, 12, 18, 8, 11);
    expect(note({ lastSuccessAt: today }, 'en', true)).toEqual({
      tone: 'stale',
      text: `Last backup: today, ${formatTime(today, 'en')}`,
      short: `Today, ${formatTime(today, 'en')}`,
    });
    // A failure still wins.
    expect(note({ lastSuccessAt: today, lastError: 'permission' }, 'en', true)?.tone).toBe(
      'failed',
    );
  });

  test('failed or permission missing: in red', () => {
    const failed = { tone: 'failed', text: 'Backup failed' };
    expect(
      note({ lastSuccessAt: at(2026, 12, 18, 8), lastAttemptAt: NOW, lastError: 'offline' }),
    ).toEqual(failed);
    expect(note({ lastError: 'permission' })).toEqual(failed);
  });

  test('a merge that skipped rows: amber, with the counts and why', () => {
    const skipped = { total: 3, invalid: 2, orphaned: 1 };
    const text = 'The merge skipped 3 rows (invalid: 2, pointing at missing data: 1).';
    expect(note({ lastSuccessAt: at(2026, 12, 18, 8), lastMergeSkipped: skipped })).toEqual({
      tone: 'stale',
      text,
    });
    // It takes precedence over the date note, even for an old backup.
    expect(note({ lastSuccessAt: at(2026, 12, 13, 9), lastMergeSkipped: skipped })?.text).toBe(
      text,
    );
    // A clean merge clears it: the date note shows again.
    const today = at(2026, 12, 18, 8, 11);
    // A restore says so in its own words (audit Dec 24, #28).
    expect(
      note({ lastSuccessAt: today, lastMergeSkipped: { ...skipped, restored: true } })?.text,
    ).toMatch(/^The backup is back except 3/);
    expect(note({ lastSuccessAt: today, lastMergeSkipped: null })).toEqual({
      tone: 'ok',
      text: `Last backup: today, ${formatTime(today, 'en')}`,
      short: `Today, ${formatTime(today, 'en')}`,
    });
  });

  test('a failed backup still wins over skipped rows', () => {
    expect(
      note({
        lastSuccessAt: at(2026, 12, 18, 8),
        lastAttemptAt: NOW,
        lastError: 'offline',
        lastMergeSkipped: { total: 1, invalid: 1, orphaned: 0 },
      }),
    ).toEqual({ tone: 'failed', text: 'Backup failed' });
  });

  test('Arabic wording', () => {
    // The Settings row says the same in Arabic; only English is shorter there (Zaki, Dec 25).
    for (const day of [18, 17, 16, 13, 1]) {
      const arabic = note({ lastSuccessAt: at(2026, 12, day, 9) }, 'ar');
      expect(arabic?.text).toMatch(/^آخر نسخة: /);
      expect(arabic?.short).toBe(arabic?.text);
    }
    expect(note({ lastSuccessAt: at(2026, 12, 16, 9) }, 'ar')?.text).toBe('آخر نسخة: من يومين');
    expect(note({ lastSuccessAt: at(2026, 12, 13, 9) }, 'ar')?.text).toBe('آخر نسخة: من 5 أيام');
    expect(note({ lastError: 'unavailable', lastAttemptAt: NOW }, 'ar')?.text).toBe(
      'النسخة ما اتحفظتش',
    );
    expect(
      note(
        {
          lastSuccessAt: at(2026, 12, 18, 8),
          lastMergeSkipped: { total: 2, invalid: 1, orphaned: 1 },
        },
        'ar',
      )?.text,
    ).toBe('الدمج تخطّى 2 من الصفوف (مخالفة للحدود: 1، بتشاور على بيانات مش موجودة: 1).');
  });
});
