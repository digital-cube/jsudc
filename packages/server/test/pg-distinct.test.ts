// `distinct` in SQL against `distinctOf` (the in-memory answer) over the same rows. Run on
// postgres_jsonb, and again on postgres_table and sqlite_table through their doubles
// (vitest.config.ts: TABLE_SUITES, SQLITE_SUITES), so one file covers every SQL source.
import {
  type DistinctResponse,
  distinctOf,
  type FilterNode,
  filter as f,
  SchemaDocSchema,
} from "@jsudc/core";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { PostgresJsonbSource } from "../src/sources/postgres-jsonb.js";
import type { SourceContext, SourceDistinctRequest } from "../src/sources/source.js";
import { rejectsWith, useTestDb } from "./helpers.js";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    tenant: { type: "string" },
    stage: { type: "string" },
    amount: { type: "integer" },
    price: { type: "decimal" },
    closed: { type: "date" },
    at: { type: "datetime" },
    hot: { type: "bool" },
    tags: { type: "string_array" },
    owner: { type: "lookup", lookup: { collection: "users", label_field: "name" } },
  },
});

// Text whose order is one under every source's text order (a collation, lower() + binary,
// localeCompare): no two values differ in case alone.
const rows = [
  {
    tenant: "a",
    stage: "won",
    amount: 10,
    price: 10.5,
    closed: "2026-03-01",
    at: "2026-05-01T10:00:00Z",
    hot: true,
    tags: ["x", "y"],
    owner: "u2",
  },
  {
    tenant: "a",
    stage: "lead",
    amount: 9,
    price: 2.25,
    closed: null,
    at: "2026-05-01T12:00:00+02:00",
    hot: false,
    tags: ["x", "x"],
    owner: "u1",
  },
  {
    tenant: "a",
    stage: null,
    amount: 100,
    price: 10.5,
    closed: "2026-01-02",
    at: null,
    tags: [],
    owner: null,
  },
  {
    tenant: "a",
    stage: "Lost",
    amount: 10,
    closed: "2025-12-31",
    at: "2026-04-30T23:00:00Z",
    hot: true,
    owner: "u2",
  },
  {
    tenant: "b",
    stage: "b-only",
    amount: 7,
    price: 99,
    closed: "2025-01-01",
    at: "2020-01-01T00:00:00Z",
    hot: true,
    tags: ["b-tag"],
    owner: "u9",
  },
];

const { db } = useTestDb();
const source = new PostgresJsonbSource({ db, table: "tasks", initialSchema: schema });

beforeAll(async () => {
  await db.execute(sql`truncate table tasks, udc_schema_revisions restart identity`);
  await db.execute(sql`
    insert into tasks (data) select value from jsonb_array_elements(${JSON.stringify(rows)}::jsonb)`);
});

const req = (field: string, more: Partial<SourceDistinctRequest> = {}): SourceDistinctRequest => ({
  field,
  def: schema.fields[field] as SourceDistinctRequest["def"],
  limit: 200,
  counts: false,
  ...more,
});

/** A datetime comes back in the source's own spelling of the instant: compared by instant. */
function normal(res: DistinctResponse, field: string): DistinctResponse {
  if (schema.fields[field]?.type !== "datetime") return res;
  return { ...res, values: res.values.map((v) => ({ ...v, value: Date.parse(String(v.value)) })) };
}

const expected = (
  field: string,
  more: { filter?: FilterNode; search?: string; limit?: number; counts?: boolean } = {},
  from = rows,
) => normal(distinctOf(from, { field, type: schema.fields[field]?.type, ...more }), field);

describe("distinct in SQL matches distinctOf", () => {
  const FIELDS = ["stage", "amount", "price", "closed", "at", "hot", "tags", "owner"];

  it.each(FIELDS)("%s: values in order, nulls apart", async (field) => {
    expect(normal(await source.distinct(req(field)), field)).toEqual(expected(field));
  });

  it.each(FIELDS)("%s: with counts", async (field) => {
    const res = await source.distinct(req(field, { counts: true }));
    expect(normal(res, field)).toEqual(expected(field, { counts: true }));
  });

  it.each(FIELDS)("%s: under a filter", async (field) => {
    const filter: FilterNode = f.or(f.eq("hot", true), f.isNull("closed"));
    const res = await source.distinct(req(field, { filter, counts: true }));
    expect(normal(res, field)).toEqual(expected(field, { filter, counts: true }));
  });

  it("cuts at limit and says truncated", async () => {
    const res = await source.distinct(req("amount", { limit: 2 }));
    expect(res).toEqual({ values: [{ value: 7 }, { value: 9 }], has_null: false, truncated: true });
    const exact = await source.distinct(req("amount", { limit: 4 }));
    expect(exact.truncated).toBe(false);
    expect(exact.values).toHaveLength(4);
  });

  it("narrows the values with a search (case-insensitive, literal); a null never matches", async () => {
    expect(await source.distinct(req("stage", { search: "LO" }))).toEqual(
      expected("stage", { search: "LO" }),
    );
    expect(await source.distinct(req("tags", { search: "Y", counts: true }))).toEqual(
      expected("tags", { search: "Y", counts: true }),
    );
    expect(await source.distinct(req("stage", { search: "%" }))).toEqual({
      values: [],
      has_null: false,
      truncated: false,
    });
  });

  it("lets no row outside the row scope contribute", async () => {
    const sctx: SourceContext = {
      ctx: undefined,
      collection: "tasks",
      rowScope: f.eq("tenant", "a"),
    };
    const inA = rows.filter((r) => r.tenant === "a");
    for (const field of ["stage", "amount", "tags", "owner"]) {
      const res = await source.distinct(req(field, { counts: true }), sctx);
      expect(normal(res, field), field).toEqual(expected(field, { counts: true }, inA));
    }
    const stages = (await source.distinct(req("stage"), sctx)).values.map((v) => v.value);
    expect(stages).not.toContain("b-only");
  });

  it("refuses a field the schema does not have, and a bad filter", async () => {
    await rejectsWith(source.distinct(req("nope")), "validation_error");
    await rejectsWith(
      source.distinct(req("stage", { filter: f.eq("nope", 1) })),
      "validation_error",
    );
    await rejectsWith(
      source.distinct(req("tags", { filter: f.gt("tags", "a") })),
      "unsupported_op",
    );
  });
});
