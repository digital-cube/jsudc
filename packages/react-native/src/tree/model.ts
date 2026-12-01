// The native tree's pure parts (React Native 13/19, spec 2026-11-30 §5.4): the visible nodes as one
// flat list (what the virtualized list draws), where a finger lands during a drag, and the nodes
// "Move to…" offers. The tree's own model (building, sorting, search, drops, payloads) is headless'.
import type { Row, TreeOptions } from "@jsudc/core";
import { canDrop, type DropTarget as TreeDropTarget } from "@jsudc/react/headless";

/** Indent per level, dp. */
export const INDENT = 20;
/** The strip at the top of a row that means "into the gap above it", dp (at most a third of the row). */
export const GAP_DP = 10;

/** One line of the drawn tree. */
export type TreeItem =
  | {
      kind: "node";
      key: string;
      row: Row;
      depth: number;
      open: boolean;
      hasChildren: boolean;
      /** The child count drawn at the row's end (`children_count_field`, else the built children). */
      count: number;
    }
  /** A lazy branch being read. */
  | { kind: "loading"; key: string; parent: string; depth: number }
  /** The reply composer under `parent`. */
  | { kind: "reply"; key: string; parent: Row; depth: number };

/** What a branch is: its rows, or still loading. */
export type Branch = readonly Row[] | "loading";

export interface FlattenInput {
  roots: readonly Row[];
  /** The children of an open node: built (non-lazy) or read (lazy); `undefined` until asked. */
  branch: (id: string) => Branch | undefined;
  hasChildren: (row: Row) => boolean;
  count: (row: Row) => number;
  isOpen: (id: string, depth: number) => boolean;
  /** The node the reply composer is open under. */
  replyTo?: string | null;
}

const idOf = (r: Row) => r.__meta.id;

/**
 * The visible nodes, depth first, in sibling order: a node, the reply composer when it is open
 * under it, then its children when it is open. A node reached twice (a cycle in rows moved this
 * session) is drawn once.
 */
export function flattenVisible(input: FlattenInput): TreeItem[] {
  const out: TreeItem[] = [];
  const seen = new Set<string>();
  const visit = (row: Row, depth: number) => {
    const id = idOf(row);
    if (seen.has(id)) return;
    seen.add(id);
    const hasChildren = input.hasChildren(row);
    const open = hasChildren && input.isOpen(id, depth);
    out.push({
      kind: "node",
      key: `n:${id}`,
      row,
      depth,
      open,
      hasChildren,
      count: input.count(row),
    });
    if (input.replyTo === id)
      out.push({ kind: "reply", key: `r:${id}`, parent: row, depth: depth + 1 });
    if (!open) return;
    const kids = input.branch(id);
    if (kids === "loading") {
      out.push({ kind: "loading", key: `l:${id}`, parent: id, depth: depth + 1 });
      return;
    }
    for (const kid of kids ?? []) visit(kid, depth + 1);
  };
  for (const r of input.roots) visit(r, 0);
  return out;
}

/** Where a drawn line sits in the list's content, dp. */
export interface ItemFrame {
  y: number;
  height: number;
}

/**
 * The drop under a finger at `y` (dp in the list's content): the node line it is over, "before"
 * in its top strip (`GAP_DP`, at most a third of the line), else "into". `null` over nothing, a
 * composer or a loading line.
 */
export function dropTargetAt(
  y: number,
  items: readonly TreeItem[],
  frames: ReadonlyMap<string, ItemFrame>,
): TreeDropTarget | null {
  for (const item of items) {
    const f = frames.get(item.key);
    if (!f || y < f.y || y >= f.y + f.height) continue;
    if (item.kind !== "node") return null;
    const gap = Math.min(GAP_DP, f.height / 3);
    return { kind: y - f.y < gap ? "before" : "into", id: idOf(item.row) };
  }
  return null;
}

export const sameTarget = (a: TreeDropTarget | null, b: TreeDropTarget | null) =>
  a === b || (a !== null && b !== null && a.kind === b.kind && a.id === b.id);

/** One choice of "Move to…": a loaded node to move under, and whether `canDrop` allows it. */
export interface MoveChoice {
  row: Row;
  depth: number;
  allowed: boolean;
  /** The node's current parent: moving there again changes nothing. */
  current: boolean;
}

/**
 * The nodes "Move to…" lists for `dragId`: every loaded node in tree order (the open branches and
 * the closed ones that are loaded alike), each allowed when `canDrop` lets the node in, never
 * itself, and its current parent marked.
 */
export function moveChoices(
  dragId: string,
  roots: readonly Row[],
  childrenOf: (id: string) => readonly Row[],
  rowsById: ReadonlyMap<string, Row>,
  opts: Pick<TreeOptions, "parent_field" | "ancestor_ids_field">,
): MoveChoice[] {
  const out: MoveChoice[] = [];
  const seen = new Set<string>();
  const dragged = rowsById.get(dragId);
  const parentNow = dragged ? dragged[opts.parent_field] : undefined;
  const visit = (row: Row, depth: number) => {
    const id = idOf(row);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({
      row,
      depth,
      allowed: id !== dragId && canDrop(dragId, { kind: "into", id }, rowsById, opts),
      current: parentNow === id,
    });
    for (const kid of childrenOf(id)) visit(kid, depth + 1);
  };
  for (const r of roots) visit(r, 0);
  return out;
}
