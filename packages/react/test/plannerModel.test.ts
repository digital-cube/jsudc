import type { FieldDef, Row } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  askPlannerChange,
  countItems,
  dayOfValue,
  isoWeek,
  monthRuns,
  NO_ROW,
  openingColumn,
  packBars,
  placeItems,
  plannerFilledRows,
  plannerPanels,
  plannerPatch,
  plannerRowsOf,
  plannerWindow,
  plannerWindowFilter,
  shiftDayValue,
  toPlannerItems,
  weekRuns,
} from "../src/headless.js";
import type { PlannerChange } from "../src/planner/host.js";

const day = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y: y as number, m: m as number, d: d as number };
};

const row = (id: string, fields: Record<string, unknown>): Row =>
  ({ ...fields, __meta: { id, version: 1 } }) as unknown as Row;

const OPTS = {
  start_field: "from",
  end_field: "to",
  row_field: "who",
  weeks: 16,
  weeks_before: 5,
  week_starts_on: 1,
};
const DATES = { start: "date", end: "date" } as const;

describe("the window", () => {
  it("opens weeks_before weeks before today's week, weeks long, today offset in", () => {
    // Thursday 2027-03-11; its Monday week starts on the 8th.
    const win = plannerWindow(day("2027-03-11"), OPTS);
    expect(win.first).toEqual(day("2027-02-01"));
    expect(win.days).toBe(112);
    expect(win.todayIndex).toBe(38);
    expect(openingColumn(win, 2)).toBe(36);
  });

  it("starts the week on week_starts_on and grows at either end", () => {
    const sunday = plannerWindow(day("2027-03-11"), { ...OPTS, week_starts_on: 0 });
    expect(sunday.first).toEqual(day("2027-01-31"));
    const grown = plannerWindow(day("2027-03-11"), OPTS, { before: 4, after: 2 });
    expect(grown.first).toEqual(day("2027-01-04"));
    expect(grown.days).toBe(7 * 22);
    expect(grown.todayIndex).toBe(38 + 28);
  });

  it("lists every item any of whose days is in the window, dates as days", () => {
    const win = { first: day("2027-02-01"), days: 112 };
    expect(plannerWindowFilter(undefined, OPTS, DATES, win, "Europe/Belgrade")).toEqual({
      and: [
        { field: "from", op: "lte", value: "2027-05-23" },
        {
          or: [
            { field: "to", op: "gte", value: "2027-02-01" },
            { field: "from", op: "gte", value: "2027-02-01" },
          ],
        },
      ],
    });
  });

  it("compares a datetime with the window's instants in the zone, and keeps the base filter", () => {
    const win = { first: day("2027-02-01"), days: 7 };
    const base = { field: "status", op: "eq" as const, value: "open" };
    const f = plannerWindowFilter(
      base,
      { start_field: "at" },
      { start: "datetime", end: "datetime" },
      win,
      "Europe/Belgrade",
    );
    expect(f).toEqual({
      and: [
        base,
        {
          and: [
            { field: "at", op: "lte", value: "2027-02-07T23:59:59.999+01:00" },
            { field: "at", op: "gte", value: "2027-02-01T00:00:00.000+01:00" },
          ],
        },
      ],
    });
  });
});

describe("runs of days", () => {
  it("cuts months at their boundaries and at the window's ends", () => {
    const runs = monthRuns(day("2027-01-25"), 14);
    expect(runs.map((r) => [r.key, r.column, r.span])).toEqual([
      ["2027-01", 0, 7],
      ["2027-02", 7, 7],
    ]);
  });

  it("crosses the year end", () => {
    const runs = monthRuns(day("2026-12-28"), 10);
    expect(runs.map((r) => [r.key, r.span])).toEqual([
      ["2026-12", 4],
      ["2027-01", 6],
    ]);
  });

  it("numbers weeks by ISO, partial weeks at the ends", () => {
    // Wednesday 2027-03-03 is in ISO week 9.
    const runs = weekRuns(day("2027-03-03"), 12, 1);
    expect(runs.map((r) => [r.key, r.column, r.span])).toEqual([
      ["2027-W09", 0, 5],
      ["2027-W10", 5, 7],
    ]);
  });

  it("gives the year-end week to the year of its Thursday", () => {
    // Monday 2026-12-28 .. Sunday 2027-01-03: Thursday is 2026-12-31, ISO 2026-W53.
    expect(isoWeek(day("2027-01-02"))).toEqual({ year: 2026, week: 53 });
    // Monday 2024-12-30: its Thursday is 2025-01-02, so 2025-W01.
    expect(isoWeek(day("2024-12-30"))).toEqual({ year: 2025, week: 1 });
    const runs = weekRuns(day("2026-12-28"), 14, 1);
    expect(runs.map((r) => r.key)).toEqual(["2026-W53", "2027-W01"]);
  });

  it("starts Sunday weeks on Sunday and numbers them as the ISO week they share", () => {
    // Sunday 2027-03-07 .. Saturday 2027-03-13: Monday..Saturday are ISO week 10.
    const runs = weekRuns(day("2027-03-07"), 14, 0);
    expect(runs.map((r) => [r.key, r.span])).toEqual([
      ["2027-W10", 7],
      ["2027-W11", 7],
    ]);
  });
});

describe("items and their days", () => {
  it("reads a date as written and a datetime on its day in the zone", () => {
    expect(dayOfValue("2027-03-01", "date", "Pacific/Auckland")).toEqual(day("2027-03-01"));
    // 23:30 UTC on the 1st is the 2nd in Belgrade.
    expect(dayOfValue("2027-03-01T23:30:00Z", "datetime", "Europe/Belgrade")).toEqual(
      day("2027-03-02"),
    );
    expect(dayOfValue("", "date", "UTC")).toBeNull();
    expect(dayOfValue(null, "datetime", "UTC")).toBeNull();
  });

  it("an empty or earlier end is one day; no start is no item", () => {
    const items = toPlannerItems(
      [
        row("a", { from: "2027-03-01", to: "2027-03-03" }),
        row("b", { from: "2027-03-01", to: null }),
        row("c", { from: "2027-03-05", to: "2027-03-02" }),
        row("d", { from: null, to: "2027-03-02" }),
      ],
      OPTS,
      DATES,
      "UTC",
    );
    expect(items.map((i) => [i.id, i.first.d, i.last.d])).toEqual([
      ["a", 1, 3],
      ["b", 1, 1],
      ["c", 5, 5],
    ]);
  });

  it("counts items, not rows of the planner: a two-person item is one", () => {
    const items = toPlannerItems(
      [row("a", { from: "2027-03-01", who: ["x", "y"] }), row("b", { from: "2027-03-02" })],
      OPTS,
      DATES,
      "UTC",
    );
    const rows = plannerRowsOf({
      field: "who",
      kind: "string_array",
      def: undefined,
      rows: items.map((i) => i.row),
      emptyLabel: "Unassigned",
    });
    const placed = placeItems(items, rows, "who");
    expect([...placed.values()].flat()).toHaveLength(3);
    expect(countItems([...placed.values()].flat())).toBe(2);
  });
});

describe("packing", () => {
  const win = { first: day("2027-03-01"), days: 28 };
  const item = (id: string, first: string, last = first) => ({
    id,
    first: day(first),
    last: day(last),
  });

  it("puts bars that do not overlap on one line, the label's days kept free", () => {
    const { bars, lines } = packBars(
      [item("a", "2027-03-01", "2027-03-02"), item("b", "2027-03-06"), item("c", "2027-03-04")],
      win,
      3,
    );
    // a ends on the 2nd: its title keeps the 3rd..5th; b (the 6th) fits after it, c does not.
    expect(Object.fromEntries(bars.map((b) => [b.item.id, b.line]))).toEqual({ a: 0, c: 1, b: 0 });
    expect(lines).toBe(2);
  });

  it("stacks overlapping bars, a longer one first, and needs no room with labelDays 0", () => {
    const { bars, lines } = packBars(
      [
        item("short", "2027-03-01"),
        item("long", "2027-03-01", "2027-03-05"),
        item("next", "2027-03-02"),
      ],
      win,
      0,
    );
    expect(Object.fromEntries(bars.map((b) => [b.item.id, b.line]))).toEqual({
      long: 0,
      short: 1,
      next: 1,
    });
    expect(lines).toBe(2);
  });

  it("clips a multi-day bar to the window and leaves out one wholly outside", () => {
    const { bars, lines } = packBars(
      [
        item("before", "2027-02-26", "2027-03-02"),
        item("after", "2027-03-27", "2027-04-02"),
        item("gone", "2027-02-01", "2027-02-10"),
      ],
      win,
      3,
    );
    expect(bars.map((b) => [b.item.id, b.column, b.span, b.clippedStart, b.clippedEnd])).toEqual([
      ["before", 0, 2, true, false],
      ["after", 26, 2, false, true],
    ]);
    expect(lines).toBe(1);
  });

  it("an empty row still has one line", () => {
    expect(packBars([], win, 3)).toEqual({ bars: [], lines: 1 });
  });
});

describe("rows", () => {
  const items = [
    row("1", { who: ["mila", "ana"] }),
    row("2", { who: ["zoran"] }),
    row("3", { who: [] }),
  ];

  it("from the field: a row per value the items hold, by label; no-value last", () => {
    const rows = plannerRowsOf({
      field: "who",
      kind: "string_array",
      def: undefined,
      rows: items,
      emptyLabel: "Unassigned",
      labelOf: (k) => (k === "mila" ? "Mila" : undefined),
    });
    expect(rows.map((r) => [r.key, r.label])).toEqual([
      ["ana", "ana"],
      ["mila", "Mila"],
      ["zoran", "zoran"],
      [NO_ROW, "Unassigned"],
    ]);
  });

  it("from the host: exactly those rows in that order, empty ones included", () => {
    const rows = plannerRowsOf({
      field: "who",
      kind: "string_array",
      def: undefined,
      rows: items.slice(0, 2),
      host: [
        { value: "zoran", label: "Zoran" },
        { value: "free", label: "Free" },
        { value: "mila", label: "Mila" },
        { value: "mila", label: "twice" },
      ],
      emptyLabel: "Unassigned",
    });
    // ana has no row of the host's, but item 1 is drawn with mila: no no-value row is needed.
    expect(rows.map((r) => r.key)).toEqual(["zoran", "free", "mila"]);
    const placed = placeItems(
      toPlannerItems(
        items.map((r) => ({ ...r, from: "2027-03-01" }) as Row),
        OPTS,
        DATES,
        "UTC",
      ),
      rows,
      "who",
    );
    expect(placed.get("free")).toEqual([]);
    expect(placed.get("mila")?.map((i) => i.id)).toEqual(["1"]);
  });

  it("an enum's values in its order", () => {
    const def = { type: "enum", values: ["b", "a"] } as unknown as FieldDef;
    const rows = plannerRowsOf({
      field: "who",
      kind: "enum",
      def,
      rows: [row("1", { who: "a" })],
      emptyLabel: "-",
    });
    expect(rows.map((r) => r.key)).toEqual(["b", "a"]);
  });

  it("groups: a panel per group in its order, rows in no group last", () => {
    const rows = ["a", "b", "c", "d"].map((k) => ({ key: k, value: k, raw: k, label: k }));
    const panels = plannerPanels(rows, [
      { key: "t2", label: "Team 2", rows: ["c", "a"] },
      { key: "t1", label: "Team 1", rows: ["b", "a"] },
    ]);
    expect(panels.map((p) => [p.group?.key ?? null, p.rows.map((r) => r.key)])).toEqual([
      ["t2", ["a", "c"]],
      ["t1", ["b"]],
      [null, ["d"]],
    ]);
    expect(plannerPanels(rows, undefined)).toHaveLength(1);
  });
});

describe("hideEmptyRows", () => {
  const host = [
    { value: "ana", label: "Ana" },
    { value: "mila", label: "Mila" },
    { value: "zoran", label: "Zoran" },
    { value: "vesna", label: "Vesna" },
  ];
  const listed = [
    row("1", { who: ["ana"], from: "2027-03-01" }),
    row("2", { who: ["mila", "zoran"], from: "2027-03-02" }),
    row("3", { who: [], from: "2027-03-03" }),
  ];
  const rowsOf = (items: Row[]) =>
    plannerRowsOf({
      field: "who",
      kind: "string_array",
      def: undefined,
      rows: items,
      host,
      emptyLabel: "Unassigned",
    });
  const placedOf = (items: Row[]) =>
    placeItems(toPlannerItems(items, OPTS, DATES, "UTC"), rowsOf(items), "who");

  it("4 people, items for 3 of them: 3 rows, in the host's order; the no-value row is kept", () => {
    const rows = plannerFilledRows(rowsOf(listed), placedOf(listed));
    expect(rows.map((r) => r.key)).toEqual(["ana", "mila", "zoran", NO_ROW]);
  });

  it("an item of the 4th person arrives (more weeks loaded): 4 rows, in their place", () => {
    const more = [...listed, row("4", { who: ["vesna"], from: "2027-04-20" })];
    const rows = plannerFilledRows(rowsOf(more), placedOf(more));
    expect(rows.map((r) => r.key)).toEqual(["ana", "mila", "zoran", "vesna", NO_ROW]);
  });

  it("a row whose items are filtered out of the listing is empty", () => {
    const only = listed.filter((r) => r.__meta.id === "1");
    expect(plannerFilledRows(rowsOf(only), placedOf(only)).map((r) => r.key)).toEqual(["ana"]);
  });

  it("frozen (a drag): exactly the keys it began with, whatever the items do meanwhile", () => {
    // ana's only bar was picked up and dropped on vesna: neither row goes or comes.
    const moved = [row("1", { who: ["vesna"], from: "2027-03-01" }), ...listed.slice(1)];
    const frozen = new Set(["ana", "mila", "zoran"]);
    expect(plannerFilledRows(rowsOf(moved), placedOf(moved), frozen).map((r) => r.key)).toEqual([
      "ana",
      "mila",
      "zoran",
      NO_ROW,
    ]);
    // Thawed: recomputed.
    expect(plannerFilledRows(rowsOf(moved), placedOf(moved)).map((r) => r.key)).toEqual([
      "mila",
      "zoran",
      "vesna",
      NO_ROW,
    ]);
  });

  it("a group with no row left is not drawn, head included; without the flag it is", () => {
    const rows = plannerFilledRows(rowsOf(listed), placedOf(listed));
    const groups = [
      { key: "north", label: "North", rows: ["ana", "vesna"] },
      { key: "south", label: "South", rows: ["vesna"] },
      { key: "east", label: "East", rows: ["mila", "zoran"] },
    ];
    const keys = (ps: ReturnType<typeof plannerPanels>) =>
      ps.map((p) => [p.group?.key ?? null, p.rows.map((r) => r.key)]);
    expect(keys(plannerPanels(rows, groups, { hideEmptyGroups: true }))).toEqual([
      ["north", ["ana"]],
      ["east", ["mila", "zoran"]],
      [null, [NO_ROW]],
    ]);
    expect(keys(plannerPanels(rows, groups))).toEqual([
      ["north", ["ana"]],
      ["south", []],
      ["east", ["mila", "zoran"]],
      [null, [NO_ROW]],
    ]);
  });
});

describe("the drop", () => {
  const base = {
    opts: OPTS,
    kinds: DATES,
    timeZone: "Europe/Belgrade",
  };

  it("replaces the value of the row it was dragged from and keeps the length", () => {
    const [item] = toPlannerItems(
      [row("1", { from: "2027-03-01", to: "2027-03-03", who: ["ana", "mila"] })],
      OPTS,
      DATES,
      "UTC",
    );
    const patch = plannerPatch({
      ...base,
      item: item as NonNullable<typeof item>,
      rowKind: "string_array",
      kind: "move",
      from: { key: "ana", raw: "ana" },
      to: { key: "zoran", raw: "zoran" },
      shift: 2,
    });
    expect(patch).toEqual({ who: ["zoran", "mila"], from: "2027-03-03", to: "2027-03-05" });
  });

  it("writes only what changed: days alone, or the row alone", () => {
    const [item] = toPlannerItems(
      [row("1", { from: "2027-03-01", to: null, who: "ana" })],
      OPTS,
      DATES,
      "UTC",
    );
    const it1 = item as NonNullable<typeof item>;
    const same = { key: "ana", raw: "ana" };
    expect(
      plannerPatch({
        ...base,
        item: it1,
        rowKind: "lookup",
        kind: "move",
        from: same,
        to: same,
        shift: 1,
      }),
    ).toEqual({ from: "2027-03-02" });
    expect(
      plannerPatch({
        ...base,
        item: it1,
        rowKind: "lookup",
        kind: "move",
        from: same,
        to: { key: NO_ROW, raw: null },
        shift: 0,
      }),
    ).toEqual({ who: null });
    // A resize of a one-day item without an end writes the end.
    expect(
      plannerPatch({
        ...base,
        item: it1,
        rowKind: "lookup",
        kind: "resize-end",
        from: same,
        to: same,
        shift: 2,
      }),
    ).toEqual({ to: "2027-03-03" });
  });

  it("a datetime keeps its wall time in the zone", () => {
    expect(shiftDayValue("2027-03-27T09:30:00+01:00", "datetime", 2, "Europe/Belgrade")).toBe(
      "2027-03-29T09:30:00+02:00",
    );
  });
});

describe("beforeChange", () => {
  const change: PlannerChange = {
    row: row("1", {}),
    kind: "move",
    patch: { who: "b" },
    fromRow: "a",
    toRow: "b",
    day: "2027-03-01",
    lastDay: "2027-03-01",
    via: "drag",
  };

  it("without one, the planner's patch is sent", async () => {
    expect(await askPlannerChange(undefined, change)).toEqual({ send: { who: "b" } });
  });

  it("a patch is sent in place of the planner's; false snaps back; handled sends nothing", async () => {
    expect(await askPlannerChange({ beforeChange: () => ({ x: 1 }) }, change)).toEqual({
      send: { x: 1 },
    });
    expect(await askPlannerChange({ beforeChange: () => false }, change)).toEqual({
      skip: "cancel",
    });
    expect(
      await askPlannerChange({ beforeChange: async () => "handled" as const }, change),
    ).toEqual({
      skip: "handled",
    });
  });

  it("any other answer rejects", async () => {
    await expect(
      askPlannerChange({ beforeChange: () => "yes" as unknown as false }, change),
    ).rejects.toThrow(/a patch, false or "handled"/);
  });
});
