import {
  COLUMN_COLORS,
  type ColumnColor,
  detectCollision,
  type FieldDef,
  type KanbanOptions,
  type LaneFieldType,
  orderBetween,
  type Row,
} from "@jsudc/core";
import type { KanbanLaneSpec } from "../host.js";
import { type AddWhere, type Bucket, type DropPlan, orderOf, quickAddRow } from "../model.js";

/*
 * The lanes board's pure parts (TCK3FD7NKT): which lanes there are, which card sits in which
 * cell (bucket × lane), where a card dropped in a cell lands and what the drop writes. Order is
 * the kanban's own order field, one order per bucket: a cell shows its bucket's cards of that
 * lane, in bucket order.
 */

/** The key of the lane of cards without a value (`data-lane=""`). */
export const NO_LANE = "";

export interface KanbanLane {
  /** The value as a string: the cell's and the `data-lane` key. `""` for the no-value lane. */
  key: string;
  /** What the host is told (`fromLane` / `toLane`, `canDrop`): `null` for the no-value lane. */
  value: string | null;
  /** What is written to the lane field: the value as the cards hold it (a lookup's key). */
  raw: unknown;
  label: string;
  color: ColumnColor | null;
  /** `false`: refuses every card coming from another lane. */
  droppable: boolean;
}

const isArrayKind = (kind: LaneFieldType) => kind === "lookup_array" || kind === "string_array";

const isColor = (v: unknown): v is ColumnColor =>
  typeof v === "string" && (COLUMN_COLORS as readonly string[]).includes(v);

const blank = (v: unknown) => v === null || v === undefined || v === "";

/** The lane field's values of a card, without blanks: none, one, or (an array field) several. */
export function laneRawValues(row: Row, field: string): unknown[] {
  const v = row[field];
  if (Array.isArray(v)) return v.filter((x) => !blank(x) && typeof x !== "object");
  return blank(v) || typeof v === "object" ? [] : [v];
}

export interface LanesOfArgs {
  field: string;
  kind: LaneFieldType;
  def: FieldDef | undefined;
  /** The board's cards (as drawn: pending moves applied). */
  cards: readonly Row[];
  /** The host's lanes (`kanbanLanes.lanes`): exactly these, in this order. */
  host?: readonly KanbanLaneSpec[] | undefined;
  /** The no-value lane's label (host, option, else the i18n default). */
  emptyLabel: string;
  /**
   * A lane holding no card is left out: `true` every such lane, `"no-value"` (M3) only the
   * no-value lane (`NO_LANE`), the empty lanes of real values staying drawn as drop targets.
   */
  hideEmpty?: boolean | "no-value" | undefined;
  /** The label of a lookup key (the board's lookup batch); `undefined` while unknown. */
  labelOf?: ((key: unknown) => string | undefined) | undefined;
  /** The colour of a lookup key's lane (the lookup's `color_field`). */
  colorOf?: ((key: unknown) => string | undefined) | undefined;
  /** The card's priority field: an enum lane field of that name is toned as the priority dot. */
  priorityTone?: ((value: string) => ColumnColor | null) | undefined;
}

/**
 * The board's lanes, top to bottom: the host's list; else an enum's values in its order; else
 * (lookup, relation, string array) one per value the cards hold, by label. The no-value lane is
 * always last. With `hideEmpty: true`, a lane no card is drawn in is left out; with
 * `hideEmpty: "no-value"`, only the no-value lane when no card is drawn in it.
 */
export function lanesOf(args: LanesOfArgs): KanbanLane[] {
  const { cards, field } = args;
  let lanes: KanbanLane[];
  if (args.host) {
    lanes = args.host.map((l) => ({
      key: String(l.value),
      value: String(l.value),
      raw: l.value,
      label: l.label,
      color: isColor(l.color) ? l.color : null,
      droppable: l.droppable !== false,
    }));
  } else if (args.kind === "enum") {
    lanes = (args.def?.values ?? []).map((v) => ({
      key: v,
      value: v,
      raw: v,
      label: v,
      color: args.priorityTone?.(v) ?? null,
      droppable: true,
    }));
  } else {
    const seen = new Map<string, unknown>();
    for (const card of cards) {
      for (const v of laneRawValues(card, field)) {
        const key = String(v);
        if (!seen.has(key)) seen.set(key, v);
      }
    }
    lanes = [...seen].map(([key, raw]) => {
      const color = args.colorOf?.(raw);
      return {
        key,
        value: key,
        raw,
        label: args.labelOf?.(raw) ?? key,
        color: isColor(color) ? color : null,
        droppable: true,
      };
    });
    lanes.sort((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
  }
  // A lane key twice (a host list repeating a value): the first one.
  const keys = new Set<string>();
  lanes = lanes.filter((l) => l.key !== NO_LANE && !keys.has(l.key) && keys.add(l.key));
  lanes.push({
    key: NO_LANE,
    value: null,
    raw: null,
    label: args.emptyLabel,
    color: null,
    droppable: true,
  });
  if (!args.hideEmpty) return lanes;
  const used = new Set<string>();
  for (const card of cards) for (const k of laneKeysOf(card, field, keys)) used.add(k);
  if (args.hideEmpty === "no-value")
    return lanes.filter((l) => l.key !== NO_LANE || used.has(l.key));
  return lanes.filter((l) => used.has(l.key));
}

/**
 * The lanes a card is drawn in: one per value the lanes know (several for an array field), the
 * no-value lane when it has none of them.
 */
export function laneKeysOf(row: Row, field: string, known: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const v of laneRawValues(row, field)) {
    const key = String(v);
    if (known.has(key) && !out.includes(key)) out.push(key);
  }
  return out.length ? out : [NO_LANE];
}

/** One cell's id: bucket × lane. */
export const cellKey = (bucket: string, lane: string) => `${bucket}\u001f${lane}`;

/** One drawn copy of a card: unique per lane, as a card with two assignees is drawn twice. */
export const copyId = (rowId: string, lane: string) => `${rowId}@${lane}`;

export interface LaneGrid {
  /** Cards per bucket id, then per lane key, in bucket order. */
  cells: Record<string, Record<string, Row[]>>;
  /** Cards drawn per lane across the buckets: a card drawn in two lanes counts in both. */
  laneCounts: Record<string, number>;
  /** Cards per bucket across the lanes, each row once. */
  bucketCounts: Record<string, number>;
}

/**
 * Split each bucket's cards (in order: `groupCards`) into the lanes. A card with several lane
 * values is in each of those cells; a card in no known lane is in the no-value lane, which is
 * always there (drawn or not).
 */
export function groupCells(
  columns: Readonly<Record<string, readonly Row[]>>,
  buckets: readonly Bucket[],
  lanes: readonly KanbanLane[],
  field: string,
): LaneGrid {
  const known = new Set(lanes.map((l) => l.key).filter((k) => k !== NO_LANE));
  const cells: LaneGrid["cells"] = {};
  const laneCounts: Record<string, number> = Object.fromEntries(lanes.map((l) => [l.key, 0]));
  const bucketCounts: Record<string, number> = {};
  for (const bucket of buckets) {
    const row: Record<string, Row[]> = Object.fromEntries(lanes.map((l) => [l.key, []]));
    const cards = columns[bucket.id] ?? [];
    for (const card of cards) {
      for (const key of laneKeysOf(card, field, known)) {
        const cell = row[key];
        if (!cell) continue; // a lane left out (hide_empty)
        cell.push(card);
        laneCounts[key] = (laneCounts[key] ?? 0) + 1;
      }
    }
    cells[bucket.id] = row;
    bucketCounts[bucket.id] = cards.length;
  }
  return { cells, laneCounts, bucketCounts };
}

export interface CellDropInput {
  /** The card's row id. */
  id: string;
  fromBucket: string;
  fromLane: string;
  /** The source cell's row ids before the drag. */
  fromCellIds: readonly string[];
  toBucket: string;
  toLane: string;
  /** The target cell's row ids after the drop, the card included (once). */
  toCellIds: readonly string[];
  /** The target bucket's row ids in bucket order, every lane, before the drag. */
  bucketIds: readonly string[];
  /** Current order of every card by id. */
  orders: ReadonlyMap<string, number | null>;
}

/**
 * Where a card dropped in a cell goes, as `planDrop` for a column: `null` when it was dropped on
 * its own slot. Between two cards of the cell the order lies between theirs (other lanes' cards
 * may sit between them); at the cell's start or end the bucket's next card on the other side is
 * the other bound, so the card keeps its place against its cell neighbours; in an empty cell it
 * goes after the bucket's last card. `prevId` / `nextId` are those bounds (a reindex replans
 * between them), scope = the bucket.
 */
export function planCellDrop(input: CellDropInput): DropPlan | null {
  const { id, toCellIds, orders } = input;
  const at = toCellIds.indexOf(id);
  if (at < 0) return null;
  const sameCell = input.fromBucket === input.toBucket && input.fromLane === input.toLane;
  if (sameCell && input.fromCellIds.indexOf(id) === at) return null;
  const others = input.bucketIds.filter((x) => x !== id);
  const cellPrev = toCellIds[at - 1] ?? null;
  const cellNext = toCellIds[at + 1] ?? null;
  let prevId: string | null;
  let nextId: string | null;
  if (cellPrev !== null && cellNext !== null) {
    prevId = cellPrev;
    nextId = cellNext;
  } else if (cellNext !== null) {
    nextId = cellNext;
    const i = others.indexOf(cellNext);
    prevId = i > 0 ? (others[i - 1] ?? null) : null;
  } else if (cellPrev !== null) {
    prevId = cellPrev;
    const i = others.indexOf(cellPrev);
    nextId = i >= 0 ? (others[i + 1] ?? null) : null;
  } else {
    prevId = others.at(-1) ?? null;
    nextId = null;
  }
  const prev = prevId ? (orders.get(prevId) ?? null) : null;
  const next = nextId ? (orders.get(nextId) ?? null) : null;
  return {
    id,
    bucketId: input.toBucket,
    moved: input.fromBucket !== input.toBucket,
    order: orderBetween(prev, next),
    collision: detectCollision(prev, next),
    prevId,
    nextId,
  };
}

/**
 * The lane field's new value when a card is dragged from one lane to another; `undefined` when
 * the lane did not change. A single-value field takes the target lane's value (`null` for the
 * no-value lane). An array field replaces the value of the lane the card was dragged FROM with
 * the lane it enters: `[A, B]` A → C is `[C, B]`; A → B is `[B]`; A → no value is `[B]`; from
 * the no-value lane to C is `[C]`.
 */
export function laneValueAfter(
  kind: LaneFieldType,
  current: unknown,
  from: Pick<KanbanLane, "key" | "raw">,
  to: Pick<KanbanLane, "key" | "raw">,
): unknown {
  if (from.key === to.key) return undefined;
  if (!isArrayKind(kind)) return to.key === NO_LANE ? null : to.raw;
  if (from.key === NO_LANE) return [to.raw];
  const values = Array.isArray(current) ? current : [];
  const out: unknown[] = [];
  const seen = new Set<string>();
  const put = (v: unknown) => {
    if (blank(v) || seen.has(String(v))) return;
    seen.add(String(v));
    out.push(v);
  };
  let replaced = false;
  for (const v of values) {
    if (!replaced && String(v) === from.key) {
      replaced = true;
      if (to.key !== NO_LANE) put(to.raw);
    } else {
      put(v);
    }
  }
  if (!replaced && to.key !== NO_LANE) put(to.raw);
  return out;
}

/** What a quick-add in a cell inserts: the kanban's quick-add row, with the lane's value. */
export function laneQuickAddRow(
  opts: KanbanOptions,
  args: {
    title: string;
    boardId: string;
    bucketId: string;
    /** The bucket's orders (every lane), ascending. */
    orders: readonly (number | null)[];
    where: AddWhere;
    field: string;
    kind: LaneFieldType;
    lane: Pick<KanbanLane, "key" | "raw">;
  },
): Record<string, unknown> {
  const none = args.lane.key === NO_LANE;
  return {
    ...quickAddRow(opts, args),
    [args.field]: isArrayKind(args.kind)
      ? none
        ? []
        : [args.lane.raw]
      : none
        ? null
        : args.lane.raw,
  };
}

/** The bucket's orders, every lane, ascending (`groupCards` sorted them). */
export const bucketOrders = (rows: readonly Row[], orderField: string) =>
  rows.map((r) => orderOf(r, orderField));

/**
 * The cells a dragged card may not be dropped in (`refused`) and those `canDrop` answered `"warn"`
 * for (`warned`, J12: still a target): a lane with `droppable: false` refuses a card from another
 * lane (its own lane's other buckets stay open), and `canDrop` is asked once per other cell that
 * lane rule leaves open. The card's own cell is always open and never asked.
 */
export function dropCells(args: {
  row: Row;
  ownBucket: string;
  ownLane: string;
  bucketIds: readonly string[];
  lanes: readonly KanbanLane[];
  canDrop?:
    | ((row: Row, target: { bucket: string; lane: string | null }) => boolean | "warn")
    | undefined;
}): { refused: ReadonlySet<string>; warned: ReadonlySet<string> } {
  const refused = new Set<string>();
  const warned = new Set<string>();
  for (const lane of args.lanes) {
    for (const bucket of args.bucketIds) {
      if (bucket === args.ownBucket && lane.key === args.ownLane) continue;
      const key = cellKey(bucket, lane.key);
      if (lane.key !== args.ownLane && !lane.droppable) {
        refused.add(key);
        continue;
      }
      const answer = args.canDrop ? args.canDrop(args.row, { bucket, lane: lane.value }) : true;
      if (answer === "warn") warned.add(key);
      else if (!answer) refused.add(key);
    }
  }
  return { refused, warned };
}

/** `dropCells`' refused cells alone ("Move to…" offers the others, warned ones included). */
export const refusedCells = (args: Parameters<typeof dropCells>[0]): ReadonlySet<string> =>
  dropCells(args).refused;
