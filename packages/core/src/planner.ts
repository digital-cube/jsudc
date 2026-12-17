import { z } from "zod";
import { type FilterNode, FilterNodeSchema } from "./filter.js";
import { laneFieldType } from "./kanban.js";
import type { SchemaDoc } from "./schema.js";

const Field = z.string().min(1);

/**
 * The planner's views of time. `weeks` (J8b): the Week planner, whole days across, a head of
 * months, weeks and days, a bar per item. `day` (J8c): one day, each row's items as cards side
 * by side.
 */
export const PLANNER_PRESETS = ["weeks", "day"] as const;
export const PlannerPresetSchema = z.enum(PLANNER_PRESETS);
export type PlannerPreset = z.infer<typeof PlannerPresetSchema>;

/** A string that names a planner preset. */
export const isPlannerPreset = (v: unknown): v is PlannerPreset =>
  typeof v === "string" && (PLANNER_PRESETS as readonly string[]).includes(v);

/**
 * The column of unplaced items beside the planner's grid (J8c): the items of the window with no
 * value in `row_field` and, with `undated`, the items with no day at all. Both a source and a
 * target of the drag. Off by default: the no-value items are then a row of the grid (J8b).
 */
/**
 * The side of the planner's layout the unplaced column is on: `end` (after the grid, the right in
 * a left-to-right document) or `start` (before the row heads; the right in a right-to-left one).
 */
export const PLANNER_UNPLACED_SIDES = ["start", "end"] as const;
export const PlannerUnplacedSideSchema = z.enum(PLANNER_UNPLACED_SIDES);
export type PlannerUnplacedSide = z.infer<typeof PlannerUnplacedSideSchema>;

export const PlannerUnplacedSchema = z.looseObject({
  enabled: z.boolean().default(false),
  /** The column's title; else `empty_label`, else the i18n default ("Unassigned"). */
  label: z.string().optional(),
  /** A second list: the items with no value in `start_field`, read with their own query. */
  undated: z.boolean().default(false),
  /** A filter for that list only (open orders, say), with the data view's filter and search. */
  undated_filter: FilterNodeSchema.optional(),
  /** The side of the layout it is on: `end` (after the grid) or `start` (before it). */
  side: PlannerUnplacedSideSchema.default("end"),
  /**
   * `false`: one list, the window's items then the undated ones in that same order, with no
   * section titles ("Scheduled" / "No date"). Default `true`: two titled sections when `undated`
   * is on.
   */
  sections: z.boolean().default(true),
});
export type PlannerUnplaced = z.output<typeof PlannerUnplacedSchema>;

/** The field types a planner's `row_field` may have: the kanban lanes' (`LANE_FIELD_TYPES`). */
export { LANE_FIELD_TYPES as PLANNER_ROW_FIELD_TYPES } from "./kanban.js";

/** The field types a planner's `start_field` / `end_field` may have. */
export const PLANNER_DAY_FIELD_TYPES = ["date", "datetime"] as const;

/**
 * The first day of the week: `0` Sunday … `6` Saturday (`1`, Monday, the ISO week), or the
 * calendar's `monday` / `sunday`. Parsed to the number.
 */
export const WeekStartsOnSchema = z
  .union([
    z.number().int().min(0).max(6),
    z.enum(["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]),
  ])
  .transform((v) =>
    typeof v === "number"
      ? v
      : ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].indexOf(v),
  );

// Loose, as every view block: keys jsudc does not read still parse. Every key declared here is
// one the planner renderer reads.
export const PlannerOptionsSchema = z
  .looseObject({
    /**
     * A `date` (a civil day: no zone moves it) or a `datetime` (drawn on its day in the display
     * zone): the item's first day.
     */
    start_field: Field,
    /** A `date` or a `datetime`: the item's last day (inclusive). Absent or empty: one day. */
    end_field: Field.optional(),
    /**
     * One row of the planner per value (the technician of a work order): an `enum`, `lookup`,
     * `lookup_array`, `relation` or `string_array`. An item with several values is drawn in each
     * of their rows; a drop replaces the value of the row it was dragged from.
     */
    row_field: Field,
    /** The bar's text; absent: the row's id. */
    title_field: Field.optional(),
    /**
     * The bar's tone: a lookup's `color_field` (as its chip), else the view column's
     * `render_options.map` for this field (as its badge), else the accent.
     */
    color_field: Field.optional(),
    /** The preset the planner opens with (and falls back to): `weeks` or `day`. */
    default_preset: PlannerPresetSchema.default("weeks"),
    /**
     * The presets a person may switch between (a control above the grid when there are two).
     * Absent: `default_preset` alone, and no control.
     */
    presets: z.array(PlannerPresetSchema).min(1).optional(),
    /** How many weeks the strip opens with. */
    weeks: z.number().int().min(1).max(104).default(16),
    /** Of them, how many before the week of today. */
    weeks_before: z.number().int().min(0).max(103).default(5),
    /** Today is this many days in from the strip's left edge on open. */
    today_offset_days: z.number().int().min(0).max(60).default(2),
    week_starts_on: WeekStartsOnSchema.default(1),
    /** A day column's width: a CSS length (`3.5rem`) or px. */
    day_width: z.union([z.string().min(1), z.number().positive()]).default("3.5rem"),
    /** The row of items with no value in `row_field`; else the i18n default ("Unassigned"). */
    empty_label: z.string().optional(),
    /**
     * A text in each empty day cell of the Day preset ("Free"), muted; not while loading, not in
     * the cell a drag's drop preview is in. Visual only (the cell's name says its row and day).
     * Absent: the cell stays empty. A host's `renderEmptyCell` draws its own.
     */
    empty_cell_label: z.string().min(1).optional(),
    /**
     * Days kept free after a bar for its title when bars are packed on a row's lines: a bar
     * starting within this many days after another's end goes on another line.
     */
    label_days: z.number().int().min(0).max(30).default(3),
    /**
     * Weeks added to the window when the strip is scrolled to its left or right end (the
     * position does not jump). `0`: a fixed window of `weeks`.
     */
    load_weeks: z.number().int().min(0).max(52).default(4),
    /** The column of unplaced items (J8c). Default: off. */
    unplaced: PlannerUnplacedSchema.default({
      enabled: false,
      undated: false,
      side: "end",
      sections: true,
    }),
  })
  .superRefine((o, ctx) => {
    if (o.weeks_before >= o.weeks) {
      ctx.addIssue({
        code: "custom",
        path: ["weeks_before"],
        message: `weeks_before (${o.weeks_before}) must be under weeks (${o.weeks}): today's week is in the window`,
      });
    }
    if (o.presets && !o.presets.includes(o.default_preset)) {
      ctx.addIssue({
        code: "custom",
        path: ["default_preset"],
        message: `default_preset (${o.default_preset}) must be one of presets (${o.presets.join(", ")})`,
      });
    }
  });

export type PlannerOptionsInput = z.input<typeof PlannerOptionsSchema>;
export type PlannerOptions = z.output<typeof PlannerOptionsSchema>;

/** The presets a person may switch between: `presets`, else `default_preset` alone. */
export function plannerPresets(
  opts: Pick<PlannerOptions, "presets" | "default_preset">,
): PlannerPreset[] {
  const list = opts.presets ?? [opts.default_preset];
  return [...new Set(list)];
}

/** The fields a filter names (every condition, at any depth). */
function filterFields(node: FilterNode, out: string[] = []): string[] {
  if ("and" in node) for (const n of node.and) filterFields(n, out);
  else if ("or" in node) for (const n of node.or) filterFields(n, out);
  else if ("not" in node) filterFields(node.not, out);
  else out.push(node.field);
  return out;
}

/**
 * What a schema says against a planner block: `start_field` and `end_field` must be `date` or
 * `datetime` fields, `row_field` a field the planner can draw rows by (`enum`, `lookup`,
 * `lookup_array`, `relation`, `string_array`), and `title_field` / `color_field` and the fields
 * of `unplaced.undated_filter` must exist.
 * Empty when the block fits. The registry refuses a collection otherwise.
 */
export function plannerOptionsProblems(opts: PlannerOptions, schema: SchemaDoc): string[] {
  const problems: string[] = [];
  const live = (f: string) => {
    const def = schema.fields[f];
    return def && !def.deleted ? def : undefined;
  };
  const days = [
    ["start_field", opts.start_field],
    ...(opts.end_field ? [["end_field", opts.end_field] as const] : []),
  ] as const;
  for (const [key, field] of days) {
    const def = live(field);
    if (!def) problems.push(`${key}: ${field} is not a field of the schema`);
    else if (!(PLANNER_DAY_FIELD_TYPES as readonly string[]).includes(def.type)) {
      problems.push(`${key}: ${field} is ${def.type}, a planner needs date or datetime`);
    }
  }
  const rowDef = live(opts.row_field);
  if (!rowDef) problems.push(`row_field: ${opts.row_field} is not a field of the schema`);
  else if (laneFieldType(rowDef) === null) {
    problems.push(
      `row_field: ${opts.row_field} is ${rowDef.type}, a planner needs enum, lookup, lookup_array, relation or string_array`,
    );
  }
  for (const key of ["title_field", "color_field"] as const) {
    const field = opts[key];
    if (field && !live(field)) problems.push(`${key}: ${field} is not a field of the schema`);
  }
  const undated = opts.unplaced?.undated_filter;
  if (undated) {
    for (const field of new Set(filterFields(undated))) {
      if (!live(field)) {
        problems.push(`unplaced.undated_filter: ${field} is not a field of the schema`);
      }
    }
  }
  return problems;
}
