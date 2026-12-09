import {
  type CalendarEventStyle,
  type CalendarOptions,
  type CalendarPreset,
  type ColumnConfig,
  calendarAllDay,
  calendarEventStyle,
  type DatetimeOffset,
  type FilterNode,
  type Row,
  type SchemaDoc,
  safeCssColor,
} from "@jsudc/core";
import { formatDateRange } from "../lib/intlRange.js";
import {
  addDays,
  addMonths,
  type CivilDay,
  DAY,
  dayKey,
  dayOf,
  daysBetween,
  formatDay,
  formatTime,
  isoInZone,
  MINUTE,
  minuteOfDay,
  offsetSuffix,
  parseDayKey,
  startOfDay,
  weekdayOf,
  zonedParts,
  zonedToInstant,
} from "../time/zoned.js";

/*
 * The calendar's pure half: which days a preset shows, the window the server
 * is asked for, events from rows, overlap lanes, snapping, and the patch a
 * move writes. Every instant is computed in the display zone.
 */

export interface CalendarWindow {
  preset: CalendarPreset;
  anchor: CivilDay;
  /** The columns (time grids) or cells (month), in order. */
  days: CivilDay[];
  /** 00:00 of the first day, in the zone. */
  from: number;
  /** The last millisecond of the last day, in the zone. */
  to: number;
}

/** The first day of the week `day` is in. */
export function weekStart(day: CivilDay, startsOn: CalendarOptions["week_starts_on"]): CivilDay {
  const first = startsOn === "sunday" ? 0 : 1;
  return addDays(day, -((weekdayOf(day) - first + 7) % 7));
}

/** The window options a preset reads: `agenda_days` is optional for callers from before it. */
export type WindowOptions = Pick<CalendarOptions, "week_starts_on" | "workweek_days"> &
  Partial<Pick<CalendarOptions, "agenda_days">>;

/** `agenda_days`, or its default (14) when the caller's options predate it. */
export const AGENDA_DAYS_DEFAULT = 14;
function agendaLength(opts?: Partial<Pick<CalendarOptions, "agenda_days">>): number {
  const n = opts?.agenda_days;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 ? n : AGENDA_DAYS_DEFAULT;
}

/** The days a preset shows around `anchor`: an agenda's are `agenda_days` from the anchor. */
export function presetDays(
  preset: CalendarPreset,
  anchor: CivilDay,
  opts: WindowOptions,
): CivilDay[] {
  const run = (from: CivilDay, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
  switch (preset) {
    case "day":
      return [anchor];
    case "workweek":
      return run(weekStart(anchor, opts.week_starts_on), opts.workweek_days);
    case "week":
      return run(weekStart(anchor, opts.week_starts_on), 7);
    case "biweekly":
      return run(weekStart(anchor, opts.week_starts_on), 14);
    case "month": {
      const first = { ...anchor, d: 1 };
      const last = addDays(addMonths(first, 1), -1);
      const start = weekStart(first, opts.week_starts_on);
      const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
      return run(start, weeks * 7);
    }
    case "agenda":
      return run(anchor, agendaLength(opts));
  }
}

export function computeWindow(
  preset: CalendarPreset,
  anchor: CivilDay,
  opts: WindowOptions,
  timeZone: string,
): CalendarWindow {
  const days = presetDays(preset, anchor, opts);
  const first = days[0] ?? anchor;
  const last = days.at(-1) ?? anchor;
  return {
    preset,
    anchor,
    days,
    from: startOfDay(first, timeZone),
    to: startOfDay(addDays(last, 1), timeZone) - 1,
  };
}

/** The `between` values of a window: ISO with the zone's offset, both ends included. */
export function windowBetween(win: CalendarWindow, timeZone: string): [string, string] {
  return [isoInZone(win.from, timeZone, true), isoInZone(win.to, timeZone, true)];
}

/**
 * The data view's filter and the window, as one `list` filter. The window
 * asks for every event that overlaps it: one that starts at or before the
 * window's end and ends at or after its start, so yesterday's 23:00–01:30 and
 * a three-day event begun last week are listed too. A row whose end is empty
 * (or not after its start: `toEvents` draws it an hour long) is listed when
 * its start is in the window. Only `and` / `or` / `eq` / `lte` / `gte`, which
 * every source that answers `list` answers.
 *
 * With `all_day_field` (and its two date fields) the window also lists the
 * all-day rows whose dates overlap its days — `start_date <= last day` and
 * `end_date >= first day` (or, without an end date, a start in the window) —
 * one `or` of the two halves, since an all-day row's timestamps are empty.
 */
export function windowFilter(
  base: FilterNode | undefined,
  opts: Pick<CalendarOptions, "start_field" | "end_field"> &
    Partial<Pick<CalendarOptions, "all_day_field" | "start_date_field" | "end_date_field">>,
  win: CalendarWindow,
  timeZone: string,
): FilterNode {
  const [from, to] = windowBetween(win, timeZone);
  const overlap: FilterNode = {
    and: [
      { field: opts.start_field, op: "lte", value: to },
      {
        or: [
          { field: opts.end_field, op: "gte", value: from },
          { field: opts.start_field, op: "gte", value: from },
        ],
      },
    ],
  };
  const keys = calendarAllDay(opts);
  const list: FilterNode = keys ? { or: [overlap, dateOverlap(keys, win)] } : overlap;
  return base ? { and: [base, list] } : list;
}

/** The all-day half of the window: rows flagged all-day whose dates overlap the window's days. */
function dateOverlap(
  keys: { all_day_field: string; start_date_field: string; end_date_field: string },
  win: CalendarWindow,
): FilterNode {
  const first = dayKey(win.days[0] ?? win.anchor);
  const last = dayKey(win.days.at(-1) ?? win.anchor);
  return {
    and: [
      { field: keys.all_day_field, op: "eq", value: true },
      { field: keys.start_date_field, op: "lte", value: last },
      {
        or: [
          { field: keys.end_date_field, op: "gte", value: first },
          { field: keys.start_date_field, op: "gte", value: first },
        ],
      },
    ],
  };
}

/**
 * The anchor one step back (`-1`) or on (`1`): a day, a week, two weeks, a month, or an agenda's
 * `agenda_days` (14 without `opts`).
 */
export function stepAnchor(
  preset: CalendarPreset,
  anchor: CivilDay,
  dir: 1 | -1,
  opts?: Partial<Pick<CalendarOptions, "agenda_days">>,
): CivilDay {
  switch (preset) {
    case "day":
      return addDays(anchor, dir);
    case "workweek":
    case "week":
      return addDays(anchor, 7 * dir);
    case "biweekly":
      return addDays(anchor, 14 * dir);
    case "month":
      return addMonths({ ...anchor, d: 1 }, dir);
    case "agenda":
      return addDays(anchor, agendaLength(opts) * dir);
  }
}

/**
 * `Tue, Oct 27, 2026`, `Oct 26 – 30, 2026`, `October 2026`: the toolbar's title. An agenda is
 * named by its first and last day, as a week (one day long, as a day).
 */
export function windowLabel(win: CalendarWindow, intlLocale: string): string {
  if (win.preset === "day" || (win.preset === "agenda" && win.days.length === 1)) {
    return formatDay(win.anchor, intlLocale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  if (win.preset === "month") {
    return formatDay(win.anchor, intlLocale, { month: "long", year: "numeric" });
  }
  const first = win.days[0] ?? win.anchor;
  const last = win.days.at(-1) ?? win.anchor;
  const fmt = new Intl.DateTimeFormat(intlLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const noon = (d: CivilDay) => new Date(Date.UTC(d.y, d.m - 1, d.d, 12));
  return formatDateRange(fmt, noon(first), noon(last));
}

// --- events -----------------------------------------------------------------------------

/** An all-day event's dates: its first and last day, both included. */
export interface EventDays {
  first: CivilDay;
  last: CivilDay;
}

export interface CalendarEvent {
  id: string;
  row: Row;
  /**
   * Where it starts. An all-day event's (`days`) is 00:00 of its first day in the display zone,
   * derived from the date for the day arithmetic: the date is the truth, never this instant.
   */
  start: number;
  /** Where it ends: an all-day event's is 00:00 of the day after its last, in the display zone. */
  end: number;
  /**
   * Set when the view has `all_day_field`: the row's own say whether it is all-day (`true`, and
   * `days` holds its dates) or timed (`false`: the time grid, whatever its length). Absent
   * without the key: `isAllDay` decides by length.
   */
  allDay?: boolean;
  /** An all-day row's dates (`start_date_field`, `end_date_field`), as civil days: no zone moves them. */
  days?: EventDays;
  /** The title the event shows: `title_field`'s value, or the "Busy" label of a `busy` row. */
  title: string;
  color: string | null;
  /** How it is drawn (`style_field`): `solid`, `tentative`, `cancelled` or `busy`. */
  look: CalendarEventStyle;
  /**
   * Whether the row lets the viewer change it: not when `editable_field` is `false`, never when
   * it is `busy`. A collection that cannot `mutate` is read-only whatever this says.
   */
  editable: boolean;
  /**
   * `true` when the row is an occurrence of a series (`series_field` has a value): drawn with a
   * repeat mark. Absent otherwise.
   */
  series?: boolean;
}

/** The fallback an event without a colour of its own or a `color_map` entry is drawn in. */
export const ACCENT = "var(--primary)";

/**
 * The event's colour: the row's own (`color_value_field`) when it is a CSS colour, else the
 * `color_map` entry of `color_field`'s value; `null` (the accent) when neither gives one.
 */
export function eventColor(row: Row, opts: CalendarOptions): string | null {
  if (opts.color_value_field) {
    const own = safeCssColor(row[opts.color_value_field]);
    if (own) return own;
  }
  if (!opts.color_field) return null;
  const v = row[opts.color_field];
  if (v === null || v === undefined) return null;
  return opts.color_map[String(v)] ?? null;
}

/** The row's look, from `style_field`: `solid` without the key. */
export function eventLook(
  row: Row,
  opts: Pick<CalendarOptions, "style_field">,
): CalendarEventStyle {
  return opts.style_field ? calendarEventStyle(row[opts.style_field]) : "solid";
}

/** Whether the row lets the viewer edit it: `editable_field` is not `false`. */
export function rowEditable(row: Row, opts: Pick<CalendarOptions, "editable_field">): boolean {
  return !opts.editable_field || row[opts.editable_field] !== false;
}

/**
 * Whether the row is an occurrence of a series: `series_field` holds a value (not `null`, `""`,
 * blank or `false`). Never without the key.
 */
export function isSeriesRow(row: Row, opts: Pick<CalendarOptions, "series_field">): boolean {
  if (!opts.series_field) return false;
  const v = row[opts.series_field];
  if (v === null || v === undefined || v === false) return false;
  return typeof v !== "string" || v.trim() !== "";
}

const DEFAULT_LENGTH_MIN = 60;

/** What `toEvents` shows in place of a `busy` row's title: the renderer passes its translation. */
export interface EventLabels {
  busy: string;
}

/** A `date` value as a civil day: `2027-05-01` (a longer ISO string by its first ten characters). */
export function civilDayOf(value: unknown): CivilDay | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return m ? parseDayKey(m[1]) : null;
}

/** An all-day event's span in the display zone: 00:00 of its first day to 00:00 after its last. */
export function daysSpan(days: EventDays, timeZone: string): { start: number; end: number } {
  return {
    start: startOfDay(days.first, timeZone),
    end: startOfDay(addDays(days.last, 1), timeZone),
  };
}

/** The event with other dates: `days` and the span derived from them in the zone. */
export function withDays<E extends CalendarEvent>(ev: E, days: EventDays, timeZone: string): E {
  return { ...ev, days, ...daysSpan(days, timeZone) };
}

/**
 * Rows with a start become events; an end missing or before the start makes it an hour long. A
 * `busy` row's title is never read: it shows `labels.busy`.
 *
 * With `all_day_field`, a row with it `true` is an all-day event over its two dates (an end date
 * missing or before the first is the first day), drawn over those days in `timeZone`, its
 * timestamps not read; a row without a start date is left out. Every other row is timed.
 */
export function toEvents(
  rows: readonly Row[],
  opts: CalendarOptions,
  labels: EventLabels = { busy: "Busy" },
  timeZone = "UTC",
): CalendarEvent[] {
  const keys = calendarAllDay(opts);
  const out: CalendarEvent[] = [];
  for (const row of rows) {
    const look = eventLook(row, opts);
    const rawTitle = look === "busy" ? labels.busy : row[opts.title_field];
    const common = {
      id: row.__meta.id,
      row,
      title:
        rawTitle === null || rawTitle === undefined || rawTitle === "" ? "—" : String(rawTitle),
      color: eventColor(row, opts),
      look,
      editable: look !== "busy" && rowEditable(row, opts),
      ...(isSeriesRow(row, opts) ? { series: true } : {}),
    };
    if (keys && row[keys.all_day_field] === true) {
      const first = civilDayOf(row[keys.start_date_field]);
      if (!first) continue;
      const end = civilDayOf(row[keys.end_date_field]);
      const days = { first, last: end && daysBetween(first, end) >= 0 ? end : first };
      out.push({ ...common, ...daysSpan(days, timeZone), allDay: true, days });
      continue;
    }
    const start = Date.parse(String(row[opts.start_field] ?? ""));
    if (Number.isNaN(start)) continue;
    const rawEnd = Date.parse(String(row[opts.end_field] ?? ""));
    const end =
      Number.isNaN(rawEnd) || rawEnd <= start ? start + DEFAULT_LENGTH_MIN * MINUTE : rawEnd;
    out.push(keys ? { ...common, start, end, allDay: false } : { ...common, start, end });
  }
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

/**
 * Whether the event is drawn in the all-day row. With `all_day_field` the row
 * decides (`ev.allDay`), never its length: a timed 30-hour row stays in the
 * time grid. Without it, an event 24 hours or longer is all-day; a shorter
 * one that crosses midnight stays in the time grid, a segment in each day it
 * touches. (`timeZone` is unused since crossing midnight stopped deciding; it
 * stays in the signature for the hosts that call it.)
 */
export function isAllDay(
  ev: Pick<CalendarEvent, "start" | "end"> & Partial<Pick<CalendarEvent, "allDay">>,
  _timeZone?: string,
): boolean {
  return ev.allDay ?? ev.end - ev.start >= DAY;
}

/**
 * The events of one time-grid column: every one that overlaps the day, so an
 * event across midnight is in each column it touches (its segment there is
 * `verticalSpan`'s). Touching ends do not overlap: an event ending at 00:00
 * is not in the next day.
 */
export function eventsOnDay<E extends Pick<CalendarEvent, "start" | "end">>(
  events: readonly E[],
  day: CivilDay,
  timeZone: string,
): E[] {
  const from = startOfDay(day, timeZone);
  const to = startOfDay(addDays(day, 1), timeZone);
  return events.filter((e) => e.start < to && e.end > from);
}

/** The events that start on `day`: a month cell's list (an event is listed on its start day). */
export function eventsStartingOn<E extends Pick<CalendarEvent, "start">>(
  events: readonly E[],
  day: CivilDay,
  timeZone: string,
): E[] {
  const from = startOfDay(day, timeZone);
  const to = startOfDay(addDays(day, 1), timeZone);
  return events.filter((e) => e.start >= from && e.start < to);
}

/**
 * A month cell's list: the all-day events whose dates cover `day` first (one of several days is
 * at the top of each cell it covers), then the other events that start on it (`eventsStartingOn`).
 * Without `all_day_field` no event has dates, so this is `eventsStartingOn`.
 */
export function monthCellEvents<
  E extends Pick<CalendarEvent, "start"> & Partial<Pick<CalendarEvent, "days">>,
>(events: readonly E[], day: CivilDay, timeZone: string): E[] {
  const covering = events.filter((e) => e.days && coversDay(e.days, day));
  const starting = eventsStartingOn(
    events.filter((e) => !e.days),
    day,
    timeZone,
  );
  return covering.length > 0 ? [...covering, ...starting] : starting;
}

/** Whether `day` is one of the dates. */
export function coversDay(days: EventDays, day: CivilDay): boolean {
  return daysBetween(days.first, day) >= 0 && daysBetween(day, days.last) >= 0;
}

/** An all-day bar in the all-day row: its first and last column, its row, and where it is cut. */
export interface AllDayBar<E> {
  ev: E;
  /** The first column (0-based) the bar covers. */
  a: number;
  /** The last column it covers. */
  b: number;
  /** Its row: bars that would overlap take the next one. */
  r: number;
  /** It began before the window: the bar's start is cut (no resize-start handle). */
  before: boolean;
  /** It goes on past the window: the end is cut (no resize-end handle). */
  after: boolean;
}

/**
 * The all-day row's bars: each event over the columns it covers (an all-day event with dates by
 * its dates, any other by its instants in the zone), clipped to the window, in greedy rows.
 */
export function allDayBars<E extends Pick<CalendarEvent, "start" | "end" | "days">>(
  events: readonly E[],
  win: CalendarWindow,
  timeZone: string,
): AllDayBar<E>[] {
  const n = win.days.length;
  const first = win.days[0] ?? win.anchor;
  const colOf = (instant: number) => {
    const i = win.days.findIndex((d) => instant < startOfDay(addDays(d, 1), timeZone));
    return i < 0 ? n - 1 : i;
  };
  const rows: number[][] = [];
  const out: AllDayBar<E>[] = [];
  for (const ev of events) {
    let a: number;
    let b: number;
    if (ev.days) {
      a = daysBetween(first, ev.days.first);
      b = daysBetween(first, ev.days.last);
    } else {
      a = ev.start < win.from ? -1 : colOf(ev.start);
      b = ev.end > win.to + 1 ? n : colOf(ev.end - 1);
    }
    if (b < 0 || a > n - 1) continue;
    const before = a < 0;
    const after = b > n - 1;
    a = Math.max(0, a);
    b = Math.min(n - 1, b);
    let r = rows.findIndex((cols) => cols.every((c) => c < a || c > b));
    if (r < 0) r = rows.push([]) - 1;
    for (let c = a; c <= b; c++) rows[r]?.push(c);
    out.push({ ev, a, b, r, before, after });
  }
  return out;
}

/** One day of an agenda: the day and its events, all-day ones first. */
export interface AgendaDay<E> {
  day: CivilDay;
  events: E[];
}

/**
 * The agenda of a window: each day with the events that overlap it (one across several days is
 * listed on each), all-day events first (`isAllDay`), then the timed ones by start (the longer
 * first on a tie, as `toEvents`); a day without events is left out, so an empty window is `[]`.
 */
export function agendaDays<
  E extends Pick<CalendarEvent, "start" | "end"> & Partial<Pick<CalendarEvent, "allDay">>,
>(events: readonly E[], days: readonly CivilDay[], timeZone: string): AgendaDay<E>[] {
  const out: AgendaDay<E>[] = [];
  for (const day of days) {
    const list = eventsOnDay(events, day, timeZone);
    if (list.length === 0) continue;
    const allDay = (e: E) => (isAllDay(e, timeZone) ? 0 : 1);
    list.sort((a, b) => allDay(a) - allDay(b) || a.start - b.start || b.end - a.end);
    out.push({ day, events: list });
  }
  return out;
}

/**
 * Where a timed event's segment sits in `day`: minutes from 00:00 on the
 * zone's clock, clipped to the day — the top at 00:00 for a segment that
 * began on an earlier day, the bottom at 24:00 for one that goes on.
 */
export function verticalSpan(
  ev: Pick<CalendarEvent, "start" | "end">,
  day: CivilDay,
  timeZone: string,
): { top: number; bottom: number } {
  const from = startOfDay(day, timeZone);
  const nextDay = startOfDay(addDays(day, 1), timeZone);
  const top = ev.start < from ? 0 : minuteOfDay(ev.start, timeZone);
  const bottom = ev.end >= nextDay ? 24 * 60 : minuteOfDay(ev.end, timeZone);
  return { top, bottom: Math.max(bottom, top) };
}

/**
 * Which part of an event `day` draws: `before` when it began on an earlier
 * day (the segment's top is cut, it has no resize-start handle), `after` when
 * it goes on past this day (the bottom is cut, no resize-end handle). Both
 * false: the whole event is in this day.
 */
export function segmentOf(
  ev: Pick<CalendarEvent, "start" | "end">,
  day: CivilDay,
  timeZone: string,
): { before: boolean; after: boolean } {
  const from = startOfDay(day, timeZone);
  const nextDay = startOfDay(addDays(day, 1), timeZone);
  return { before: ev.start < from, after: ev.end > nextDay };
}

export interface Lane {
  lane: number;
  /** Lanes in the event's cluster: the column is split this many ways. */
  lanes: number;
}

/**
 * Side-by-side lanes for one day: events that overlap (transitively) form a
 * cluster; each takes the first lane free at its start; the cluster is as
 * wide as its busiest moment needs. Touching ends do not overlap.
 */
export function layoutLanes(
  events: readonly Pick<CalendarEvent, "id" | "start" | "end">[],
): Map<string, Lane> {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = new Map<string, Lane>();
  let cluster: string[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;
  const close = () => {
    for (const id of cluster) {
      const l = out.get(id);
      if (l) l.lanes = laneEnds.length;
    }
    cluster = [];
    laneEnds = [];
  };
  for (const ev of sorted) {
    if (ev.start >= clusterEnd) close();
    let lane = laneEnds.findIndex((end) => end <= ev.start);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(ev.end);
    } else {
      laneEnds[lane] = ev.end;
    }
    out.set(ev.id, { lane, lanes: 0 });
    cluster.push(ev.id);
    clusterEnd = Math.max(clusterEnd, ev.end);
  }
  close();
  return out;
}

// --- writes -----------------------------------------------------------------------------

/** Minutes rounded to the nearest multiple of `snap`. */
export function snapMinutes(minutes: number, snap: number): number {
  return Math.round(minutes / snap) * snap;
}

/** A wall time on `day`, `minutes` after its 00:00, as an instant in the zone. */
export function instantAt(day: CivilDay, minutes: number, timeZone: string): number {
  const whole = Math.round(minutes);
  const extraDays = Math.floor(whole / (24 * 60));
  const rest = whole - extraDays * 24 * 60;
  const d = addDays(day, extraDays);
  return zonedToInstant({ ...d, hh: Math.floor(rest / 60), mm: rest % 60 }, timeZone);
}

/**
 * What a move or resize writes: the option's own start / end fields (never a
 * hardcoded `start`/`end`), as ISO with the display zone's offset.
 */
export function movePatch(
  opts: Pick<CalendarOptions, "start_field" | "end_field">,
  start: number,
  end: number,
  timeZone: string,
): Record<string, string> {
  return {
    [opts.start_field]: isoInZone(start, timeZone),
    [opts.end_field]: isoInZone(end, timeZone),
  };
}

export type DragKind = "move" | "resize-start" | "resize-end";

/**
 * Where a dragged event ends up: `deltaMin` snapped, `dayShift` columns over.
 * A move keeps the length; a resize keeps the other end and never goes under
 * `min_event_minutes`.
 */
export function dragResult(
  ev: Pick<CalendarEvent, "start" | "end">,
  kind: DragKind,
  deltaMin: number,
  dayShift: number,
  opts: Pick<CalendarOptions, "snap_minutes" | "min_event_minutes">,
  timeZone: string,
): { start: number; end: number } {
  const startDay = dayOf(ev.start, timeZone);
  const startMin = minuteOfDay(ev.start, timeZone);
  const length = ev.end - ev.start;
  const min = opts.min_event_minutes * MINUTE;
  if (kind === "move") {
    const top = snapMinutes(startMin + deltaMin, opts.snap_minutes);
    const start = instantAt(addDays(startDay, dayShift), Math.max(0, top), timeZone);
    return { start, end: start + length };
  }
  if (kind === "resize-end") {
    const endDay = dayOf(ev.end, timeZone);
    const endMin = snapMinutes(minuteOfDay(ev.end, timeZone) + deltaMin, opts.snap_minutes);
    const end = instantAt(endDay, endMin, timeZone);
    return { start: ev.start, end: Math.max(end, ev.start + min) };
  }
  const top = snapMinutes(startMin + deltaMin, opts.snap_minutes);
  const start = instantAt(startDay, Math.max(0, top), timeZone);
  return { start: Math.min(start, ev.end - min), end: ev.end };
}

/**
 * What a move or resize of an all-day bar writes: its two dates (`YYYY-MM-DD`), never a
 * timestamp. Empty without the all-day keys.
 */
export function allDayPatch(
  opts: Partial<Pick<CalendarOptions, "all_day_field" | "start_date_field" | "end_date_field">>,
  days: EventDays,
): Record<string, string> {
  const keys = calendarAllDay(opts);
  if (!keys) return {};
  return {
    [keys.start_date_field]: dayKey(days.first),
    [keys.end_date_field]: dayKey(days.last),
  };
}

/**
 * Where a dragged all-day bar ends up, `dayShift` days over: a move keeps its length; a resize
 * keeps the other end and never ends before it starts (a day at the least).
 */
export function dragDays(days: EventDays, kind: DragKind, dayShift: number): EventDays {
  if (kind === "move") {
    return { first: addDays(days.first, dayShift), last: addDays(days.last, dayShift) };
  }
  if (kind === "resize-end") {
    const last = addDays(days.last, dayShift);
    return { first: days.first, last: daysBetween(days.first, last) < 0 ? days.first : last };
  }
  const first = addDays(days.first, dayShift);
  return { first: daysBetween(first, days.last) < 0 ? days.last : first, last: days.last };
}

/** Whether two sets of dates are the same days. */
export function sameDays(a: EventDays, b: EventDays): boolean {
  return dayKey(a.first) === dayKey(b.first) && dayKey(a.last) === dayKey(b.last);
}

/** A month-grid move: the start's wall time and the length kept, the day changed. */
export function moveToDay(
  ev: Pick<CalendarEvent, "start" | "end">,
  day: CivilDay,
  timeZone: string,
): { start: number; end: number } {
  const start = instantAt(day, minuteOfDay(ev.start, timeZone), timeZone);
  return { start, end: start + (ev.end - ev.start) };
}

/**
 * The row a click on empty time inserts, or `null` when the schema has a
 * required field the calendar cannot fill. An enum is filled from `prefill`
 * (the active chip) or its first value; nothing else is guessed.
 *
 * With `allDay` (a day of the all-day row; the view has `all_day_field`) the
 * row is an all-day one of that day: the flag `true` and both dates, no
 * timestamp. A timed row of a view with `all_day_field` writes the flag
 * `false`. `null` too when `allDay` is asked of a view without the keys.
 */
export function newEventRow(args: {
  opts: CalendarOptions;
  schema: SchemaDoc;
  title: string;
  start: number;
  timeZone: string;
  prefill?: Record<string, unknown>;
  allDay?: CivilDay;
}): Record<string, unknown> | null {
  const { opts, schema, title, start, timeZone } = args;
  const keys = calendarAllDay(opts);
  const length = Math.max(opts.min_event_minutes, DEFAULT_LENGTH_MIN) * MINUTE;
  if (args.allDay && !keys) return null;
  const row: Record<string, unknown> =
    args.allDay && keys
      ? {
          [opts.title_field]: title,
          [keys.all_day_field]: true,
          ...allDayPatch(opts, { first: args.allDay, last: args.allDay }),
        }
      : {
          [opts.title_field]: title,
          ...(keys ? { [keys.all_day_field]: false } : {}),
          ...movePatch(opts, start, start + length, timeZone),
        };
  for (const [name, def] of Object.entries(schema.fields)) {
    if (def.deleted || name in row) continue;
    const pre = args.prefill?.[name];
    if (pre !== undefined && pre !== null) {
      row[name] = pre;
      continue;
    }
    if (!def.required) continue;
    if (def.type === "enum" && def.values?.[0] !== undefined) row[name] = def.values[0];
    else return null;
  }
  return row;
}

/** Whether `newEventRow` can produce an all-day row: the view has the keys, the schema fits. */
export function canCreateAllDay(opts: CalendarOptions, schema: SchemaDoc): boolean {
  return (
    calendarAllDay(opts) !== null &&
    newEventRow({
      opts,
      schema,
      title: "x",
      start: 0,
      timeZone: "UTC",
      allDay: { y: 2000, m: 1, d: 1 },
    }) !== null &&
    !!schema.fields[opts.title_field]
  );
}

/** Whether `newEventRow` can produce a row for this schema at all. */
export function canCreate(opts: CalendarOptions, schema: SchemaDoc): boolean {
  return (
    newEventRow({ opts, schema, title: "x", start: 0, timeZone: "UTC" }) !== null &&
    !!schema.fields[opts.title_field]
  );
}

/** The `datetime_offset` of the view's columns for the event's start and end fields. */
export interface EventOffsets {
  start?: DatetimeOffset;
  end?: DatetimeOffset;
}

export function eventOffsets(
  opts: Pick<CalendarOptions, "start_field" | "end_field">,
  columns: readonly Pick<ColumnConfig, "field" | "datetime_offset">[],
): EventOffsets {
  const of = (field: string) => columns.find((c) => c.field === field)?.datetime_offset;
  return { start: of(opts.start_field), end: of(opts.end_field) };
}

/**
 * The event's time in its detail: `Tue, 27 Oct, 08:00 – 08:30`, or both ends
 * dated when it crosses midnight. Each end adds the zone's offset as its
 * column's `datetime_offset` says (by default only on a wall time the clocks
 * repeat: `Sun, 31 Oct, 02:30 UTC+2 – 02:30 UTC+1`).
 */
export function eventWhenText(
  ev: Pick<CalendarEvent, "start" | "end"> & Partial<Pick<CalendarEvent, "days">>,
  intlLocale: string,
  timeZone: string,
  offsets: EventOffsets = {},
): string {
  if (ev.days) return daysText(ev.days, intlLocale);
  const a = zonedParts(ev.start, timeZone);
  const b = zonedParts(ev.end - 1, timeZone);
  const dateOf = (instant: number) =>
    formatDay(zonedParts(instant, timeZone), intlLocale, {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  const start =
    formatTime(ev.start, intlLocale, timeZone) + offsetSuffix(ev.start, timeZone, offsets.start);
  const end =
    formatTime(ev.end, intlLocale, timeZone) + offsetSuffix(ev.end, timeZone, offsets.end);
  return a.y === b.y && a.m === b.m && a.d === b.d
    ? `${dateOf(ev.start)}, ${start} – ${end}`
    : `${dateOf(ev.start)} ${start} – ${dateOf(ev.end)} ${end}`;
}

/**
 * An all-day event's dates: `Sat, May 1, 2027`, or `Sat, May 1 – Mon, May 3, 2027` over several
 * days. Civil days, so the same text in every zone.
 */
export function daysText(days: EventDays, intlLocale: string): string {
  const fmt = new Intl.DateTimeFormat(intlLocale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const noon = (d: CivilDay) => new Date(Date.UTC(d.y, d.m - 1, d.d, 12));
  return daysBetween(days.first, days.last) === 0
    ? fmt.format(noon(days.first))
    : formatDateRange(fmt, noon(days.first), noon(days.last));
}
