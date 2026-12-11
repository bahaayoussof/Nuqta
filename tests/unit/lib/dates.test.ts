import {
  formatCalendarDate,
  formatMonthName,
  formatMonthYear,
  monthGrid,
  parseIsoDate,
  todayIso,
  weekdayNames,
  weekStartFor,
} from '@/lib/dates';

/** 008 T018 — chart month labels, UTC formatter (no time-zone shift). */
describe('formatMonthName', () => {
  it('Arabic and English month names', () => {
    expect(formatMonthName(2026, 1, 'ar')).toBe('يناير');
    expect(formatMonthName(2026, 12, 'ar')).toBe('ديسمبر');
    expect(formatMonthName(2026, 1, 'en')).toBe('January');
    expect(formatMonthName(2026, 9, 'en')).toBe('September');
  });

  it('does not depend on the device time zone', () => {
    const original = process.env.TZ;
    try {
      for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Africa/Cairo']) {
        process.env.TZ = zone; // +14 / −11 / +2: a local-time Date would shift month edges
        expect(formatMonthName(2026, 1, 'en')).toBe('January');
        expect(formatMonthName(2026, 12, 'ar')).toBe('ديسمبر');
      }
    } finally {
      process.env.TZ = original;
    }
  });
});

/** T008 — research R4/R5: calendar days as `YYYY-MM-DD`, formatted without a time-zone shift. */

describe('formatCalendarDate', () => {
  it('formats Arabic and English with Latin digits', () => {
    expect(formatCalendarDate('2025-07-12', 'ar')).toBe('12 يوليو 2025');
    expect(formatCalendarDate('2025-07-12', 'en')).toBe('12 July 2025');
  });

  it('never shifts the day at year edges', () => {
    expect(formatCalendarDate('2025-01-01', 'en')).toBe('1 January 2025');
    expect(formatCalendarDate('2025-12-31', 'en')).toBe('31 December 2025');
    expect(formatCalendarDate('2025-01-01', 'ar')).toBe('1 يناير 2025');
  });
});

describe('parseIsoDate', () => {
  it('accepts a real day', () => {
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it.each(['2025-02-30', '2025-13-01', '2025-00-10', '2025-7-12', '12/07/2025', '', 'abc'])(
    'rejects %p',
    (input) => {
      expect(parseIsoDate(input)).toBeNull();
    },
  );
});

describe('todayIso', () => {
  it('uses the local calendar day', () => {
    expect(todayIso(new Date(2025, 0, 5, 23, 59))).toBe('2025-01-05');
  });
});

describe('monthGrid', () => {
  const days = (weeks: (string | null)[][]) => weeks.flat().filter(Boolean);

  it('every week has 7 cells', () => {
    for (const weekStart of [0, 6] as const) {
      for (const week of monthGrid(2025, 7, weekStart)) expect(week).toHaveLength(7);
    }
  });

  it('leap February 2028 has 29 days', () => {
    const list = days(monthGrid(2028, 2, 6));
    expect(list).toHaveLength(29);
    expect(list[0]).toBe('2028-02-01');
    expect(list[28]).toBe('2028-02-29');
  });

  // 1 February 2025 is a Saturday.
  it('a month starting on Saturday: no padding with week start 6, 6 cells with 0', () => {
    expect(monthGrid(2025, 2, 6)[0]![0]).toBe('2025-02-01');
    const sundayFirst = monthGrid(2025, 2, 0)[0]!;
    expect(sundayFirst.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(sundayFirst[6]).toBe('2025-02-01');
  });

  it('pads the last week with null', () => {
    const last = monthGrid(2025, 2, 6).at(-1)!;
    expect(last[0]).toBe('2025-02-22');
    expect(last.at(-1)).toBe('2025-02-28');
    const sundayLast = monthGrid(2025, 2, 0).at(-1)!;
    expect(sundayLast[5]).toBe('2025-02-28');
    expect(sundayLast[6]).toBeNull();
  });
});

describe('weekStartFor', () => {
  it('Saturday for Arabic, Sunday for English', () => {
    expect(weekStartFor('ar')).toBe(6);
    expect(weekStartFor('en')).toBe(0);
  });
});

/** Date picker labels: cached formatters, same output as building a formatter on each render. */
describe('formatMonthYear / weekdayNames', () => {
  const options = { numberingSystem: 'latn', timeZone: 'UTC' } as const;

  it('match a freshly built Intl formatter (ar and en)', () => {
    for (const language of ['ar', 'en']) {
      const monthYear = new Intl.DateTimeFormat(language, {
        ...options,
        month: 'long',
        year: 'numeric',
      });
      for (const [year, month] of [
        [2026, 1],
        [2025, 7],
        [2026, 12],
      ]) {
        expect(formatMonthYear(year, month, language)).toBe(
          monthYear.format(Date.UTC(year, month - 1, 1)),
        );
      }
      const weekday = new Intl.DateTimeFormat(language, { ...options, weekday: 'short' });
      for (const weekStart of [0, 6] as const) {
        expect(weekdayNames(language, weekStart)).toEqual(
          Array.from({ length: 7 }, (_, i) =>
            weekday.format(Date.UTC(2023, 0, 1 + ((weekStart + i) % 7))),
          ),
        );
      }
    }
  });

  it('English week from Sunday, Arabic from Saturday, Latin digits in the year', () => {
    expect(weekdayNames('en', weekStartFor('en'))[0]).toBe('Sun');
    expect(weekdayNames('en', 6)[0]).toBe('Sat');
    expect(formatMonthYear(2026, 1, 'ar')).toContain('2026');
    expect(formatMonthYear(2026, 1, 'en')).toBe('January 2026');
  });

  it('returns the cached list (no formatter built on a later call)', () => {
    expect(weekdayNames('ar', 6)).toBe(weekdayNames('ar', 6));
  });
});
