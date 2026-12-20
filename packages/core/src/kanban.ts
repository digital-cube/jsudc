import { z } from "zod";
import type { FieldDef } from "./schema.js";

const Field = z.string().min(1);

// Loose, as every view block: a dclabs `kanban_options` carries keys jsudc
// does not read (assignees collections, lazy loading) and must still parse.
// Every key declared here is one the kanban renderer reads.

export const KanbanCardFieldsSchema = z.looseObject({
  title_field: Field,
  body_field: Field.optional(),
  priority_field: Field.optional(),
  /**
   * The card's tags: a `string_array` / `lookup_array` (one tag per value), or a scalar — a
   * string, an enum, a lookup key — as one tag. A lookup's tags read as their labels.
   */
  tags_field: Field.optional(),
  /**
   * How a tag is coloured. `none` (default): grey, as tags always were. `field`: the colour its
   * value has elsewhere — a lookup's `color_field` (as its chip), else the `render_options.map`
   * of the view's column for `tags_field` (as its badge), else grey.
   */
  tags_color: z.enum(["none", "field"]).default("none"),
  /**
   * An icon name (`building-2`, `lucide:building-2`, or a name the host registered) drawn before
   * the body's first line; nothing when the body is empty or the name is unknown.
   */
  body_icon: Field.optional(),
  due_field: Field.optional(),
  /** A `string_array` of names, or a `lookup_array` (the labels are shown); the card shows their initials. */
  assignees_field: Field.optional(),
  footer_fields: z.array(Field).optional(),
});

export const KanbanCardsSchema = z.looseObject({
  title_lines: z.number().int().min(1).max(10).default(3),
  body_lines: z.number().int().min(0).max(20).default(2),
  show_priority_left_border: z.boolean().default(true),
  tags_max_visible: z.number().int().min(0).default(4),
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
});

export const KanbanBucketsSchema = z.looseObject({
  /** Cards drawn per column before a "show more". */
  max_visible_tickets: z.number().int().min(1).default(50),
  /**
   * M2: what one click on a column's (a lanes cell's) "Show {n} more" does: `step` (default) —
   * shows `max_visible_tickets` more; `all` — shows the rest of the column (cell) at once. In
   * both modes "Show fewer" returns to the first `max_visible_tickets` once more are shown.
   * React Native reads `all` too; it has no "Show fewer".
   */
  show_more: z.enum(["step", "all"]).default("step"),
  show_count: z.boolean().default(true),
  show_add_ticket_button: z.boolean().default(true),
  /**
   * When a column's (a lanes cell's) "+ Add ticket" row is visible: `always`, or `hover` — only
   * while the pointer or the keyboard focus is in that column (cell); always on touch. No
   * default on purpose: not set is `always` on the plain kanban and `hover` in lanes mode
   * (`addTicketVisibility`). It decides when an existing row shows, never whether there is one
   * (`show_add_ticket_button`, read-only).
   */
  add_ticket_visibility: z.enum(["always", "hover"]).optional(),
  /**
   * The plain board's column width in px, when `width_px` is not set. The lanes board does not
   * read it (its columns share the width, `minmax(14rem, 1fr)`); a phone-width lanes board
   * draws a column `min(<this>px, 85%)` wide.
   */
  min_width_px: z.number().int().min(160).default(280),
  /**
   * L1: a fixed column width in px, on the plain board and on the lanes board alike: columns
   * never stretch, the board scrolls sideways and a wide screen leaves free space at the right.
   * Not set: as before (`min_width_px` on the plain board, shared widths on the lanes board).
   * A host's stylesheet (a media query) changes it through `--udc-kanban-bucket-width` and
   * `--udc-kanban-bucket-track`, which fall back to it. A folded column keeps its narrow width.
   */
  width_px: z.number().int().min(160).optional(),
  /**
   * How a column header's count is drawn (with `show_count`): `pill` (default) — the number in
   * a small rounded badge; `plain` — muted text after the name ("In progress 6"). On the plain
   * board and on the lanes board's column heads alike.
   */
  count_style: z.enum(["pill", "plain"]).default("pill"),
  /**
   * A column name longer than its header: `ellipsis` (default) — one line, cut with "…";
   * `wrap` — up to two lines, then "…". The headers of one row take the tallest one's height.
   */
  name_overflow: z.enum(["ellipsis", "wrap"]).default("ellipsis"),
  /**
   * K4: a column head draws its colour dot before the name (`data-part="column-dot"`). `false`:
   * no dot, on the plain board and on the lanes board's column heads alike.
   */
  show_color_dot: z.boolean().default(true),
});

export const KanbanBoardSchema = z.looseObject({
  /** The `+ Add bucket` slot after the last column. */
  extendable_with_buckets: z.boolean().default(true),
  /** Columns reorder by dragging their headers. */
  buckets_sortable: z.boolean().default(true),
  /**
   * Columns can be renamed (a double click on the name, "Rename" in the column menu) and
   * deleted. `false` keeps the columns as the data has them while cards still move; adding
   * (`extendable_with_buckets`) and reordering (`buckets_sortable`) are their own switches.
   */
  buckets_editable: z.boolean().default(true),
  /**
   * A column folds to a narrow strip (its name and count) by a button in its head, and opens
   * again by the same button; a folded column takes no card. No default on purpose: not set is
   * `true` on the lanes board and `false` on the plain one (`bucketsFoldable`), each board's
   * 0.17.0 look. Web only (React Native ignores it).
   */
  buckets_foldable: z.boolean().optional(),
});

export type AddTicketVisibility = "always" | "hover";

/**
 * The effective `buckets.add_ticket_visibility`: the value when set, else `hover` on the lanes
 * board and `always` on the plain one.
 */
export function addTicketVisibility(
  buckets: { add_ticket_visibility?: AddTicketVisibility | undefined },
  lanes: boolean,
): AddTicketVisibility {
  return buckets.add_ticket_visibility ?? (lanes ? "hover" : "always");
}

/**
 * The effective `board.buckets_foldable`: the value when set, else `true` on the lanes board and
 * `false` on the plain one.
 */
export function bucketsFoldable(
  board: { buckets_foldable?: boolean | undefined },
  lanes: boolean,
): boolean {
  return board.buckets_foldable ?? lanes;
}

/**
 * Lanes (swimlanes): the board's buckets across, one lane per value of a card field down, each
 * card in the cell where its bucket and its lane cross. Off unless `field` (or the host) names a
 * lane field.
 */
export const KanbanLanesSchema = z.looseObject({
  /** The lane field the board opens with; absent: no lanes (the plain kanban). */
  field: Field.optional(),
  /** The fields a person may choose lanes by (a "Lanes:" select, with "None"). */
  fields: z.array(Field).optional(),
  /** The label of the lane of cards without a value; else the i18n default ("No value"). */
  empty_label: z.string().optional(),
  /**
   * A lane with no card is not drawn: `true` — every such lane; `"no-value"` (M3) — only the
   * lane of cards without a value, the empty lanes of real values staying as drop targets.
   * A lane left out is not brought back while a card is dragged.
   */
  hide_empty: z.union([z.boolean(), z.literal("no-value")]).default(false),
  /**
   * Under a lane's name, its count with the cards' noun ("6 tickets"; folded, on its one line)
   * instead of the bare number. The noun is the i18n message `KANBAN_LANE_COUNT_LABEL` — the
   * library's neutral "{n} cards", or the cards' collection's own in `TBL_<COLLECTION>`.
   */
  count_label: z.boolean().default(false),
  /**
   * O6: the board in a container narrower than 640px. `picker` (not set) — one lane at a time,
   * picked above its columns; `grid` — the same grid of lanes and columns as a wide board,
   * scrolling sideways and down, with folds and the "+ Add bucket" column.
   * `kanbanLanes.lanesNarrow` goes before it.
   */
  narrow: z.enum(["picker", "grid"]).optional(),
});

/** The field types a lane field may have. */
export const LANE_FIELD_TYPES = [
  "enum",
  "lookup",
  "relation",
  "lookup_array",
  "string_array",
] as const satisfies readonly FieldDef["type"][];

export type LaneFieldType = (typeof LANE_FIELD_TYPES)[number];

/** The type of a field the board may draw lanes by; `null` when it cannot (or does not exist). */
export function laneFieldType(def: FieldDef | undefined): LaneFieldType | null {
  if (!def || def.deleted) return null;
  return (LANE_FIELD_TYPES as readonly string[]).includes(def.type)
    ? (def.type as LaneFieldType)
    : null;
}

export const KanbanPermissionsSchema = z.looseObject({
  read_only: z.boolean().default(false),
});

export const KanbanOptionsSchema = z.looseObject({
  /** The collection whose rows are the columns. */
  bucket_collection: Field,
  /** The bucket field holding the board id. */
  bucket_filter_field: Field,
  bucket_order_field: Field.default("order"),
  bucket_label_field: Field.default("name"),
  bucket_color_field: Field.optional(),
  /** The card field holding the board id (denormalised, so one filter lists a board). */
  ticket_board_field: Field,
  /** The card field holding the bucket id. */
  ticket_bucket_field: Field,
  ticket_order_field: Field.default("order"),
  card: KanbanCardFieldsSchema,
  cards: KanbanCardsSchema.prefault({}),
  buckets: KanbanBucketsSchema.prefault({}),
  board: KanbanBoardSchema.prefault({}),
  permissions: KanbanPermissionsSchema.prefault({}),
  /** Lanes (swimlanes) by a card field: web only (React Native ignores them). */
  lanes: KanbanLanesSchema.optional(),
});

export type KanbanOptionsInput = z.input<typeof KanbanOptionsSchema>;
export type KanbanOptions = z.output<typeof KanbanOptionsSchema>;
export type KanbanLanesOptions = z.output<typeof KanbanLanesSchema>;
export type KanbanTagsColor = KanbanOptions["card"]["tags_color"];
export type KanbanCountStyle = KanbanOptions["buckets"]["count_style"];
export type KanbanNameOverflow = KanbanOptions["buckets"]["name_overflow"];
