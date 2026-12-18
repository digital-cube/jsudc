import { describe, expect, it } from "vitest";
import {
  isPlannerPreset,
  PLANNER_UNPLACED_SIDES,
  PlannerOptionsSchema,
  plannerOptionsProblems,
  plannerPresets,
  type SchemaDoc,
  ViewConfigSchema,
} from "../src/index.js";

const schema = {
  name: "work_orders",
  version: 1,
  fields: {
    scheduled_for: { type: "date" },
    scheduled_to: { type: "date" },
    starts_at: { type: "datetime" },
    title: { type: "string" },
    customer_name: { type: "string" },
    status: { type: "enum", values: ["planned", "done"] },
    assignee_ids: { type: "string_array" },
    team: { type: "string" },
    technician: {
      type: "lookup",
      lookup: { collection: "people", key_field: "id", label_field: "name" },
    },
    gone: { type: "date", deleted: true },
  },
} as unknown as SchemaDoc;

describe("PlannerOptions", () => {
  it("needs start_field and row_field, and fills every other default", () => {
    expect(PlannerOptionsSchema.safeParse({}).success).toBe(false);
    expect(PlannerOptionsSchema.safeParse({ start_field: "scheduled_for" }).success).toBe(false);
    expect(
      PlannerOptionsSchema.parse({ start_field: "scheduled_for", row_field: "assignee_ids" }),
    ).toEqual({
      start_field: "scheduled_for",
      row_field: "assignee_ids",
      default_preset: "weeks",
      weeks: 16,
      weeks_before: 5,
      today_offset_days: 2,
      week_starts_on: 1,
      day_width: "3.5rem",
      label_days: 3,
      load_weeks: 4,
      unplaced: { enabled: false, undated: false, side: "end", sections: true },
    });
  });

  it("parses the ticket's block, keys it does not read kept", () => {
    const o = PlannerOptionsSchema.parse({
      start_field: "scheduled_for",
      end_field: "scheduled_to",
      row_field: "assignee_ids",
      title_field: "customer_name",
      color_field: "status",
      default_preset: "weeks",
      weeks: 16,
      weeks_before: 5,
      today_offset_days: 2,
      week_starts_on: 1,
      day_width: "3.5rem",
      empty_label: "Unassigned",
      vivex_only: true,
    });
    expect(o.end_field).toBe("scheduled_to");
    expect(o.empty_label).toBe("Unassigned");
    expect((o as Record<string, unknown>).vivex_only).toBe(true);
  });

  it("J8c: the day preset, the presets a person may switch between, the unplaced column", () => {
    const base = { start_field: "scheduled_for", row_field: "assignee_ids" };
    const day = PlannerOptionsSchema.parse({
      ...base,
      default_preset: "day",
      presets: ["weeks", "day"],
      unplaced: {
        enabled: true,
        label: "Nedodeljeno",
        undated: true,
        undated_filter: { field: "status", op: "neq", value: "done" },
      },
    });
    expect(day.default_preset).toBe("day");
    expect(plannerPresets(day)).toEqual(["weeks", "day"]);
    expect(day.unplaced).toEqual({
      enabled: true,
      label: "Nedodeljeno",
      undated: true,
      undated_filter: { field: "status", op: "neq", value: "done" },
      side: "end",
      sections: true,
    });
    // Without `presets`: the default alone (no control is drawn), as J8b.
    expect(plannerPresets(PlannerOptionsSchema.parse(base))).toEqual(["weeks"]);
    expect(plannerPresets(PlannerOptionsSchema.parse({ ...base, default_preset: "day" }))).toEqual([
      "day",
    ]);
    // `unplaced: {enabled: true}` alone: no undated list.
    expect(PlannerOptionsSchema.parse({ ...base, unplaced: { enabled: true } }).unplaced).toEqual({
      enabled: true,
      undated: false,
      side: "end",
      sections: true,
    });
    // M10: `sections: false`, one list with no titles.
    expect(
      PlannerOptionsSchema.parse({ ...base, unplaced: { enabled: true, sections: false } }).unplaced
        .sections,
    ).toBe(false);
    // `side: start`: the column before the row heads.
    expect(
      PlannerOptionsSchema.parse({ ...base, unplaced: { enabled: true, side: "start" } }).unplaced
        .side,
    ).toBe("start");
    expect(PLANNER_UNPLACED_SIDES).toEqual(["start", "end"]);
    // M10 (2/2): an empty day cell's text; absent by default, never empty.
    expect(PlannerOptionsSchema.parse(base).empty_cell_label).toBeUndefined();
    expect(PlannerOptionsSchema.parse({ ...base, empty_cell_label: "Free" }).empty_cell_label).toBe(
      "Free",
    );
    expect(() => PlannerOptionsSchema.parse({ ...base, empty_cell_label: "" })).toThrow();
    expect(isPlannerPreset("day")).toBe(true);
    expect(isPlannerPreset("week")).toBe(false);
  });

  it("refuses a default_preset outside presets, an empty list, an unknown preset, a bad filter", () => {
    const base = { start_field: "a", row_field: "b" };
    const no = (o: Record<string, unknown>) =>
      expect(PlannerOptionsSchema.safeParse({ ...base, ...o }).success).toBe(false);
    no({ default_preset: "day", presets: ["weeks"] });
    no({ presets: [] });
    no({ presets: ["weeks", "month"] });
    no({ unplaced: { enabled: "yes" } });
    no({ unplaced: { undated_filter: { field: "status", op: "near" } } });
    no({ unplaced: { enabled: true, side: "left" } });
  });

  it("week_starts_on takes a number or the calendar's names", () => {
    const at = (v: unknown) =>
      PlannerOptionsSchema.parse({ start_field: "a", row_field: "b", week_starts_on: v })
        .week_starts_on;
    expect(at(0)).toBe(0);
    expect(at("sunday")).toBe(0);
    expect(at("monday")).toBe(1);
    expect(at("saturday")).toBe(6);
    expect(() => at(7)).toThrow();
    expect(() => at("someday")).toThrow();
  });

  it("refuses weeks_before that leaves today's week out, an unknown preset, a bad width", () => {
    const base = { start_field: "a", row_field: "b" };
    expect(PlannerOptionsSchema.safeParse({ ...base, weeks: 4, weeks_before: 4 }).success).toBe(
      false,
    );
    expect(PlannerOptionsSchema.safeParse({ ...base, default_preset: "month" }).success).toBe(
      false,
    );
    expect(PlannerOptionsSchema.safeParse({ ...base, day_width: 0 }).success).toBe(false);
    expect(PlannerOptionsSchema.parse({ ...base, day_width: 48 }).day_width).toBe(48);
  });
});

describe("plannerOptionsProblems", () => {
  const parse = (block: Record<string, unknown>) =>
    PlannerOptionsSchema.parse({
      start_field: "scheduled_for",
      row_field: "assignee_ids",
      ...block,
    });

  it("a block that fits has none", () => {
    expect(
      plannerOptionsProblems(
        parse({ end_field: "scheduled_to", title_field: "customer_name", color_field: "status" }),
        schema,
      ),
    ).toEqual([]);
    // A datetime start and a lookup row field fit as well.
    expect(
      plannerOptionsProblems(parse({ start_field: "starts_at", row_field: "technician" }), schema),
    ).toEqual([]);
    expect(plannerOptionsProblems(parse({ row_field: "status" }), schema)).toEqual([]);
  });

  it("start_field and end_field need a date or a datetime", () => {
    expect(plannerOptionsProblems(parse({ start_field: "title" }), schema)).toEqual([
      "start_field: title is string, a planner needs date or datetime",
    ]);
    expect(plannerOptionsProblems(parse({ end_field: "status" }), schema)).toEqual([
      "end_field: status is enum, a planner needs date or datetime",
    ]);
    expect(
      plannerOptionsProblems(parse({ start_field: "nope", end_field: "gone" }), schema),
    ).toEqual([
      "start_field: nope is not a field of the schema",
      "end_field: gone is not a field of the schema",
    ]);
  });

  it("row_field needs a field the planner draws rows by", () => {
    expect(plannerOptionsProblems(parse({ row_field: "team" }), schema)).toEqual([
      "row_field: team is string, a planner needs enum, lookup, lookup_array, relation or string_array",
    ]);
    expect(plannerOptionsProblems(parse({ row_field: "who" }), schema)).toEqual([
      "row_field: who is not a field of the schema",
    ]);
  });

  it("title_field and color_field must exist", () => {
    expect(
      plannerOptionsProblems(parse({ title_field: "name", color_field: "tone" }), schema),
    ).toEqual([
      "title_field: name is not a field of the schema",
      "color_field: tone is not a field of the schema",
    ]);
  });

  it("the undated list's filter names fields of the schema", () => {
    const unplaced = (undated_filter: unknown) => ({
      unplaced: { enabled: true, undated: true, undated_filter },
    });
    expect(
      plannerOptionsProblems(
        parse(unplaced({ field: "status", op: "neq", value: "done" })),
        schema,
      ),
    ).toEqual([]);
    expect(
      plannerOptionsProblems(
        parse(
          unplaced({
            and: [
              { field: "state", op: "eq", value: "open" },
              { not: { field: "gone", op: "is_null" } },
            ],
          }),
        ),
        schema,
      ),
    ).toEqual([
      "unplaced.undated_filter: state is not a field of the schema",
      "unplaced.undated_filter: gone is not a field of the schema",
    ]);
  });
});

describe("a view with the planner", () => {
  it("lists planner and needs planner_options", () => {
    const r = ViewConfigSchema.safeParse({ available_renderers: ["table", "planner"] });
    expect(r.success).toBe(false);
    const view = ViewConfigSchema.parse({
      available_renderers: ["table", "cards", "planner"],
      planner_options: { start_field: "scheduled_for", row_field: "assignee_ids" },
    });
    expect(view.planner_options?.weeks).toBe(16);
  });
});
