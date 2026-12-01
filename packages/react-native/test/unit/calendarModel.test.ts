// The calendar's phone arithmetic (React Native 12/19): the columns that fit, a finger's travel
// to headless' `dragResult`, the lane frames at a phone's width, the month's marks, a tap's minute,
// a swipe, and the "Move…" draft. Under Vitest: no component.
import { layoutLanes } from "@jsudc/react/headless";
import { describe, expect, it } from "vitest";
import {
  blockFrame,
  DAY_COLUMN_MIN,
  draftEndAt,
  draftOnDay,
  draftShift,
  draftStretch,
  dragDelta,
  GUTTER,
  gestureResult,
  gridColumns,
  laneFrame,
  MIN_BLOCK,
  monthMarks,
  openingScroll,
  swipeStep,
  tapMinutes,
} from "../../src/calendar/model";

const BG = "Europe/Belgrade";
const OPTS = { snap_minutes: 15, min_event_minutes: 15 };
const at = (iso: string) => Date.parse(iso);
const iso = (ms: number) => new Date(ms).toISOString();

describe("gridColumns", () => {
  it("one day fills the pane beside the gutter", () => {
    expect(gridColumns(412, 1)).toEqual({ colWidth: 360, visible: 1, total: 360 });
  });
  it("a phone shows three columns of at least 96 dp and scrolls through the rest", () => {
    expect(gridColumns(412, 5)).toEqual({ colWidth: 120, visible: 3, total: 600 });
    expect(gridColumns(360, 7)).toEqual({
      colWidth: 102.66666666666667,
      visible: 3,
      total: 718.6666666666667,
    });
  });
  it("a tablet fits a whole work week", () => {
    const g = gridColumns(1024, 5);
    expect(g.visible).toBe(5);
    expect(g.total).toBe(1024 - GUTTER);
  });
  it("never narrower than DAY_COLUMN_MIN, even on a tiny pane", () => {
    expect(gridColumns(100, 7).colWidth).toBe(DAY_COLUMN_MIN);
  });
});

describe("lanes at a phone's width", () => {
  const ev = (id: string, a: string, b: string) => ({ id, start: at(a), end: at(b) });
  it("three overlapping events split a 120 dp column in three, 1 dp apart", () => {
    const lanes = layoutLanes([
      ev("a", "2026-10-27T08:00:00+01:00", "2026-10-27T09:00:00+01:00"),
      ev("b", "2026-10-27T08:15:00+01:00", "2026-10-27T09:00:00+01:00"),
      ev("c", "2026-10-27T08:30:00+01:00", "2026-10-27T10:00:00+01:00"),
      ev("d", "2026-10-27T11:00:00+01:00", "2026-10-27T12:00:00+01:00"),
    ]);
    const frame = (id: string) => laneFrame(lanes.get(id) ?? { lane: 0, lanes: 1 }, 120);
    expect(frame("a")).toEqual({ left: 1, width: 38 });
    expect(frame("b")).toEqual({ left: 41, width: 38 });
    expect(frame("c")).toEqual({ left: 81, width: 38 });
    // Its own cluster: the whole column.
    expect(frame("d")).toEqual({ left: 1, width: 118 });
  });
  it("a block is never shorter than MIN_BLOCK", () => {
    expect(blockFrame({ top: 480, bottom: 485 }, 64)).toEqual({ top: 512, height: MIN_BLOCK });
    expect(blockFrame({ top: 480, bottom: 540 }, 64)).toEqual({ top: 512, height: 64 });
  });
});

describe("the gesture to dragResult", () => {
  const geo = { hourHeight: 64, colWidth: 120, columns: 5 };
  const ev = { start: at("2026-10-27T08:00:00+01:00"), end: at("2026-10-27T08:30:00+01:00") };

  it("down an hour's height is sixty minutes; sideways only for a move", () => {
    expect(dragDelta({ kind: "move", col: 1 }, 0, 64, geo)).toEqual({ deltaMin: 60, dayShift: 0 });
    expect(dragDelta({ kind: "move", col: 1 }, 130, 0, geo).dayShift).toBe(1);
    expect(dragDelta({ kind: "move", col: 1 }, 50, 0, geo).dayShift).toBe(0);
    expect(dragDelta({ kind: "resize-end", col: 1 }, 300, 32, geo)).toEqual({
      deltaMin: 30,
      dayShift: 0,
    });
  });
  it("the day shift stays inside the window", () => {
    expect(dragDelta({ kind: "move", col: 1 }, 2000, 0, geo).dayShift).toBe(3);
    expect(dragDelta({ kind: "move", col: 1 }, -2000, 0, geo).dayShift).toBe(-1);
  });
  it("a move an hour down keeps the length; snapped to snap_minutes", () => {
    const r = gestureResult(ev, { kind: "move", col: 1 }, 0, 64, geo, OPTS, BG);
    expect(iso(r.start)).toBe("2026-10-27T08:00:00.000Z");
    expect(iso(r.end)).toBe("2026-10-27T08:30:00.000Z");
    // 20 dp is 18.75 minutes: 15.
    const s = gestureResult(ev, { kind: "move", col: 1 }, 120, 20, geo, OPTS, BG);
    expect(iso(s.start)).toBe("2026-10-28T07:15:00.000Z");
  });
  it("a move across the DST change keeps the wall time", () => {
    // Sat 2026-10-24 08:00 +02:00 → Mon 26 08:00 +01:00: two columns over.
    const sat = { start: at("2026-10-24T08:00:00+02:00"), end: at("2026-10-24T09:00:00+02:00") };
    const r = gestureResult(
      sat,
      { kind: "move", col: 0 },
      240,
      0,
      { ...geo, columns: 7 },
      OPTS,
      BG,
    );
    expect(iso(r.start)).toBe("2026-10-26T07:00:00.000Z");
  });
  it("a resize keeps the other end and never goes under min_event_minutes", () => {
    const end = gestureResult(ev, { kind: "resize-end", col: 1 }, 0, 32, geo, OPTS, BG);
    expect(iso(end.start)).toBe("2026-10-27T07:00:00.000Z");
    expect(iso(end.end)).toBe("2026-10-27T08:00:00.000Z");
    const tooShort = gestureResult(ev, { kind: "resize-end", col: 1 }, 0, -200, geo, OPTS, BG);
    expect(tooShort.end - tooShort.start).toBe(15 * 60_000);
    const start = gestureResult(ev, { kind: "resize-start", col: 1 }, 0, -64, geo, OPTS, BG);
    expect(iso(start.start)).toBe("2026-10-27T06:00:00.000Z");
    expect(start.end).toBe(ev.end);
  });
});

describe("the rest", () => {
  it("a tap names the minute under it, snapped down", () => {
    expect(tapMinutes(64 * 14.6, 64, 15)).toBe(14 * 60 + 30);
    expect(tapMinutes(-5, 64, 15)).toBe(0);
    expect(tapMinutes(64 * 30, 64, 15)).toBe(24 * 60 - 15);
  });
  it("the grid opens at scroll_to_hour, else the first business hour", () => {
    expect(openingScroll({ scroll_to_hour: 7.5, business_hours: [8, 20] }, 64)).toBe(472);
    expect(openingScroll({ business_hours: [9, 18] }, 48)).toBe(424);
  });
  it("a month cell: up to three dots, then the count", () => {
    expect(monthMarks(["a", "b", "c"])).toEqual({ dots: ["a", "b", "c"], count: null });
    expect(monthMarks(["a", "b", "c", "d"])).toEqual({ dots: [], count: 4 });
    expect(monthMarks([])).toEqual({ dots: [], count: null });
  });
  it("a swipe: far enough sideways and mostly sideways; left is the next period", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, -10)).toBe(-1);
    expect(swipeStep(30, 0)).toBe(0);
    expect(swipeStep(80, 60)).toBe(0);
  });
});

describe("the Move… draft", () => {
  const d = { start: at("2026-10-27T08:00:00+01:00"), end: at("2026-10-27T08:30:00+01:00") };
  it("start steps keep the length; end steps keep the start, never under the minimum", () => {
    const later = draftShift(d, 4, OPTS);
    expect(iso(later.start)).toBe("2026-10-27T08:00:00.000Z");
    expect(later.end - later.start).toBe(30 * 60_000);
    const longer = draftStretch(d, 2, OPTS);
    expect(longer.start).toBe(d.start);
    expect(iso(longer.end)).toBe("2026-10-27T08:00:00.000Z");
    expect(draftStretch(d, -9, OPTS).end - d.start).toBe(15 * 60_000);
    expect(draftEndAt(d, d.start - 1, OPTS).end).toBe(d.start + 15 * 60_000);
  });
  it("another day keeps the wall time, across the DST change too", () => {
    const r = draftOnDay(d, { y: 2026, m: 10, d: 23 }, BG);
    expect(iso(r.start)).toBe("2026-10-23T06:00:00.000Z");
    expect(r.end - r.start).toBe(30 * 60_000);
  });
});
