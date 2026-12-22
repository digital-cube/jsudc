// Column sizing against the table's pane (0.6.0): a column's `width` is pixels or `fill`, a
// `fill` column takes what the pane has left after the fixed columns (never less than its
// `min_width`, several sharing it by `grow`), and `hide_below` drops a column while the pane is
// narrower than that. `pin_above` (Q5, 0.25.0) pins a column only while the pane is at least that
// wide. The keys are read loosely, so this works with `@jsudc/core` ^0.5.0, whose schema types
// `width` as a number and does not know the others.
import { type RefObject, useLayoutEffect, useState } from "react";

/** The sizing keys of a column config, as they may arrive from any server. */
export interface ColumnSizing {
  width?: unknown;
  grow?: unknown;
  min_width?: unknown;
  hide_below?: unknown;
  /** The side the column is pinned on, `left` or `right`. */
  pin?: unknown;
  /** Q5 (0.25.0): pinned only while the pane is at least this wide, in px. */
  pin_above?: unknown;
  /** J5 (0.19.0): the widest the column gets, in px, in either layout; longer content ellipses. */
  max_width?: unknown;
}

const positive = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;

/** A column's own cap (`max_width`, J5) in px; `Infinity` when it has none. */
export function columnCap(c: ColumnSizing): number {
  return positive(c.max_width) ?? Number.POSITIVE_INFINITY;
}

/**
 * The width a column is given in the content-sized layout (`column_resize.layout: auto`, J5):
 * with `table-layout: auto` a cell's width is a floor, the content may make the column wider. It
 * is the drag floor (`floor`: the column's `min_width`, else the table's), raised to a px `width`
 * (which acts as a minimum there), and never over the column's ceiling (`cap`). `fill` means
 * nothing before the freeze: such a column is sized by its content like one without a width.
 */
export function autoColumnFloor(c: ColumnSizing, floor: number, cap: number): number {
  const px = positive(c.width);
  return Math.round(Math.min(cap, Math.max(floor, px ?? 0)));
}

/** `width: fill`: the column takes the rest of the pane. */
export function isFillWidth(c: ColumnSizing): boolean {
  return c.width === "fill";
}

/**
 * Whether `hide_below` leaves the column out at this pane width. An unmeasured pane (`null`, or
 * 0 where nothing lays out) hides nothing, so the table renders as it did before a first measure.
 */
export function hiddenAtWidth(c: ColumnSizing, paneWidth: number | null): boolean {
  const below = positive(c.hide_below);
  return below !== undefined && paneWidth !== null && paneWidth > 0 && paneWidth < below;
}

/** Whether the column's being pinned depends on the pane's width (`pin` with a `pin_above`, Q5). */
export function pinFollowsPane(c: ColumnSizing): boolean {
  return (c.pin === "left" || c.pin === "right") && positive(c.pin_above) !== undefined;
}

/**
 * The side the column is pinned on at this pane width, `null` when it scrolls with the rest (Q5).
 * A `pin` alone holds at every width; with `pin_above` it holds only on a measured pane at least
 * that wide, so before a first measure such a column is not pinned. Its place among the columns
 * is the view's `pin` either way (`tableColumnOrder`).
 */
export function pinnedAtWidth(c: ColumnSizing, paneWidth: number | null): "left" | "right" | null {
  if (c.pin !== "left" && c.pin !== "right") return null;
  const above = positive(c.pin_above);
  return above === undefined || (paneWidth !== null && paneWidth >= above) ? c.pin : null;
}

/**
 * Which columns the table shows (J4): column id → shown. A column is left out while `hide_below`
 * drops it at this pane width, or when a person hid it (`hidden`), unless its `hideable` is
 * `false`. The table hands the map to its column model, so the header, the cells, the widths
 * (`layoutColumnWidths` gets the shown ones only) and every `colSpan` follow it.
 */
export function visibleColumns(
  columns: readonly { id: string; config: ColumnSizing & { hideable?: unknown } }[],
  paneWidth: number | null,
  hidden?: readonly string[] | undefined,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const set = new Set(hidden ?? []);
  for (const c of columns) {
    const hiddenByPerson = set.has(c.id) && c.config.hideable !== false;
    out[c.id] = !hiddenByPerson && !hiddenAtWidth(c.config, paneWidth);
  }
  return out;
}

export interface LayoutInput {
  id: string;
  config: ColumnSizing;
}

export interface LayoutOptions {
  /** The pane's inner width in px (`clientWidth` of the scroll box); `null` before a measure. */
  paneWidth: number | null;
  /** Width taken by columns that are not view columns (checkbox, actions, add-column). */
  reserved: number;
  /** The view's `default_column_width`: a column without a width, and a fill column's floor. */
  defaultWidth: number;
  /**
   * Widths a person dragged columns to (TCK6Y3UJTW), by column id: such a column is a fixed one
   * of that width, also when the view says `fill`, and the other `fill` columns share the rest.
   */
  manual?: Readonly<Record<string, number>> | undefined;
  /** Each manual width is held within its column's bounds here (`max` may be `Infinity`). */
  bounds?: Readonly<Record<string, { min: number; max: number }>> | undefined;
}

/** A column's manual width, held within its bounds, in whole px; `undefined` when it has none. */
function manualWidth(id: string, opts: LayoutOptions): number | undefined {
  const w = positive(opts.manual?.[id]);
  if (w === undefined) return undefined;
  const b = opts.bounds?.[id];
  return Math.round(b ? Math.min(b.max, Math.max(b.min, w)) : w);
}

/**
 * The width in whole px of every column. A fixed column gets its `width` (else the default). The
 * pane's free width is shared among the `fill` columns by `grow`; one whose share would be under
 * its `min_width` gets the floor (one over its `max_width`, the cap) and the rest is shared again
 * among the others. Without a measured pane a fill column is its floor. Shares are rounded down,
 * so the columns never add up to more than the pane and no sideways scrollbar appears for a
 * fraction of a pixel. A manual width (`opts.manual`) goes first: the column is fixed at it,
 * whatever the view says. A column's `max_width` (J5) caps every width it gets.
 */
export function layoutColumnWidths(
  columns: readonly LayoutInput[],
  opts: LayoutOptions,
): Record<string, number> {
  const out: Record<string, number> = {};
  const fills: { id: string; grow: number; min: number; max: number }[] = [];
  let fixed = 0;
  for (const c of columns) {
    const cap = columnCap(c.config);
    const manual = manualWidth(c.id, opts);
    if (manual !== undefined) {
      const w = Math.min(cap, manual);
      out[c.id] = w;
      fixed += w;
      continue;
    }
    if (isFillWidth(c.config)) {
      const min = Math.min(cap, positive(c.config.min_width) ?? opts.defaultWidth);
      fills.push({ id: c.id, grow: positive(c.config.grow) ?? 1, min, max: cap });
      continue;
    }
    const w = Math.min(cap, positive(c.config.width) ?? opts.defaultWidth);
    out[c.id] = w;
    fixed += w;
  }
  if (fills.length === 0) return out;

  let free = opts.paneWidth && opts.paneWidth > 0 ? opts.paneWidth - opts.reserved - fixed : 0;
  let open = fills;
  // Water-filling: pin each column whose share falls under its floor, then share the rest again;
  // then the same for a share over a cap (J5). The floors go first, so a cap never takes width a
  // floor needs.
  for (;;) {
    const grow = open.reduce((sum, f) => sum + f.grow, 0);
    const share = (f: (typeof open)[number]) => (free * f.grow) / grow;
    let clamped = open.filter((f) => share(f) < f.min);
    let at: (f: (typeof open)[number]) => number = (f) => f.min;
    if (clamped.length === 0) {
      clamped = open.filter((f) => share(f) > f.max);
      at = (f) => f.max;
    }
    if (clamped.length === 0) {
      for (const f of open) out[f.id] = Math.max(f.min, Math.floor(share(f)));
      break;
    }
    for (const f of clamped) {
      out[f.id] = at(f);
      free -= at(f);
    }
    open = open.filter((f) => !clamped.includes(f));
    if (open.length === 0) break;
  }
  return out;
}

/**
 * The inner width of the table's pane (`clientWidth` of the element: no border, no vertical
 * scrollbar), kept current by a ResizeObserver. `null` until measured, and where there is no
 * ResizeObserver or the element has no layout (0, as in jsdom). Off: no observer, `null`.
 */
export function usePaneWidth(ref: RefObject<HTMLElement | null>, on: boolean): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) {
      setWidth(null);
      return;
    }
    const measure = () => {
      const w = el.clientWidth;
      setWidth(w > 0 ? w : null);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, on]);
  return width;
}
