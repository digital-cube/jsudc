// The kanban's arithmetic on a phone (spec 2026-11-30 §5.4): how wide a column is, which column
// and which slot a finger is over, where a "Move to…" position lands, and the plan each of them
// makes. Pure, so the gesture-to-plan wiring is tested without a device; the plans themselves are
// headless' (`planDrop`, `replanDrop`, `persistOrder`), as on the web.
import { detectCollision, orderBetween } from "@jsudc/core";
import { type Bucket, type DropPlan, planDrop } from "@jsudc/react/headless";

/** Under this pane width a column is a share of it, the next one peeking; above it several fit. */
export const KANBAN_PHONE_BELOW = 600;
/** A column's share of a phone's pane (the next one peeks in the rest). */
export const COLUMN_SHARE = 0.85;
/** The board's padding and the gap between columns, dp. */
export const BOARD_PAD = 12;
export const COLUMN_GAP = 10;
/** The strip at either side of the pane where a dragged card scrolls to the neighbouring column, dp. */
export const EDGE_ZONE = 36;
/** How long a dragged card rests in the edge strip before the board turns one column, ms. */
export const EDGE_DWELL_MS = 450;

/** Card ids per bucket id, each column in order. */
export type ColumnIds = Readonly<Record<string, readonly string[]>>;

export interface BoardLayout {
  /** A column's width, dp. */
  columnWidth: number;
  /** A column and the gap after it: the snap interval. */
  step: number;
  /** Columns in view at once. */
  perPage: number;
}

/**
 * The columns against the measured pane: about 85 % of a phone's width, so the next column peeks;
 * on a tablet as many columns of at least `min_width_px` (read as dp) as fit, sharing the width.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function boardLayout(pane: number, minWidth: number): BoardLayout {
  if (pane <= 0) return { columnWidth: minWidth, step: minWidth + COLUMN_GAP, perPage: 1 };
  if (pane < KANBAN_PHONE_BELOW) {
    const w = Math.round(pane * COLUMN_SHARE);
    return { columnWidth: w, step: w + COLUMN_GAP, perPage: 1 };
  }
  const inner = pane - 2 * BOARD_PAD;
  const n = Math.max(1, Math.floor((inner + COLUMN_GAP) / (minWidth + COLUMN_GAP)));
  const w = Math.floor((inner - COLUMN_GAP * (n - 1)) / n);
  return { columnWidth: w, step: w + COLUMN_GAP, perPage: n };
}

/** The page indicator's dots: one per position the snapping board can rest at. */
export function pageCount(columns: number, perPage: number): number {
  return Math.max(1, columns - perPage + 1);
}

/** The page the board rests at after scrolling to `scrollX`. */
export function pageOf(scrollX: number, step: number, pages: number): number {
  if (step <= 0) return 0;
  return clamp(Math.round(scrollX / step), 0, pages - 1);
}

/** The column under `x` (dp from the pane's left edge), with the board scrolled to `scrollX`. */
export function columnAt(x: number, scrollX: number, layout: BoardLayout, count: number): number {
  if (count <= 0) return -1;
  const inContent = x + scrollX - BOARD_PAD + COLUMN_GAP / 2;
  return clamp(Math.floor(inContent / layout.step), 0, count - 1);
}

/** `-1` in the left edge strip, `1` in the right one, `0` elsewhere. */
export function edgeDirection(x: number, pane: number, zone = EDGE_ZONE): -1 | 0 | 1 {
  if (pane <= 0) return 0;
  if (x < zone) return -1;
  if (x > pane - zone) return 1;
  return 0;
}

/** A card's place in its column's content, dp. */
export interface CardFrame {
  y: number;
  height: number;
}

/**
 * The slot a finger at `y` (dp in the column's content) is over: how many of the column's cards,
 * the dragged one left out, sit above it by their middles.
 */
export function slotAt(y: number, frames: readonly CardFrame[]): number {
  let slot = 0;
  for (const f of frames) if (f.y + f.height / 2 < y) slot += 1;
  return slot;
}

/** Where the drop slot is drawn for `slot`: between two cards, above the first or under the last. */
export function slotY(slot: number, frames: readonly CardFrame[], gap = 8): number {
  if (frames.length === 0) return 0;
  const prev = frames[slot - 1];
  const next = frames[slot];
  if (!prev) return Math.max(0, (next?.y ?? 0) - gap / 2);
  if (!next) return prev.y + prev.height + gap / 2;
  return (prev.y + prev.height + next.y) / 2;
}

/** The bucket a card is in, by the drawn columns. */
export function bucketOfCard(ids: ColumnIds, id: string): string | null {
  for (const [bucket, list] of Object.entries(ids)) if (list.includes(id)) return bucket;
  return null;
}

/** The target column's ids after the card is put at `slot` (counted without the card). */
export function idsAfterDrop(ids: ColumnIds, id: string, toBucket: string, slot: number): string[] {
  const rest = (ids[toBucket] ?? []).filter((x) => x !== id);
  const at = clamp(slot, 0, rest.length);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** A "Move to…" position: the top, the bottom, or right before one of the column's cards. */
export type MovePosition = "top" | "bottom" | { before: string };

/** A position as a slot of the target column, the moved card left out. */
export function slotOfPosition(
  ids: ColumnIds,
  id: string,
  toBucket: string,
  position: MovePosition,
): number {
  const rest = (ids[toBucket] ?? []).filter((x) => x !== id);
  if (position === "top") return 0;
  if (position === "bottom") return rest.length;
  const at = rest.indexOf(position.before);
  return at < 0 ? rest.length : at;
}

/**
 * The plan of a card put at `slot` of `toBucket`, by a drag or by "Move to…": headless'
 * `planDrop` over the drawn columns. `null` when it lands on its own slot (no request).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function planCardMove(args: {
  id: string;
  ids: ColumnIds;
  toBucket: string;
  slot: number;
  orders: ReadonlyMap<string, number | null>;
}): DropPlan | null {
  const { id, ids, toBucket, slot, orders } = args;
  const fromBucket = bucketOfCard(ids, id);
  if (!fromBucket || !(toBucket in ids)) return null;
  return planDrop({
    id,
    fromBucket,
    fromIds: ids[fromBucket] ?? [],
    toBucket,
    toIds: idsAfterDrop(ids, id, toBucket, slot),
    orders,
  });
}

/**
 * The plan of a column moved to `toIndex` of the board (the web's header drag, the phone's header
 * drag and "Move left / right"): its order between its new neighbours. `null` when it stays.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function planBucketMove(
  buckets: readonly Bucket[],
  id: string,
  toIndex: number,
): DropPlan | null {
  const from = buckets.findIndex((b) => b.id === id);
  if (from < 0 || toIndex === from || toIndex < 0 || toIndex >= buckets.length) return null;
  const others = buckets.filter((b) => b.id !== id);
  const prevB = others[toIndex - 1] ?? null;
  const nextB = others[toIndex] ?? null;
  const prev = prevB?.order ?? null;
  const next = nextB?.order ?? null;
  return {
    id,
    bucketId: id,
    moved: false,
    order: orderBetween(prev, next),
    collision: detectCollision(prev, next),
    prevId: prevB?.id ?? null,
    nextId: nextB?.id ?? null,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
