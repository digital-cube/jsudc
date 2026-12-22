// The table's columns against the measured pane (spec 2026-11-30 §5.4): which columns show, how
// wide each is and which stay pinned. The keys and the arithmetic are the web's (`hiddenAtWidth`,
// `layoutColumnWidths` of headless: `width`, `fill`, `grow`, `min_width`, `hide_below`,
// `default_column_width`); px are read as dp. One native addition: on a phone the pinned columns
// may not take the pane. Their widths together are held to `PIN_SHARE` of it, the widest giving
// way first down to `PIN_FLOOR`; a pinned column that still does not fit scrolls with the rest.
// A column's `pin_above` (Q5) comes before that: under it the column is not pinned at all.
import {
  type ColumnConfig,
  type DescribeResponse,
  type FieldDef,
  resolveTableRowHeight,
} from "@jsudc/core";
import {
  type ColumnSizing,
  columnHiddenByDefault,
  hiddenAtWidth,
  layoutColumnWidths,
  pinnedAtWidth,
  resolveTableColumnVisibility,
} from "@jsudc/react/headless";

/** What share of the pane the pinned columns may take together. */
export const PIN_SHARE = 0.6;
/** The narrowest a pinned column is made to fit `PIN_SHARE`, dp. */
export const PIN_FLOOR = 88;
/**
 * A row's height when the view sets no `row_height`, dp (a touch target, §7.4). A shown column's
 * `row_height` (J7) raises it.
 */
export const DEFAULT_ROW_HEIGHT = 44;

/** One column as the table draws it. */
export interface TableColumn {
  /** `config.id ?? config.field`. */
  id: string;
  field: string;
  config: ColumnConfig;
  def: FieldDef | undefined;
  /** Whole dp. */
  width: number;
}

/** The columns in their three groups, left to right. */
export interface TableLayout {
  left: TableColumn[];
  center: TableColumn[];
  right: TableColumn[];
  /** Width of the pinned-left group, of the pinned-right group, of every column. */
  leftWidth: number;
  rightWidth: number;
  totalWidth: number;
  rowHeight: number;
}

/**
 * A column's sizing keys. The web's column `max_width` (J5, 0.19.0) is accepted and ignored here,
 * as is `column_resize.layout`: the native table keeps its own widths.
 */
const sizing = (c: ColumnConfig): ColumnSizing & ColumnConfig => {
  if ((c as { max_width?: unknown }).max_width === undefined)
    return c as ColumnSizing & ColumnConfig;
  const { max_width: _web, ...rest } = c as ColumnConfig & { max_width?: unknown };
  return rest as ColumnSizing & ColumnConfig;
};
const idOf = (c: ColumnConfig) => c.id ?? c.field;

/**
 * The view's columns laid out for a pane `paneWidth` dp wide (`null` before the first measure:
 * nothing is hidden and a `fill` column is its floor). Soft-deleted fields and `hidden: true`
 * columns are left out; `hide_below` drops a column on a narrower pane. While the view's
 * `column_visibility` is on (J4), a `hidden_by_default` column is left out as well: native has no
 * columns menu (yet), so it stays out; `hideable: false` keeps a column in, as on the web.
 * A column whose `pin_above` is over the pane's width (or before a measure) is in `center`, first
 * there for a `pin: left` and last for a `pin: right`, at its own width.
 */
export function tableLayout(
  describe: Pick<DescribeResponse, "view" | "schema">,
  paneWidth: number | null,
  /** Width the renderer keeps for itself (the "⋮" column), dp; `fill` columns leave it free. */
  reserved = 0,
): TableLayout {
  const { view, schema } = describe;
  const defaultWidth = view.default_column_width ?? 160;
  const hiding = resolveTableColumnVisibility(
    (view as { column_visibility?: unknown }).column_visibility,
  ).enabled;
  const shown = view.columns.filter(
    (c) =>
      schema.fields[c.field]?.deleted !== true &&
      (c as { hidden?: unknown }).hidden !== true &&
      !(hiding && columnHiddenByDefault(c)) &&
      !hiddenAtWidth(sizing(c), paneWidth),
  );
  const first = layoutColumnWidths(
    shown.map((c) => ({ id: idOf(c), config: sizing(c) })),
    { paneWidth, reserved, defaultWidth },
  );

  // The pinned columns, held to their share of the pane.
  const sideOf = (c: ColumnConfig) => pinnedAtWidth(sizing(c), paneWidth);
  const pinned = shown.filter((c) => sideOf(c) !== null);
  const fitted = fitPinned(
    pinned.map((c) => ({ id: idOf(c), width: first[idOf(c)] ?? defaultWidth })),
    paneWidth,
  );
  // A pinned `fill` column becomes fixed at its fitted width; the free width is shared again.
  const widths = layoutColumnWidths(
    shown.map((c) => {
      const w = fitted.widths[idOf(c)];
      return { id: idOf(c), config: w === undefined ? sizing(c) : { width: w } };
    }),
    { paneWidth, reserved, defaultWidth },
  );

  const col = (c: ColumnConfig): TableColumn => ({
    id: idOf(c),
    field: c.field,
    config: c,
    def: schema.fields[c.field],
    width: widths[idOf(c)] ?? defaultWidth,
  });
  const stays = (c: ColumnConfig) => !fitted.unpinned.has(idOf(c));
  const left = shown.filter((c) => sideOf(c) === "left" && stays(c)).map(col);
  const right = shown.filter((c) => sideOf(c) === "right" && stays(c)).map(col);
  // Q5: let go by its `pin_above`, a column keeps its place at the group's end.
  const letGo = (side: "left" | "right") =>
    shown.filter((c) => c.pin === side && sideOf(c) === null);
  const [leading, trailing] = [letGo("left"), letGo("right")];
  const rest = shown.filter(
    (c) => !(sideOf(c) !== null && stays(c)) && !leading.includes(c) && !trailing.includes(c),
  );
  const center = [...leading, ...rest, ...trailing].map(col);
  const sum = (cs: TableColumn[]) => cs.reduce((s, c) => s + c.width, 0);
  // J7 (0.19.0): the tallest of the view's row height and that of every column shown.
  const rowHeight = resolveTableRowHeight(
    typeof view.row_height === "number" && view.row_height > 0
      ? view.row_height
      : DEFAULT_ROW_HEIGHT,
    shown,
  );
  return {
    left,
    center,
    right,
    leftWidth: sum(left),
    rightWidth: sum(right),
    totalWidth: sum(left) + sum(center) + sum(right),
    rowHeight,
  };
}

/**
 * The pinned columns' widths held to `PIN_SHARE` of the pane: the widest gives way first, none
 * below `PIN_FLOOR` (nor below its own width when that is narrower). When the floors alone are
 * over the budget, the last pinned columns are unpinned until the rest fits. An unmeasured pane
 * changes nothing.
 */
export function fitPinned(
  pinned: readonly { id: string; width: number }[],
  paneWidth: number | null,
): { widths: Record<string, number>; unpinned: Set<string> } {
  const widths: Record<string, number> = {};
  const unpinned = new Set<string>();
  for (const p of pinned) widths[p.id] = p.width;
  if (!paneWidth || paneWidth <= 0 || pinned.length === 0) return { widths, unpinned };
  const budget = Math.floor(paneWidth * PIN_SHARE);
  const floorOf = (p: { width: number }) => Math.min(p.width, PIN_FLOOR);

  let keep = [...pinned];
  while (keep.length > 0 && keep.reduce((s, p) => s + floorOf(p), 0) > budget) {
    const last = keep.at(-1) as { id: string; width: number };
    unpinned.add(last.id);
    keep = keep.slice(0, -1);
  }
  // Shave the widest down, a level at a time, until the group fits.
  let over = keep.reduce((s, p) => s + p.width, 0) - budget;
  const cur = new Map(keep.map((p) => [p.id, p.width]));
  while (over > 0) {
    const open = keep.filter((p) => (cur.get(p.id) ?? 0) > floorOf(p));
    if (open.length === 0) break;
    const top = Math.max(...open.map((p) => cur.get(p.id) ?? 0));
    const atTop = open.filter((p) => cur.get(p.id) === top);
    const below = Math.max(
      ...open.filter((p) => (cur.get(p.id) ?? 0) < top).map((p) => cur.get(p.id) ?? 0),
      ...atTop.map(floorOf),
    );
    const step = Math.min(top - below, Math.ceil(over / atTop.length));
    for (const p of atTop) cur.set(p.id, top - step);
    over -= step * atTop.length;
  }
  for (const p of keep) widths[p.id] = cur.get(p.id) ?? p.width;
  for (const id of unpinned) delete widths[id];
  return { widths, unpinned };
}
