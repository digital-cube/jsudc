import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  CalendarOptionsSchema,
  calendarAllDay,
  calendarEventStyle,
  calendarOptionsProblems,
  SchemaDocSchema,
  safeCssColor,
  ViewConfigSchema,
} from "../src/index.js";

describe("CalendarOptions", () => {
  it("fills every default from an empty block", () => {
    expect(CalendarOptionsSchema.parse({})).toEqual({
      start_field: "start",
      end_field: "end",
      title_field: "title",
      color_map: {},
      default_preset: "week",
      available_presets: ["day", "workweek", "week", "month"],
      workweek_days: 5,
      agenda_days: 14,
      snap_minutes: 15,
      min_event_minutes: 15,
      business_hours: [9, 18],
      hour_height_px: 48,
      show_now_line: true,
      week_starts_on: "monday",
      month_max_chips_per_day: 4,
    });
  });

  it("normalises detail fields to {field, editable?} and defaults delete", () => {
    const opts = CalendarOptionsSchema.parse({
      detail: { fields: ["title", { field: "room", editable: true }] },
    });
    expect(opts.detail).toEqual({
      fields: [{ field: "title" }, { field: "room", editable: true }],
      delete: false,
    });
  });

  it("accepts biweekly and drops preset names jsudc does not draw (dclabs ndays)", () => {
    const opts = CalendarOptionsSchema.parse({
      available_presets: ["day", "ndays", "workweek", "week", "biweekly", "month"],
      default_preset: "workweek",
      n_days: 3,
      calendar_colors: {},
    });
    expect(opts.available_presets).toEqual(["day", "workweek", "week", "biweekly", "month"]);
    // Loose: keys jsudc does not read survive.
    expect(opts).toHaveProperty("n_days", 3);
  });

  it("accepts the agenda preset and its window (agenda_days)", () => {
    const opts = CalendarOptionsSchema.parse({
      available_presets: ["week", "agenda"],
      default_preset: "agenda",
      agenda_days: 30,
    });
    expect(opts.available_presets).toEqual(["week", "agenda"]);
    expect(opts.default_preset).toBe("agenda");
    expect(opts.agenda_days).toBe(30);
    expect(
      CalendarOptionsSchema.parse({ available_presets: ["agenda"], default_preset: "agenda" }),
    ).toHaveProperty("agenda_days", 14);
  });

  it.each([
    [{ agenda_days: 0 }, "agenda_days"],
    [{ agenda_days: 1.5 }, "agenda_days"],
    [{ business_hours: [18, 9] }, "business_hours"],
    [{ default_preset: "month", available_presets: ["day", "week"] }, "default_preset"],
    [{ available_presets: [] }, "available_presets"],
    [{ default_preset: "year" }, "default_preset"],
    [{ snap_minutes: 0 }, "snap_minutes"],
  ])("refuses %j", (block, path) => {
    const res = CalendarOptionsSchema.safeParse(block);
    expect(res.success).toBe(false);
    expect(res.error?.issues.map((i) => i.path[0])).toContain(path);
  });

  it("is validated inside a view", () => {
    expect(ViewConfigSchema.safeParse({ calendar_options: { hour_height_px: 2 } }).success).toBe(
      false,
    );
    const view = ViewConfigSchema.parse({
      available_renderers: ["calendar", "table"],
      calendar_options: { start_field: "starts_at", end_field: "ends_at" },
    });
    expect(view.calendar_options?.snap_minutes).toBe(15);
  });
});

describe("the backend's calendar views", () => {
  const view = (name: string) =>
    ViewConfigSchema.parse(
      parse(
        readFileSync(new URL(`./fixtures/collections/${name}/view.yaml`, import.meta.url), "utf8"),
      ),
    );

  it("appointments: a work week over start/end, coloured per doctor", () => {
    const opts = view("appointments").calendar_options;
    expect(opts).toMatchObject({
      start_field: "start",
      end_field: "end",
      color_field: "doctor",
      default_preset: "workweek",
      business_hours: [8, 20],
      hour_height_px: 64,
      scroll_to_hour: 7.5,
      snap_minutes: 15,
    });
    expect(Object.keys(opts?.color_map ?? {})).toHaveLength(8);
    expect(opts?.detail?.delete).toBe(true);
  });

  it("tickets: a week over starts_at/ends_at, coloured by priority", () => {
    const v = view("tickets");
    expect(v.available_renderers).toContain("calendar");
    expect(v.calendar_options).toMatchObject({
      start_field: "starts_at",
      end_field: "ends_at",
      title_field: "title",
      color_field: "priority",
      default_preset: "week",
    });
  });
});

describe("calendarOptionsProblems", () => {
  const schema = SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string" },
      start: { type: "datetime" },
      end: { type: "datetime" },
      day: { type: "date" },
      doctor: { type: "enum", values: ["a", "b"] },
      gone: { type: "datetime", deleted: true },
    },
  });
  const problems = (block: Record<string, unknown>) =>
    calendarOptionsProblems(CalendarOptionsSchema.parse(block), schema);

  it("is empty when every field fits", () => {
    expect(
      problems({ color_field: "doctor", detail: { fields: ["title", { field: "doctor" }] } }),
    ).toEqual([]);
  });

  it("names a missing, deleted or non-datetime start/end", () => {
    expect(problems({ start_field: "begins" })).toEqual([
      "start_field: begins is not a field of the schema",
    ]);
    expect(problems({ end_field: "gone" })).toEqual([
      "end_field: gone is not a field of the schema",
    ]);
    expect(problems({ start_field: "day" })).toEqual([
      "start_field: day is date, a calendar needs datetime",
    ]);
  });

  it("names a missing title, colour or detail field", () => {
    expect(
      problems({ title_field: "name", color_field: "dentist", detail: { fields: ["note"] } }),
    ).toEqual([
      "title_field: name is not a field of the schema",
      "color_field: dentist is not a field of the schema",
      "detail.fields[0]: note is not a field of the schema",
    ]);
  });
});

describe("all-day events as dates: all_day_field, start_date_field, end_date_field", () => {
  const schema = SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string" },
      start: { type: "datetime" },
      end: { type: "datetime" },
      is_all_day: { type: "bool" },
      start_date: { type: "date" },
      end_date: { type: "date" },
      label: { type: "string" },
      gone: { type: "date", deleted: true },
    },
  });
  const problems = (block: Record<string, unknown>) =>
    calendarOptionsProblems(CalendarOptionsSchema.parse(block), schema);
  const all = {
    all_day_field: "is_all_day",
    start_date_field: "start_date",
    end_date_field: "end_date",
  };

  it("parses the three keys, all optional; a block without them parses as before", () => {
    const opts = CalendarOptionsSchema.parse(all);
    expect(opts).toMatchObject(all);
    expect(calendarAllDay(opts)).toEqual(all);
    const plain = CalendarOptionsSchema.parse({});
    expect("all_day_field" in plain).toBe(false);
    expect(calendarAllDay(plain)).toBeNull();
    expect(problems({})).toEqual([]);
  });

  it("is empty when the three fit: bool, date, date", () => {
    expect(problems(all)).toEqual([]);
  });

  it("refuses one without the others", () => {
    expect(problems({ all_day_field: "is_all_day" })).toEqual([
      "all_day_field: all_day_field, start_date_field and end_date_field come together, start_date_field and end_date_field missing",
    ]);
    expect(problems({ start_date_field: "start_date", end_date_field: "end_date" })).toEqual([
      "start_date_field, end_date_field: all_day_field, start_date_field and end_date_field come together, all_day_field missing",
    ]);
    expect(calendarAllDay(CalendarOptionsSchema.parse({ all_day_field: "is_all_day" }))).toBeNull();
  });

  it("wants bool for the first and date for the two dates", () => {
    expect(
      problems({ all_day_field: "label", start_date_field: "start", end_date_field: "gone" }),
    ).toEqual([
      "all_day_field: label is string, it needs bool",
      "start_date_field: start is datetime, it needs date",
      "end_date_field: gone is not a field of the schema",
    ]);
  });
});

describe("a row's own look: color_value_field, style_field, editable_field", () => {
  const schema = SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string" },
      start: { type: "datetime" },
      end: { type: "datetime" },
      label_color: { type: "string" },
      display_style: { type: "enum", values: ["solid", "tentative", "cancelled", "busy"] },
      can_edit: { type: "bool" },
      owner: { type: "string" },
    },
  });
  const problems = (block: Record<string, unknown>) =>
    calendarOptionsProblems(CalendarOptionsSchema.parse(block), schema);

  it("parses the three keys, all optional", () => {
    const opts = CalendarOptionsSchema.parse({
      color_value_field: "label_color",
      style_field: "display_style",
      editable_field: "can_edit",
    });
    expect(opts).toMatchObject({
      color_value_field: "label_color",
      style_field: "display_style",
      editable_field: "can_edit",
    });
    const none = CalendarOptionsSchema.parse({});
    expect(none).not.toHaveProperty("color_value_field");
    expect(none).not.toHaveProperty("style_field");
    expect(none).not.toHaveProperty("editable_field");
  });

  it("checks them against the schema", () => {
    expect(
      problems({
        color_value_field: "label_color",
        style_field: "display_style",
        editable_field: "can_edit",
      }),
    ).toEqual([]);
    expect(
      problems({ color_value_field: "tint", style_field: "look", editable_field: "may" }),
    ).toEqual([
      "color_value_field: tint is not a field of the schema",
      "style_field: look is not a field of the schema",
      "editable_field: may is not a field of the schema",
    ]);
    expect(problems({ editable_field: "owner" })).toEqual([
      "editable_field: owner is string, it needs bool",
    ]);
  });

  it("series_field: optional, any type, but a field of the schema", () => {
    expect(CalendarOptionsSchema.parse({})).not.toHaveProperty("series_field");
    expect(CalendarOptionsSchema.parse({ series_field: "owner" })).toMatchObject({
      series_field: "owner",
    });
    expect(() => CalendarOptionsSchema.parse({ series_field: "" })).toThrow();
    expect(problems({ series_field: "owner" })).toEqual([]);
    expect(problems({ series_field: "series_id" })).toEqual([
      "series_field: series_id is not a field of the schema",
    ]);
  });

  it("zone_field: optional, any type, but a field of the schema", () => {
    expect(CalendarOptionsSchema.parse({})).not.toHaveProperty("zone_field");
    expect(CalendarOptionsSchema.parse({ zone_field: "owner" })).toMatchObject({
      zone_field: "owner",
    });
    expect(() => CalendarOptionsSchema.parse({ zone_field: "" })).toThrow();
    expect(problems({ zone_field: "owner" })).toEqual([]);
    expect(problems({ zone_field: "tz" })).toEqual(["zone_field: tz is not a field of the schema"]);
  });

  it("checks group_field: an enum or a lookup, something a legend can name", () => {
    const grouped = SchemaDocSchema.parse({
      version: "v1",
      fields: {
        title: { type: "string" },
        start: { type: "datetime" },
        end: { type: "datetime" },
        kind: { type: "enum", values: ["work", "home"] },
        owner: { type: "lookup", lookup: { collection: "people", label_field: "name" } },
        owner_id: { type: "string" },
        tags: { type: "lookup_array", lookup: { collection: "tags", label_field: "name" } },
      },
    });
    const check = (group_field: string) =>
      calendarOptionsProblems(CalendarOptionsSchema.parse({ group_field }), grouped);
    expect(CalendarOptionsSchema.parse({})).not.toHaveProperty("group_field");
    expect(check("kind")).toEqual([]);
    expect(check("owner")).toEqual([]);
    expect(check("owner_id")).toEqual([
      "group_field: owner_id is string, it needs enum or lookup (with a label_field)",
    ]);
    expect(check("tags")).toEqual([
      "group_field: tags is lookup_array, it needs enum or lookup (with a label_field)",
    ]);
    expect(check("nope")).toEqual(["group_field: nope is not a field of the schema"]);
  });

  it.each([
    ["#e11d48"],
    ["#2563EB"],
    ["#abc"],
    ["#abcd"],
    ["#11223344"],
    ["rgb(225, 29, 72)"],
    ["rgba(225,29,72,0.5)"],
    ["rgb(225 29 72 / 50%)"],
    ["hsl(350 89% 60%)"],
    ["hsla(350deg, 89%, 60%, .4)"],
    ["red"],
    ["RebeccaPurple"],
    ["transparent"],
  ])("safeCssColor keeps the colour %s", (value) => {
    expect(safeCssColor(value)).toBe(value);
  });

  it.each([
    ["red; background:url(x)"],
    ["#e11d48;color:red"],
    ["url(x)"],
    ["var(--primary)"],
    ["rgb(1,2,3)) , url(//evil)"],
    ["rgb()"],
    ["rgb(a,b,c)"],
    ["expression(alert(1))"],
    ["notacolour"],
    ["#12"],
    ["#ggg"],
    [""],
    [" "],
    [null],
    [undefined],
    [42],
    [{ color: "red" }],
  ])("safeCssColor refuses %j", (value) => {
    expect(safeCssColor(value)).toBeNull();
  });

  it("safeCssColor trims what it keeps", () => {
    expect(safeCssColor("  #e11d48 ")).toBe("#e11d48");
  });

  it.each([
    ["solid", "solid"],
    ["tentative", "tentative"],
    ["Cancelled", "cancelled"],
    [" busy ", "busy"],
    ["maybe", "solid"],
    ["", "solid"],
    [null, "solid"],
    [undefined, "solid"],
    [1, "solid"],
  ])("calendarEventStyle(%j) is %s", (value, style) => {
    expect(calendarEventStyle(value)).toBe(style);
  });
});
