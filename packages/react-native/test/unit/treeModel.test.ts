// The native tree's own arithmetic (React Native 13/19): the visible lines as one flat list (open
// branches, a lazy branch still loading, the reply composer under its node), the drop under a
// finger ("before" in a line's top strip, "into" below it, nothing over a composer), and the nodes
// "Move to…" offers with `canDrop`'s verdict (headless' tree model underneath).
import type { Row } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  dropTargetAt,
  flattenVisible,
  GAP_DP,
  type ItemFrame,
  moveChoices,
  sameTarget,
  type TreeItem,
} from "../../src/tree/model";

const row = (id: string, parent: string | null): Row => ({
  __meta: { id, version: 1 },
  parent_id: parent,
});

const ROWS = [row("a", null), row("a1", "a"), row("a2", "a"), row("a11", "a1"), row("b", null)];
const kids = (id: string) => ROWS.filter((r) => r.parent_id === id);

const keys = (items: TreeItem[]) => items.map((i) => i.key);

describe("flattenVisible", () => {
  const base = {
    roots: ROWS.filter((r) => r.parent_id === null),
    branch: (id: string) => kids(id),
    hasChildren: (r: Row) => kids(r.__meta.id).length > 0,
    count: (r: Row) => kids(r.__meta.id).length,
  };

  it("draws a node's children only while it is open, depth first", () => {
    const open = new Set(["a", "a1"]);
    const items = flattenVisible({ ...base, isOpen: (id) => open.has(id) });
    expect(keys(items)).toEqual(["n:a", "n:a1", "n:a11", "n:a2", "n:b"]);
    expect(items.map((i) => (i.kind === "node" ? i.depth : -1))).toEqual([0, 1, 2, 1, 0]);
    expect(items[0]).toMatchObject({ open: true, hasChildren: true, count: 2 });
    expect(items[4]).toMatchObject({ open: false, hasChildren: false });
  });

  it("a node without children is never open, whatever the state says", () => {
    const items = flattenVisible({ ...base, isOpen: () => true });
    expect(items.find((i) => i.key === "n:b")).toMatchObject({ open: false });
  });

  it("a lazy branch still being read is one loading line under its node", () => {
    const items = flattenVisible({
      ...base,
      branch: (id) => (id === "a" ? "loading" : kids(id)),
      isOpen: (id) => id === "a",
    });
    expect(keys(items)).toEqual(["n:a", "l:a", "n:b"]);
    expect(items[1]).toMatchObject({ kind: "loading", parent: "a", depth: 1 });
  });

  it("the reply composer sits right under its node, before the node's children", () => {
    const items = flattenVisible({ ...base, isOpen: (id) => id === "a", replyTo: "a" });
    expect(keys(items)).toEqual(["n:a", "r:a", "n:a1", "n:a2", "n:b"]);
    expect(items[1]).toMatchObject({ kind: "reply", depth: 1 });
  });

  it("a node reached twice (rows moved into a cycle) is drawn once", () => {
    const items = flattenVisible({
      ...base,
      roots: [row("x", null)],
      branch: () => [row("x", null)],
      hasChildren: () => true,
      isOpen: () => true,
    });
    expect(keys(items)).toEqual(["n:x"]);
  });
});

describe("dropTargetAt", () => {
  const items = flattenVisible({
    roots: ROWS.filter((r) => r.parent_id === null),
    branch: (id) => kids(id),
    hasChildren: (r) => kids(r.__meta.id).length > 0,
    count: () => 0,
    isOpen: (id) => id === "a",
    replyTo: "a2",
  });
  // n:a, n:a1, n:a2, r:a2, n:b — 48 dp each, the composer 96.
  const frames = new Map<string, ItemFrame>([
    ["n:a", { y: 0, height: 48 }],
    ["n:a1", { y: 48, height: 48 }],
    ["n:a2", { y: 96, height: 48 }],
    ["r:a2", { y: 144, height: 96 }],
    ["n:b", { y: 240, height: 48 }],
  ]);

  it("into a line below its top strip, before it inside the strip", () => {
    expect(dropTargetAt(48 + 24, items, frames)).toEqual({ kind: "into", id: "a1" });
    expect(dropTargetAt(48 + GAP_DP - 1, items, frames)).toEqual({ kind: "before", id: "a1" });
    expect(dropTargetAt(48 + GAP_DP, items, frames)).toEqual({ kind: "into", id: "a1" });
  });

  it("a short line keeps two thirds of itself for 'into'", () => {
    const short = new Map(frames).set("n:a1", { y: 48, height: 18 });
    expect(dropTargetAt(48 + 7, items, short)).toEqual({ kind: "into", id: "a1" });
    expect(dropTargetAt(48 + 5, items, short)).toEqual({ kind: "before", id: "a1" });
  });

  it("nothing over the reply composer, below the last line, or over a line not laid out", () => {
    expect(dropTargetAt(180, items, frames)).toBeNull();
    expect(dropTargetAt(400, items, frames)).toBeNull();
    expect(dropTargetAt(10, items, new Map())).toBeNull();
  });

  it("sameTarget compares kind and id", () => {
    expect(sameTarget({ kind: "into", id: "a" }, { kind: "into", id: "a" })).toBe(true);
    expect(sameTarget({ kind: "into", id: "a" }, { kind: "before", id: "a" })).toBe(false);
    expect(sameTarget(null, null)).toBe(true);
    expect(sameTarget(null, { kind: "into", id: "a" })).toBe(false);
  });
});

describe("moveChoices", () => {
  const byId = new Map(ROWS.map((r) => [r.__meta.id, r]));
  const opts = { parent_field: "parent_id" };
  const roots = ROWS.filter((r) => r.parent_id === null);

  it("every loaded node in tree order; the node itself and its subtree refused; its parent marked", () => {
    const choices = moveChoices("a1", roots, kids, byId, opts);
    expect(choices.map((c) => [c.row.__meta.id, c.depth, c.allowed, c.current])).toEqual([
      ["a", 0, true, true],
      ["a1", 1, false, false],
      ["a11", 2, false, false],
      ["a2", 1, true, false],
      ["b", 0, true, false],
    ]);
  });

  it("a root may go under any other root's subtree but not its own", () => {
    const choices = moveChoices("a", roots, kids, byId, opts);
    expect(choices.filter((c) => c.allowed).map((c) => c.row.__meta.id)).toEqual(["b"]);
  });
});
