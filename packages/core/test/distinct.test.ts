import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  assertDistinctField,
  CapabilitiesSchema,
  DEFAULT_DISTINCT_LIMIT,
  DistinctRequestSchema,
  DistinctResponseSchema,
  distinctOf,
  distinctProblem,
  filter as f,
  MAX_DISTINCT_LIMIT,
  supportsDistinct,
  UdcError,
} from "../src/index.js";

describe("distinct: the request and response schemas", () => {
  it("is a registered action with its schemas", () => {
    expect(ACTIONS.distinct.request).toBe(DistinctRequestSchema);
    expect(ACTIONS.distinct.response).toBe(DistinctResponseSchema);
  });

  it("takes a field, a filter, a search, a limit and counts", () => {
    const req = {
      collection: "deals",
      field: "stage",
      filter: f.eq("owner", "ana"),
      search: "won",
      limit: 50,
      counts: true,
    };
    expect(DistinctRequestSchema.parse(req)).toEqual(req);
    expect(DistinctRequestSchema.parse({ collection: "deals", field: "stage" })).toEqual({
      collection: "deals",
      field: "stage",
    });
  });

  it("refuses a missing field, a limit out of range and a malformed filter", () => {
    expect(DistinctRequestSchema.safeParse({ collection: "deals" }).success).toBe(false);
    expect(DistinctRequestSchema.safeParse({ collection: "d", field: "" }).success).toBe(false);
    for (const limit of [0, -1, 1.5, MAX_DISTINCT_LIMIT + 1]) {
      expect(DistinctRequestSchema.safeParse({ collection: "d", field: "f", limit }).success).toBe(
        false,
      );
    }
    expect(
      DistinctRequestSchema.safeParse({ collection: "d", field: "f", limit: MAX_DISTINCT_LIMIT })
        .success,
    ).toBe(true);
    expect(
      DistinctRequestSchema.safeParse({ collection: "d", field: "f", filter: { And: [] } }).success,
    ).toBe(false);
  });

  it("answers values (with or without counts), has_null and truncated", () => {
    const ok = {
      values: [{ value: "lead", count: 3 }, { value: 7 }],
      has_null: true,
      null_count: 2,
      truncated: false,
    };
    expect(DistinctResponseSchema.parse(ok)).toEqual(ok);
    expect(DistinctResponseSchema.safeParse({ values: [], truncated: false }).success).toBe(false);
    expect(
      DistinctResponseSchema.safeParse({
        values: [{ value: "a", count: -1 }],
        has_null: false,
        truncated: false,
      }).success,
    ).toBe(false);
  });

  it("is a capability: absent (an older server) means no", () => {
    const caps = {
      mutate: true,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      supported_filter_ops: ["eq"],
    };
    expect(supportsDistinct(CapabilitiesSchema.parse(caps))).toBe(false);
    expect(supportsDistinct(CapabilitiesSchema.parse({ ...caps, distinct: true }))).toBe(true);
    expect(supportsDistinct(CapabilitiesSchema.parse({ ...caps, distinct: false }))).toBe(false);
    expect(supportsDistinct(undefined)).toBe(false);
  });
});

describe("distinctProblem: which fields may be asked", () => {
  it("refuses a missing or deleted field and the types with no sensible distinct", () => {
    expect(distinctProblem("x", undefined)).toMatch(/unknown field/);
    expect(distinctProblem("x", { type: "string", deleted: true })).toMatch(/unknown field/);
    for (const type of ["json", "text", "image"] as const) {
      expect(distinctProblem("x", { type })).toMatch(`not supported on the ${type} field`);
    }
    for (const type of [
      "string",
      "integer",
      "decimal",
      "date",
      "datetime",
      "bool",
      "lookup",
      "lookup_array",
      "string_array",
    ] as const) {
      expect(distinctProblem("x", { type })).toBeNull();
    }
  });

  it("lets a search narrow text-like fields only (a blank search is no search)", () => {
    expect(distinctProblem("x", { type: "string" }, { search: "a" })).toBeNull();
    expect(distinctProblem("x", { type: "string_array" }, { search: "a" })).toBeNull();
    expect(distinctProblem("x", { type: "integer" }, { search: "2" })).toMatch(/search/);
    expect(distinctProblem("x", { type: "lookup" }, { search: "a" })).toMatch(/search/);
    expect(distinctProblem("x", { type: "integer" }, { search: "  " })).toBeNull();
  });

  it("throws the validation_error the server answers", () => {
    try {
      assertDistinctField("notes", { type: "text" });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UdcError);
      expect((err as UdcError).code).toBe("validation_error");
      expect((err as UdcError).details).toEqual({ field: "notes", where: "distinct" });
    }
  });
});

describe("distinctOf: distinct in memory", () => {
  const rows = [
    { stage: "won", amount: 10, closed: "2026-03-01", hot: true, tags: ["b", "a"], owner: 7 },
    { stage: "lead", amount: 9, closed: "2026-01-15", hot: false, tags: ["a", "a"], owner: "7" },
    { stage: "Lost", amount: 100, closed: null, hot: true, tags: [], owner: 3 },
    { stage: "won", amount: 10.0, closed: "2026-03-01", tags: null, owner: null },
    { stage: null, amount: 2, closed: "2025-12-31", hot: false, tags: ["c", null] },
  ];

  it("orders numbers as numbers, not as text", () => {
    const res = distinctOf(rows, { field: "amount", type: "integer" });
    expect(res.values.map((v) => v.value)).toEqual([2, 9, 10, 100]);
    expect(res).toMatchObject({ has_null: false, truncated: false });
  });

  it("orders dates by time and reports a missing value once, apart", () => {
    const res = distinctOf(rows, { field: "closed", type: "date" });
    expect(res.values.map((v) => v.value)).toEqual(["2025-12-31", "2026-01-15", "2026-03-01"]);
    expect(res.has_null).toBe(true);
    expect(res.values.some((v) => v.value === null)).toBe(false);
  });

  it("merges two spellings of one instant", () => {
    const res = distinctOf(
      [
        { at: "2026-05-01T10:00:00Z" },
        { at: "2026-05-01T12:00:00+02:00" },
        { at: "2026-05-01T09:00:00Z" },
      ],
      { field: "at", type: "datetime" },
    );
    expect(res.values.map((v) => v.value)).toEqual([
      "2026-05-01T09:00:00Z",
      "2026-05-01T10:00:00Z",
    ]);
  });

  it("orders text by locale, not by code point", () => {
    const res = distinctOf(rows, { field: "stage", type: "string" });
    expect(res.values.map((v) => v.value)).toEqual(["lead", "Lost", "won"]);
    expect(res.has_null).toBe(true);
  });

  it("orders bools false first; a row without the field is null", () => {
    const res = distinctOf(rows, { field: "hot", type: "bool" });
    expect(res.values.map((v) => v.value)).toEqual([false, true]);
    expect(res.has_null).toBe(true);
  });

  it("lists the elements of an array field, each once per row; [] is not null", () => {
    const res = distinctOf(rows, { field: "tags", type: "string_array", counts: true });
    expect(res.values).toEqual([
      { value: "a", count: 2 },
      { value: "b", count: 1 },
      { value: "c", count: 1 },
    ]);
    expect(res).toMatchObject({ has_null: true, null_count: 1 });
  });

  it('treats 7 and "7" as one lookup key, as a filter does', () => {
    const res = distinctOf(rows, { field: "owner", type: "lookup", counts: true });
    expect(res.values).toEqual([
      { value: 3, count: 1 },
      { value: 7, count: 2 },
    ]);
    expect(res.null_count).toBe(2);
  });

  it("counts only when asked", () => {
    const res = distinctOf(rows, { field: "stage", type: "string" });
    expect(res.values.every((v) => !("count" in v))).toBe(true);
    expect("null_count" in res).toBe(false);
    const counted = distinctOf(rows, { field: "stage", type: "string", counts: true });
    expect(counted.values).toEqual([
      { value: "lead", count: 1 },
      { value: "Lost", count: 1 },
      { value: "won", count: 2 },
    ]);
    expect(counted.null_count).toBe(1);
  });

  it("only looks at the rows the filter matches", () => {
    const res = distinctOf(rows, { field: "stage", type: "string", filter: f.eq("hot", true) });
    expect(res.values.map((v) => v.value)).toEqual(["Lost", "won"]);
    expect(res.has_null).toBe(false);
  });

  it("answers limit values in order and says truncated when there are more", () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ n: 250 - i }));
    const res = distinctOf(many, { field: "n", type: "integer" });
    expect(res.values).toHaveLength(DEFAULT_DISTINCT_LIMIT);
    expect(res.values[0]?.value).toBe(1);
    expect(res.values.at(-1)?.value).toBe(200);
    expect(res.truncated).toBe(true);
    const three = distinctOf(many, { field: "n", type: "integer", limit: 3 });
    expect(three.values.map((v) => v.value)).toEqual([1, 2, 3]);
    expect(three.truncated).toBe(true);
    const exact = distinctOf(many.slice(0, 3), { field: "n", type: "integer", limit: 3 });
    expect(exact.truncated).toBe(false);
  });

  it("narrows the values with a search, case-insensitively; a missing value never matches", () => {
    const res = distinctOf(rows, { field: "stage", type: "string", search: " LO " });
    expect(res.values.map((v) => v.value)).toEqual(["Lost"]);
    expect(res.has_null).toBe(false);
    const tags = distinctOf(rows, { field: "tags", type: "string_array", search: "b" });
    expect(tags.values.map((v) => v.value)).toEqual(["b"]);
  });
});
