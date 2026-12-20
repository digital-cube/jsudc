// The table's header and cell tokens, and its two drawing options (J3).
//
// Tokens: CSS variables a host sets once, beside its colour tokens, to give the table the
// header and the cell padding of its design. Each is read with today's value as its fallback,
// so nothing changes until one is set; tokens.css lists them, the README has the table
// ("Table tokens"). They are read where the table draws: every header cell (view columns,
// pinned ones, the select, actions, `+` and filler cells), the schema-edit menu's fade, the
// body and skeleton cells. Column widths do not depend on the padding: the table lays out
// with `table-layout: fixed` and the padding sits inside each column's width.
//
// Options: the view's `sort_indicator`, `column_dividers` and `required_markers` (M6), read
// loosely (a server on an older `@jsudc/core` sends none: absent means today's look), under
// the host's `sortIndicator` / `columnDividers` / `requiredMarkers` props.
// No `cn` here: the headless entry re-exports this module and needs no tailwind-merge.
const join = (...parts: string[]) => parts.join(" ");

/** The ground of every header cell: `--udc-table-header-bg`, by default `--muted`. */
export const HEADER_BG = "udc:bg-[color:var(--udc-table-header-bg,var(--muted))]";

/**
 * What every header cell shares: the height (36 px), the ground and the line under it
 * (`1px solid var(--border)`, drawn as a border; `--udc-table-header-shadow` adds a box shadow,
 * e.g. an inset line in place of the border).
 */
export const HEADER_CELL = join(
  "udc:h-[var(--udc-table-header-height,2.25rem)]",
  HEADER_BG,
  "udc:[border-bottom:var(--udc-table-header-line,1px_solid_var(--border))]",
  "udc:[box-shadow:var(--udc-table-header-shadow,none)]",
);

/** A view column's header text: 12 px, weight 500, `--muted-foreground`. */
export const HEADER_TEXT = join(
  "udc:text-xs",
  "udc:font-[number:var(--udc-table-header-weight,500)]",
  "udc:text-[color:var(--udc-table-header-color,var(--muted-foreground))]",
);

/** The left / right padding of a header label and of a body cell: 12 px. */
export const CELL_PX = "udc:px-[var(--udc-table-cell-px,0.75rem)]";

/** The ↑ / ↓ of the sorted column: `--udc-table-sort-color`, by default `--primary`. */
export const SORT_COLOR = "udc:text-[color:var(--udc-table-sort-color,var(--primary))]";

/**
 * The ↕ of a sortable column that is not sorted. `sorted` and `user`: hidden until the header
 * cell is hovered. `always`: dimmed at rest (`--udc-table-sort-rest-opacity`, 0.4). All 0.6 on
 * hover.
 */
export function sortRestClass(mode: SortIndicatorMode): string {
  return mode === "always"
    ? "udc:opacity-[var(--udc-table-sort-rest-opacity,0.4)] udc:group-hover/th:opacity-60"
    : "udc:opacity-0 udc:group-hover/th:opacity-60";
}

/**
 * The ↑ / ↓ of a sorted column. Marked (every mode but `user` on the default sort): shown at
 * rest. Unmarked: hidden until the header cell is hovered, then shown in full.
 */
export function sortedClass(marked: boolean): string {
  return marked ? "udc:opacity-100" : "udc:opacity-0 udc:group-hover/th:opacity-100";
}

/**
 * `always`: a sortable column's ↕ shows at rest; `sorted` (the default): on hover only, the sorted
 * column's ↑ / ↓ always. `user` (P10, 0.24.0): as `sorted`, but the sorted column is marked at
 * rest only while the sort is not the default (`sortMarked`).
 */
export type SortIndicatorMode = "always" | "sorted" | "user";

/** The same keys in the same order, a missing `dir` read as `asc`. */
function sameSort(
  a: readonly { field: string; dir?: string | undefined }[],
  b: readonly { field: string; dir?: string | undefined }[],
): boolean {
  return (
    a.length === b.length &&
    a.every((k, i) => k.field === b[i]?.field && (k.dir ?? "asc") === (b[i]?.dir ?? "asc"))
  );
}

/**
 * P10: whether the sorted columns wear their ↑ / ↓ at rest. Always, but under `user` while the
 * sort is the default one (the rows' order before the user picked one): then no column is marked
 * at rest. `aria-sort` does not follow this; it says the order in every mode.
 */
export function sortMarked(
  mode: SortIndicatorMode,
  sort: readonly { field: string; dir?: string | undefined }[],
  defaultSort: readonly { field: string; dir?: string | undefined }[],
): boolean {
  return mode !== "user" || !sameSort(sort, defaultSort);
}

/** The header's drawing options, every key filled. */
export interface TableHeaderOptions {
  sortIndicator: SortIndicatorMode;
  columnDividers: boolean;
  /** The red `*` after the label of a required field's column (M6); `true` by default. */
  requiredMarkers: boolean;
}

/** What a view without the header's keys gets. Same as `@jsudc/core`'s. */
export const DEFAULT_TABLE_HEADER: Readonly<TableHeaderOptions> = Object.freeze({
  sortIndicator: "sorted",
  columnDividers: false,
  requiredMarkers: true,
});

const mode = (v: unknown): SortIndicatorMode | undefined =>
  v === "always" || v === "sorted" || v === "user" ? v : undefined;

const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

/**
 * The header's options: the defaults, then the view's `sort_indicator` / `column_dividers` /
 * `required_markers` (ill-formed values are ignored), then the host's props.
 */
export function resolveTableHeader(
  view: { sort_indicator?: unknown; column_dividers?: unknown; required_markers?: unknown },
  props: {
    sortIndicator?: SortIndicatorMode | undefined;
    columnDividers?: boolean | undefined;
    requiredMarkers?: boolean | undefined;
  } = {},
): TableHeaderOptions {
  return {
    sortIndicator:
      mode(props.sortIndicator) ?? mode(view.sort_indicator) ?? DEFAULT_TABLE_HEADER.sortIndicator,
    columnDividers:
      bool(props.columnDividers) ??
      bool(view.column_dividers) ??
      DEFAULT_TABLE_HEADER.columnDividers,
    requiredMarkers:
      bool(props.requiredMarkers) ??
      bool(view.required_markers) ??
      DEFAULT_TABLE_HEADER.requiredMarkers,
  };
}
