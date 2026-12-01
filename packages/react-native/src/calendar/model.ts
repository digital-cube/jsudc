// The calendar's arithmetic on a phone (React Native 12/19, spec 2026-11-30 §5.4, §8.4), without
// its components: how many day columns fit, what a finger's travel means to headless'
// `dragResult`, where an overlap lane sits in a column, a month cell's dots, the minute a tap on
// empty time names, a swipe, and the "Move…" sheet's draft. The calendar's model itself (the
// window, the events, the lanes, the patch) is headless' and the web's.
import type { CalendarOptions } from "@jsudc/core";
import {
  type CalendarEvent,
  type CivilDay,
  type DragKind,
  dragResult,
  type Lane,
  MINUTE,
  moveToDay,
} from "@jsudc/react/headless";

/** The narrowest a day column of the time grid gets, dp: the rest scroll sideways. */
export const DAY_COLUMN_MIN = 96;
/** The hour labels' gutter left of the day columns, dp. */
export const GUTTER = 52;
/** The shortest an event block is drawn, dp, so a short one stays tappable. */
export const MIN_BLOCK = 22;
/** Dots a month cell draws; past this many events it shows the count instead. */
export const MONTH_DOTS = 3;
/** The dp a finger travels sideways before it is a swipe to the next period. */
export const SWIPE_MIN = 48;

export interface GridColumns {
  /** Each day column's width, dp. */
  colWidth: number;
  /** Columns on screen at once. */
  visible: number;
  /** Every column side by side, dp: wider than the pane when they scroll. */
  total: number;
}

/**
 * The day columns of a time grid in a pane `pane` dp wide: one day fills it; more days show as
 * many columns of at least `DAY_COLUMN_MIN` as fit, sharing the pane, and scroll through the rest.
 */
export function gridColumns(pane: number, days: number): GridColumns {
  const avail = Math.max(DAY_COLUMN_MIN, pane - GUTTER);
  const n = Math.max(1, days);
  const visible = Math.max(1, Math.min(n, Math.floor(avail / DAY_COLUMN_MIN)));
  const colWidth = avail / visible;
  return { colWidth, visible, total: colWidth * n };
}

/** Where an event in lane `lane` of `lanes` sits across its column: 1 dp apart, as the web's 2 px. */
export function laneFrame(lane: Lane, colWidth: number): { left: number; width: number } {
  const lanes = Math.max(1, lane.lanes);
  const share = colWidth / lanes;
  return { left: lane.lane * share + 1, width: Math.max(1, share - 2) };
}

/** A timed event's top and height in its column, dp, from its span in minutes. */
export function blockFrame(
  span: { top: number; bottom: number },
  hourHeight: number,
): { top: number; height: number } {
  return {
    top: (span.top / 60) * hourHeight,
    height: Math.max(((span.bottom - span.top) / 60) * hourHeight, MIN_BLOCK),
  };
}

export interface DragStart {
  kind: DragKind;
  /** The column the event started in. */
  col: number;
}

/**
 * The minutes and the day shift a finger's travel (`dx`, `dy` dp since the press) means: down
 * `hourHeight` is an hour; sideways a column is a day, for a move only, and never past the
 * window's first or last column.
 */
export function dragDelta(
  start: DragStart,
  dx: number,
  dy: number,
  geometry: { hourHeight: number; colWidth: number; columns: number },
): { deltaMin: number; dayShift: number } {
  const deltaMin = (dy / geometry.hourHeight) * 60;
  if (start.kind !== "move" || geometry.colWidth <= 0) return { deltaMin, dayShift: 0 };
  const target = Math.min(
    geometry.columns - 1,
    Math.max(0, start.col + Math.round(dx / geometry.colWidth)),
  );
  return { deltaMin, dayShift: target - start.col };
}

/** Where a dragged event lands: the finger's travel through `dragDelta`, then headless' `dragResult`. */
export function gestureResult(
  ev: Pick<CalendarEvent, "start" | "end">,
  start: DragStart,
  dx: number,
  dy: number,
  geometry: { hourHeight: number; colWidth: number; columns: number },
  opts: Pick<CalendarOptions, "snap_minutes" | "min_event_minutes">,
  timeZone: string,
): { start: number; end: number } {
  const { deltaMin, dayShift } = dragDelta(start, dx, dy, geometry);
  return dragResult(ev, start.kind, deltaMin, dayShift, opts, timeZone);
}

/** The minute of the day a tap `y` dp down an empty column names, snapped down as the web's. */
export function tapMinutes(y: number, hourHeight: number, snap: number): number {
  const minutes = Math.max(0, Math.min(24 * 60 - snap, (y / hourHeight) * 60));
  return Math.floor(minutes / snap) * snap;
}

/** Where the time grid opens, dp from midnight: `scroll_to_hour`, else the first business hour. */
export function openingScroll(
  opts: Pick<CalendarOptions, "scroll_to_hour" | "business_hours">,
  hourHeight: number,
): number {
  return Math.max(0, (opts.scroll_to_hour ?? opts.business_hours[0]) * hourHeight - 8);
}

/** A month cell's marks: a dot per event up to `MONTH_DOTS` (their colours), else the count. */
export function monthMarks<T>(events: readonly T[]): { dots: T[]; count: number | null } {
  return events.length > MONTH_DOTS
    ? { dots: [], count: events.length }
    : { dots: [...events], count: null };
}

/** A sideways swipe's step: `1` (to the left, the next period), `-1`, or `0` when it is not one. */
export function swipeStep(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

// --- the "Move…" sheet's draft ---------------------------------------------------------------

/** Where the "Move…" sheet would put an event: two instants, its length kept unless the end moves. */
export interface MoveDraft {
  start: number;
  end: number;
}

/** Another day: the start's wall time and the length kept (headless' `moveToDay`). */
export function draftOnDay(draft: MoveDraft, day: CivilDay, timeZone: string): MoveDraft {
  return moveToDay(draft, day, timeZone);
}

/** A new start: the length kept. */
export function draftStartAt(draft: MoveDraft, start: number): MoveDraft {
  return { start, end: start + (draft.end - draft.start) };
}

/** A new end: never under `min_event_minutes` after the start. */
export function draftEndAt(
  draft: MoveDraft,
  end: number,
  opts: Pick<CalendarOptions, "min_event_minutes">,
): MoveDraft {
  return { start: draft.start, end: Math.max(end, draft.start + opts.min_event_minutes * MINUTE) };
}

/** The start `steps` × `snap_minutes` later (earlier when negative), the length kept. */
export function draftShift(
  draft: MoveDraft,
  steps: number,
  opts: Pick<CalendarOptions, "snap_minutes">,
): MoveDraft {
  return draftStartAt(draft, draft.start + steps * opts.snap_minutes * MINUTE);
}

/** The end `steps` × `snap_minutes` later (earlier when negative), never under the minimum length. */
export function draftStretch(
  draft: MoveDraft,
  steps: number,
  opts: Pick<CalendarOptions, "snap_minutes" | "min_event_minutes">,
): MoveDraft {
  return draftEndAt(draft, draft.end + steps * opts.snap_minutes * MINUTE, opts);
}
