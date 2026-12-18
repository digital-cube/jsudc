// The planner's pure half added by J8c: the Day's window and its cards, the unplaced column's
// filter, a placement's patch (a card dropped on the grid, a drop on the column, "Move to…"),
// and the grid's keyboard.
import type { Row } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  dayCards,
  looseItemOf,
  NO_ROW,
  type PlannerCursor,
  type PlannerNavBar,
  type PlannerNavLayout,
  type PlannerNavLine,
  plannerCursorAt,
  plannerDayWindow,
  plannerNavMove,
  plannerPatch,
  plannerPlacePatch,
  plannerUndatedFilter,
  plannerWindowFilter,
  toPlannerItems,
} from "../src/headless.js";

const day = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y: y as number, m: m as number, d: d as number };
};
const row = (id: string, fields: Record<string, unknown>): Row =>
  ({ ...fields, __meta: { id, version: 1 } }) as unknown as Row;

const OPTS = { start_field: "from", end_field: "to", row_field: "who" };
const DATES = { start: "date", end: "date" } as const;
const TZ = "Europe/Belgrade";

describe("the Day preset", () => {
  it("lists the one day: every item covering it", () => {
    const win = plannerDayWindow(day("2027-03-11"), day("2027-03-09"));
    expect(win).toEqual({ first: day("2027-03-11"), days: 1, todayIndex: -2 });
    expect(plannerWindowFilter(undefined, OPTS, DATES, win, TZ)).toEqual({
      and: [
        { field: "from", op: "lte", value: "2027-03-11" },
        {
          or: [
            { field: "to", op: "gte", value: "2027-03-11" },
            { field: "from", op: "gte", value: "2027-03-11" },
          ],
        },
      ],
    });
  });

  it("a row's cards: the items covering the day, the longest running first, then by title", () => {
    const items = toPlannerItems(
      [
        row("a", { from: "2027-03-11", to: null, t: "Zeta" }),
        row("b", { from: "2027-03-09", to: "2027-03-12", t: "Beta" }),
        row("c", { from: "2027-03-11", to: "2027-03-11", t: "Alpha" }),
        row("d", { from: "2027-03-12", to: null, t: "Later" }),
        row("e", { from: "2027-03-01", to: "2027-03-10", t: "Before" }),
      ],
      OPTS,
      DATES,
      TZ,
    );
    const cards = dayCards(items, day("2027-03-11"), (i) => String(i.row.t));
    expect(cards.map((c) => c.id)).toEqual(["b", "c", "a"]);
  });
});

describe("the unplaced column", () => {
  it("its second list: the view's filter, no start day, the undated_filter", () => {
    const base = { field: "title", op: "contains" as const, value: "x" };
    const undated_filter = { field: "status", op: "neq" as const, value: "done" };
    expect(
      plannerUndatedFilter(base, {
        start_field: "from",
        unplaced: { enabled: true, undated: true, undated_filter, side: "end", sections: true },
      }),
    ).toEqual({
      and: [base, { field: "from", op: "is_null" }, undated_filter],
    });
    expect(
      plannerUndatedFilter(undefined, {
        start_field: "from",
        unplaced: { enabled: true, undated: true, side: "end", sections: true },
      }),
    ).toEqual({ field: "from", op: "is_null" });
  });

  it("an item with no start is a loose item without days", () => {
    expect(looseItemOf(row("u", { from: null }), OPTS, DATES, TZ)).toMatchObject({
      id: "u",
      first: null,
      last: null,
    });
  });
});

describe("a placement's patch", () => {
  const base = { opts: OPTS, kinds: DATES, timeZone: TZ };
  const none = { key: NO_ROW, raw: null };
  const ana = { key: "ana", raw: "ana" };

  it("a drop on the column takes every value off, the days kept (toRow null)", () => {
    const item = looseItemOf(
      row("1", { from: "2027-03-10", to: "2027-03-12", who: ["ana", "mila"] }),
      OPTS,
      DATES,
      TZ,
    );
    expect(
      plannerPlacePatch({
        ...base,
        item,
        rowKind: "string_array",
        from: ana,
        to: null,
        first: null,
        last: null,
      }),
    ).toEqual({ who: [] });
    const single = looseItemOf(row("2", { from: "2027-03-10", who: "ana" }), OPTS, DATES, TZ);
    expect(
      plannerPlacePatch({
        ...base,
        item: single,
        rowKind: "lookup",
        from: ana,
        to: null,
        first: null,
        last: null,
      }),
    ).toEqual({ who: null });
    // Nothing to take off: nothing to write.
    const empty = looseItemOf(row("3", { from: "2027-03-10", who: [] }), OPTS, DATES, TZ);
    expect(
      plannerPlacePatch({
        ...base,
        item: empty,
        rowKind: "string_array",
        from: none,
        to: null,
        first: null,
        last: null,
      }),
    ).toEqual({});
  });

  it("an undated card dropped on a person's day: assigned and planned", () => {
    const item = looseItemOf(row("u", { from: null, to: null, who: [] }), OPTS, DATES, TZ);
    expect(
      plannerPlacePatch({
        ...base,
        item,
        rowKind: "string_array",
        from: none,
        to: ana,
        first: day("2027-03-15"),
        last: day("2027-03-15"),
      }),
    ).toEqual({ who: ["ana"], from: "2027-03-15" });
    // Longer than a day (Move to… with an end): the end is written too.
    expect(
      plannerPlacePatch({
        ...base,
        item,
        rowKind: "string_array",
        from: none,
        to: ana,
        first: day("2027-03-15"),
        last: day("2027-03-16"),
      }),
    ).toEqual({ who: ["ana"], from: "2027-03-15", to: "2027-03-16" });
    // A datetime start: its midnight in the zone.
    expect(
      plannerPlacePatch({
        ...base,
        kinds: { start: "datetime", end: "datetime" },
        item,
        rowKind: "string_array",
        from: none,
        to: ana,
        first: day("2027-03-15"),
        last: day("2027-03-15"),
      }),
    ).toEqual({ who: ["ana"], from: "2027-03-15T00:00:00+01:00" });
  });

  it("Move to… a new first and last day: both written; a start moved alone on an endless item writes its end", () => {
    const item = looseItemOf(
      row("1", { from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
      OPTS,
      DATES,
      TZ,
    );
    expect(
      plannerPlacePatch({
        ...base,
        item,
        rowKind: "string_array",
        from: ana,
        to: ana,
        first: day("2027-03-15"),
        last: day("2027-03-20"),
      }),
    ).toEqual({ from: "2027-03-15", to: "2027-03-20" });
    // J8b's resize of the start of a one-day item without an end now keeps its last day.
    const [one] = toPlannerItems(
      [row("2", { from: "2027-03-10", to: null, who: "ana" })],
      OPTS,
      DATES,
      TZ,
    );
    expect(
      plannerPatch({
        ...base,
        item: one as NonNullable<typeof one>,
        rowKind: "lookup",
        kind: "resize-start",
        from: ana,
        to: ana,
        shift: -2,
      }),
    ).toEqual({ from: "2027-03-08", to: "2027-03-10" });
  });
});

describe("the grid's keyboard", () => {
  // Head, a group, two rows. Row a: bar x over columns 2–4 (line 0), bar y over 3 (line 1).
  const lines: PlannerNavLine[] = [
    { kind: "head", key: "head" },
    { kind: "group", key: "group:t", group: "t" },
    { kind: "row", key: "row:a", row: "a" },
    { kind: "row", key: "row:b", row: "b" },
  ];
  const bars: Record<string, PlannerNavBar[]> = {
    a: [
      { id: "x", column: 2, span: 3, line: 0 },
      { id: "y", column: 3, span: 1, line: 1 },
    ],
    b: [{ id: "z", column: 9, span: 2, line: 0 }],
  };
  const layout: PlannerNavLayout = {
    lines,
    columnsOf: () => 14,
    barsOf: (l) => (l.kind === "row" ? (bars[l.row] ?? []) : []),
  };
  const move = (c: PlannerCursor, key: string, opts?: { ctrl?: boolean; day?: boolean }) => {
    const r = plannerNavMove(layout, c, key, opts);
    return r && "cursor" in r ? r.cursor : r;
  };

  it("sideways: cells one by one, a bar passed over whole, the row head at the left", () => {
    const c = { line: "row:a", column: 0, bar: null };
    expect(move(c, "ArrowRight")).toEqual({ line: "row:a", column: 1, bar: null });
    expect(move({ ...c, column: 1 }, "ArrowRight")).toEqual({ line: "row:a", column: 2, bar: "x" });
    expect(move({ line: "row:a", column: 2, bar: "x" }, "ArrowRight")).toEqual({
      line: "row:a",
      column: 5,
      bar: null,
    });
    expect(move({ line: "row:a", column: 5, bar: null }, "ArrowLeft")).toEqual({
      line: "row:a",
      column: 4,
      bar: "x",
    });
    expect(move({ line: "row:a", column: 2, bar: "x" }, "ArrowLeft")).toEqual({
      line: "row:a",
      column: 1,
      bar: null,
    });
    expect(move(c, "ArrowLeft")).toEqual({ line: "row:a", column: -1, bar: null });
    // At the ends: it stays.
    expect(move({ line: "row:a", column: -1, bar: null }, "ArrowLeft")).toEqual({
      line: "row:a",
      column: -1,
      bar: null,
    });
    expect(move({ line: "row:b", column: 13, bar: null }, "ArrowRight")).toEqual({
      line: "row:b",
      column: 13,
      bar: null,
    });
  });

  it("up and down: through a row's lines first, then the next line of the grid", () => {
    const onX = { line: "row:a", column: 3, bar: "x" };
    expect(move(onX, "ArrowDown")).toEqual({ line: "row:a", column: 3, bar: "y" });
    expect(move({ line: "row:a", column: 3, bar: "y" }, "ArrowDown")).toEqual({
      line: "row:b",
      column: 3,
      bar: null,
    });
    // Up into a row: onto its highest line there.
    expect(move({ line: "row:b", column: 3, bar: null }, "ArrowUp")).toEqual({
      line: "row:a",
      column: 3,
      bar: "y",
    });
    expect(move({ line: "row:a", column: 3, bar: "y" }, "ArrowUp")).toEqual({
      line: "row:a",
      column: 3,
      bar: "x",
    });
    expect(move(onX, "ArrowUp")).toEqual({ line: "group:t", column: 3, bar: null });
    expect(move({ line: "group:t", column: 3, bar: null }, "ArrowUp")).toEqual({
      line: "head",
      column: 3,
      bar: null,
    });
  });

  it("Home / End along the strip (Ctrl: the first / last line), PageUp / PageDown a week", () => {
    const c = { line: "row:b", column: 4, bar: null };
    expect(move(c, "Home")).toEqual({ line: "row:b", column: 0, bar: null });
    expect(move(c, "End")).toEqual({ line: "row:b", column: 13, bar: null });
    expect(move(c, "Home", { ctrl: true })).toEqual({ line: "head", column: 0, bar: null });
    expect(move(c, "End", { ctrl: true })).toEqual({ line: "row:b", column: 13, bar: null });
    expect(move(c, "PageDown")).toEqual({ line: "row:b", column: 11, bar: null });
    expect(move({ ...c, column: 3 }, "PageDown")).toEqual({ line: "row:b", column: 10, bar: "z" });
    expect(move(c, "PageUp")).toEqual({ line: "row:b", column: 0, bar: null });
    // The Day preset: PageUp / PageDown step the day.
    expect(plannerNavMove(layout, c, "PageDown", { day: true })).toEqual({ stepDay: 1 });
    expect(move(c, "Enter")).toBeNull();
  });

  it("a cursor lands on a bar where there is one, clamped to the line's columns", () => {
    const rowA = lines[2] as PlannerNavLine;
    expect(plannerCursorAt(layout, rowA, 3)).toEqual({ line: "row:a", column: 3, bar: "x" });
    expect(plannerCursorAt(layout, rowA, 3, 1)).toEqual({ line: "row:a", column: 3, bar: "y" });
    expect(plannerCursorAt(layout, rowA, 99)).toEqual({ line: "row:a", column: 13, bar: null });
    expect(plannerCursorAt(layout, lines[0] as PlannerNavLine, -1)).toEqual({
      line: "head",
      column: 0,
      bar: null,
    });
  });
});
