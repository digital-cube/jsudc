// The lanes board's pure model (TCK3FD7NKT): lane source, cells, order in a cell, the multi-value
// replace rule, counts, refused cells.
import { FieldDefSchema, KanbanOptionsSchema, type Row } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  cellKey,
  dropCells,
  groupCells,
  type KanbanLane,
  laneQuickAddRow,
  lanesOf,
  laneValueAfter,
  NO_LANE,
  planCellDrop,
  refusedCells,
} from "../src/kanban/lanes/model";
import { bucketsOf, groupCards, priorityTone } from "../src/kanban/model";
import { row } from "./fetchMock";

const opts = KanbanOptionsSchema.parse({
  bucket_collection: "buckets",
  bucket_filter_field: "board_id",
  ticket_board_field: "board_id",
  ticket_bucket_field: "bucket_id",
  card: { title_field: "title", priority_field: "priority" },
});

const priorityDef = FieldDefSchema.parse({
  type: "enum",
  values: ["low", "medium", "high", "critical"],
});

const card = (id: string, bucket: string, order: number, extra: Record<string, unknown> = {}) =>
  row(id, 1, { bucket_id: bucket, order, title: id, board_id: "B", ...extra });

const keys = (lanes: readonly KanbanLane[]) => lanes.map((l) => l.key);

describe("lanesOf", () => {
  it("takes the host's lanes as they are, in their order, the no-value lane last", () => {
    const lanes = lanesOf({
      field: "priority",
      kind: "enum",
      def: priorityDef,
      cards: [],
      host: [
        { value: "critical", label: "Critical!", color: "danger", droppable: false },
        { value: "low", label: "Low" },
      ],
      emptyLabel: "No value",
    });
    expect(lanes).toEqual([
      {
        key: "critical",
        value: "critical",
        raw: "critical",
        label: "Critical!",
        color: "danger",
        droppable: false,
      },
      { key: "low", value: "low", raw: "low", label: "Low", color: null, droppable: true },
      { key: "", value: null, raw: null, label: "No value", color: null, droppable: true },
    ]);
  });

  it("draws an enum's values in the enum's order, toned as the priority when it is the priority", () => {
    const lanes = lanesOf({
      field: "priority",
      kind: "enum",
      def: priorityDef,
      cards: [],
      emptyLabel: "—",
      priorityTone: (v) => priorityTone(v, priorityDef),
    });
    expect(keys(lanes)).toEqual(["low", "medium", "high", "critical", NO_LANE]);
    expect(lanes.map((l) => l.label)).toEqual(["low", "medium", "high", "critical", "—"]);
    expect(lanes.map((l) => l.color)).toEqual(["muted", "info", "warning", "danger", null]);
    // Not the priority field: no colours.
    const plain = lanesOf({
      field: "type",
      kind: "enum",
      def: priorityDef,
      cards: [],
      emptyLabel: "",
    });
    expect(plain.every((l) => l.color === null)).toBe(true);
  });

  it("draws a lookup's values present on the cards, labelled and sorted by label", () => {
    const cards = [
      card("c1", "b1", 100, { owner: 7 }),
      card("c2", "b1", 200, { owner: 3 }),
      card("c3", "b1", 300, { owner: 7 }),
      card("c4", "b1", 400, { owner: null }),
    ];
    const names: Record<string, string> = { "7": "Ana", "3": "Zoran" };
    const lanes = lanesOf({
      field: "owner",
      kind: "lookup",
      def: undefined,
      cards,
      emptyLabel: "Nobody",
      labelOf: (k) => names[String(k)],
      colorOf: (k) => (String(k) === "3" ? "success" : "chartreuse"),
    });
    expect(keys(lanes)).toEqual(["7", "3", NO_LANE]);
    expect(lanes.map((l) => l.label)).toEqual(["Ana", "Zoran", "Nobody"]);
    expect(lanes.map((l) => l.raw)).toEqual([7, 3, null]);
    expect(lanes.map((l) => l.color)).toEqual([null, "success", null]);
  });

  it("collects each value of an array field, the key standing in for an unknown label", () => {
    const lanes = lanesOf({
      field: "assignees",
      kind: "lookup_array",
      def: undefined,
      cards: [
        card("c1", "b1", 1, { assignees: ["u2", "u1"] }),
        card("c2", "b1", 2, { assignees: [] }),
      ],
      emptyLabel: "Unassigned",
      labelOf: (k) => (k === "u1" ? "Ana" : undefined),
    });
    expect(keys(lanes)).toEqual(["u1", "u2", NO_LANE]);
    expect(lanes.map((l) => l.label)).toEqual(["Ana", "u2", "Unassigned"]);
  });

  it("leaves out the lanes no card is in under hide_empty, the no-value lane included", () => {
    const cards = [card("c1", "b1", 1, { priority: "high" })];
    const base = {
      field: "priority",
      kind: "enum" as const,
      def: priorityDef,
      cards,
      emptyLabel: "",
    };
    expect(keys(lanesOf({ ...base, hideEmpty: true }))).toEqual(["high"]);
    expect(keys(lanesOf({ ...base, hideEmpty: false }))).toHaveLength(5);
    const unset = [...cards, card("c2", "b1", 2, { priority: "nope" })];
    expect(keys(lanesOf({ ...base, cards: unset, hideEmpty: true }))).toEqual(["high", NO_LANE]);
  });

  it('hide_empty "no-value" (M3) leaves out only an empty no-value lane, every lane of a value kept', () => {
    const base = {
      field: "priority",
      kind: "enum" as const,
      def: priorityDef,
      emptyLabel: "",
    };
    const valued = [card("c1", "b1", 1, { priority: "high" })];
    const all = keys(lanesOf({ ...base, cards: valued }));
    // Without a card in the no-value lane: every enum lane (empty ones too), no NO_LANE.
    expect(keys(lanesOf({ ...base, cards: valued, hideEmpty: "no-value" }))).toEqual(
      all.filter((k) => k !== NO_LANE),
    );
    // A card without a value (or with one the lanes do not know): the no-value lane is drawn.
    for (const v of [null, "", "nope"]) {
      const cards = [...valued, card("c2", "b1", 2, { priority: v })];
      expect(keys(lanesOf({ ...base, cards, hideEmpty: "no-value" }))).toEqual(all);
    }
    // No card at all: the lanes of real values stay (drop targets).
    expect(keys(lanesOf({ ...base, cards: [], hideEmpty: "no-value" }))).toEqual(
      all.filter((k) => k !== NO_LANE),
    );
    // false / true, with and without a card in the no-value lane.
    const none = [...valued, card("c2", "b1", 2, { priority: null })];
    expect(keys(lanesOf({ ...base, cards: valued, hideEmpty: false }))).toEqual(all);
    expect(keys(lanesOf({ ...base, cards: none, hideEmpty: false }))).toEqual(all);
    expect(keys(lanesOf({ ...base, cards: valued, hideEmpty: true }))).toEqual(["high"]);
    expect(keys(lanesOf({ ...base, cards: none, hideEmpty: true }))).toEqual(["high", NO_LANE]);
  });

  it('hide_empty "no-value" with host lanes and a value-derived field', () => {
    const host = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ];
    const cards = [card("c1", "b1", 1, { owner: "a" })];
    const lanes = lanesOf({
      field: "owner",
      kind: "lookup",
      def: undefined,
      cards,
      host,
      emptyLabel: "",
      hideEmpty: "no-value",
    });
    expect(keys(lanes)).toEqual(["a", "b"]);
    const derived = lanesOf({
      field: "owner",
      kind: "lookup",
      def: undefined,
      cards: [...cards, card("c2", "b1", 2, { owner: null })],
      emptyLabel: "",
      hideEmpty: "no-value",
    });
    expect(keys(derived)).toEqual(["a", NO_LANE]);
  });
});

describe("groupCells", () => {
  const buckets = bucketsOf(
    [row("b1", 1, { name: "New", order: 100 }), row("b2", 1, { name: "Doing", order: 200 })],
    opts,
  );

  it("puts each card in its bucket × lane, in bucket order; a value off the list in the no-value lane", () => {
    const cards = [
      card("c3", "b1", 300, { priority: "high" }),
      card("c1", "b1", 100, { priority: "high" }),
      card("c2", "b1", 200, { priority: "low" }),
      card("c4", "b2", 100, { priority: "unknown" }),
      card("c5", "b2", 200, { priority: null }),
    ];
    const lanes = lanesOf({
      field: "priority",
      kind: "enum",
      def: priorityDef,
      cards,
      emptyLabel: "",
    });
    const grid = groupCells(groupCards(cards, buckets, opts), buckets, lanes, "priority");
    const ids = (b: string, l: string) => grid.cells[b]?.[l]?.map((r) => r.__meta.id);
    expect(ids("b1", "high")).toEqual(["c1", "c3"]);
    expect(ids("b1", "low")).toEqual(["c2"]);
    expect(ids("b1", "critical")).toEqual([]);
    expect(ids("b2", NO_LANE)).toEqual(["c4", "c5"]);
    expect(grid.laneCounts).toEqual({ low: 1, medium: 0, high: 2, critical: 0, [NO_LANE]: 2 });
    expect(grid.bucketCounts).toEqual({ b1: 3, b2: 2 });
  });

  it("draws a card with two values in both lanes: a lane counts it, its bucket counts it once", () => {
    const cards = [
      card("c1", "b1", 100, { assignees: ["ana", "bob"] }),
      card("c2", "b1", 200, { assignees: ["bob"] }),
    ];
    const lanes = lanesOf({
      field: "assignees",
      kind: "string_array",
      def: undefined,
      cards,
      emptyLabel: "",
    });
    const grid = groupCells(groupCards(cards, buckets, opts), buckets, lanes, "assignees");
    expect(grid.cells.b1?.ana?.map((r) => r.__meta.id)).toEqual(["c1"]);
    expect(grid.cells.b1?.bob?.map((r) => r.__meta.id)).toEqual(["c1", "c2"]);
    expect(grid.laneCounts).toEqual({ ana: 1, bob: 2, [NO_LANE]: 0 });
    expect(grid.bucketCounts.b1).toBe(2);
  });

  it("draws a pending move's lane where it was dropped", () => {
    const cards = [card("c1", "b1", 100, { priority: "high" })];
    const lanes = lanesOf({
      field: "priority",
      kind: "enum",
      def: priorityDef,
      cards,
      emptyLabel: "",
    });
    const pending = new Map([["c1", { bucketId: "b2", order: 50, patch: { priority: "low" } }]]);
    const grid = groupCells(groupCards(cards, buckets, opts, pending), buckets, lanes, "priority");
    expect(grid.cells.b2?.low?.map((r) => r.__meta.id)).toEqual(["c1"]);
    expect(grid.cells.b1?.high).toEqual([]);
  });
});

describe("planCellDrop", () => {
  // Bucket b1, every lane, in order: h1 (high) 100, l1 (low) 200, h2 (high) 300, l2 (low) 400, h3 (high) 500.
  const orders = new Map<string, number | null>([
    ["h1", 100],
    ["l1", 200],
    ["h2", 300],
    ["l2", 400],
    ["h3", 500],
    ["x", 900],
  ]);
  const bucketIds = ["h1", "l1", "h2", "l2", "h3"];
  const base = {
    id: "x",
    fromBucket: "b0",
    fromLane: "high",
    fromCellIds: ["x"],
    toBucket: "b1",
    toLane: "high",
    bucketIds,
    orders,
  };

  it("takes an order strictly between the cell's two neighbours, other lanes between them", () => {
    const plan = planCellDrop({ ...base, toCellIds: ["h1", "x", "h2", "h3"] });
    expect(plan).toMatchObject({ bucketId: "b1", moved: true, prevId: "h1", nextId: "h2" });
    expect(plan?.order).toBeGreaterThan(100);
    expect(plan?.order).toBeLessThan(300);
  });

  it("at the cell's start, sits just before its first card in bucket order", () => {
    // h2's bucket neighbour before it is l1 (200): the card lands between them.
    const plan = planCellDrop({ ...base, toCellIds: ["x", "h2", "h3"] });
    expect(plan).toMatchObject({ prevId: "l1", nextId: "h2", order: 250 });
    const first = planCellDrop({ ...base, toCellIds: ["x", "h1"] });
    expect(first).toMatchObject({ prevId: null, nextId: "h1" });
    expect(first?.order).toBeLessThan(100);
    const mid = planCellDrop({ ...base, toCellIds: ["x", "l2"], toLane: "low" });
    expect(mid).toMatchObject({ prevId: "h2", nextId: "l2" });
    expect(mid?.order).toBe(350);
  });

  it("at the cell's end, sits just after its last card in bucket order", () => {
    const plan = planCellDrop({ ...base, toCellIds: ["l1", "x"], toLane: "low" });
    expect(plan).toMatchObject({ prevId: "l1", nextId: "h2", order: 250 });
    const last = planCellDrop({ ...base, toCellIds: ["h1", "h2", "h3", "x"] });
    expect(last).toMatchObject({ prevId: "h3", nextId: null, order: 600 });
  });

  it("in an empty cell, goes after the bucket's last card", () => {
    expect(planCellDrop({ ...base, toLane: "critical", toCellIds: ["x"] })).toMatchObject({
      prevId: "h3",
      nextId: null,
      order: 600,
    });
  });

  it("is nothing when dropped on its own slot, and a reorder when moved in its cell", () => {
    const own = {
      ...base,
      id: "h2",
      fromBucket: "b1",
      fromLane: "high",
      fromCellIds: ["h1", "h2", "h3"],
    };
    expect(planCellDrop({ ...own, toCellIds: ["h1", "h2", "h3"] })).toBeNull();
    const plan = planCellDrop({ ...own, toCellIds: ["h2", "h1", "h3"] });
    expect(plan).toMatchObject({ moved: false, prevId: null, nextId: "h1", order: 0 });
  });

  it("flags a collision when no integer is left between the neighbours", () => {
    const tight = new Map(orders).set("l1", 101);
    const plan = planCellDrop({ ...base, orders: tight, toCellIds: ["x", "l1"], toLane: "low" });
    expect(plan).toMatchObject({ prevId: "h1", nextId: "l1", collision: true });
  });
});

describe("laneValueAfter", () => {
  const lane = (key: string, raw: unknown = key) => ({ key, raw });
  const none = { key: NO_LANE, raw: null };

  it("writes a single value field's target value, null for the no-value lane, nothing for the same lane", () => {
    expect(laneValueAfter("enum", "high", lane("high"), lane("low"))).toBe("low");
    expect(laneValueAfter("lookup", 3, lane("3", 3), lane("7", 7))).toBe(7);
    expect(laneValueAfter("enum", "high", lane("high"), none)).toBeNull();
    expect(laneValueAfter("enum", "high", lane("high"), lane("high"))).toBeUndefined();
  });

  it("replaces the value of the lane a multi-value card was dragged from", () => {
    // [A, B] from A to C → [C, B]
    expect(laneValueAfter("lookup_array", ["A", "B"], lane("A"), lane("C"))).toEqual(["C", "B"]);
    // to a lane it already has: A → B → [B]
    expect(laneValueAfter("lookup_array", ["A", "B"], lane("A"), lane("B"))).toEqual(["B"]);
    // to the no-value lane → [B]; from a single value → []
    expect(laneValueAfter("string_array", ["A", "B"], lane("A"), none)).toEqual(["B"]);
    expect(laneValueAfter("string_array", ["A"], lane("A"), none)).toEqual([]);
    // from the no-value lane to C → [C]
    expect(laneValueAfter("lookup_array", [], none, lane("C"))).toEqual(["C"]);
    expect(laneValueAfter("lookup_array", ["gone"], none, lane("C"))).toEqual(["C"]);
  });
});

describe("laneQuickAddRow", () => {
  it("carries the board, the bucket, the lane value and an order after the bucket's last", () => {
    const args = {
      title: "New",
      boardId: "B",
      bucketId: "b1",
      orders: [100, 300],
      where: "bottom" as const,
      field: "priority",
      kind: "enum" as const,
      lane: { key: "high", raw: "high" },
    };
    expect(laneQuickAddRow(opts, args)).toEqual({
      title: "New",
      board_id: "B",
      bucket_id: "b1",
      order: 400,
      priority: "high",
    });
    expect(
      laneQuickAddRow(opts, { ...args, lane: { key: NO_LANE, raw: null } }).priority,
    ).toBeNull();
    const arr = { ...args, field: "assignees", kind: "lookup_array" as const };
    expect(laneQuickAddRow(opts, { ...arr, lane: { key: "u1", raw: "u1" } }).assignees).toEqual([
      "u1",
    ]);
    expect(laneQuickAddRow(opts, { ...arr, lane: { key: NO_LANE, raw: null } }).assignees).toEqual(
      [],
    );
  });
});

describe("refusedCells", () => {
  const lanes = lanesOf({
    field: "priority",
    kind: "enum",
    def: priorityDef,
    cards: [],
    host: [
      { value: "high", label: "High" },
      { value: "critical", label: "Critical", droppable: false },
    ],
    emptyLabel: "",
  });
  const c: Row = card("c1", "b1", 1, { priority: "high" });

  it("refuses a non-droppable lane to a card from another lane, never its own cell, and asks canDrop of the rest", () => {
    const asked: string[] = [];
    const out = refusedCells({
      row: c,
      ownBucket: "b1",
      ownLane: "high",
      bucketIds: ["b1", "b2"],
      lanes,
      canDrop: (_r, t) => {
        asked.push(`${t.bucket}/${t.lane}`);
        return !(t.bucket === "b2" && t.lane === null);
      },
    });
    expect([...out].sort()).toEqual(
      [cellKey("b1", "critical"), cellKey("b2", "critical"), cellKey("b2", NO_LANE)].sort(),
    );
    expect(asked).not.toContain("b1/high");
    expect(asked).toContain("b2/high");
  });

  it("keeps a non-droppable lane open to its own cards changing bucket", () => {
    const crit = card("c2", "b1", 1, { priority: "critical" });
    const out = refusedCells({
      row: crit,
      ownBucket: "b1",
      ownLane: "critical",
      bucketIds: ["b1", "b2"],
      lanes,
    });
    expect(out.has(cellKey("b2", "critical"))).toBe(false);
    expect(out.size).toBe(0);
  });

  it('J12: "warn" is a warned cell, not a refused one; a non-droppable lane is refused unasked', () => {
    const asked: string[] = [];
    const out = dropCells({
      row: c,
      ownBucket: "b1",
      ownLane: "high",
      bucketIds: ["b1", "b2"],
      lanes,
      canDrop: (_r, t) => {
        asked.push(`${t.bucket}/${t.lane}`);
        return t.bucket === "b2" && t.lane === "high" ? "warn" : true;
      },
    });
    expect([...out.warned]).toEqual([cellKey("b2", "high")]);
    expect([...out.refused].sort()).toEqual(
      [cellKey("b1", "critical"), cellKey("b2", "critical")].sort(),
    );
    expect(asked).not.toContain("b2/critical");
  });
});
