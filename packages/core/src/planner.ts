import { z } from "zod";
import { laneFieldType } from "./kanban.js";
import type { SchemaDoc } from "./schema.js";

const Field = z.string().min(1);

/**
 * The planner's views of time (J8b). `weeks`: the Week planner, whole days across, a head of
 * months, weeks and days. (J8c adds `day`.)
 */
export const PLANNER_PRESETS = ["weeks"] as const;
export const PlannerPresetSchema = z.enum(PLANNER_PRESETS);
export type PlannerPreset = z.infer<typeof PlannerPresetSchema>;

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
    default_preset: PlannerPresetSchema.default("weeks"),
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
     * Days kept free after a bar for its title when bars are packed on a row's lines: a bar
     * starting within this many days after another's end goes on another line.
     */
    label_days: z.number().int().min(0).max(30).default(3),
    /**
     * Weeks added to the window when the strip is scrolled to its left or right end (the
     * position does not jump). `0`: a fixed window of `weeks`.
     */
    load_weeks: z.number().int().min(0).max(52).default(4),
  })
  .superRefine((o, ctx) => {
    if (o.weeks_before >= o.weeks) {
      ctx.addIssue({
        code: "custom",
        path: ["weeks_before"],
        message: `weeks_before (${o.weeks_before}) must be under weeks (${o.weeks}): today's week is in the window`,
      });
    }
  });

export type PlannerOptionsInput = z.input<typeof PlannerOptionsSchema>;
export type PlannerOptions = z.output<typeof PlannerOptionsSchema>;

/**
 * What a schema says against a planner block: `start_field` and `end_field` must be `date` or
 * `datetime` fields, `row_field` a field the planner can draw rows by (`enum`, `lookup`,
 * `lookup_array`, `relation`, `string_array`), and `title_field` / `color_field` must exist.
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
  return problems;
}
