// The kanban's arithmetic on a phone (React Native 11/19): column widths, the column and the slot
// under a finger, the edge strips, "Move to…" positions, and the plans a drop and a column move
// make (headless' `planDrop` underneath).
import { orderBetween } from "@jsudc/core";
import type { Bucket } from "@jsudc/react/headless";
import { describe, expect, it } from "vitest";
import {
  BOARD_PAD,
  boardLayout,
  bucketOfCard,
  columnAt,
  EDGE_ZONE,
  edgeDirection,
  idsAfterDrop,
  pageCount,
  pageOf,
  planBucketMove,
  planCardMove,
  slotAt,
  slotOfPosition,
  slotY,
} from "../../src/kanban/model";

const ids = { a: ["1", "2", "3"], b: ["4", "5"], c: [] as string[] };
const orders = new Map<string, number | null>([
  ["1", 100],
  ["2", 200],
  ["3", 300],
  ["4", 100],
  ["5", 200],
]);
const frames = [
  { y: 0, height: 80 },
  { y: 88, height: 80 },
];

describe("boardLayout", () => {
  it("a phone: 85 % of the pane, the next column peeking", () => {
    expect(boardLayout(400, 280)).toEqual({ columnWidth: 340, step: 350, perPage: 1 });
    // min_width_px does not apply on a phone: the share does.
    expect(boardLayout(360, 320).columnWidth).toBe(306);
  });
  it("a tablet: as many columns of min_width_px as fit, sharing the width", () => {
    expect(boardLayout(1000, 280)).toEqual({ columnWidth: 318, step: 328, perPage: 3 });
    expect(boardLayout(800, 280).perPage).toBe(2);
    expect(boardLayout(620, 600).perPage).toBe(1);
  });
  it("pages: one per resting position", () => {
    expect(pageCount(6, 1)).toBe(6);
    expect(pageCount(6, 3)).toBe(4);
    expect(pageCount(2, 3)).toBe(1);
    expect(pageOf(0, 350, 6)).toBe(0);
    expect(pageOf(520, 350, 6)).toBe(1);
    expect(pageOf(5000, 350, 6)).toBe(5);
  });
});

describe("under the finger", () => {
  const layout = boardLayout(400, 280);
  it("the column, the board scrolled or not, clamped to the columns", () => {
    expect(columnAt(100, 0, layout, 5)).toBe(0);
    expect(columnAt(380, 0, layout, 5)).toBe(1);
    expect(columnAt(200, 700, layout, 5)).toBe(2);
    expect(columnAt(-50, 0, layout, 5)).toBe(0);
    expect(columnAt(399, 5000, layout, 5)).toBe(4);
    expect(columnAt(10, 0, layout, 0)).toBe(-1);
    // In the gap between two columns: the nearer one.
    expect(columnAt(BOARD_PAD + 340 + 2, 0, layout, 5)).toBe(0);
    expect(columnAt(BOARD_PAD + 340 + 8, 0, layout, 5)).toBe(1);
  });
  it("the edge strips", () => {
    expect(edgeDirection(EDGE_ZONE - 1, 400)).toBe(-1);
    expect(edgeDirection(200, 400)).toBe(0);
    expect(edgeDirection(400 - EDGE_ZONE + 1, 400)).toBe(1);
    expect(edgeDirection(10, 0)).toBe(0);
  });
  it("the slot: cards above the finger by their middles", () => {
    expect(slotAt(10, frames)).toBe(0);
    expect(slotAt(41, frames)).toBe(1);
    expect(slotAt(500, frames)).toBe(2);
    expect(slotAt(10, [])).toBe(0);
  });
  it("where the slot is drawn", () => {
    expect(slotY(0, frames)).toBe(0);
    expect(slotY(1, frames)).toBe(84);
    expect(slotY(2, frames)).toBe(172);
    expect(slotY(0, [])).toBe(0);
  });
});

describe("the plan of a card move", () => {
  it("finds a card's column and the target column after the drop", () => {
    expect(bucketOfCard(ids, "4")).toBe("b");
    expect(bucketOfCard(ids, "9")).toBeNull();
    expect(idsAfterDrop(ids, "1", "b", 1)).toEqual(["4", "1", "5"]);
    expect(idsAfterDrop(ids, "1", "a", 2)).toEqual(["2", "3", "1"]);
    expect(idsAfterDrop(ids, "1", "c", 9)).toEqual(["1"]);
  });
  it("its own slot sends nothing", () => {
    expect(planCardMove({ id: "1", ids, toBucket: "a", slot: 0, orders })).toBeNull();
    expect(planCardMove({ id: "2", ids, toBucket: "a", slot: 1, orders })).toBeNull();
  });
  it("between cards, the top, an empty column", () => {
    expect(planCardMove({ id: "1", ids, toBucket: "b", slot: 1, orders })).toMatchObject({
      bucketId: "b",
      moved: true,
      order: 150,
      prevId: "4",
      nextId: "5",
      collision: false,
    });
    expect(planCardMove({ id: "1", ids, toBucket: "b", slot: 0, orders })?.order).toBe(
      orderBetween(null, 100),
    );
    expect(planCardMove({ id: "1", ids, toBucket: "c", slot: 0, orders })).toMatchObject({
      bucketId: "c",
      order: orderBetween(null, null),
      prevId: null,
      nextId: null,
    });
    // Within its own column: no bucket in the update.
    expect(planCardMove({ id: "1", ids, toBucket: "a", slot: 1, orders })).toMatchObject({
      moved: false,
      order: 250,
    });
  });
  it("a collision between neighbours with no room", () => {
    const tight = new Map(orders).set("5", 101);
    expect(planCardMove({ id: "1", ids, toBucket: "b", slot: 1, orders: tight })?.collision).toBe(
      true,
    );
  });
  it("an unknown card or column plans nothing", () => {
    expect(planCardMove({ id: "9", ids, toBucket: "b", slot: 0, orders })).toBeNull();
    expect(planCardMove({ id: "1", ids, toBucket: "z", slot: 0, orders })).toBeNull();
  });
  it("Move to… positions are slots without the card", () => {
    expect(slotOfPosition(ids, "1", "b", "top")).toBe(0);
    expect(slotOfPosition(ids, "1", "b", "bottom")).toBe(2);
    expect(slotOfPosition(ids, "1", "b", { before: "5" })).toBe(1);
    expect(slotOfPosition(ids, "1", "a", "bottom")).toBe(2);
    expect(slotOfPosition(ids, "1", "b", { before: "gone" })).toBe(2);
  });
});

describe("the plan of a column move", () => {
  const bucket = (id: string, order: number | null): Bucket => ({
    id,
    label: id,
    color: null,
    order,
    row: { __meta: { id, version: 1 } },
  });
  const buckets = [bucket("a", 100), bucket("b", 200), bucket("c", 300), bucket("d", 400)];
  it("to the right lands after the column it is dropped on, to the left before it", () => {
    expect(planBucketMove(buckets, "a", 2)).toMatchObject({ order: 350, prevId: "c", nextId: "d" });
    expect(planBucketMove(buckets, "d", 1)).toMatchObject({ order: 150, prevId: "a", nextId: "b" });
    expect(planBucketMove(buckets, "b", 3)?.order).toBe(orderBetween(400, null));
  });
  it("staying, or out of range, plans nothing", () => {
    expect(planBucketMove(buckets, "b", 1)).toBeNull();
    expect(planBucketMove(buckets, "b", 9)).toBeNull();
    expect(planBucketMove(buckets, "z", 0)).toBeNull();
  });
});
