// The planner's pure half (J8b), exported from `@jsudc/react/headless` as the table exports
// `layoutColumnWidths`: the window of days and its filter, the runs of days by month and by week,
// the rows a field (or the host) gives, which row an item is drawn in, the packing of bars onto
// lines, and the patch a drag writes. No React, no DOM.
//
// Time is whole days: a `date` is a civil day (no zone moves it), a `datetime` is drawn on the
// day it falls on in the display zone and keeps its wall time when it moves.
import {
  type FieldDef,
  type FilterNode,
  type LaneFieldType,
  laneFieldType,
  type PlannerOptions,
  type Row,
  type SchemaDoc,
} from "@jsudc/core";
import { laneRawValues, laneValueAfter } from "../kanban/lanes/model.js";
import { formatPatternParts } from "../table/transforms.js";
import {
  addDays,
  type CivilDay,
  dayKey,
  dayOf,
  daysBetween,
  isoInZone,
  parseDayKey,
  startOfDay,
  weekdayOf,
  zonedParts,
  zonedToInstant,
} from "../time/zoned.js";

// --- days -----------------------------------------------------------------------------------

/** A day of the planner as the host is told it: `YYYY-MM-DD`, the value a `date` field holds. */
export type PlannerDay = string;

/** The first day of the week `day` is in; `startsOn` 0 = Sunday … 6 = Saturday (1: ISO). */
export function plannerWeekStart(day: CivilDay, startsOn: number): CivilDay {
  return addDays(day, -((weekdayOf(day) - startsOn + 7) % 7));
}

/** The ISO 8601 week of `day`: its number (1–53) and the year it belongs to. */
export function isoWeek(day: CivilDay): { year: number; week: number } {
  // The Thursday of the day's Monday-to-Sunday week decides the year and the number.
  const thursday = addDays(day, 3 - ((weekdayOf(day) + 6) % 7));
  const jan1 = { y: thursday.y, m: 1, d: 1 };
  return { year: thursday.y, week: Math.floor(daysBetween(jan1, thursday) / 7) + 1 };
}

/** The planner's strip of days: `days` columns from `first`; today's column (may be outside). */
export interface PlannerWindow {
  first: CivilDay;
  /** How many day columns. */
  days: number;
  /** Today's column (0-based); outside `0..days-1` when today is not in the window. */
  todayIndex: number;
}

/** Weeks added to the window at each end (the strip scrolled to an end loads more). */
export interface PlannerExtent {
  before: number;
  after: number;
}

/**
 * The window a planner opens with: `weeks` whole weeks, `weeks_before` of them before the week
 * of today, the week starting on `week_starts_on`; `extent` adds weeks at either end.
 */
export function plannerWindow(
  today: CivilDay,
  opts: Pick<PlannerOptions, "weeks" | "weeks_before" | "week_starts_on">,
  extent: PlannerExtent = { before: 0, after: 0 },
): PlannerWindow {
  const before = opts.weeks_before + extent.before;
  const first = addDays(plannerWeekStart(today, opts.week_starts_on), -7 * before);
  const days = 7 * (opts.weeks + extent.before + extent.after);
  return { first, days, todayIndex: daysBetween(first, today) };
}

/** The window's last day. */
export const windowLast = (win: Pick<PlannerWindow, "first" | "days">): CivilDay =>
  addDays(win.first, Math.max(0, win.days - 1));

/** The day of a column. */
export const dayAt = (win: Pick<PlannerWindow, "first">, column: number): CivilDay =>
  addDays(win.first, column);

/** The column where the strip opens: today `today_offset_days` in from the left edge. */
export function openingColumn(win: PlannerWindow, todayOffsetDays: number): number {
  return Math.max(0, Math.min(win.days - 1, win.todayIndex - todayOffsetDays));
}

/** A run of consecutive day columns: a month or a week of the head. */
export interface DayRun {
  /** The first column (0-based). */
  column: number;
  span: number;
  /** Its first day. */
  first: CivilDay;
  /** `YYYY-MM` of a month, `YYYY-Www` (ISO) of a week: a key and a test's handle. */
  key: string;
}

export interface MonthRun extends DayRun {
  y: number;
  m: number;
}

export interface WeekRun extends DayRun {
  /** The ISO week number and its year (of the run's fourth day). */
  week: number;
  year: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** The months the window's days fall in, each with the columns it covers (cut at the ends). */
export function monthRuns(first: CivilDay, days: number): MonthRun[] {
  const out: MonthRun[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(first, i);
    const last = out[out.length - 1];
    if (last && last.y === d.y && last.m === d.m) last.span++;
    else out.push({ column: i, span: 1, first: d, key: `${d.y}-${pad2(d.m)}`, y: d.y, m: d.m });
  }
  return out;
}

/**
 * The weeks of the window, starting on `startsOn` (cut at the ends), each with the ISO week of
 * its fourth day: for a Monday week that is its Thursday, ISO's own rule; a Sunday week takes
 * the number of the Monday-to-Saturday it shares with the ISO week.
 */
export function weekRuns(first: CivilDay, days: number, startsOn: number): WeekRun[] {
  const out: WeekRun[] = [];
  let i = 0;
  while (i < days) {
    const d = addDays(first, i);
    const weekFirst = plannerWeekStart(d, startsOn);
    const span = Math.min(7 - daysBetween(weekFirst, d), days - i);
    const { year, week } = isoWeek(addDays(weekFirst, 3));
    out.push({ column: i, span, first: d, key: `${year}-W${pad2(week)}`, week, year });
    i += span;
  }
  return out;
}

/** Saturday or Sunday. */
export const isWeekend = (day: CivilDay) => {
  const w = weekdayOf(day);
  return w === 0 || w === 6;
};

// --- fields ---------------------------------------------------------------------------------

/** How a day field is read and written: a civil `date`, or a `datetime` on its day in the zone. */
export type DayFieldKind = "date" | "datetime";

/** The kinds of the planner's two day fields (a field that is no `datetime` reads as a `date`). */
export interface PlannerDayKinds {
  start: DayFieldKind;
  end: DayFieldKind;
}

export function plannerDayKinds(
  opts: Pick<PlannerOptions, "start_field" | "end_field">,
  schema: SchemaDoc,
): PlannerDayKinds {
  const kind = (f: string | undefined): DayFieldKind =>
    f && schema.fields[f]?.type === "datetime" ? "datetime" : "date";
  return { start: kind(opts.start_field), end: kind(opts.end_field ?? opts.start_field) };
}

/** The type of the planner's `row_field`, or `null` when it cannot draw rows by it. */
export const plannerRowFieldType = (def: FieldDef | undefined): LaneFieldType | null =>
  laneFieldType(def);

/** A day field's value as a civil day: a `date` as written, a `datetime` on its day in the zone. */
export function dayOfValue(value: unknown, kind: DayFieldKind, timeZone: string): CivilDay | null {
  if (typeof value !== "string" || value === "") return null;
  if (kind === "date" || /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(value);
    return m ? parseDayKey(m[1]) : null;
  }
  const t = Date.parse(value);
  return Number.isFinite(t) ? dayOf(t, timeZone) : null;
}

/**
 * A day field's value moved by `shift` days: a `date` is the new day; a `datetime` keeps its
 * wall time in the zone on the new day (written with the zone's offset).
 */
export function shiftDayValue(
  value: unknown,
  kind: DayFieldKind,
  shift: number,
  timeZone: string,
): string | null {
  const day = dayOfValue(value, kind, timeZone);
  if (!day) return null;
  const to = addDays(day, shift);
  if (kind === "date") return dayKey(to);
  const t = Date.parse(value as string);
  if (!Number.isFinite(t) || /^\d{4}-\d{2}-\d{2}$/.test(value as string)) {
    return isoInZone(startOfDay(to, timeZone), timeZone);
  }
  const p = zonedParts(t, timeZone);
  return isoInZone(zonedToInstant({ ...to, hh: p.hh, mm: p.mm, ss: p.ss }, timeZone), timeZone);
}

// --- the window's filter --------------------------------------------------------------------

/**
 * The data view's filter and the window, as one `list` filter: every item ANY of whose days is
 * in the window — its first day on or before the window's last, and its last day on or after
 * the window's first (or, with no end, its first day in the window). The calendar's overlap
 * listing (`windowFilter`), on days: a `date` field is compared with `YYYY-MM-DD`, a `datetime`
 * with the window's instants in the display zone. Only `and` / `or` / `lte` / `gte`.
 */
export function plannerWindowFilter(
  base: FilterNode | undefined,
  opts: Pick<PlannerOptions, "start_field" | "end_field">,
  kinds: PlannerDayKinds,
  win: Pick<PlannerWindow, "first" | "days">,
  timeZone: string,
): FilterNode {
  const first = win.first;
  const last = windowLast(win);
  const from = (kind: DayFieldKind) =>
    kind === "date" ? dayKey(first) : isoInZone(startOfDay(first, timeZone), timeZone, true);
  const to = (kind: DayFieldKind) =>
    kind === "date"
      ? dayKey(last)
      : isoInZone(startOfDay(addDays(last, 1), timeZone) - 1, timeZone, true);
  const startsBy: FilterNode = { field: opts.start_field, op: "lte", value: to(kinds.start) };
  const startsIn: FilterNode = { field: opts.start_field, op: "gte", value: from(kinds.start) };
  const list: FilterNode = opts.end_field
    ? {
        and: [
          startsBy,
          { or: [{ field: opts.end_field, op: "gte", value: from(kinds.end) }, startsIn] },
        ],
      }
    : { and: [startsBy, startsIn] };
  return base ? { and: [base, list] } : list;
}

// --- items ----------------------------------------------------------------------------------

/** A row of the collection drawn as a bar: its first and last day. */
export interface PlannerItem {
  id: string;
  row: Row;
  first: CivilDay;
  /** Inclusive; never before `first`. */
  last: CivilDay;
}

/**
 * The rows as items: the start field's day, the end field's day (empty, missing or before the
 * start: one day). A row without a start day is left out.
 */
export function toPlannerItems(
  rows: readonly Row[],
  opts: Pick<PlannerOptions, "start_field" | "end_field">,
  kinds: PlannerDayKinds,
  timeZone: string,
): PlannerItem[] {
  const out: PlannerItem[] = [];
  for (const row of rows) {
    const first = dayOfValue(row[opts.start_field], kinds.start, timeZone);
    if (!first) continue;
    const end = opts.end_field ? dayOfValue(row[opts.end_field], kinds.end, timeZone) : null;
    const last = end && daysBetween(first, end) >= 0 ? end : first;
    out.push({ id: row.__meta.id, row, first, last });
  }
  return out;
}

/** How many items: what `onCount` and the toolbar report (items, not rows of the planner). */
export function countItems(items: readonly Pick<PlannerItem, "id">[]): number {
  return new Set(items.map((i) => i.id)).size;
}

// --- rows -----------------------------------------------------------------------------------

/** The key of the row of items without a value (`data-row=""`). */
export const NO_ROW = "";

/** One row of the planner a host names (`planner.rows`): its value, its label, anything else. */
export interface PlannerRowSpec {
  /** The row field's value (a lookup's key, a person's id). */
  value: string | number;
  label: string;
  [extra: string]: unknown;
}

/** One row of the planner. */
export interface PlannerRow {
  /** The value as a string: the row's key and `data-row`. `""` for the no-value row. */
  key: string;
  /** What the host is told (`rowValue`, `fromRow` / `toRow`): `null` for the no-value row. */
  value: string | null;
  /** What is written to the row field: the value as the items hold it. */
  raw: unknown;
  label: string;
  /** The host's own entry, when the rows are the host's. */
  spec?: PlannerRowSpec | undefined;
}

export interface PlannerRowsArgs {
  field: string;
  kind: LaneFieldType;
  def: FieldDef | undefined;
  /** The items' rows (as drawn: pending moves applied). */
  rows: readonly Row[];
  /** The host's rows: exactly these, in this order, the empty ones included. */
  host?: readonly PlannerRowSpec[] | undefined;
  /** The no-value row's label. */
  emptyLabel: string;
  /** A lookup key's label; `undefined` while unknown. */
  labelOf?: ((key: unknown) => string | undefined) | undefined;
}

/**
 * The planner's rows, top to bottom: the host's list (empty rows included: "who is free" is the
 * point); else an enum's values in its order; else one per value the loaded rows hold, by label
 * (the kanban lanes' rule). The no-value row comes last, and only when an item is drawn in it.
 */
export function plannerRowsOf(args: PlannerRowsArgs): PlannerRow[] {
  const { field } = args;
  let rows: PlannerRow[];
  if (args.host) {
    rows = args.host.map((spec) => ({
      key: String(spec.value),
      value: String(spec.value),
      raw: spec.value,
      label: spec.label,
      spec,
    }));
  } else if (args.kind === "enum") {
    rows = (args.def?.values ?? []).map((v) => ({ key: v, value: v, raw: v, label: v }));
  } else {
    const seen = new Map<string, unknown>();
    for (const row of args.rows) {
      for (const v of laneRawValues(row, field)) {
        const key = String(v);
        if (!seen.has(key)) seen.set(key, v);
      }
    }
    rows = [...seen].map(([key, raw]) => ({
      key,
      value: key,
      raw,
      label: args.labelOf?.(raw) ?? key,
    }));
    rows.sort((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
  }
  // A key twice (a host list repeating a value): the first one.
  const keys = new Set<string>();
  rows = rows.filter((r) => r.key !== NO_ROW && !keys.has(r.key) && keys.add(r.key));
  const unplaced = args.rows.some((row) => rowKeysOf(row, field, keys)[0] === NO_ROW);
  if (unplaced) rows.push({ key: NO_ROW, value: null, raw: null, label: args.emptyLabel });
  return rows;
}

/**
 * The rows an item is drawn in: one per value the planner has a row for (several for an array
 * field), the no-value row when it has none of them.
 */
export function rowKeysOf(row: Row, field: string, known: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const v of laneRawValues(row, field)) {
    const key = String(v);
    if (known.has(key) && !out.includes(key)) out.push(key);
  }
  return out.length ? out : [NO_ROW];
}

/** Items per row key: an item with several values is in each of those rows. */
export function placeItems<I extends Pick<PlannerItem, "row">>(
  items: readonly I[],
  rows: readonly Pick<PlannerRow, "key">[],
  field: string,
): Map<string, I[]> {
  const out = new Map<string, I[]>(rows.map((r) => [r.key, []]));
  const known = new Set(rows.map((r) => r.key).filter((k) => k !== NO_ROW));
  for (const item of items) {
    for (const key of rowKeysOf(item.row, field, known)) out.get(key)?.push(item);
  }
  return out;
}

/**
 * `planner.hideEmptyRows`: the rows that hold an item of the loaded window, in their order.
 * `placed` is `placeItems` over the listed items, so the data view's filter and search count: a
 * row whose items are all filtered out is empty. The no-value row is not this rule's (it is
 * drawn when an item is in it). `frozen` — the keys drawn when a drag began — wins while the drag
 * and its write last: no row vanishes under the pointer and none appears.
 */
export function plannerFilledRows<R extends Pick<PlannerRow, "key">>(
  rows: readonly R[],
  placed: ReadonlyMap<string, readonly unknown[]>,
  frozen?: ReadonlySet<string> | null,
): R[] {
  return rows.filter(
    (r) => r.key === NO_ROW || (frozen ? frozen.has(r.key) : (placed.get(r.key)?.length ?? 0) > 0),
  );
}

// --- groups ---------------------------------------------------------------------------------

/** One group of rows a host names (`planner.groups`): a team. */
export interface PlannerGroupSpec {
  key: string;
  label: string;
  /** The values of its rows, in the order of `rows` (the planner's), not of this list. */
  rows: readonly (string | number)[];
}

/** A panel of the planner: a group's rows, or (`group: null`) the rows of no group. */
export interface PlannerPanel {
  group: PlannerGroupSpec | null;
  rows: PlannerRow[];
}

/**
 * The panels: one per host group, in its order, with its rows in the planner's row order; then
 * the rows in no group (and the no-value row) in a panel without a head. No groups: one panel.
 * A row named by two groups is drawn in the first. `hideEmptyGroups` (`planner.hideEmptyRows`):
 * a group with no row is left out, head included.
 */
export function plannerPanels(
  rows: readonly PlannerRow[],
  groups: readonly PlannerGroupSpec[] | undefined,
  opts: { hideEmptyGroups?: boolean } = {},
): PlannerPanel[] {
  if (!groups || groups.length === 0) return [{ group: null, rows: [...rows] }];
  const taken = new Set<string>();
  const panels: PlannerPanel[] = [];
  for (const group of groups) {
    const wanted = new Set(group.rows.map(String));
    const own = rows.filter((r) => r.key !== NO_ROW && wanted.has(r.key) && !taken.has(r.key));
    for (const r of own) taken.add(r.key);
    if (opts.hideEmptyGroups && own.length === 0) continue;
    panels.push({ group, rows: own });
  }
  const rest = rows.filter((r) => !taken.has(r.key));
  if (rest.length > 0) panels.push({ group: null, rows: rest });
  return panels;
}

// --- packing --------------------------------------------------------------------------------

/** A bar on the strip: its columns (clipped to the window) and the line it was packed on. */
export interface PackedBar<I> {
  item: I;
  /** First column (0-based), clipped to the window. */
  column: number;
  /** Columns it covers, clipped. */
  span: number;
  /** The row's line it is drawn on (0-based). */
  line: number;
  /** It begins before the window's first day / ends after its last. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/**
 * Bars on as few lines as fit: each bar (by first day, a longer one first) goes on the first
 * line whose last bar ended more than `labelDays` days before it begins — the title drawn after
 * a bar keeps that many days free for itself. Bars wholly outside the window are left out.
 * `lines` is at least 1: the row's height follows it.
 */
export function packBars<I extends Pick<PlannerItem, "id" | "first" | "last">>(
  items: readonly I[],
  win: Pick<PlannerWindow, "first" | "days">,
  labelDays: number,
): { bars: PackedBar<I>[]; lines: number } {
  const placed = items
    .map((item) => ({
      item,
      from: daysBetween(win.first, item.first),
      to: daysBetween(win.first, item.last),
    }))
    .filter((b) => b.to >= 0 && b.from < win.days)
    .sort((a, b) => a.from - b.from || b.to - a.to || a.item.id.localeCompare(b.item.id));
  // The first column each line is free from.
  const free: number[] = [];
  const bars: PackedBar<I>[] = [];
  const room = Math.max(0, labelDays);
  for (const b of placed) {
    let line = free.findIndex((f) => f <= b.from);
    if (line < 0) {
      line = free.length;
      free.push(0);
    }
    free[line] = b.to + 1 + room;
    const column = Math.max(0, b.from);
    const end = Math.min(win.days - 1, b.to);
    bars.push({
      item: b.item,
      column,
      span: end - column + 1,
      line,
      clippedStart: b.from < 0,
      clippedEnd: b.to > win.days - 1,
    });
  }
  return { bars, lines: Math.max(1, free.length) };
}

// --- drag -----------------------------------------------------------------------------------

/** What a drag does: moves the bar (row and / or days), or one of its ends. */
export type PlannerDragKind = "move" | "resize-start" | "resize-end";

/** The days an item has after a drag of `shift` days (a move keeps its length). */
export function draggedDays(
  item: Pick<PlannerItem, "first" | "last">,
  kind: PlannerDragKind,
  shift: number,
): { first: CivilDay; last: CivilDay } {
  if (kind === "move")
    return { first: addDays(item.first, shift), last: addDays(item.last, shift) };
  if (kind === "resize-end") {
    const last = addDays(item.last, shift);
    return { first: item.first, last: daysBetween(item.first, last) < 0 ? item.first : last };
  }
  const first = addDays(item.first, shift);
  return { first: daysBetween(first, item.last) < 0 ? item.last : first, last: item.last };
}

export interface PlannerPatchArgs {
  item: Pick<PlannerItem, "row" | "first" | "last">;
  opts: Pick<PlannerOptions, "start_field" | "end_field" | "row_field">;
  kinds: PlannerDayKinds;
  rowKind: LaneFieldType;
  kind: PlannerDragKind;
  /** The row the bar was dragged from, and the one it was dropped in. */
  from: Pick<PlannerRow, "key" | "raw">;
  to: Pick<PlannerRow, "key" | "raw">;
  /** Days moved (a move), or the dragged end's shift (a resize). */
  shift: number;
  timeZone: string;
}

/**
 * What a drop writes: the row field when the row changed (a single value takes the target's;
 * an array field replaces the value of the row the bar was dragged FROM, the lanes' rule:
 * `[A, B]` A → C is `[C, B]`), and the day fields that moved — a `date` as `YYYY-MM-DD`, a
 * `datetime` keeping its wall time. An item without an end value gets one when its length
 * changes (a resize of its start too: J8c). `{}` when nothing changed. `plannerPlacePatch` with
 * the dragged days.
 */
export function plannerPatch(args: PlannerPatchArgs): Record<string, unknown> {
  const next = draggedDays(args.item, args.kind, args.shift);
  return plannerPlacePatch({
    item: { id: "", ...args.item },
    opts: args.opts,
    kinds: args.kinds,
    rowKind: args.rowKind,
    from: args.from,
    to: args.to,
    first: next.first,
    last: next.last,
    timeZone: args.timeZone,
  });
}

/** The drag's day under a pointer at `x` px into the strip (after the row heads). */
export function columnAt(x: number, columnWidthPx: number, columns: number): number {
  if (columnWidthPx <= 0) return 0;
  return Math.max(0, Math.min(columns - 1, Math.floor(x / columnWidthPx)));
}

// --- the Day preset (J8c) -------------------------------------------------------------------

/** The most days the Day preset spans: a longer range is cut to this many. */
export const PLANNER_DAY_RANGE_MAX = 31;

/** A range of days of the Day preset, as a host is told it and tells it: both ends inclusive. */
export interface PlannerDayRange {
  from: PlannerDay;
  to: PlannerDay;
}

/**
 * How many days a Day range from `first` to `last` covers: `last` absent or before `first` is
 * one day; more than `PLANNER_DAY_RANGE_MAX` is cut to that many.
 */
export function plannerDayRangeDays(first: CivilDay, last: CivilDay | null | undefined): number {
  if (!last) return 1;
  const n = daysBetween(first, last) + 1;
  return n < 1 ? 1 : Math.min(PLANNER_DAY_RANGE_MAX, n);
}

/**
 * The Day preset's window: `days` days from `first` (default one; at most
 * `PLANNER_DAY_RANGE_MAX`); the listing asks for every item covering any of them.
 */
export function plannerDayWindow(first: CivilDay, today: CivilDay, days = 1): PlannerWindow {
  const n = Number.isFinite(days)
    ? Math.min(PLANNER_DAY_RANGE_MAX, Math.max(1, Math.floor(days)))
    : 1;
  return { first, days: n, todayIndex: daysBetween(first, today) };
}

/** A date pattern without its year (`DD.MM.YYYY.` → `DD.MM.`, `DD/MM/YYYY` → `DD/MM`). */
function patternWithoutYear(pattern: string): string {
  const out = pattern
    .replace(/YYYY[^A-Za-z]*/, "")
    .replace(/[\s,/-]+$/, "")
    .trim();
  return out === "" ? pattern : out;
}

/**
 * The title of a Day range: under the app's `dateFormat` (`DD.MM.YYYY.`) the two days with the
 * year once when they share it (`08.12. – 12.12.2026.`); else the locale's own range
 * (`Dec 8 – 12, 2026`).
 */
export function formatPlannerDayRange(
  first: CivilDay,
  last: CivilDay,
  intlLocale: string,
  pattern?: string,
): string {
  if (pattern) {
    const head = first.y === last.y ? patternWithoutYear(pattern) : pattern;
    return `${formatPatternParts({ ...first, hh: 0, mm: 0, ss: 0 }, head, intlLocale)} – ${formatPatternParts({ ...last, hh: 0, mm: 0, ss: 0 }, pattern, intlLocale)}`;
  }
  const at = (d: CivilDay) => new Date(Date.UTC(d.y, d.m - 1, d.d, 12));
  const fmt = new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeZone: "UTC" });
  return typeof fmt.formatRange === "function"
    ? fmt.formatRange(at(first), at(last))
    : `${fmt.format(at(first))} – ${fmt.format(at(last))}`;
}

const byDayCardOrder =
  <I extends Pick<PlannerItem, "id" | "first" | "last">>(titleOf: (item: I) => string) =>
  (a: I, b: I) =>
    daysBetween(b.first, a.first) ||
    titleOf(a).localeCompare(titleOf(b)) ||
    a.id.localeCompare(b.id);

/**
 * A row's cards in the Day preset, in the order they are drawn side by side: the items
 * covering `day`, by first day (the longest running first), then by title, then by id.
 */
export function dayCards<I extends Pick<PlannerItem, "id" | "first" | "last">>(
  items: readonly I[],
  day: CivilDay,
  titleOf: (item: I) => string = () => "",
): I[] {
  return items
    .filter((i) => daysBetween(i.first, day) >= 0 && daysBetween(day, i.last) >= 0)
    .sort(byDayCardOrder(titleOf));
}

/**
 * The items covering any day of the window, each once, in `dayCards`' order: what a row of a
 * Day range counts, and what the unplaced column lists beside it.
 */
export function windowCards<I extends Pick<PlannerItem, "id" | "first" | "last">>(
  items: readonly I[],
  win: Pick<PlannerWindow, "first" | "days">,
  titleOf: (item: I) => string = () => "",
): I[] {
  const last = windowLast(win);
  return items
    .filter((i) => daysBetween(i.first, last) >= 0 && daysBetween(win.first, i.last) >= 0)
    .sort(byDayCardOrder(titleOf));
}

/**
 * Where a card of the Day preset is among its item's days: `index` 1-based ("day 2 of 3"), `of`
 * the item's days (all of them, not only those in view).
 */
export function dayCardPlace(
  item: Pick<PlannerItem, "first" | "last">,
  day: CivilDay,
): { index: number; of: number } {
  return {
    index: daysBetween(item.first, day) + 1,
    of: Math.max(0, daysBetween(item.first, item.last)) + 1,
  };
}

// --- the unplaced column (J8c) --------------------------------------------------------------

/**
 * The filter of the column's second list: the data view's filter, no value in `start_field`,
 * and the view's `unplaced.undated_filter`.
 */
export function plannerUndatedFilter(
  base: FilterNode | undefined,
  opts: Pick<PlannerOptions, "start_field" | "unplaced">,
): FilterNode {
  const parts: FilterNode[] = [];
  if (base) parts.push(base);
  parts.push({ field: opts.start_field, op: "is_null" });
  if (opts.unplaced?.undated_filter) parts.push(opts.unplaced.undated_filter);
  return parts.length === 1 ? (parts[0] as FilterNode) : { and: parts };
}

/** An item that may have no day yet (the column's undated list): `first` / `last` `null`. */
export interface PlannerLooseItem {
  id: string;
  row: Row;
  first: CivilDay | null;
  last: CivilDay | null;
}

/** A row as a loose item: its days when it has a start, else none. */
export function looseItemOf(
  row: Row,
  opts: Pick<PlannerOptions, "start_field" | "end_field">,
  kinds: PlannerDayKinds,
  timeZone: string,
): PlannerLooseItem {
  const [item] = toPlannerItems([row], opts, kinds, timeZone);
  return item ?? { id: row.__meta.id, row, first: null, last: null };
}

const isArrayRowKind = (kind: LaneFieldType) => kind === "lookup_array" || kind === "string_array";
const blankValue = (v: unknown) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** A day as a day field writes it: a `date` `YYYY-MM-DD`, a `datetime` its midnight in the zone. */
export function dayFieldValue(day: CivilDay, kind: DayFieldKind, timeZone: string): string {
  return kind === "date" ? dayKey(day) : isoInZone(startOfDay(day, timeZone), timeZone);
}

export interface PlannerPlaceArgs {
  item: PlannerLooseItem;
  opts: Pick<PlannerOptions, "start_field" | "end_field" | "row_field">;
  kinds: PlannerDayKinds;
  rowKind: LaneFieldType;
  /** The row the item is taken from (the no-value row for an unplaced one). */
  from: Pick<PlannerRow, "key" | "raw">;
  /** The row it goes to; `null`: the unplaced column (every value off). */
  to: Pick<PlannerRow, "key" | "raw"> | null;
  /** Its first and last day there (`null`: unchanged, for an item that keeps having none). */
  first: CivilDay | null;
  last: CivilDay | null;
  timeZone: string;
}

/**
 * What a placement writes, wherever it comes from — a card of the unplaced column dropped on
 * the grid, a drop on the column, "Move to…": the row field (to another row: the lanes' rule
 * as `plannerPatch`; to the column: emptied, `[]` for an array field, else `null`), and the day
 * fields whose day changed (an undated item gets its start, and its end when it is longer than
 * a day or already had one; a `datetime` keeps its wall time). `{}` when nothing changes.
 */
export function plannerPlacePatch(args: PlannerPlaceArgs): Record<string, unknown> {
  const { item, opts, kinds, timeZone } = args;
  const patch: Record<string, unknown> = {};
  const current = item.row[opts.row_field];
  if (args.to === null) {
    if (!blankValue(current)) patch[opts.row_field] = isArrayRowKind(args.rowKind) ? [] : null;
  } else {
    const value = laneValueAfter(args.rowKind, current, args.from, args.to);
    if (value !== undefined) patch[opts.row_field] = value;
  }
  const first = args.first;
  if (!first) return patch;
  const last = args.last && daysBetween(first, args.last) >= 0 ? args.last : first;
  const long = daysBetween(first, last) > 0;
  if (!item.first || !item.last) {
    patch[opts.start_field] = dayFieldValue(first, kinds.start, timeZone);
    if (opts.end_field && (long || !blankValue(item.row[opts.end_field]))) {
      patch[opts.end_field] = dayFieldValue(last, kinds.end, timeZone);
    }
    return patch;
  }
  const startShift = daysBetween(item.first, first);
  if (startShift !== 0) {
    const v = shiftDayValue(item.row[opts.start_field], kinds.start, startShift, timeZone);
    if (v !== null) patch[opts.start_field] = v;
  }
  if (opts.end_field) {
    const raw = item.row[opts.end_field];
    const had = dayOfValue(raw, kinds.end, timeZone);
    if (had) {
      const shift = daysBetween(had, last);
      if (shift !== 0) {
        const v = shiftDayValue(raw, kinds.end, shift, timeZone);
        if (v !== null) patch[opts.end_field] = v;
      }
    } else if (long) {
      patch[opts.end_field] = dayFieldValue(last, kinds.end, timeZone);
    }
  }
  return patch;
}

// --- the keyboard (J8c) ---------------------------------------------------------------------

/**
 * A line of the grid the keyboard moves along, top to bottom: the head's days, a group's head,
 * a planner row. Its `key`: `head`, `group:<key>`, `row:<key>`.
 */
export type PlannerNavLine =
  | { kind: "head"; key: "head" }
  | { kind: "group"; key: string; group: string }
  | { kind: "row"; key: string; row: string };

/** A bar (Week) or a card (Day) as the keyboard sees it: where it is in its row. */
export interface PlannerNavBar {
  id: string;
  column: number;
  span: number;
  line: number;
}

/**
 * Where the focus is: a line, a column (`-1`: the row's head), and the bar there (`null`: the
 * day cell itself).
 */
export interface PlannerCursor {
  line: string;
  column: number;
  bar: string | null;
}

export interface PlannerNavLayout {
  lines: readonly PlannerNavLine[];
  /**
   * How many columns a line has (Week: the window's days; Day: a row's cards, at least 1; Day
   * over a range: its days).
   */
  columnsOf: (line: PlannerNavLine) => number;
  /** The bars of a row line. */
  barsOf: (line: PlannerNavLine) => readonly PlannerNavBar[];
}

/** What a key did: a new cursor, or (Day's PageUp / PageDown) a step of the day (of its range). */
export type PlannerNavResult = { cursor: PlannerCursor } | { stepDay: 1 | -1 } | null;

/** The bar at `column` of a row line, on `preferLine` when one is there, else the lowest. */
function barAt(
  layout: PlannerNavLayout,
  line: PlannerNavLine,
  column: number,
  preferLine: number | null,
  pick: "lowest" | "highest" = "lowest",
): PlannerNavBar | null {
  if (line.kind !== "row" || column < 0) return null;
  const over = layout
    .barsOf(line)
    .filter((b) => b.column <= column && column < b.column + b.span)
    .sort((a, b) => a.line - b.line);
  if (over.length === 0) return null;
  if (preferLine !== null) {
    const same = over.find((b) => b.line === preferLine);
    if (same) return same;
  }
  return (pick === "lowest" ? over[0] : over[over.length - 1]) ?? null;
}

/** The cursor at `column` of `line`: clamped, onto a bar there when there is one. */
export function plannerCursorAt(
  layout: PlannerNavLayout,
  line: PlannerNavLine,
  column: number,
  preferLine: number | null = null,
  pick: "lowest" | "highest" = "lowest",
): PlannerCursor {
  if (line.kind === "group") return { line: line.key, column, bar: null };
  const max = Math.max(1, layout.columnsOf(line)) - 1;
  const min = line.kind === "head" ? 0 : -1;
  const c = Math.max(min, Math.min(max, column));
  const bar = barAt(layout, line, c, preferLine, pick);
  return { line: line.key, column: c, bar: bar?.id ?? null };
}

/**
 * The grid's keys, the lanes board's and the ARIA grid's conventions: the arrows move between
 * cells and bars (a bar is passed over whole sideways; up and down go through its row's lines
 * first), Home / End to the first / last day (with Ctrl: the first / last line), PageUp /
 * PageDown a week back / on (Day: the day — or the range of days — before / after). `null`: not
 * a key of the grid.
 */
export function plannerNavMove(
  layout: PlannerNavLayout,
  cursor: PlannerCursor,
  key: string,
  opts: { ctrl?: boolean; day?: boolean } = {},
): PlannerNavResult {
  const index = layout.lines.findIndex((l) => l.key === cursor.line);
  const line = layout.lines[index];
  if (!line) return null;
  const bars = layout.barsOf(line);
  // An item may be drawn more than once in a row (a card per day of a Day range): the one at
  // the cursor's column.
  const bar = cursor.bar
    ? (bars.find(
        (b) =>
          b.id === cursor.bar && b.column <= cursor.column && cursor.column < b.column + b.span,
      ) ??
      bars.find((b) => b.id === cursor.bar) ??
      null)
    : null;
  const at = (
    l: PlannerNavLine,
    column: number,
    prefer: number | null = null,
    pick?: "lowest" | "highest",
  ) => ({
    cursor: plannerCursorAt(layout, l, column, prefer, pick),
  });
  const columns = Math.max(1, layout.columnsOf(line));
  switch (key) {
    case "ArrowRight": {
      if (line.kind === "group") return null;
      const next = bar ? bar.column + bar.span : cursor.column + 1;
      if (next > columns - 1) return { cursor };
      return at(line, next, bar?.line ?? null);
    }
    case "ArrowLeft": {
      if (line.kind === "group") return null;
      const next = bar ? bar.column - 1 : cursor.column - 1;
      if (next < (line.kind === "head" ? 0 : -1)) return { cursor };
      return at(line, next, bar?.line ?? null);
    }
    case "ArrowDown":
    case "ArrowUp": {
      const down = key === "ArrowDown";
      // Through the row's own lines first.
      if (bar) {
        const others = bars
          .filter((b) => b.column <= cursor.column && cursor.column < b.column + b.span)
          .filter((b) => (down ? b.line > bar.line : b.line < bar.line))
          .sort((a, b) => (down ? a.line - b.line : b.line - a.line));
        const to = others[0];
        if (to) return { cursor: { ...cursor, bar: to.id } };
      }
      const next = layout.lines[index + (down ? 1 : -1)];
      if (!next) return { cursor };
      return at(next, cursor.column, null, down ? "lowest" : "highest");
    }
    case "Home":
      if (opts.ctrl) {
        const first = layout.lines[0];
        return first ? at(first, 0) : null;
      }
      return line.kind === "group" ? null : at(line, 0);
    case "End":
      if (opts.ctrl) {
        const last = layout.lines[layout.lines.length - 1];
        return last ? at(last, layout.columnsOf(last) - 1) : null;
      }
      return line.kind === "group" ? null : at(line, columns - 1);
    case "PageUp":
    case "PageDown": {
      const dir = key === "PageDown" ? 1 : -1;
      if (opts.day) return { stepDay: dir };
      if (line.kind === "group") return null;
      return at(line, Math.max(0, Math.max(0, cursor.column) + 7 * dir), bar?.line ?? null);
    }
    default:
      return null;
  }
}

// --- the Week's focus range (`focusRange`) --------------------------------------------------

/** How many whole weeks the Week's window is extended by, at most, to hold a `focusRange`. */
export const PLANNER_FOCUS_MAX_WEEKS = 52;

/** A `focusRange` read: its first and last day (`to` before `from`: the one day `from`). */
export interface PlannerFocusDays {
  first: CivilDay;
  last: CivilDay;
}

/** The days of a host's `focusRange`; `null` when it is absent or its `from` is not a day. */
export function plannerFocusDays(
  range: { from: PlannerDay; to: PlannerDay } | null | undefined,
): PlannerFocusDays | null {
  const first = range ? parseDayKey(range.from) : null;
  if (!first) return null;
  const to = parseDayKey(range?.to ?? null);
  return { first, last: to && daysBetween(first, to) > 0 ? to : first };
}

/** Is this day one of the focus range's? */
export const inFocus = (focus: PlannerFocusDays | null, day: CivilDay): boolean =>
  focus !== null && daysBetween(focus.first, day) >= 0 && daysBetween(day, focus.last) >= 0;

/**
 * The weeks the Week's window needs at either end to hold a focus range — its days, and at
 * least a week from its first day, so the strip can put that day at its start — or `"far"` when
 * that is more than `PLANNER_FOCUS_MAX_WEEKS` weeks at an end (the range is then not followed).
 * `{ before: 0, after: 0 }`: the window holds it already.
 */
export function plannerFocusExtent(
  win: Pick<PlannerWindow, "first" | "days">,
  focus: PlannerFocusDays,
  maxWeeks = PLANNER_FOCUS_MAX_WEEKS,
): PlannerExtent | "far" {
  const last = windowLast(win);
  const before = Math.max(0, Math.ceil(daysBetween(focus.first, win.first) / 7));
  const end = addDays(focus.first, 6);
  const through = daysBetween(end, focus.last) > 0 ? focus.last : end;
  const after = Math.max(0, Math.ceil(daysBetween(last, through) / 7));
  // Measured to the range's first day: a range that starts that far away is not followed.
  const away = Math.max(0, Math.ceil(daysBetween(last, focus.first) / 7));
  if (before > maxWeeks || away > maxWeeks) return "far";
  // A long range is held as far as an end may grow; the strip shows its start.
  return { before, after: Math.min(after, maxWeeks + 1) };
}
