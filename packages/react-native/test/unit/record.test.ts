// The record sheet's model (spec 2026-11-30 §5.3, §8.3): which columns it lists and edits, what an
// editor starts from, the patch of what changed, a refused save's problems per field, and a
// datetime's wall time in the chosen zone.
import {
  type DescribeResponse,
  type Row,
  SchemaDocSchema,
  UdcError,
  ViewConfigSchema,
} from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  initialDraft,
  isEditableColumn,
  recordFields,
  recordPatch,
  saveProblems,
  wallDate,
  wallDateIso,
} from "../../src/record/model";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    name: { type: "string" },
    employees: { type: "integer" },
    revenue: { type: "decimal" },
    active: { type: "bool" },
    founded: { type: "date" },
    meeting: { type: "datetime" },
    owner: { type: "lookup", lookup: { collection: "org", label_field: "name" } },
    gone: { type: "string", deleted: true },
  },
});

const describeOf = (mutate: boolean): DescribeResponse =>
  ({
    collection: "companies",
    capabilities: { mutate },
    schema,
    view: ViewConfigSchema.parse({
      columns: [
        { field: "name", editable: true },
        { field: "employees", editable: true },
        { field: "revenue" },
        { field: "gone", editable: true },
        { field: "active", editable: true, hidden: true },
        { field: "name", id: "name2" },
        { field: "nowhere", editable: true },
      ],
    }),
  }) as unknown as DescribeResponse;

const row = (r: Record<string, unknown>): Row =>
  ({ __meta: { id: "c1", version: 2 }, ...r }) as Row;

describe("recordFields / isEditableColumn", () => {
  it("lists the visible columns once each; edits only with mutate, editable and a field", () => {
    const fields = recordFields(describeOf(true));
    expect(fields.map((f) => [f.field, f.editable])).toEqual([
      ["name", true],
      ["employees", true],
      ["revenue", false],
      ["nowhere", false],
    ]);
    expect(recordFields(describeOf(false)).some((f) => f.editable)).toBe(false);
    expect(isEditableColumn(describeOf(true), { field: "gone", editable: true })).toBe(false);
  });
});

describe("initialDraft", () => {
  it("is the input's text, the switch, or the stored value for a lookup and a datetime", () => {
    const f = schema.fields;
    expect(initialDraft(42, f.employees)).toBe("42");
    expect(initialDraft(null, f.name)).toBe("");
    expect(initialDraft(true, f.active)).toBe(true);
    expect(initialDraft("p1", f.owner)).toEqual({ picked: "p1" });
    expect(initialDraft(undefined, f.owner)).toEqual({ picked: null });
    expect(initialDraft("2026-10-27T01:00:00Z", f.meeting)).toEqual({
      picked: "2026-10-27T01:00:00Z",
    });
  });
});

describe("recordPatch", () => {
  const r = row({ name: "a", employees: 10, active: true, owner: "p1", founded: null });
  it("holds only what changed, as values", () => {
    expect(
      recordPatch(
        r,
        {
          name: "b",
          employees: "10",
          active: false,
          owner: { picked: "p1" },
          founded: "2020-01-31",
        },
        { schema },
      ),
    ).toEqual({ patch: { name: "b", active: false, founded: "2020-01-31" }, errors: {} });
  });
  it("an emptied field is null; '' and null are one", () => {
    expect(recordPatch(r, { name: "" }, { schema }).patch).toEqual({ name: null });
    expect(recordPatch(r, { founded: "" }, { schema }).patch).toEqual({});
  });
  it("text that is not a number is an error, capitalised, not a patch", () => {
    expect(recordPatch(r, { employees: "1.5", revenue: "x" }, { schema })).toEqual({
      patch: {},
      errors: { employees: "Must be a whole number", revenue: "Must be a number" },
    });
  });
});

describe("saveProblems", () => {
  const validation = (problems: unknown) =>
    new UdcError("validation_error", "row is invalid", { problems });
  it("each named field gets its problem", () => {
    expect(
      saveProblems(
        validation([
          { field: "name", message: "is required" },
          { field: "employees", message: "must be at least 0" },
          { field: "other", message: "x" },
        ]),
        ["name", "employees"],
      ),
    ).toEqual({ name: "Is required", employees: "Must be at least 0" });
  });
  it("naming none of the fields puts the message under the first; other errors are not problems", () => {
    expect(saveProblems(validation([]), ["name", "employees"])).toEqual({
      name: "Row is invalid",
    });
    expect(saveProblems(new UdcError("version_conflict", "stale"), ["name"])).toEqual({});
    expect(saveProblems(new Error("boom"), ["name"])).toEqual({});
  });
});

describe("wallDate / wallDateIso", () => {
  it("shows a stored instant as the zone's wall time, and reads a picked one back", () => {
    const d = wallDate("2026-10-27T01:00:00.000Z", "Asia/Tokyo");
    expect(
      d && [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()],
    ).toEqual([2026, 10, 27, 10, 0]);
    expect(wallDateIso(d as Date, "Asia/Tokyo")).toBe("2026-10-27T01:00:00.000Z");
    // Belgrade on the night the clocks go back (25 Oct 2026): 12:00 is UTC+1 by then.
    expect(wallDateIso(new Date(2026, 9, 25, 12, 0), "Europe/Belgrade")).toBe(
      "2026-10-25T11:00:00.000Z",
    );
    expect(wallDate(null, "UTC")).toBeNull();
    expect(wallDate("not a date", "UTC")).toBeNull();
  });
});
