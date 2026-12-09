import { z } from "zod";
import type { SchemaDoc } from "./schema.js";

const Field = z.string().min(1);

/**
 * The calendar's views of time. `biweekly` parses for dclabs views; jsudc draws it as two weeks.
 * `agenda` is a list of the days of a window (`agenda_days` from the anchor) with their events.
 */
export const CALENDAR_PRESETS = ["day", "workweek", "week", "biweekly", "month", "agenda"] as const;
export const CalendarPresetSchema = z.enum(CALENDAR_PRESETS);
export type CalendarPreset = z.infer<typeof CalendarPresetSchema>;

export function isCalendarPreset(name: unknown): name is CalendarPreset {
  return (CALENDAR_PRESETS as readonly unknown[]).includes(name);
}

export const CalendarDetailFieldSchema = z.looseObject({
  field: Field,
  /** Edited in place with the table's cell editor. */
  editable: z.boolean().optional(),
});

/** `fields` entries are a bare field name or `{field, editable}`. */
export const CalendarDetailSchema = z.looseObject({
  fields: z
    .array(z.union([Field, CalendarDetailFieldSchema]))
    .default([])
    .transform((fields) => fields.map((f) => (typeof f === "string" ? { field: f } : f))),
  /** A Delete button in the event popover. */
  delete: z.boolean().default(false),
});

const Hour = z.number().min(0).max(24);

/**
 * How an event is drawn, from `style_field`: `solid` (the default), `tentative` (dashed: not
 * answered, or "maybe"), `cancelled` (struck through) and `busy` (hatched, "Busy" instead of the
 * title, no detail, never dragged).
 */
export const CALENDAR_EVENT_STYLES = ["solid", "tentative", "cancelled", "busy"] as const;
export type CalendarEventStyle = (typeof CALENDAR_EVENT_STYLES)[number];

/** A row's `style_field` value as a style: an unknown, empty or missing value is `solid`. */
export function calendarEventStyle(value: unknown): CalendarEventStyle {
  if (typeof value !== "string") return "solid";
  const v = value.trim().toLowerCase();
  return (CALENDAR_EVENT_STYLES as readonly string[]).includes(v)
    ? (v as CalendarEventStyle)
    : "solid";
}

// CSS Color 4's named colours, `transparent` included.
const NAMED_COLORS = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue " +
    "blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk " +
    "crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
    "darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
    "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue " +
    "dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite " +
    "gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
    "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
    "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen " +
    "lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
    "magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
    "mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
    "mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
    "palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum " +
    "powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen " +
    "steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow " +
    "yellowgreen transparent"
  ).split(" "),
);

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// Numbers, separators, percentages and angle units only: no parenthesis, `;`, `:`, quote or
// `url` can follow the colour into a style.
const FUNCTION_COLOR = /^(?:rgba?|hsla?)\((?:[\d.\s,/%+-]|deg|g?rad|turn|none)+\)$/i;

/**
 * A value read from a row, as a CSS colour safe to put in a `style`: a hex colour, `rgb()`,
 * `rgba()`, `hsl()`, `hsla()` or a named colour (trimmed, as written); `null` for anything else.
 * It is data, so nothing but a colour may come out (`red; background:url(x)` is `null`).
 */
export function safeCssColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (v.length === 0 || v.length > 64) return null;
  if (HEX_COLOR.test(v) || (FUNCTION_COLOR.test(v) && /\d/.test(v))) return v;
  return NAMED_COLORS.has(v.toLowerCase()) ? v : null;
}

/**
 * A row can carry its own look: `color_value_field` (a colour the user picked), `style_field`
 * (tentative, cancelled, busy) and `editable_field` (the viewer may not edit this one).
 *
 * A `busy` row is drawn hatched with "Busy" in place of its title, opens no detail and is never
 * dragged; jsudc renders its title nowhere (no text, `title`, `aria-label` or data attribute).
 * That is not privacy: a title the server sends is in the response whatever jsudc draws, so a
 * host that hides it must not send it.
 */
// Loose, as every view block: a dclabs `calendar_options` carries keys jsudc
// does not read (calendar_colors, overridable_errors, n_days) and must still
// parse. Every key declared here is one the calendar renderer reads.
export const CalendarOptionsSchema = z
  .looseObject({
    /** A `datetime` field: where the event starts. */
    start_field: Field.default("start"),
    /** A `datetime` field: where the event ends. */
    end_field: Field.default("end"),
    /**
     * A `bool` field: `true` makes the row an all-day event, a date and not an instant — a bar
     * over `start_date_field` .. `end_date_field` in every display zone, its timestamps not read.
     * With it, the all-day row is decided by this field only: a timed row of any length stays
     * in the time grid. Without it, an event 24 hours or longer is drawn as all-day.
     * The three keys come together (`calendarOptionsProblems`).
     */
    all_day_field: Field.optional(),
    /** A `date` field: an all-day event's first day (inclusive). */
    start_date_field: Field.optional(),
    /** A `date` field: an all-day event's last day (inclusive); empty is the first day. */
    end_date_field: Field.optional(),
    title_field: Field.default("title"),
    /** The field whose value picks the event's colour from `color_map`. */
    color_field: Field.optional(),
    /** Field value → CSS colour; a value missing here gets the accent. */
    color_map: z.record(z.string(), z.string()).default({}),
    /**
     * A field holding a CSS colour (hex, `rgb()`, `hsl()`, a named colour) the row is drawn in;
     * it wins over `color_map`. Any other value falls back to `color_map`, then the accent.
     */
    color_value_field: Field.optional(),
    /**
     * A field whose value draws the event: `solid`, `tentative` (dashed), `cancelled` (struck
     * through) or `busy` (hatched, "Busy" in place of the title, no detail, no drag). An unknown
     * or empty value is `solid`.
     */
    style_field: Field.optional(),
    /**
     * A `bool` field: `false` makes the row read-only (no drag, no resize, no editors or Delete in
     * its detail). A collection that cannot `mutate` stays read-only for every row.
     */
    editable_field: Field.optional(),
    /**
     * A field naming the series a row is an occurrence of (an iCalendar RRULE's id, say): a
     * non-empty value draws a repeat mark on the event. The host's server expands the series in
     * the window, one row per occurrence, each with an id of its own; jsudc knows no RRULE. A
     * host asks "this one / this and the following / all" through the `calendar` prop's
     * `beforeChange` (`CalendarHostOptions` of `@jsudc/react/headless`).
     */
    series_field: Field.optional(),
    /**
     * A field holding the IANA zone the event is kept in (`America/New_York`, `Asia/Kathmandu`):
     * a series kept in New York's zone, a meeting a guest set in Kathmandu. When the value is a
     * zone whose clock reads otherwise than the display zone's at the event, the time grid's
     * block and the detail add the event's own wall time and the zone's city:
     * `15:00 – 16:00 (09:00 New York)`. An empty or unknown value adds nothing; the event is
     * drawn, moved and written in the display zone either way.
     */
    zone_field: Field.optional(),
    /**
     * An `enum` or `lookup` field: one calendar per value. The renderer draws a legend with an
     * entry per value (an enum's value, a lookup's `label_field`) and a toggle that hides it; a
     * hidden value is left out of the `list` (`in` on this field).
     */
    group_field: Field.optional(),
    default_preset: CalendarPresetSchema.default("week"),
    /** Unknown names (dclabs `ndays`) are dropped, so a dclabs block parses. */
    available_presets: z
      .array(z.string())
      .transform((names) => names.filter(isCalendarPreset))
      .pipe(z.array(CalendarPresetSchema).min(1))
      .default(["day", "workweek", "week", "month"]),
    /** Days a work week shows, from the week's first day. */
    workweek_days: z.number().int().min(1).max(7).default(5),
    /** Days the `agenda` preset lists, from the anchor; its step moves the window by as many. */
    agenda_days: z.number().int().min(1).max(366).default(14),
    snap_minutes: z.number().int().min(1).max(240).default(15),
    min_event_minutes: z.number().int().min(1).default(15),
    /**
     * `[from, to]` in hours of the day, the working time; the rest is shaded. A host's
     * `workingWindows` (`CalendarHostOptions` of `@jsudc/react/headless`) overrides the shading.
     */
    business_hours: z.tuple([Hour, Hour]).default([9, 18]),
    hour_height_px: z.number().int().min(16).max(240).default(48),
    show_now_line: z.boolean().default(true),
    week_starts_on: z.enum(["monday", "sunday"]).default("monday"),
    month_max_chips_per_day: z.number().int().min(1).default(4),
    /** Where the time grid scrolls to on open (hours, 7.5 = 07:30); else the first business hour. */
    scroll_to_hour: Hour.optional(),
    detail: CalendarDetailSchema.optional(),
  })
  .superRefine((o, ctx) => {
    if (o.business_hours[0] >= o.business_hours[1]) {
      ctx.addIssue({ code: "custom", path: ["business_hours"], message: "from must be before to" });
    }
    if (!o.available_presets.includes(o.default_preset)) {
      ctx.addIssue({
        code: "custom",
        path: ["default_preset"],
        message: "default_preset must be one of available_presets",
      });
    }
  });

export type CalendarOptionsInput = z.input<typeof CalendarOptionsSchema>;
export type CalendarOptions = z.output<typeof CalendarOptionsSchema>;

/** The all-day keys of a block, when it has all three (`all_day_field` and its two dates). */
export function calendarAllDay(
  opts: Pick<CalendarOptions, "all_day_field" | "start_date_field" | "end_date_field">,
): { all_day_field: string; start_date_field: string; end_date_field: string } | null {
  const { all_day_field, start_date_field, end_date_field } = opts;
  return all_day_field && start_date_field && end_date_field
    ? { all_day_field, start_date_field, end_date_field }
    : null;
}

/**
 * What a schema says against a calendar block: start and end must be
 * `datetime` fields, `all_day_field` (`bool`) comes with `start_date_field`
 * and `end_date_field` (`date`) or not at all, and every other field the
 * calendar reads must exist. Empty when the block fits. The registry refuses
 * a collection otherwise.
 */
export function calendarOptionsProblems(opts: CalendarOptions, schema: SchemaDoc): string[] {
  const problems: string[] = [];
  const live = (f: string) => {
    const def = schema.fields[f];
    return def && !def.deleted ? def : undefined;
  };
  for (const key of ["start_field", "end_field"] as const) {
    const def = live(opts[key]);
    if (!def) problems.push(`${key}: ${opts[key]} is not a field of the schema`);
    else if (def.type !== "datetime") {
      problems.push(`${key}: ${opts[key]} is ${def.type}, a calendar needs datetime`);
    }
  }
  const allDayKeys = [
    ["all_day_field", "bool"],
    ["start_date_field", "date"],
    ["end_date_field", "date"],
  ] as const;
  const given = allDayKeys.filter(([key]) => opts[key]);
  if (given.length > 0 && given.length < allDayKeys.length) {
    const missing = allDayKeys.filter(([key]) => !opts[key]).map(([key]) => key);
    problems.push(
      `${given.map(([key]) => key).join(", ")}: all_day_field, start_date_field and end_date_field come together, ${missing.join(" and ")} missing`,
    );
  }
  for (const [key, type] of given) {
    const field = opts[key] as string;
    const def = live(field);
    if (!def) problems.push(`${key}: ${field} is not a field of the schema`);
    else if (def.type !== type) problems.push(`${key}: ${field} is ${def.type}, it needs ${type}`);
  }
  const read = [
    ["title_field", opts.title_field],
    ...(opts.color_field ? [["color_field", opts.color_field]] : []),
    ...(opts.color_value_field ? [["color_value_field", opts.color_value_field]] : []),
    ...(opts.style_field ? [["style_field", opts.style_field]] : []),
    ...(opts.series_field ? [["series_field", opts.series_field]] : []),
    ...(opts.zone_field ? [["zone_field", opts.zone_field]] : []),
    ...(opts.detail?.fields ?? []).map((f, i) => [`detail.fields[${i}]`, f.field]),
  ];
  for (const [key, field] of read) {
    if (field && !live(field)) problems.push(`${key}: ${field} is not a field of the schema`);
  }
  if (opts.editable_field) {
    const def = live(opts.editable_field);
    if (!def) problems.push(`editable_field: ${opts.editable_field} is not a field of the schema`);
    else if (def.type !== "bool") {
      problems.push(`editable_field: ${opts.editable_field} is ${def.type}, it needs bool`);
    }
  }
  if (opts.group_field) {
    const def = live(opts.group_field);
    if (!def) problems.push(`group_field: ${opts.group_field} is not a field of the schema`);
    else if (def.type !== "enum" && !(def.type === "lookup" && def.lookup)) {
      // A legend names its entries: an id with nothing to call it by is not a legend.
      problems.push(
        `group_field: ${opts.group_field} is ${def.type}, it needs enum or lookup (with a label_field)`,
      );
    }
  }
  return problems;
}
