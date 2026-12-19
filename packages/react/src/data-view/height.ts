// N11 (0.22.0): `UdcDataView height="content"` and `maxRows`, the parts with no DOM. No JSX.

/**
 * Where a data view's height comes from: `"fill"` its parent's (the default), `"content"` what
 * it shows (a list inside a page that scrolls as a whole).
 */
export type DataViewHeight = "fill" | "content";

/** `maxRows` as the table reads it: a whole number of at least 1, or none. */
export function resolveMaxRows(maxRows: number | undefined): number | undefined {
  if (typeof maxRows !== "number" || Number.isNaN(maxRows)) return undefined;
  if (maxRows === Number.POSITIVE_INFINITY) return undefined;
  return Math.max(1, Math.floor(maxRows));
}

/** What the table's scroller measures, in px, for `contentMaxHeight`. */
export interface ContentMetrics {
  /** The table's header row (`thead`), 0 when none is laid out. */
  header: number;
  /** One body row as drawn (borders included), else the row height in force. */
  row: number;
  /** The scroller's horizontal scrollbar, 0 when it has none (or it overlays). */
  scrollbar: number;
}

/**
 * The table scroller's `max-height` under `height="content"`: its header row, `maxRows` rows and
 * a horizontal scrollbar when one takes room, so exactly `maxRows` rows show with no inner
 * scroll. `undefined` (no cap) without `maxRows`.
 */
export function contentMaxHeight(
  maxRows: number | undefined,
  m: ContentMetrics,
): number | undefined {
  const n = resolveMaxRows(maxRows);
  if (n === undefined) return undefined;
  const px = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  return Math.ceil(px(m.header) + n * px(m.row) + px(m.scrollbar));
}

/**
 * The skeleton rows the table draws while its first page loads: `fallback` under `"fill"`;
 * under `"content"` no more than the page holds nor than `maxRows`, so the view does not jump
 * when the rows arrive.
 */
export function contentSkeletonRows(
  height: DataViewHeight | undefined,
  maxRows: number | undefined,
  limit: number,
  fallback: number,
): number {
  if (height !== "content") return fallback;
  const cap = resolveMaxRows(maxRows);
  const page = limit > 0 ? Math.floor(limit) : fallback;
  return Math.max(1, Math.min(fallback, page, cap ?? fallback));
}
