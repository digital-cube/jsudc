// The date picker's pure half (J7): the weeks of a month, the week start, min / max, the day a
// key moves to, and the range a click makes. A value is a civil date as ISO `YYYY-MM-DD`: no
// zone moves it. No JSX here: `@jsudc/react/headless` exports it for a host's own picker.

import { formatDatePattern } from "../table/transforms.js";
import {
  addDays,
  addMonths,
  type CivilDay,
  dayKey,
  formatDay,
  parseDayKey,
  weekdayOf,
} from "../time/zoned.js";

/** 0 = Sunday … 6 = Saturday, as `Date.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** A month shown by the picker: `m` is 1–12. */
export interface YearMonth {
  y: number;
  m: number;
}

/** A range of civil dates, ISO `YYYY-MM-DD`; `to` is `null` while the second day is not picked. */
export interface DateRange {
  from: string | null;
  to: string | null;
}

/** `YYYY-MM-DD` → the civil day, or `null` for anything else (`2026-02-30` too). */
export const parseIsoDay = parseDayKey;
/** The civil day as ISO `YYYY-MM-DD`. */
export const isoDay = dayKey;

export function monthOf(day: CivilDay): YearMonth {
  return { y: day.y, m: day.m };
}

/** `n` months after `ym` (before, when negative). */
export function addMonthsTo(ym: YearMonth, n: number): YearMonth {
  return monthOf(addMonths({ ...ym, d: 1 }, n));
}

/** How many days the month has (29 for February of a leap year). */
export function daysInMonth(ym: YearMonth): number {
  return new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
}

/** The first day of the week `day` is in, for weeks that start on `startsOn`. */
export function startOfWeek(day: CivilDay, startsOn: Weekday): CivilDay {
  return addDays(day, -((weekdayOf(day) - startsOn + 7) % 7));
}

/** The weekdays in the order the grid's columns show them. */
export function weekdayOrder(startsOn: Weekday): Weekday[] {
  return Array.from({ length: 7 }, (_, i) => ((startsOn + i) % 7) as Weekday);
}

/**
 * The weeks of `ym`'s grid, seven days each, starting on `startsOn`: every week the month
 * touches, with the days of the months around it at the edges. `fixed`: always six weeks, so
 * the grid keeps its height from month to month.
 */
export function monthWeeks(ym: YearMonth, startsOn: Weekday, fixed = false): CivilDay[][] {
  const first: CivilDay = { ...ym, d: 1 };
  const last: CivilDay = { ...ym, d: daysInMonth(ym) };
  let day = startOfWeek(first, startsOn);
  const weeks: CivilDay[][] = [];
  while (weeks.length < 6 && (fixed || compare(day, last) <= 0)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  }
  return weeks;
}

/** <0, 0, >0 as `a` is before, the same as, or after `b`. */
export function compare(a: CivilDay, b: CivilDay): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

export function inMonth(day: CivilDay, ym: YearMonth): boolean {
  return day.y === ym.y && day.m === ym.m;
}

/** Whether `day` lies outside `min` … `max` (ISO strings; either may be missing). */
export function isOutOfBounds(day: CivilDay, min?: string | null, max?: string | null): boolean {
  const lo = parseIsoDay(min);
  const hi = parseIsoDay(max);
  return (lo !== null && compare(day, lo) < 0) || (hi !== null && compare(day, hi) > 0);
}

/** `day` moved into `min` … `max`. */
export function clampDay(day: CivilDay, min?: string | null, max?: string | null): CivilDay {
  const lo = parseIsoDay(min);
  const hi = parseIsoDay(max);
  if (lo && compare(day, lo) < 0) return lo;
  if (hi && compare(day, hi) > 0) return hi;
  return day;
}

/** Whether a month before / after `ym` has a day inside `min` … `max`. */
export function canShowMonth(ym: YearMonth, min?: string | null, max?: string | null): boolean {
  const lo = parseIsoDay(min);
  const hi = parseIsoDay(max);
  if (lo && compare({ ...ym, d: daysInMonth(ym) }, lo) < 0) return false;
  if (hi && compare({ ...ym, d: 1 }, hi) > 0) return false;
  return true;
}

/** The key presses the grid moves the focus with. */
export interface GridKey {
  key: string;
  shiftKey?: boolean;
}

/**
 * The day the focus moves to from `day` for a key, kept inside `min` … `max`; `null` when the
 * key is not one the grid moves with. Arrows: a day / a week; PageUp / PageDown: a month (a year
 * with Shift); Home / End: the first / last day of the week.
 */
export function moveDay(
  day: CivilDay,
  { key, shiftKey }: GridKey,
  startsOn: Weekday,
  min?: string | null,
  max?: string | null,
): CivilDay | null {
  let next: CivilDay;
  switch (key) {
    case "ArrowLeft":
      next = addDays(day, -1);
      break;
    case "ArrowRight":
      next = addDays(day, 1);
      break;
    case "ArrowUp":
      next = addDays(day, -7);
      break;
    case "ArrowDown":
      next = addDays(day, 7);
      break;
    case "PageUp":
      next = addMonths(day, shiftKey ? -12 : -1);
      break;
    case "PageDown":
      next = addMonths(day, shiftKey ? 12 : 1);
      break;
    case "Home":
      next = startOfWeek(day, startsOn);
      break;
    case "End":
      next = addDays(startOfWeek(day, startsOn), 6);
      break;
    default:
      return null;
  }
  return clampDay(next, min, max);
}

/**
 * The range after a click on `day`: the first click starts a range, the second completes it
 * (`done`). A second click before the start moves the start instead.
 */
export function pickRange(
  range: DateRange | null,
  day: string,
): { range: DateRange; done: boolean } {
  const from = range?.from ?? null;
  if (from !== null && (range?.to ?? null) === null && day >= from) {
    return { range: { from, to: day }, done: true };
  }
  return { range: { from: day, to: null }, done: false };
}

/** Where `day` sits in a range: its first or last day, or between them. */
export interface RangeMark {
  start: boolean;
  end: boolean;
  middle: boolean;
}

/**
 * The range marks of `day` (ISO). While only `from` is picked, `hover` (the day under the pointer
 * or the focus) stands in for `to`, so the span is shaded before the second click.
 */
export function rangeMark(day: string, range: DateRange | null, hover?: string | null): RangeMark {
  const from = range?.from ?? null;
  let to = range?.to ?? null;
  if (from !== null && to === null && hover && hover >= from) to = hover;
  if (from === null) return { start: false, end: false, middle: false };
  const end = to ?? from;
  return {
    start: day === from,
    end: day === end,
    middle: day > from && day < end,
  };
}

/**
 * The first day of the week in a locale, as `Intl.Locale`'s week info tells it (`de-DE`: Monday,
 * `en-US`: Sunday); Monday where the runtime cannot tell.
 */
export function localeWeekStart(intlLocale: string | undefined): Weekday {
  try {
    if (intlLocale) {
      const loc = new Intl.Locale(intlLocale) as Intl.Locale & {
        getWeekInfo?: () => { firstDay: number };
        weekInfo?: { firstDay: number };
      };
      const first = (loc.getWeekInfo?.() ?? loc.weekInfo)?.firstDay;
      if (typeof first === "number" && first >= 1 && first <= 7) return (first % 7) as Weekday;
    }
  } catch {
    // An unknown tag: the default below.
  }
  return 1;
}

/**
 * The text a picker shows for a date: `pattern` in the `date_format` transform's tokens
 * (`DD/MM/YYYY`, `DD. MMM YYYY`), else the locale's medium date (`Dec 11, 2026`).
 */
export function formatPickerDate(iso: string, intlLocale: string, pattern?: string): string {
  const day = parseIsoDay(iso);
  if (!day) return iso;
  if (pattern) return String(formatDatePattern(iso, pattern, intlLocale));
  return formatDay(day, intlLocale, { dateStyle: "medium" });
}

/** A range's text: `from – to`, one date when both are the same day. */
export function formatPickerRange(
  range: DateRange | null,
  intlLocale: string,
  pattern?: string,
): string {
  if (!range?.from) return "";
  const from = formatPickerDate(range.from, intlLocale, pattern);
  if (!range.to || range.to === range.from) return range.to ? from : `${from} –`;
  return `${from} – ${formatPickerDate(range.to, intlLocale, pattern)}`;
}

/** The full date a screen reader hears for a day: `Friday, December 11, 2026`. */
export function dayLabel(day: CivilDay, intlLocale: string): string {
  return formatDay(day, intlLocale, { dateStyle: "full" });
}

/** The month's heading: `December 2026`. */
export function monthLabel(ym: YearMonth, intlLocale: string): string {
  return formatDay({ ...ym, d: 1 }, intlLocale, { month: "long", year: "numeric" });
}

/** The weekday headers in grid order: `short` (`Mo`) and `long` (`Monday`) names. */
export function weekdayNames(
  startsOn: Weekday,
  intlLocale: string,
): { weekday: Weekday; short: string; long: string }[] {
  // 2023-01-01 is a Sunday: the days after it are the weekdays in order.
  return weekdayOrder(startsOn).map((weekday) => {
    const day = { y: 2023, m: 1, d: 1 + weekday };
    return {
      weekday,
      short: formatDay(day, intlLocale, { weekday: "short" }),
      long: formatDay(day, intlLocale, { weekday: "long" }),
    };
  });
}

/** A wall time's text, as a datetime editor keeps it (`2027-03-28T01:30`) as its day and its time. */
export function splitWall(raw: string): { date: string; time: string } {
  const m = /^(\d{4}-\d{2}-\d{2})?(?:[T ]?(\d{2}:\d{2}))?/.exec(raw.trim());
  return { date: m?.[1] ?? "", time: m?.[2] ?? "" };
}

/**
 * A day and a time as the editor's text: `2027-03-28T01:30`; a day without a time is its
 * midnight, a time without a day stays a time (it commits as "must be a date and time").
 */
export function joinWall(date: string, time: string): string {
  if (!date) return time;
  return `${date}T${time || "00:00"}`;
}
