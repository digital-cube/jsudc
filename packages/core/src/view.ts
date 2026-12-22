import { z } from "zod";
import { CalendarOptionsSchema } from "./calendar.js";
import { ChartOptionsSchema } from "./chart.js";
import { FilterNodeSchema, FilterOpSchema } from "./filter.js";
import { KanbanOptionsSchema } from "./kanban.js";
import { MapOptionsSchema } from "./map.js";
import { PlannerOptionsSchema } from "./planner.js";
import { SortKeySchema } from "./query.js";
import { FieldNameSchema, type SchemaDoc } from "./schema.js";
import { TreeOptionsSchema } from "./tree.js";

// Every block is loose: dclabs views carry renderer-specific option blocks
// and keys jsudc does not read yet, and they must parse without edits.

/**
 * The renderer names jsudc knows. `available_renderers` stays an open list:
 * an unknown name parses, and the UI shows its tab disabled.
 */
export const RENDERER_NAMES = [
  "table",
  "cards",
  "kanban",
  "calendar",
  "tree",
  "map",
  "chart",
  "planner",
] as const;
export type RendererName = (typeof RENDERER_NAMES)[number];

export function isRendererName(name: unknown): name is RendererName {
  return (RENDERER_NAMES as readonly unknown[]).includes(name);
}

export const COLUMN_COLORS = [
  "default",
  "accent",
  "success",
  "warning",
  "danger",
  "info",
  "muted",
] as const;

export const ColumnColorSchema = z.enum(COLUMN_COLORS);
export type ColumnColor = z.infer<typeof ColumnColorSchema>;

/** A column `width` that takes the rest of the table's width (0.6.0). */
export const COLUMN_WIDTH_FILL = "fill" as const;

/** When a `datetime` column writes its zone's offset after the wall time (0.13.0). */
export const DATETIME_OFFSET_MODES = ["ambiguous", "always", "never"] as const;
export const DatetimeOffsetSchema = z.enum(DATETIME_OFFSET_MODES);
export type DatetimeOffset = z.infer<typeof DatetimeOffsetSchema>;

/**
 * One rule of a `row_color` (or a column's `cell_color`): it matches the field's value by `value`
 * (equality), by `min` / `max` (an inclusive numeric range), or is the `else` rule taken when
 * none of the others matched; it gives `color` / `bg` (tone names).
 */
export const RowColorRuleSchema = z.looseObject({
  value: z.unknown().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  else: z.boolean().optional(),
  color: ColumnColorSchema.optional(),
  bg: ColumnColorSchema.optional(),
});

/**
 * Tones by a rule on one field of the row: the view's `row_color` (the whole row) and a
 * column's `cell_color` (N10, one cell) share this shape. The first matching rule wins.
 */
export const RowColorConfigSchema = z.looseObject({
  apply: z.boolean().optional(),
  field: z.string().min(1),
  rules: z.array(RowColorRuleSchema),
});

export type RowColorConfig = z.infer<typeof RowColorConfigSchema>;
/** A column's `cell_color` (N10): the shape of `row_color`, `RowColorConfig` by another name. */
export type CellColorConfig = RowColorConfig;

export const ColumnConfigSchema = z
  .looseObject({
    field: z.string().min(1),
    /** Column identity when one field backs two columns; defaults to `field`. */
    id: z.string().min(1).optional(),
    pin: z.enum(["left", "right"]).nullable().optional(),
    /**
     * The column is pinned (on its `pin` side) only while the table's own width
     * (its pane, not the window) is at least this many pixels (Q5, 0.25.0);
     * under it the column stands in the same place and scrolls with the rest.
     * Without `pin` it does nothing. Absent: pinned at every width.
     */
    pin_above: z.number().positive().optional(),
    editable: z.boolean().optional(),
    /**
     * Pixels, or `fill` (0.6.0): the column takes what the table's pane has left
     * after the fixed columns, never less than `min_width`. Several `fill`
     * columns share it by `grow`. Absent: the view's `default_column_width`.
     */
    width: z.union([z.number().positive(), z.literal(COLUMN_WIDTH_FILL)]).optional(),
    /**
     * A `fill` column's share of the free width against the other `fill`
     * columns (0.6.0); default 1. Only with `width: fill`.
     */
    grow: z.number().positive().optional(),
    /**
     * The narrowest a `fill` column gets (0.6.0), in pixels; below it the table
     * scrolls sideways. Default: the view's `default_column_width`. Only with
     * `width: fill`.
     */
    min_width: z.number().positive().optional(),
    /**
     * The column is left out while the table's own width (its pane, not the
     * window) is under this many pixels (0.6.0), so a narrow pane drops the
     * columns it has no room for instead of scrolling sideways.
     */
    hide_below: z.number().positive().optional(),
    /**
     * Open: `text | number_format | bool | date | datetime | bytes | badge |
     * icon | sparkline | heading_glyph`. `number_format` takes
     * `render_options {precision (or decimals), suffix}`; `bytes` reads a
     * number as a size (`1.2 KB`); `badge` draws a pill whose tone is
     * `render_options.map[value]` (else `render_options.default`);
     * `sparkline` draws a number array as a line (`render_options {width,
     * height}`); `heading_glyph` an arrow turned by degrees from north.
     */
    render: z.string().optional(),
    render_options: z.record(z.string(), z.unknown()).optional(),
    align: z.enum(["left", "right", "center"]).optional(),
    /**
     * Open: `titlecase`, `truncate:N`, `date_format:PATTERN` ([the tokens](/concepts/i18n/#date-and-datetime-patterns); it wins over the app's `dateFormat` / `dateTimeFormat`), or a pipeline of them.
     */
    transform: z.union([z.string(), z.array(z.string())]).optional(),
    color: ColumnColorSchema.optional(),
    bg: ColumnColorSchema.optional(),
    /**
     * One cell tinted by a rule on its row's data (N10): the shape of the view's `row_color`
     * (`{ apply?, field, rules }`), whose first matching rule's `color` / `bg` go on this
     * column's cell of that row, edge to edge. `field` is any field of the row, this column's
     * own included. Most specific wins: `cell_color` over the column's `color` / `bg`, over
     * `row_color`. Drawn by the table renderer only.
     */
    cell_color: RowColorConfigSchema.optional(),
    /**
     * `true`: the field is not a column (0.6.0). It stays in the schema, the
     * rows (so a cell reads it from `CellProps.row`), the filter builder and
     * search; `describe` leaves the column out of `view.columns`, so no
     * renderer shows it and it is not a cards' default title. Listing a field
     * as hidden also keeps `describe` from adding its default column. Not to be
     * confused with a row scope's hidden fields, which leave the schema too.
     */
    hidden: z.boolean().optional(),
    /**
     * `false`: the column's header is not a sort button, even when the source
     * sorts on the field (0.6.0). It cannot make a field sortable that the
     * source does not sort (`describe.sortable`); the server does not read it.
     */
    sortable: z.boolean().optional(),
    /**
     * Whether a `datetime` value shows its zone's offset after the wall time
     * (`31 Oct 2027, 02:30 UTC+2`) (0.13.0). `ambiguous` (the default): only
     * when the wall time occurs twice in the display zone, on the night the
     * clocks go back; `always`; `never`.
     */
    datetime_offset: DatetimeOffsetSchema.optional(),
    /**
     * Whether a person may resize this column by dragging its header's edge
     * (0.16.0). Absent: the table's `column_resize.enabled`. Set, it wins both
     * ways: `false` gives the column no handle on a table that resizes, `true`
     * gives it one on a table with `column_resize.enabled: false`.
     */
    resizable: z.boolean().optional(),
    /**
     * `false`: the person cannot hide this column at run time (J4, 0.19.0): the columns menu
     * shows it ticked and disabled, and an id in the host's `hiddenColumns` or in the stored
     * choice is ignored. Absent: `true`. Only read while the table's `column_visibility` is on.
     */
    hideable: z.boolean().optional(),
    /**
     * `true`: the column is hidden until the person shows it from the columns menu (J4,
     * 0.19.0); a stored choice wins. Only read while the table's `column_visibility` is on;
     * unlike `hidden`, the column stays a column (in `view.columns`, in the menu).
     */
    hidden_by_default: z.boolean().optional(),
    /**
     * The table's rows are at least this many pixels high while this column is drawn (J7,
     * 0.19.0): the row height is the largest of the view's `row_height` (or the renderer's
     * default) and the `row_height` of every column shown now, so hiding the column (`hidden`,
     * `hide_below`, the person's columns menu) gives the rows their height back. Absent: the
     * column asks for nothing. See `resolveTableRowHeight`.
     */
    row_height: z.number().positive().optional(),
    /**
     * The widest this column gets, in px (J5, 0.19.0), in either layout of the table (see
     * `column_resize.layout`); longer content is cut with an ellipsis. A drag stops at it, and a
     * stored width over it is held to it. It lowers the column's drag floor
     * (`column_resize.min_width`) when that is wider. Independent of the table-level
     * `column_resize.max_width`, which bounds a drag of any column. Absent: no cap.
     */
    max_width: z.number().positive().optional(),
  })
  .superRefine((c, ctx) => {
    // A cap under the floor of a fill column leaves it no width to be.
    if (c.max_width !== undefined && c.min_width !== undefined && c.max_width < c.min_width) {
      ctx.addIssue({
        code: "custom",
        path: ["max_width"],
        message: `column ${c.id ?? c.field} has max_width (${c.max_width}) under its min_width (${c.min_width})`,
      });
    }
    // A px width over the cap would be cut to it all the same; say so rather than ignore it.
    if (typeof c.width === "number" && c.max_width !== undefined && c.width > c.max_width) {
      ctx.addIssue({
        code: "custom",
        path: ["width"],
        message: `column ${c.id ?? c.field} has width ${c.width} over its max_width (${c.max_width})`,
      });
    }
    // A column that may not be hidden cannot start hidden: the person could never show it.
    if (c.hidden_by_default === true && c.hideable === false) {
      ctx.addIssue({
        code: "custom",
        path: ["hidden_by_default"],
        message: `column ${c.id ?? c.field} has hidden_by_default: true and hideable: false; a column that cannot be hidden cannot start hidden`,
      });
    }
    // `grow` and `min_width` size a fill column; on a fixed width they would be silently ignored.
    if (c.width === COLUMN_WIDTH_FILL) return;
    for (const key of ["grow", "min_width"] as const) {
      if (c[key] === undefined) continue;
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${key} sizes a column with width: fill; column ${c.id ?? c.field} has ${
          c.width === undefined ? "no width" : `width: ${c.width}`
        }`,
      });
    }
  });

export type ColumnConfig = z.infer<typeof ColumnConfigSchema>;

/** Whether a column takes the rest of the table's width (`width: fill`, 0.6.0). */
export function isFillColumn(column: Pick<ColumnConfig, "width">): boolean {
  return column.width === COLUMN_WIDTH_FILL;
}

/** Where a table keeps the widths a person dragged its columns to (0.16.0). */
export const COLUMN_RESIZE_PERSIST_MODES = ["local", "none"] as const;
export const ColumnResizePersistSchema = z.enum(COLUMN_RESIZE_PERSIST_MODES);
export type ColumnResizePersist = z.infer<typeof ColumnResizePersistSchema>;

/**
 * How a table lays its columns out (J5, 0.19.0). `fixed`: by the view's widths, as before.
 * `auto`: by their content until the person first drags a handle, which freezes every drawn
 * column at the width it had and switches to `fixed`. See `ColumnResizeBlockSchema.layout`.
 */
export const COLUMN_LAYOUT_MODES = ["fixed", "auto"] as const;
export const ColumnLayoutSchema = z.enum(COLUMN_LAYOUT_MODES);
export type ColumnLayout = z.infer<typeof ColumnLayoutSchema>;

/** Every key of `column_resize` with its value when the view leaves it out (0.16.0). */
export const COLUMN_RESIZE_DEFAULTS = {
  enabled: true,
  min_width: 60,
  max_width: 800,
  persist: "local",
  keyboard_step: 16,
  reset_on_double_click: true,
} as const satisfies {
  enabled: boolean;
  min_width: number;
  max_width: number | null;
  persist: ColumnResizePersist;
  keyboard_step: number;
  reset_on_double_click: boolean;
};

/** `column_resize.layout` when the view leaves it out (J5, 0.19.0): today's fixed layout. */
export const COLUMN_LAYOUT_DEFAULT: ColumnLayout = "fixed";

const ColumnResizeBlockSchema = z
  .looseObject({
    /** `false`: no column of the table can be resized (a column's `resizable: true` still can). */
    enabled: z.boolean().default(COLUMN_RESIZE_DEFAULTS.enabled),
    /** The narrowest a drag makes a column without a `min_width` of its own, in px. */
    min_width: z.number().positive().default(COLUMN_RESIZE_DEFAULTS.min_width),
    /** The widest a drag makes a column, in px; `null`: no ceiling. */
    max_width: z.number().positive().nullable().default(COLUMN_RESIZE_DEFAULTS.max_width),
    /** `local`: the widths are kept in the browser per collection; `none`: until a reload. */
    persist: ColumnResizePersistSchema.default(COLUMN_RESIZE_DEFAULTS.persist),
    /** Pixels per Left / Right key press on a focused handle. */
    keyboard_step: z.number().positive().default(COLUMN_RESIZE_DEFAULTS.keyboard_step),
    /** A double click (or Enter) on a handle drops the dragged width: the view lays it out again. */
    reset_on_double_click: z.boolean().default(COLUMN_RESIZE_DEFAULTS.reset_on_double_click),
    /**
     * J5 (0.19.0, web only): `fixed` (absent) lays the columns out by the view's widths, as
     * before. `auto` lays them out by their content (`table-layout: auto`), the table scrolling
     * sideways when wider than its frame, until the first drag of a handle: that measures every
     * drawn column, keeps all of them at those widths and switches to `fixed`. Stored widths
     * start a reload fixed; clearing the last of them returns the table to `auto`. Optional with
     * no default, so a parsed block that does not set it carries no new key.
     */
    layout: ColumnLayoutSchema.optional(),
  })
  .superRefine((r, ctx) => {
    if (r.max_width !== null && r.max_width < r.min_width) {
      ctx.addIssue({
        code: "custom",
        path: ["max_width"],
        message: `column_resize.max_width (${r.max_width}) is under min_width (${r.min_width})`,
      });
    }
  });

/**
 * Resizing a table's columns by hand (0.16.0): a handle on the right edge of
 * each column's header. The block, with a default for every key, or `false`
 * for `{ enabled: false }` (`true`: every default). Absent from the view: the
 * defaults, so a table resizes unless the view says otherwise.
 */
export const ColumnResizeConfigSchema = z.union([
  z.boolean().transform((enabled) => ColumnResizeBlockSchema.parse({ enabled })),
  ColumnResizeBlockSchema,
]);
export type ColumnResizeConfigInput = z.input<typeof ColumnResizeConfigSchema>;
export type ColumnResizeConfig = z.output<typeof ColumnResizeConfigSchema>;

/** What resizing one column comes to: `resolveColumnResize`. */
export interface ColumnResizeSettings {
  /** Whether the column has a handle. */
  enabled: boolean;
  /** Its floor: the column's own `min_width`, else the table's `column_resize.min_width`. */
  min_width: number;
  /** Its ceiling (never under the floor); `null`: none. */
  max_width: number | null;
  persist: ColumnResizePersist;
  keyboard_step: number;
  reset_on_double_click: boolean;
  /** The table's layout (J5): `column_resize.layout`, else `fixed`. */
  layout: ColumnLayout;
}

/**
 * The effective resize settings of a table, or of one of its columns (0.16.0):
 * the view's `column_resize` over the defaults, then the column's `resizable`
 * (it wins both ways) and `min_width` (its floor when present). A ceiling under
 * the floor is raised to it.
 */
export function resolveColumnResize(
  view: { column_resize?: ColumnResizeConfigInput | undefined },
  column?: Pick<ColumnConfig, "resizable" | "min_width" | "max_width"> | undefined,
): ColumnResizeSettings {
  const raw = view.column_resize;
  const table: ColumnResizeSettings =
    raw === undefined
      ? { ...COLUMN_RESIZE_DEFAULTS, layout: COLUMN_LAYOUT_DEFAULT }
      : (() => {
          const r = ColumnResizeConfigSchema.parse(raw);
          return {
            enabled: r.enabled,
            min_width: r.min_width,
            max_width: r.max_width,
            persist: r.persist,
            keyboard_step: r.keyboard_step,
            reset_on_double_click: r.reset_on_double_click,
            layout: r.layout ?? COLUMN_LAYOUT_DEFAULT,
          };
        })();
  if (!column) return table;
  // A column's own cap (J5) lowers the table's floor and is its ceiling.
  const cap = column.max_width;
  const min =
    column.min_width ?? (cap === undefined ? table.min_width : Math.min(table.min_width, cap));
  const ceiling =
    cap === undefined
      ? table.max_width
      : table.max_width === null
        ? cap
        : Math.min(table.max_width, cap);
  return {
    ...table,
    enabled: column.resizable ?? table.enabled,
    min_width: min,
    max_width: ceiling === null ? null : Math.max(ceiling, min),
  };
}

/** Where a table keeps the columns a person hid (J4, 0.19.0). */
export const COLUMN_VISIBILITY_PERSIST_MODES = ["local", "none"] as const;
export const ColumnVisibilityPersistSchema = z.enum(COLUMN_VISIBILITY_PERSIST_MODES);
export type ColumnVisibilityPersist = z.infer<typeof ColumnVisibilityPersistSchema>;

/** Every key of `column_visibility` with its value when the view leaves it out (J4, 0.19.0). */
export const COLUMN_VISIBILITY_DEFAULTS = {
  enabled: false,
  persist: "local",
} as const satisfies { enabled: boolean; persist: ColumnVisibilityPersist };

const ColumnVisibilityBlockSchema = z.looseObject({
  /** `true`: the person may hide and show the table's columns from a "Table columns" menu. */
  enabled: z.boolean().default(COLUMN_VISIBILITY_DEFAULTS.enabled),
  /**
   * `local`: the choice is kept in the browser per collection (`udc:table:hidden:<collection>`);
   * `none`: until a reload.
   */
  persist: ColumnVisibilityPersistSchema.default(COLUMN_VISIBILITY_DEFAULTS.persist),
});

/**
 * Hiding and showing a table's columns at run time (J4, 0.19.0): a "Table columns" menu in the
 * toolbar, the choice kept per collection. The block, with a default for every key, or a
 * boolean for `{ enabled }`. Absent from the view: off, the table as before. A column's
 * `hideable: false` and `hidden_by_default: true` refine it.
 */
export const ColumnVisibilityConfigSchema = z.union([
  z.boolean().transform((enabled) => ColumnVisibilityBlockSchema.parse({ enabled })),
  ColumnVisibilityBlockSchema,
]);
export type ColumnVisibilityConfigInput = z.input<typeof ColumnVisibilityConfigSchema>;
export type ColumnVisibilityConfig = z.output<typeof ColumnVisibilityConfigSchema>;

/** A table's `column_visibility`, every key filled: `resolveColumnVisibility`. */
export interface ColumnVisibilitySettings {
  enabled: boolean;
  persist: ColumnVisibilityPersist;
}

/** The view's `column_visibility` over `COLUMN_VISIBILITY_DEFAULTS` (J4, 0.19.0). */
export function resolveColumnVisibility(view: {
  column_visibility?: ColumnVisibilityConfigInput | undefined;
}): ColumnVisibilitySettings {
  const raw = view.column_visibility;
  if (raw === undefined) return { ...COLUMN_VISIBILITY_DEFAULTS };
  const r = ColumnVisibilityConfigSchema.parse(raw);
  return { enabled: r.enabled, persist: r.persist };
}

/** Where a table keeps the column order a person arranged (Q1, 0.25.0). */
export const COLUMN_ORDER_PERSIST_MODES = ["local", "none"] as const;
export const ColumnOrderPersistSchema = z.enum(COLUMN_ORDER_PERSIST_MODES);
export type ColumnOrderPersist = z.infer<typeof ColumnOrderPersistSchema>;

/** Every key of `column_order` with its value when the view leaves it out (Q1, 0.25.0). */
export const COLUMN_ORDER_DEFAULTS = {
  enabled: false,
  persist: "local",
} as const satisfies { enabled: boolean; persist: ColumnOrderPersist };

const ColumnOrderBlockSchema = z.looseObject({
  /** `true`: the person may arrange the table's unpinned columns in an order of their own. */
  enabled: z.boolean().default(COLUMN_ORDER_DEFAULTS.enabled),
  /**
   * `local`: the order is kept in the browser per collection (`udc:table:order:<collection>`);
   * `none`: until a reload.
   */
  persist: ColumnOrderPersistSchema.default(COLUMN_ORDER_DEFAULTS.persist),
});

/**
 * A person's own order of the table's columns (Q1, 0.25.0), kept per collection. The block, with
 * a default for every key, or a boolean for `{ enabled }`. Absent from the view: off, the
 * columns in the view's order. A pinned column (`pin`) keeps its place and is never moved.
 */
export const ColumnOrderConfigSchema = z.union([
  z.boolean().transform((enabled) => ColumnOrderBlockSchema.parse({ enabled })),
  ColumnOrderBlockSchema,
]);
export type ColumnOrderConfigInput = z.input<typeof ColumnOrderConfigSchema>;
export type ColumnOrderConfig = z.output<typeof ColumnOrderConfigSchema>;

/** A table's `column_order`, every key filled: `resolveColumnOrder`. */
export interface ColumnOrderSettings {
  enabled: boolean;
  persist: ColumnOrderPersist;
}

/** The view's `column_order` over `COLUMN_ORDER_DEFAULTS` (Q1, 0.25.0). */
export function resolveColumnOrder(view: {
  column_order?: ColumnOrderConfigInput | undefined;
}): ColumnOrderSettings {
  const raw = view.column_order;
  if (raw === undefined) return { ...COLUMN_ORDER_DEFAULTS };
  const r = ColumnOrderConfigSchema.parse(raw);
  return { enabled: r.enabled, persist: r.persist };
}

/**
 * The height of a table's rows (J7, 0.19.0): the largest of `base` (the view's `row_height`, or
 * the renderer's default when the view sets none) and the `row_height` of every column in
 * `drawn`, the columns the table shows now (a renderer passes them after `hidden`, `hide_below`
 * and the person's choice have left the others out; a column with `hidden: true` is skipped
 * here too). Every row has this one height, so the windowed rows stay arithmetic. A value that
 * is not a positive finite number counts for nothing. No column with a `row_height`: `base`.
 */
export function resolveTableRowHeight(
  base: number,
  drawn: readonly { row_height?: unknown; hidden?: unknown }[],
): number {
  let h = base;
  for (const c of drawn) {
    if (c.hidden === true) continue;
    const r = c.row_height;
    if (typeof r === "number" && Number.isFinite(r) && r > h) h = r;
  }
  return h;
}

/**
 * When the table's header shows the sort icon of a sortable column that is not
 * sorted (J3, 0.16.0). `sorted` (the default): only on hover of the header
 * cell, and always on the sorted column. `always`: the ↕ icon stays visible at
 * rest, dimmed. `user` (P10, 0.24.0): as `sorted`, but the sorted column's ↑ / ↓
 * shows at rest only while the sort is not the view's `default_sort` (the user
 * chose it: a click, a restored URL or state); while the rows come in their
 * default order no column is marked at rest, the arrow shows on hover. The
 * header's `aria-sort` is the same in every mode. React Native draws no hover:
 * it accepts every mode and keeps its own header (the sorted column's arrow).
 */
export const SORT_INDICATOR_MODES = ["always", "sorted", "user"] as const;
export const SortIndicatorSchema = z.enum(SORT_INDICATOR_MODES);
export type SortIndicator = z.infer<typeof SortIndicatorSchema>;

/**
 * The table header's drawing options with their value when the view leaves
 * them out (J3, 0.16.0; `required_markers` M6, 0.21.0): today's look, no icon
 * at rest, no dividers, and the `*` after a required field's label.
 */
export const TABLE_HEADER_DEFAULTS = {
  sort_indicator: "sorted",
  column_dividers: false,
  required_markers: true,
} as const satisfies {
  sort_indicator: SortIndicator;
  column_dividers: boolean;
  required_markers: boolean;
};

/** The table header's drawing options of a view, every key filled: `resolveTableHeader`. */
export interface TableHeaderSettings {
  sort_indicator: SortIndicator;
  column_dividers: boolean;
  required_markers: boolean;
}

/**
 * The view's `sort_indicator`, `column_dividers` and `required_markers` over
 * `TABLE_HEADER_DEFAULTS` (J3, 0.16.0; M6, 0.21.0).
 */
export function resolveTableHeader(view: {
  sort_indicator?: SortIndicator | undefined;
  column_dividers?: boolean | undefined;
  required_markers?: boolean | undefined;
}): TableHeaderSettings {
  return {
    sort_indicator: view.sort_indicator ?? TABLE_HEADER_DEFAULTS.sort_indicator,
    column_dividers: view.column_dividers ?? TABLE_HEADER_DEFAULTS.column_dividers,
    required_markers: view.required_markers ?? TABLE_HEADER_DEFAULTS.required_markers,
  };
}

/**
 * What a header click does to a column's sort (J6, 0.19.0). `cycle` (the
 * default): ascending, descending, unsorted, around again. `toggle`: the first
 * click sorts ascending, further clicks alternate descending / ascending; a
 * sorted column never returns to unsorted by a click. Shift-click (multi sort)
 * follows the same rule per field.
 */
export const SORT_CYCLE_MODES = ["cycle", "toggle"] as const;
export const SortCycleSchema = z.enum(SORT_CYCLE_MODES);
export type SortCycle = z.infer<typeof SortCycleSchema>;
/** `sort_cycle` when the view leaves it out: today's asc → desc → none. */
export const SORT_CYCLE_DEFAULT: SortCycle = "cycle";

export const COLUMNS_MODES = ["all", "listed"] as const;
export const ColumnsModeSchema = z.enum(COLUMNS_MODES);
export type ColumnsMode = z.infer<typeof ColumnsModeSchema>;

export const SearchConfigSchema = z.looseObject({
  fields: z.array(z.string()),
  placeholder: z.string().optional(),
  case_insensitive: z.boolean().default(true),
  /**
   * How long the search box waits after the last keystroke before the view searches, in ms
   * (J3, 0.19.0): a whole number, at least 0. `0` searches on every keystroke. Absent: 300 ms
   * (`SEARCH_DEBOUNCE_DEFAULT_MS`). A host's `searchDebounceMs` on `UdcDataView` wins over it.
   * See `resolveSearchDebounceMs`.
   */
  debounce_ms: z.number().int().nonnegative().optional(),
});

export type SearchConfig = z.infer<typeof SearchConfigSchema>;

/** The search box's wait after the last keystroke when neither the host nor the view sets one. */
export const SEARCH_DEBOUNCE_DEFAULT_MS = 300;

/**
 * The search box's debounce in ms: the host's value when it is a whole number ≥ 0, else the
 * view's `search.debounce_ms`, else `SEARCH_DEBOUNCE_DEFAULT_MS` (300). A host value that is not
 * a whole number ≥ 0 (a typo, `NaN`, `-1`) is ignored rather than trusted.
 */
export function resolveSearchDebounceMs(
  host: number | undefined,
  search: { debounce_ms?: number | undefined } | undefined,
): number {
  if (host !== undefined && Number.isInteger(host) && host >= 0) return host;
  return search?.debounce_ms ?? SEARCH_DEBOUNCE_DEFAULT_MS;
}

const ChipOptionSchema = z.union([z.string(), z.number(), z.boolean()]);

export const FilterChipConfigSchema = z.looseObject({
  field: z.string().min(1),
  kind: z.enum(["select", "range", "bool"]),
  label: z.string().optional(),
  options: z.array(ChipOptionSchema).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
});

export type FilterChipConfig = z.infer<typeof FilterChipConfigSchema>;

export const FilterableFieldConfigSchema = z.looseObject({
  field: z.string().min(1),
  ops: z.array(FilterOpSchema).optional(),
  default_op: FilterOpSchema.optional(),
  label: z.string().optional(),
  widget: z.string().optional(),
  values: z.array(z.unknown()).optional(),
});

/** `fields` entries are a bare field name or a per-field override block. */
export const FilterableConfigSchema = z.looseObject({
  fields: z.array(z.union([z.string().min(1), FilterableFieldConfigSchema])).default([]),
  /** Per field type: the op the builder preselects. */
  default_op: z.record(z.string(), FilterOpSchema).optional(),
});

export type FilterableConfig = z.infer<typeof FilterableConfigSchema>;

export const CardOptionsSchema = z.looseObject({
  title_field: z.string().optional(),
  subtitle_field: z.string().optional(),
  image_field: z.string().optional(),
  meta_fields: z.array(z.string()).optional(),
  /** `cover` (default): the image across the top; `avatar`: a round image in the avatar's place. */
  image_style: z.enum(["cover", "avatar"]).optional(),
  /** dclabs spells the ends `sm` / `lg`; both spellings parse. */
  size: z.enum(["sm", "small", "medium", "lg", "large"]).optional(),
  /** One number large under the header: `unit` after it, `precision` decimals. */
  metric: z
    .looseObject({
      field: z.string().min(1),
      label: z.string().optional(),
      unit: z.string().optional(),
      precision: z.number().int().min(0).max(10).optional(),
    })
    .optional(),
  /** A number array (an http_api history) drawn as a line under the meta fields. */
  sparkline: z
    .looseObject({
      field: z.string().min(1),
      width: z.number().int().min(16).max(800).optional(),
      height: z.number().int().min(8).max(200).optional(),
    })
    .optional(),
});

export type CardOptions = z.infer<typeof CardOptionsSchema>;

/**
 * Folder navigation over a directory-shaped collection (the filesystem
 * source): a row whose `kind_field` equals `dir_value` is a folder, its
 * `label_field` cell reads as a link, and a click sets the
 * `path_field eq <row.path_field>` condition of the URL filter (an empty
 * path drops it: the root). The breadcrumb is that condition.
 */
export const FolderOptionsSchema = z.looseObject({
  path_field: z.string().min(1).default("path"),
  kind_field: z.string().min(1).default("kind"),
  dir_value: z.string().min(1).default("dir"),
  label_field: z.string().min(1).default("name"),
  /** A file row opens a preview from `GET /udc/files/blob` (text and images up to 256 KB). */
  preview: z.boolean().default(false),
});

export type FolderOptions = z.output<typeof FolderOptionsSchema>;

/**
 * Drill-down: a click on a row opens another collection filtered by a value
 * of that row, `<collection> where <filter.field> eq <row[value_from]>`.
 * `value_from` names a field of this collection, or `id` for the row id
 * (`__meta.id`, which is not among the fields). The server checks the names
 * when it loads the registry (`rowLinkProblems`). Any two collections that
 * share a value can be linked; no lookup field is needed.
 */
export const RowLinkSchema = z.looseObject({
  collection: z.string().min(1),
  filter: z.looseObject({
    field: FieldNameSchema,
    value_from: z.string().min(1),
  }),
});

export type RowLink = z.infer<typeof RowLinkSchema>;

// Phase 2: declared so dclabs views parse; the phase-1 renderers ignore them.

export const ActionDefSchema = z.looseObject({
  kind: z.string().min(1),
  label: z.string().optional(),
  /** Eligibility predicate over `row.__meta.state`; omitted means always. */
  when: z.union([FilterNodeSchema, z.boolean()]).optional(),
  icon: z.string().optional(),
  variant: z.enum(["default", "outline", "destructive"]).optional(),
  /**
   * The patch the action applies to each row it runs on (`{ archived: true }`):
   * a client without a handler of its own sends it as `mutate` / `mutate_many`
   * `update`. Absent: the action writes no patch of its own.
   */
  set: z.record(z.string(), z.unknown()).optional(),
  /** The server action a client calls to run it; default: the `kind` (`actionServerName`). */
  action: z.string().min(1).optional(),
  /**
   * Ask the user first: `true`, or the question to ask. Default: on for
   * `delete`, off for every other kind (`actionConfirms`).
   */
  confirm: z.union([z.boolean(), z.string().min(1)]).optional(),
  /**
   * Where a row action goes in the `hover` display (`row_actions_display`):
   * `bar` (the default) puts it in the bar of icon buttons while it has an
   * icon and the bar has room, `menu` always in the ⋮ dropdown at its end.
   * The `inline` and `menu` displays and `bulk_actions` ignore it.
   */
  placement: z.enum(["bar", "menu"]).optional(),
});

export type ActionDef = z.infer<typeof ActionDefSchema>;

export const EditModeConfigSchema = z.looseObject({
  enabled: z.boolean().default(true),
  default_enabled: z.boolean().default(false),
  enter_policy: z.enum(["edit_mode", "double_click"]).default("edit_mode"),
});

export const PreviewConfigSchema = z.looseObject({
  placement: z.enum(["modal", "right_drawer"]).optional(),
  renderer: z.string().optional(),
});

export const ViewConfigSchema = z
  .looseObject({
    default_renderer: z.string().min(1).default("table"),
    available_renderers: z.array(z.string().min(1)).default(["table"]),
    columns: z.array(ColumnConfigSchema).default([]),
    /**
     * Which schema fields are table columns (0.6.0). `all` (the default):
     * `columns` plus a default column for every live field it does not list,
     * so a field added at runtime shows at once. `listed`: `columns` only.
     */
    columns_mode: ColumnsModeSchema.optional(),
    page_size_default: z.number().int().min(1).max(1000).default(50),
    /**
     * N6 (0.22.0): the rows on a page in `pages` mode, instead of `page_size_default`. Absent:
     * `page_size_default` in both modes, as before. Infinite mode always loads
     * `page_size_default` rows at a time. A host's `pagesPageSize` beats it; a source that pages
     * by cursor only has no `pages` mode and never reads it.
     */
    page_size_pages: z.number().int().min(1).max(1000).optional(),
    pagination: z.enum(["infinite", "pages"]).default("infinite"),
    /**
     * The table's row height in pixels. Absent: the renderer's default. A column's
     * `row_height` (J7, 0.19.0) raises it while that column is drawn; see
     * `resolveTableRowHeight`.
     */
    row_height: z.number().positive().optional(),
    default_column_width: z.number().positive().default(160),
    /**
     * Resizing the columns by hand (0.16.0): a handle on each header's right
     * edge. Absent: on, with `COLUMN_RESIZE_DEFAULTS`; `false`: off. A
     * column's `resizable` wins over `enabled`. See `resolveColumnResize`.
     */
    column_resize: ColumnResizeConfigSchema.optional(),
    /**
     * Hiding and showing the columns at run time (J4, 0.19.0): a "Table columns" menu in the
     * toolbar, the choice kept per collection. Absent: off. A column's `hideable` and
     * `hidden_by_default` refine it. See `resolveColumnVisibility`.
     */
    column_visibility: ColumnVisibilityConfigSchema.optional(),
    /**
     * A person's own order of the unpinned columns (Q1, 0.25.0), kept per collection. Absent:
     * off, the columns in the view's order. Pinned columns are never moved. The web table
     * only. See `resolveColumnOrder`.
     */
    column_order: ColumnOrderConfigSchema.optional(),
    /**
     * The sort icon of a sortable column that is not sorted (J3, 0.16.0):
     * `sorted` (absent) shows it on hover of the header only, `always` keeps
     * a dimmed ↕ beside the label at rest. `user` (0.24.0): as `sorted`, and
     * the sorted column's ↑ / ↓ shows at rest only once the sort is not the
     * view's `default_sort` (the user chose it); `aria-sort` is kept in every
     * mode. See `resolveTableHeader`.
     */
    sort_indicator: SortIndicatorSchema.optional(),
    /**
     * What a header click does to the sort (J6, 0.19.0): `cycle` (absent)
     * goes asc → desc → none, `toggle` goes asc → desc → asc and never back
     * to unsorted. See `SORT_CYCLE_MODES`.
     */
    sort_cycle: SortCycleSchema.optional(),
    /**
     * A short line at the right edge of each header cell but the last (J3,
     * 0.16.0); on a resizable column it is the resize handle's line at rest.
     * Absent: `false`, no dividers. See `resolveTableHeader`.
     */
    column_dividers: z.boolean().optional(),
    /**
     * The red `*` after the header label of a column whose field is required
     * (M6, 0.21.0). Absent: `true`, as before; `false`: no marker in the
     * table's header (a read-only list). Forms and the inline cell editor
     * keep theirs. See `resolveTableHeader`.
     */
    required_markers: z.boolean().optional(),
    search: SearchConfigSchema.optional(),
    /**
     * The order the rows come in when the user has picked none (0.6.0): the
     * client sends it as the list's `sort` while its URL state has no `sort`,
     * shows it in the headers, and does not write it into the URL. While a
     * search answered by the source is typed it steps aside, so the rows come
     * best match first. The server checks the names when it loads the
     * registry (`defaultSortProblems`).
     */
    default_sort: z.array(SortKeySchema).optional(),
    filters: z.array(FilterChipConfigSchema).optional(),
    filterable: FilterableConfigSchema.optional(),
    card_options: CardOptionsSchema.optional(),
    /** Validated when present: a typo in a field name fails at load, not on screen. */
    kanban_options: KanbanOptionsSchema.optional(),
    calendar_options: CalendarOptionsSchema.optional(),
    tree_options: TreeOptionsSchema.optional(),
    map_options: MapOptionsSchema.optional(),
    chart_options: ChartOptionsSchema.optional(),
    /** The planner (J8b): a row per value of a field, the days across, a bar per item. */
    planner_options: PlannerOptionsSchema.optional(),
    folder_options: FolderOptionsSchema.optional(),
    row_color: RowColorConfigSchema.optional(),
    row_link: RowLinkSchema.optional(),

    row_actions: z.array(z.string()).default([]),
    row_action_defs: z.array(ActionDefSchema).optional(),
    bulk_actions: z.array(ActionDefSchema).optional(),
    multiselect: z.boolean().optional(),
    /**
     * How a table draws the row actions: `menu` (a ⋮ button in a trailing
     * column), `inline` (icon buttons in a trailing column of their own) or
     * `hover` (a bar of icon buttons over the row's trailing cells while the
     * row is hovered or focused; no column of its own). `hover` needs this
     * core version on the server and in the client: an older core refuses it.
     */
    row_actions_display: z.enum(["inline", "menu", "hover"]).optional(),
    /**
     * The most buttons the `hover` bar shows (the renderer's default: 4); the
     * eligible actions past it go to the ⋮ dropdown at the bar's end.
     */
    row_actions_max: z.number().int().positive().optional(),
    edit_mode: EditModeConfigSchema.optional(),
    preview: PreviewConfigSchema.optional(),
    /**
     * The polling interval: the UI refetches the open view's rows this often
     * (no WebSocket). The server's cache (`cache_ttl_ms` of an http_api
     * source) decides whether a poll reaches upstream.
     */
    refresh_interval_ms: z.number().int().positive().optional(),
  })
  .superRefine((v, ctx) => {
    // The map has no defaults to fall back on: without lat / lng fields it cannot place a row.
    if (v.available_renderers.includes("map") && !v.map_options) {
      ctx.addIssue({
        code: "custom",
        path: ["map_options"],
        message: "available_renderers lists map, so map_options (lat_field, lng_field) is required",
      });
    }
    // Nor the chart: without its block it knows neither the axis nor the series.
    if (v.available_renderers.includes("chart") && !v.chart_options) {
      ctx.addIssue({
        code: "custom",
        path: ["chart_options"],
        message: "available_renderers lists chart, so chart_options is required",
      });
    }
    // Nor the planner: it knows neither the days nor the rows without its block.
    if (v.available_renderers.includes("planner") && !v.planner_options) {
      ctx.addIssue({
        code: "custom",
        path: ["planner_options"],
        message:
          "available_renderers lists planner, so planner_options (start_field, row_field) is required",
      });
    }
  });

export type ViewConfigInput = z.input<typeof ViewConfigSchema>;
export type ViewConfig = z.output<typeof ViewConfigSchema>;

/**
 * What is wrong with a view's `default_sort` against its schema: a field the
 * schema lacks (or has deleted), or a field named twice. Empty when it fits.
 */
export function defaultSortProblems(
  sort: readonly { field: string }[],
  schema: SchemaDoc,
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  sort.forEach(({ field }, i) => {
    const def = schema.fields[field];
    if (!def || def.deleted)
      problems.push(`default_sort[${i}]: ${field} is not a field of the schema`);
    else if (seen.has(field)) problems.push(`default_sort[${i}]: ${field} is named twice`);
    seen.add(field);
  });
  return problems;
}
