// The calendar's host channel (TCK3JWFQ96): functions a host hands the calendar renderer through
// the data view's `calendar` prop, on the web and on React Native. Everything declarative stays
// in `view.yaml` (`calendar_options`); this holds only what a YAML file cannot: code.
import type { Row } from "@jsudc/core";
import { useCallback, useRef } from "react";
import { type CivilDay, daysBetween } from "../time/zoned.js";

/** What a change to an event is: a drag of its body, a drag of an edge, a field, Delete. */
export type CalendarChangeKind = "move" | "resize" | "edit" | "delete";

/** One change the calendar is about to write, as `beforeChange` is asked about it. */
export interface CalendarChange {
  /** The row as the calendar has it: an occurrence of a series is one row with an id of its own. */
  row: Row;
  kind: CalendarChangeKind;
  /** The fields the calendar would send (`update`'s `row`); `null` for `delete`. */
  patch: Record<string, unknown> | null;
}

/**
 * `beforeChange`'s answer: a patch — sent in place of the calendar's, with the row's id and
 * version (for `delete` any object means "go on and delete") —, `false` — nothing is sent, the
 * event snaps back — or `"handled"` — the host wrote the change itself; nothing is sent and the
 * window is listed again.
 */
export type CalendarChangeAnswer = Record<string, unknown> | false | "handled";

/**
 * What a host hands the calendar renderer (`<UdcDataView calendar={…}>`). Functions only. The
 * calendar reads the latest value on each call, so a host need not memoise it.
 */
export interface CalendarHostOptions {
  /**
   * Asked before a move, a resize, an edit in the detail or a Delete writes anything (creating
   * an event is not asked about). While the answer is pending a dragged event stays where it
   * was dropped. A rejection is shown as a failed write. A series occurrence ("this one / this
   * and the following / all") is the case it is made for; any host may use it.
   */
  beforeChange?:
    | ((change: CalendarChange) => Promise<CalendarChangeAnswer> | CalendarChangeAnswer)
    | undefined;
  /**
   * The working windows of one day of the time grid, in minutes of the display zone's wall
   * clock (`[from, to)`, 0–1440): everything outside them is shaded. It overrides
   * `business_hours` for the shading only — the grid still opens at `scroll_to_hour`, else at
   * `business_hours`. The host converts the owner's hours (weekdays, exceptions by date, the
   * owner's zone) into `timeZone`; an empty array shades the whole day. Ranges are clamped to
   * 0–1440, sorted and merged; one with `from >= to` is ignored. Called while drawing, once per
   * day column, so it should be cheap.
   */
  workingWindows?:
    | ((day: CivilDay, timeZone: string) => ReadonlyArray<readonly [number, number]>)
    | undefined;
}

/** A range of minutes of a day, `[from, to)`. */
export type MinuteRange = [from: number, to: number];

/** The minutes in a day of the time grid (its 24 equal hour rows). */
const DAY_MINUTES = 24 * 60;

/**
 * A host's working windows made usable: each clamped to 0–1440, one with `from >= to` (or not a
 * number) dropped, the rest sorted and merged where they touch or overlap.
 */
export function normalizeWindows(ranges: ReadonlyArray<readonly [number, number]>): MinuteRange[] {
  const clamp = (x: number) => Math.min(DAY_MINUTES, Math.max(0, x));
  const kept = ranges
    .map(([from, to]): MinuteRange => [clamp(from), clamp(to)])
    .filter(([from, to]) => Number.isFinite(from) && Number.isFinite(to) && from < to)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: MinuteRange[] = [];
  for (const [from, to] of kept) {
    const last = merged[merged.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

/** What lies outside the windows (already normalized) in a day: the ranges to shade. */
export function outsideWindows(windows: ReadonlyArray<readonly [number, number]>): MinuteRange[] {
  const out: MinuteRange[] = [];
  let at = 0;
  for (const [from, to] of windows) {
    if (from > at) out.push([at, from]);
    at = Math.max(at, to);
  }
  if (at < DAY_MINUTES) out.push([at, DAY_MINUTES]);
  return out;
}

/**
 * The minutes of `day` the time grid shades: outside the host's `workingWindows` when it has
 * them, else outside `business_hours` (whole hours, the same for every day).
 */
export function shadedMinutes(
  host: CalendarHostOptions | undefined,
  day: CivilDay,
  timeZone: string,
  businessHours: readonly [number, number],
): MinuteRange[] {
  const windows = host?.workingWindows
    ? normalizeWindows(host.workingWindows(day, timeZone) ?? [])
    : normalizeWindows([[businessHours[0] * 60, businessHours[1] * 60]]);
  return outsideWindows(windows);
}

/** What the calendar does after asking: send a patch, or send nothing (`cancel`, `handled`). */
export type CalendarChangeOutcome =
  | { send: Record<string, unknown> }
  | { skip: "cancel" | "handled" };

/**
 * Ask the host about a change: without `beforeChange` the calendar's own patch is sent (for
 * `delete`, an empty one). An answer that is neither a patch, `false` nor `"handled"` rejects.
 */
export async function askBeforeChange(
  host: CalendarHostOptions | undefined,
  change: CalendarChange,
): Promise<CalendarChangeOutcome> {
  const ask = host?.beforeChange;
  if (!ask) return { send: change.patch ?? {} };
  const answer = await ask(change);
  if (answer === false) return { skip: "cancel" };
  if (answer === "handled") return { skip: "handled" };
  if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) {
    return { send: answer };
  }
  throw new Error(
    `calendar.beforeChange answered ${JSON.stringify(answer) ?? String(answer)}: a patch, false or "handled" was expected`,
  );
}

/**
 * The calendar's way to ask its host: stable across renders, it reads the `calendar` prop of
 * the latest render, so an inline object of the host's is called as it is now.
 */
export function useCalendarHost(
  host: CalendarHostOptions | undefined,
): (change: CalendarChange) => Promise<CalendarChangeOutcome> {
  const latest = useRef(host);
  latest.current = host;
  return useCallback((change: CalendarChange) => askBeforeChange(latest.current, change), []);
}

/**
 * A move or a resize, from where an event was and where it goes: the same length is a move
 * (a drag of the body, "Move…" keeping the length), another length a resize.
 */
export function moveKind(
  ev: { start: number; end: number },
  start: number,
  end: number,
): "move" | "resize" {
  return end - start === ev.end - ev.start ? "move" : "resize";
}

/** `moveKind` of an all-day event's dates: as many days is a move, another number a resize. */
export function moveDaysKind(
  was: { first: CivilDay; last: CivilDay },
  next: { first: CivilDay; last: CivilDay },
): "move" | "resize" {
  return daysBetween(next.first, next.last) === daysBetween(was.first, was.last)
    ? "move"
    : "resize";
}
