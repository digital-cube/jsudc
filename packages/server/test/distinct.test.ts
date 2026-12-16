// `distinct` through the dispatcher (no database): the generic layer's refusals and row scope
// on the memory source, a host's own source without it, and the other array-backed sources
// (filesystem, http_api over its recorded fixture).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type DistinctResponse,
  distinctOf,
  type FilterNode,
  SchemaDocSchema,
  type UdcMessage,
  ViewConfigSchema,
} from "@jsudc/core";
import { describe, expect, it, vi } from "vitest";
import { createDispatcher, type Dispatcher } from "../src/dispatcher.js";
import { CollectionRegistry, readCollectionAssets } from "../src/registry.js";
import { FilesystemSource } from "../src/sources/filesystem.js";
import { HttpApiSource } from "../src/sources/http-api.js";
import { MemorySource } from "../src/sources/memory.js";
import type { Source } from "../src/sources/source.js";
import { COLLECTIONS_DIR, HTTP_FIXTURES } from "./common.js";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    tenant: { type: "string" },
    stage: { type: "string" },
    amount: { type: "integer" },
    closed: { type: "date" },
    hot: { type: "bool" },
    tags: { type: "string_array" },
    notes: { type: "text" },
    meta: { type: "json" },
    secret: { type: "string" },
    old: { type: "string", deleted: true },
  },
});
const view = ViewConfigSchema.parse({});

const rows = [
  { tenant: "a", stage: "won", amount: 10, closed: "2026-03-01", hot: true, tags: ["x", "y"] },
  { tenant: "a", stage: "lead", amount: 9, closed: null, hot: false, tags: ["x"] },
  { tenant: "a", stage: null, amount: 100, closed: "2026-01-02", tags: [] },
  // Tenant b's rows hold values tenant a must never see.
  { tenant: "b", stage: "b-only", amount: 7, closed: "2025-01-01", hot: true, tags: ["b-tag"] },
  { tenant: "b", stage: "won", amount: 10, closed: "2026-03-01", hot: true },
];

/** A memory source whose `notFilterable` keeps `secret` out of filters, as postgres_table's can. */
function hiding(source: Source): Source {
  return Object.assign(Object.create(source) as Source, { notFilterable: ["secret"] });
}

interface Ctx {
  tenant?: string;
}

function setup(extra: (registry: CollectionRegistry) => void = () => {}) {
  const registry = new CollectionRegistry();
  registry.register({ name: "deals", source: hiding(new MemorySource({ schema, rows })), view });
  extra(registry);
  const dispatcher = createDispatcher<Ctx>(registry, {
    log: { error: vi.fn() },
    rowScope: (ctx, collection) =>
      collection === "deals" && ctx?.tenant
        ? { field: "tenant", op: "eq", value: ctx.tenant }
        : undefined,
  });
  return { registry, dispatcher };
}

async function call(d: Dispatcher, payload: unknown, ctx?: Ctx): Promise<UdcMessage> {
  return d.dispatch({ kind: "udc.distinct", id: "m1", payload }, ctx);
}

async function ok(d: Dispatcher, payload: unknown, ctx?: Ctx): Promise<DistinctResponse> {
  const res = await call(d, payload, ctx);
  expect(res.kind, JSON.stringify(res.payload)).toBe("udc.distinct.ok");
  return res.payload as DistinctResponse;
}

async function err(d: Dispatcher, payload: unknown, ctx?: Ctx) {
  const res = await call(d, payload, ctx);
  expect(res.kind).toBe("udc.distinct.err");
  return res.payload as { code: string; message: string; details?: Record<string, unknown> };
}

const values = (r: DistinctResponse) => r.values.map((v) => v.value);

describe("distinct through the dispatcher (memory source)", () => {
  it("is announced in the capabilities", async () => {
    const { dispatcher } = setup();
    const res = await dispatcher.dispatch({
      kind: "udc.describe",
      id: "d",
      payload: { collection: "deals" },
    });
    expect((res.payload as { capabilities: { distinct?: boolean } }).capabilities.distinct).toBe(
      true,
    );
  });

  it("answers the values in the field's order, the default limit and has_null", async () => {
    const { dispatcher } = setup();
    expect(await ok(dispatcher, { collection: "deals", field: "amount" })).toEqual({
      values: [{ value: 7 }, { value: 9 }, { value: 10 }, { value: 100 }],
      has_null: false,
      truncated: false,
    });
    const closed = await ok(dispatcher, { collection: "deals", field: "closed", counts: true });
    expect(closed).toEqual({
      values: [
        { value: "2025-01-01", count: 1 },
        { value: "2026-01-02", count: 1 },
        { value: "2026-03-01", count: 2 },
      ],
      has_null: true,
      null_count: 1,
      truncated: false,
    });
  });

  it("applies the filter, the limit and the search", async () => {
    const { dispatcher } = setup();
    const hot = await ok(dispatcher, {
      collection: "deals",
      field: "stage",
      filter: { field: "hot", op: "eq", value: true },
    });
    expect(values(hot)).toEqual(["b-only", "won"]);
    const two = await ok(dispatcher, { collection: "deals", field: "amount", limit: 2 });
    expect(two).toMatchObject({ values: [{ value: 7 }, { value: 9 }], truncated: true });
    const searched = await ok(dispatcher, { collection: "deals", field: "tags", search: " X " });
    expect(searched).toEqual({ values: [{ value: "x" }], has_null: false, truncated: false });
  });

  it("matches distinctOf over the rows the filter selects", async () => {
    const { dispatcher } = setup();
    const filter: FilterNode = {
      or: [
        { field: "amount", op: "gte", value: 10 },
        { field: "hot", op: "eq", value: false },
      ],
    };
    for (const field of ["stage", "amount", "closed", "hot", "tags"]) {
      const type = schema.fields[field]?.type;
      expect(
        await ok(dispatcher, { collection: "deals", field, filter, counts: true }),
        field,
      ).toEqual(distinctOf(rows, { field, type, filter, counts: true }));
    }
  });

  describe("the row scope", () => {
    it("lets no row outside it contribute a value, a count or a null", async () => {
      const { dispatcher } = setup();
      const a = { tenant: "a" };
      const stage = await ok(dispatcher, { collection: "deals", field: "stage", counts: true }, a);
      expect(stage).toEqual({
        values: [
          { value: "lead", count: 1 },
          { value: "won", count: 1 },
        ],
        has_null: true,
        null_count: 1,
        truncated: false,
      });
      const tags = await ok(dispatcher, { collection: "deals", field: "tags" }, a);
      expect(values(tags)).toEqual(["x", "y"]);
      // b sees its own rows only: no null stage, b-only listed.
      const b = await ok(dispatcher, { collection: "deals", field: "stage" }, { tenant: "b" });
      expect(b).toEqual({
        values: [{ value: "b-only" }, { value: "won" }],
        has_null: false,
        truncated: false,
      });
    });

    it("cannot be widened by the client's filter", async () => {
      const { dispatcher } = setup();
      const res = await ok(
        dispatcher,
        { collection: "deals", field: "stage", filter: { field: "amount", op: "eq", value: 7 } },
        { tenant: "a" },
      );
      expect(res).toEqual({ values: [], has_null: false, truncated: false });
    });

    it("refuses the hidden scope field, as distinct and in the filter", async () => {
      const { dispatcher } = setup();
      const a = { tenant: "a" };
      expect(await err(dispatcher, { collection: "deals", field: "tenant" }, a)).toMatchObject({
        code: "validation_error",
        details: { field: "tenant", where: "distinct" },
      });
      expect(
        await err(
          dispatcher,
          {
            collection: "deals",
            field: "stage",
            filter: { field: "tenant", op: "eq", value: "b" },
          },
          a,
        ),
      ).toMatchObject({ code: "validation_error", details: { field: "tenant", where: "filter" } });
      // Unscoped, the field is an ordinary one.
      expect(values(await ok(dispatcher, { collection: "deals", field: "tenant" }))).toEqual([
        "a",
        "b",
      ]);
    });
  });

  describe("refusals", () => {
    it.each([
      ["an unknown field", "nope", /unknown field/],
      ["a deleted field", "old", /unknown field/],
      ["a field the source does not filter by", "secret", /unknown field/],
      ["long text", "notes", /not supported on the text field/],
      ["json", "meta", /not supported on the json field/],
    ])("%s", async (_, field, message) => {
      const { dispatcher } = setup();
      const e = await err(dispatcher, { collection: "deals", field });
      expect(e.code).toBe("validation_error");
      expect(e.message).toMatch(message);
    });

    it("a search on a field that is not text", async () => {
      const { dispatcher } = setup();
      const e = await err(dispatcher, { collection: "deals", field: "amount", search: "1" });
      expect(e).toMatchObject({ code: "validation_error" });
      expect(e.message).toMatch(/search is not supported on the integer field/);
    });

    it("a malformed request and a limit over the maximum", async () => {
      const { dispatcher } = setup();
      expect((await err(dispatcher, { collection: "deals" })).code).toBe("validation_error");
      expect(
        (await err(dispatcher, { collection: "deals", field: "stage", limit: 5000 })).code,
      ).toBe("validation_error");
    });

    it("an unknown collection", async () => {
      const { dispatcher } = setup();
      expect((await err(dispatcher, { collection: "nope", field: "x" })).code).toBe("not_found");
    });
  });

  it("is unsupported on a host's source without a distinct method, and says so", async () => {
    const plain = new MemorySource({ schema, rows });
    const own: Source = {
      capabilities: { ...plain.capabilities, distinct: true },
      describe: (s) => plain.describe(s),
      list: (r, s) => plain.list(r, s),
      read: (id, s) => plain.read(id, s),
      mutate: (m, s) => plain.mutate(m, s),
      addField: (r, s) => plain.addField(r, s),
      updateField: (r, s) => plain.updateField(r, s),
      softDeleteField: (f, s) => plain.softDeleteField(f, s),
    };
    const { dispatcher } = setup((r) => r.register({ name: "own", source: own, view }));
    const listing = await dispatcher.dispatch({ kind: "udc.collections", id: "c", payload: {} });
    const caps = (
      listing.payload as { collections: { name: string; capabilities: { distinct?: boolean } }[] }
    ).collections;
    expect(caps.find((c) => c.name === "own")?.capabilities.distinct).toBe(false);
    expect(caps.find((c) => c.name === "deals")?.capabilities.distinct).toBe(true);
    const e = await err(dispatcher, { collection: "own", field: "stage" });
    expect(e).toMatchObject({ code: "unsupported_op", details: { collection: "own" } });
  });
});

describe("distinct on the other array-backed sources", () => {
  it("filesystem: the entries of one directory (the path selector), the `..` row left out", async () => {
    const files = SchemaDocSchema.parse(
      JSON.parse(readFileSync(join(COLLECTIONS_DIR, "files", "schema.json"), "utf8")),
    );
    const root = join(COLLECTIONS_DIR, "files", "tree");
    const { dispatcher } = setup((r) =>
      r.register({
        name: "files",
        source: new FilesystemSource({ name: "files", schema: files, root }),
        view,
      }),
    );
    const top = await ok(dispatcher, { collection: "files", field: "kind", counts: true });
    const listed = await dispatcher.dispatch({
      kind: "udc.list",
      id: "l",
      payload: { collection: "files", page: { limit: 100 } },
    });
    const kinds = (listed.payload as { rows: { kind: string }[] }).rows.map((r) => r.kind);
    expect(top.values).toEqual(
      [...new Set(kinds)]
        .sort()
        .map((k) => ({ value: k, count: kinds.filter((x) => x === k).length })),
    );
    const inDocs = await ok(dispatcher, {
      collection: "files",
      field: "name",
      filter: { field: "path", op: "eq", value: "docs" },
    });
    expect(inDocs.values.length).toBeGreaterThan(0);
    expect(values(inDocs)).not.toContain("..");
  });

  it("http_api: over the fetched copy list serves, nothing fetched twice", async () => {
    const quakes = readCollectionAssets(COLLECTIONS_DIR).find((a) => a.name === "quakes");
    if (quakes?.source.kind !== "http_api") throw new Error("quakes is not http_api");
    const fetch = vi.fn(async () => {
      throw new Error("must not fetch");
    });
    const source = new HttpApiSource({
      name: "quakes",
      schema: quakes.schema,
      options: quakes.source.options,
      fetch,
      fixturesDir: HTTP_FIXTURES,
    });
    const { dispatcher } = setup((r) => r.register({ name: "quakes", source, view }));
    const listed = await dispatcher.dispatch({
      kind: "udc.list",
      id: "l",
      payload: { collection: "quakes", page: { limit: 1000 } },
    });
    const all = (listed.payload as { rows: Record<string, unknown>[] }).rows;
    const res = await ok(dispatcher, { collection: "quakes", field: "type", counts: true });
    expect(res).toEqual(distinctOf(all, { field: "type", type: "string", counts: true }));
    const mags = await ok(dispatcher, { collection: "quakes", field: "mag", limit: 5 });
    const sorted = [
      ...new Set(all.map((r) => r.mag).filter((m) => m !== null && m !== undefined)),
    ].sort((x, y) => Number(x) - Number(y));
    expect(values(mags)).toEqual(sorted.slice(0, 5));
    expect(mags.truncated).toBe(sorted.length > 5);
    expect(fetch).not.toHaveBeenCalled();
  });
});
