/**
 * Calendar-day helpers (research R4/R5). An occasion date is the ISO string `YYYY-MM-DD` — exactly
 * what PostgREST returns for a `date` column — and is never turned into a local-time `Date`, so no
 * time zone can move the day. Formatting goes through UTC on purpose.
 */

export interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

/** 0 = Sunday … 6 = Saturday, as `Date.getUTCDay()`. */
export type WeekStart = 0 | 6;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number) => String(value).padStart(2, '0');

export const toIsoDate = ({ year, month, day }: CalendarDay) => `${year}-${pad(month)}-${pad(day)}`;

/** `YYYY-MM-DD` → its parts, or `null` for malformed input or an impossible day (`2025-02-30`). */
export function parseIsoDate(iso: string): CalendarDay | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
    ? { year, month, day }
    : null;
}

/** `'2025-07-12'` → `12 يوليو 2025` (ar) / `12 July 2025` (en), Latin digits, no day shift. */
// One formatter per language: building one per row cost seconds for 2 000 rows on Hermes (D5).
const dateFormats = new Map<string, Intl.DateTimeFormat>();

export function formatCalendarDate(iso: string, language: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  let format = dateFormats.get(language);
  if (!format) {
    // Plain `en` is en-US (`July 12, 2025`); en-GB gives the day-month-year order of the Arabic UI.
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
      timeZone: 'UTC',
    });
    dateFormats.set(language, format);
  }
  return format.format(Date.UTC(parts.year, parts.month - 1, parts.day));
}

const monthDayFormats = new Map<string, Intl.DateTimeFormat>();

/** `'2026-12-13'` → `13 ديسمبر` (ar) / `13 December` (en), Latin digits, no year or day shift. */
export function formatMonthDay(iso: string, language: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  let format = monthDayFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      day: 'numeric',
      month: 'long',
      numberingSystem: 'latn',
      timeZone: 'UTC',
    });
    monthDayFormats.set(language, format);
  }
  return format.format(Date.UTC(parts.year, parts.month - 1, parts.day));
}

const monthFormats = new Map<string, Intl.DateTimeFormat>();

/** `(2026, 1)` → `يناير` (ar) / `January` (en); UTC, so no time zone moves the month. */
export function formatMonthName(year: number, month: number, language: string): string {
  let format = monthFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      month: 'long',
      timeZone: 'UTC',
    });
    monthFormats.set(language, format);
  }
  return format.format(Date.UTC(year, month - 1, 1));
}

/** Intl options of the date picker's month label and weekday names (Latin digits, no TZ shift). */
const pickerOptions = { numberingSystem: 'latn', timeZone: 'UTC' } as const;
const monthYearFormats = new Map<string, Intl.DateTimeFormat>();
const weekdayNameLists = new Map<string, string[]>();

/**
 * `(2026, 1)` → the date picker's month label, e.g. `January 2026`, in the app language. One
 * formatter per language: building `Intl.DateTimeFormat` on every render is slow on Hermes.
 */
export function formatMonthYear(year: number, month: number, language: string): string {
  let format = monthYearFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language, {
      ...pickerOptions,
      month: 'long',
      year: 'numeric',
    });
    monthYearFormats.set(language, format);
  }
  return format.format(Date.UTC(year, month - 1, 1));
}

/** Short weekday names for one calendar row, starting at `weekStart`; cached per language. */
export function weekdayNames(language: string, weekStart: WeekStart): readonly string[] {
  const key = `${language}|${weekStart}`;
  let names = weekdayNameLists.get(key);
  if (!names) {
    const format = new Intl.DateTimeFormat(language, { ...pickerOptions, weekday: 'short' });
    // 1 January 2023 was a Sunday (weekday 0).
    names = Array.from({ length: 7 }, (_, i) =>
      format.format(Date.UTC(2023, 0, 1 + ((weekStart + i) % 7))),
    );
    weekdayNameLists.set(key, names);
  }
  return names;
}

/** Today on the device's calendar (local time, the user's "today"), as `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  return toIsoDate({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

/** Arabic weeks start on Saturday, English ones on Sunday (approved B1 = A). */
export function weekStartFor(language: string): WeekStart {
  return language === 'ar' ? 6 : 0;
}

/**
 * The month as weeks of 7 cells: `YYYY-MM-DD` for each day, `null` for padding before the first
 * and after the last day. `month` is 1–12.
 */
export function monthGrid(year: number, month: number, weekStart: WeekStart): (string | null)[][] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from(
    { length: (firstWeekday - weekStart + 7) % 7 },
    () => null,
  );
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(toIsoDate({ year, month, day }));
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));
  return weeks;
}

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

/** A moment in the phone's time zone, e.g. `12 December 2026, 3:15 PM` (backup times). */
export function formatDateTime(ms: number, language: string): string {
  let format = dateTimeFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      numberingSystem: 'latn',
    });
    dateTimeFormats.set(language, format);
  }
  return format.format(ms);
}

const timeFormats = new Map<string, Intl.DateTimeFormat>();

/** A clock time in the phone's time zone, e.g. `8:11 pm` (en) / `8:11 م` (ar), Latin digits. */
export function formatTime(ms: number, language: string): string {
  let format = timeFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      numberingSystem: 'latn',
    });
    timeFormats.set(language, format);
  }
  return format.format(ms);
}

const localDateFormats = new Map<string, Intl.DateTimeFormat>();

/** A day in the phone's time zone, e.g. `12 December 2026` (backup note past 7 days). */
export function formatLocalDate(ms: number, language: string): string {
  let format = localDateFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
    });
    localDateFormats.set(language, format);
  }
  return format.format(ms);
}

const conflictDayFormats = new Map<string, Intl.DateTimeFormat>();
const conflictTimeFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * Conflict sheet timestamp: day + month and clock time joined with `·`, e.g.
 * `٢٠ ديسمبر · ٣:٥٩ م` (ar, Arabic-Indic digits) / `20 December · 3:59 pm` (en).
 */
export function formatConflictTimestamp(ms: number, language: string): string {
  const isEn = language === 'en';
  const locale = isEn ? 'en-GB' : 'ar-EG';
  const numberingSystem = isEn ? 'latn' : 'arab';

  let dayFormat = conflictDayFormats.get(language);
  if (!dayFormat) {
    dayFormat = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      numberingSystem,
    });
    conflictDayFormats.set(language, dayFormat);
  }

  let timeFormat = conflictTimeFormats.get(language);
  if (!timeFormat) {
    timeFormat = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      numberingSystem,
    });
    conflictTimeFormats.set(language, timeFormat);
  }

  return `${dayFormat.format(ms)} · ${timeFormat.format(ms)}`;
}

/** Whole calendar days from `at` to `now` in the phone's time zone (0 = same day, never < 0). */
export function calendarDaysBetween(at: number, now: number): number {
  const startOf = (ms: number) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  // Rounded: a daylight-saving day is 23 or 25 hours long.
  return Math.max(0, Math.round((startOf(now) - startOf(at)) / (24 * 60 * 60 * 1000)));
}
