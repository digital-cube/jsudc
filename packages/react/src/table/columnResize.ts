// Resizing a table's columns by hand (TCK6Y3UJTW): the effective settings of the table and of
// each column, and the widths a person dragged, kept per collection. The view's `column_resize`
// and a column's `resizable` are read loosely, as `ColumnSizing` is, so the table works against
// a server on an older `@jsudc/core` that sends neither: absent means the defaults, on.
import { useCallback, useState } from "react";
import { storage } from "../lib/storage.js";

/** The table-level settings: the view's `column_resize` block, every key filled. */
export interface ColumnResizeOptions {
  /** `false`: no column has a handle, unless it sets `resizable: true`. */
  enabled: boolean;
  /** The floor of a drag, in px, for a column without a `min_width` of its own. */
  min_width: number;
  /** The ceiling of a drag, in px; `null`: none. */
  max_width: number | null;
  /** `local`: the widths are kept through `UdcStorage` per collection; `none`: component state. */
  persist: "local" | "none";
  /** Pixels per Left / Right key press on a focused handle. */
  keyboard_step: number;
  /** A double click (or Enter) on a handle drops the dragged width. */
  reset_on_double_click: boolean;
}

/**
 * `UdcDataView`'s and `TableRenderer`'s `columnResize`: laid over the view's `column_resize`,
 * the host's word winning. `false` turns resizing off for every column, whatever the view says.
 */
export type ColumnResizeProp = false | Partial<ColumnResizeOptions>;

/** The defaults: what a view without `column_resize` gets. Same as `@jsudc/core`'s. */
export const DEFAULT_COLUMN_RESIZE: Readonly<ColumnResizeOptions> = Object.freeze({
  enabled: true,
  min_width: 60,
  max_width: 800,
  persist: "local",
  keyboard_step: 16,
  reset_on_double_click: true,
});

const positive = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;

const record = (x: unknown): Record<string, unknown> | undefined =>
  typeof x === "object" && x !== null && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : undefined;

/** One block (the view's, or the host's prop) over `base`; ill-formed keys are ignored. */
function overlay(base: ColumnResizeOptions, block: unknown): ColumnResizeOptions {
  if (block === false) return { ...base, enabled: false };
  if (block === true) return { ...base, enabled: true };
  const b = record(block);
  if (!b) return base;
  const next = { ...base };
  if (typeof b.enabled === "boolean") next.enabled = b.enabled;
  const min = positive(b.min_width);
  if (min !== undefined) next.min_width = min;
  if (b.max_width === null) next.max_width = null;
  else {
    const max = positive(b.max_width);
    if (max !== undefined) next.max_width = max;
  }
  if (b.persist === "local" || b.persist === "none") next.persist = b.persist;
  const step = positive(b.keyboard_step);
  if (step !== undefined) next.keyboard_step = step;
  if (typeof b.reset_on_double_click === "boolean")
    next.reset_on_double_click = b.reset_on_double_click;
  return next;
}

/**
 * The table's settings: the defaults, then the view's `column_resize` (a block, `false` or
 * `true`), then the host's `columnResize` prop.
 */
export function resolveTableResize(
  viewBlock: unknown,
  prop?: ColumnResizeProp | undefined,
): ColumnResizeOptions {
  const fromView = overlay({ ...DEFAULT_COLUMN_RESIZE }, viewBlock);
  return prop === undefined ? fromView : overlay(fromView, prop);
}

/** The keys of a column config that resizing reads, as they may arrive from any server. */
export interface ColumnResizeKeys {
  resizable?: unknown;
  min_width?: unknown;
}

/** One column's handle: whether it has one, and the bounds of a drag. */
export interface ColumnResizeBounds {
  resizable: boolean;
  /** The floor: the column's `min_width`, else the table's. */
  min: number;
  /** The ceiling, never under the floor; `Infinity` when there is none. */
  max: number;
}

/**
 * A column's handle under the table's settings. The column's `resizable` wins both ways; the
 * host's `columnResize: false` (`hostOff`) turns every handle off all the same, since the host
 * decides in code.
 */
export function columnResizeBounds(
  table: ColumnResizeOptions,
  column: ColumnResizeKeys,
  hostOff = false,
): ColumnResizeBounds {
  const min = positive(column.min_width) ?? table.min_width;
  const own = typeof column.resizable === "boolean" ? column.resizable : undefined;
  return {
    resizable: !hostOff && (own ?? table.enabled),
    min,
    max: table.max_width === null ? Number.POSITIVE_INFINITY : Math.max(table.max_width, min),
  };
}

/** A width held within a column's bounds, in whole px. */
export function clampColumnWidth(width: number, bounds: Pick<ColumnResizeBounds, "min" | "max">) {
  return Math.round(Math.min(bounds.max, Math.max(bounds.min, width)));
}

/** The `UdcStorage` key of a collection's dragged widths. */
export const columnWidthsStorageKey = (collection: string) => `udc:table:widths:${collection}`;

/** The widths kept for a collection: `{}` when none are stored or they do not parse. */
export function loadColumnWidths(collection: string): Record<string, number> {
  const raw = storage.get(columnWidthsStorageKey(collection));
  if (!raw) return {};
  try {
    const v = record(JSON.parse(raw)) ?? {};
    const out: Record<string, number> = {};
    for (const [id, w] of Object.entries(v)) {
      const n = positive(w);
      if (n !== undefined) out[id] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveColumnWidths(collection: string, widths: Record<string, number>): void {
  storage.set(columnWidthsStorageKey(collection), JSON.stringify(widths));
}

/**
 * The widths that apply now: a kept width of a column that is gone or no longer resizable is
 * left out, and the others are clamped to their column's current bounds.
 */
export function appliedColumnWidths(
  widths: Readonly<Record<string, number>>,
  bounds: Readonly<Record<string, ColumnResizeBounds>>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, w] of Object.entries(widths)) {
    const b = bounds[id];
    if (b?.resizable) out[id] = clampColumnWidth(w, b);
  }
  return out;
}

export interface ColumnWidthsState {
  /** The dragged widths (also those of columns that are gone; `appliedColumnWidths` drops them). */
  widths: Record<string, number>;
  /** Keep a column's width (`null`: drop it, the view lays the column out again). */
  setWidth: (id: string, width: number | null) => void;
}

/**
 * The dragged widths of a collection's table. `local`: read from `UdcStorage` on mount and
 * written on every change; `none`: in this component's state only.
 */
export function useColumnWidths(collection: string, persist: "local" | "none"): ColumnWidthsState {
  const [state, setState] = useState(() => ({
    collection,
    widths: persist === "local" ? loadColumnWidths(collection) : {},
  }));
  // Another collection in the same table (a host that swaps it): its own widths.
  let current = state;
  if (state.collection !== collection) {
    current = { collection, widths: persist === "local" ? loadColumnWidths(collection) : {} };
    setState(current);
  }
  const setWidth = useCallback(
    (id: string, width: number | null) => {
      setState((prev) => {
        const widths = { ...prev.widths };
        if (width === null) delete widths[id];
        else widths[id] = width;
        if (persist === "local") saveColumnWidths(prev.collection, widths);
        return { ...prev, widths };
      });
    },
    [persist],
  );
  return { widths: current.widths, setWidth };
}
