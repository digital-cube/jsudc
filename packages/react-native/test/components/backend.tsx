// A fake UDC backend over several collections (a collection and its lookup targets), with the
// change feed: `/udc/changes` answers a stream (a `ready` event, then whatever `emit` sends), a
// body-less 200 (a `fetch` that cannot stream, as React Native's own), or a refusal.
import {
  type DescribeResponse,
  evaluateFilter,
  type FieldDef,
  type FilterNode,
  type Row,
  type SchemaDoc,
  SchemaDocSchema,
  type SortKey,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import type { UdcLinks } from "@jsudc/react/headless";
import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { cardsRenderer } from "../../src/cards";
import { UdcProvider, type UdcProviderProps } from "../../src/provider/UdcProvider";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { type Call, memoryStorage } from "./harness";

export interface FakeCollection {
  describe: DescribeResponse;
  rows: Row[];
  /** Extra fields of every list answer (`fetched_at`, `stale`). */
  listExtra?: Record<string, unknown>;
}

export type ChangesMode = "stream" | "no-stream" | "refused";

const CAPS = {
  mutate: false,
  subscribe: false,
  total_count: true,
  schema_edit: false,
  config_edit: false,
  reindex: false,
  tree_reparent: false,
  source_yaml: false,
  supported_filter_ops: [],
};

/** A describe answer from a schema's fields and a view; `changes: true` when `live`. */
export function describeOf(
  collection: string,
  fields: Record<string, unknown>,
  view: Record<string, unknown>,
  extra: {
    live?: boolean;
    mutate?: boolean;
    mutateMany?: boolean;
    /** `capabilities.total_count: false`: lists answer without a total. */
    noTotal?: boolean;
    /** `capabilities.tree_reparent` (with `reindex`): the source answers `tree.reparent`. */
    treeReparent?: boolean;
    /** `capabilities.schema_edit`: the source answers the three `schema.*` actions. */
    schemaEdit?: boolean;
    source?: Record<string, unknown>;
  } = {},
): DescribeResponse {
  return {
    collection,
    capabilities: {
      ...CAPS,
      ...(extra.live ? { changes: true } : {}),
      ...(extra.mutate ? { mutate: true } : {}),
      ...(extra.mutateMany ? { mutate_many: true } : {}),
      ...(extra.noTotal ? { total_count: false } : {}),
      ...(extra.treeReparent ? { tree_reparent: true, reindex: true } : {}),
      ...(extra.schemaEdit ? { schema_edit: true } : {}),
    },
    schema: SchemaDocSchema.parse({ version: "v1", fields }),
    view: ViewConfigSchema.parse({
      available_renderers: ["table", "cards"],
      default_renderer: "table",
      pagination: "infinite",
      page_size_default: 50,
      ...view,
    }),
    filterable: { fields: [] },
    ...(extra.source ? { source: extra.source } : {}),
  } as unknown as DescribeResponse;
}

/** An instant with an offset (`…T12:00:00.000+01:00`): what the chart window sends. */
const OFFSET_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?[+-]\d{2}:\d{2}$/;

/**
 * The filter with every instant written with an offset rewritten in UTC (`…Z`), as the rows of
 * these fakes are: `evaluateFilter` compares strings, a server compares the instants.
 */
function utcInstants(node: unknown): unknown {
  if (typeof node === "string") {
    return OFFSET_INSTANT.test(node) ? new Date(node).toISOString() : node;
  }
  if (Array.isArray(node)) return node.map(utcInstants);
  if (node && typeof node === "object") {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, utcInstants(v)]));
  }
  return node;
}

function sortRows(rows: Row[], sort: SortKey[] | undefined): Row[] {
  if (!sort?.length) return rows;
  return [...rows].sort((a, b) => {
    for (const k of sort) {
      const x = a[k.field] as number | string;
      const y = b[k.field] as number | string;
      if (x === y) continue;
      const lt = x < y ? -1 : 1;
      return (k.dir ?? "asc") === "desc" ? -lt : lt;
    }
    return 0;
  });
}

const json = (action: string, ok: boolean, payload: unknown, status = 200) =>
  new Response(JSON.stringify({ kind: `udc.${action}.${ok ? "ok" : "err"}`, id: "", payload }), {
    status,
    headers: { "content-type": "application/json" },
  });

/**
 * What a fake `mutate` answers instead of writing: an error (`code`, `message`, `details`), or
 * nothing to write it. Asked before the version check.
 */
export type MutateHook = (req: {
  collection: string;
  id: string;
  row: Record<string, unknown>;
  expected_version?: number;
}) => { code: string; message: string; details?: unknown } | undefined;

/**
 * What a fake `schema.*` action answers instead of editing: an error, or nothing to edit. Asked
 * after the fake's own checks (a name already taken, a deleted one too).
 */
export type SchemaHook = (
  action: string,
  body: Record<string, unknown>,
) => { code: string; message: string; details?: unknown } | undefined;

/**
 * The server's schema edits over a fake collection: the stored schema keeps soft-deleted fields
 * (flagged `deleted`) and is what an edit answers; `describe` serves the active fields and a
 * default column for a new one, placed as `position` says (the server's `placeUnlisted`).
 */
function schemaEdit(target: FakeCollection, action: string, body: Record<string, unknown>) {
  const d = target.describe as unknown as {
    schema: SchemaDoc;
    view: { columns: { field: string }[] };
  };
  const holder = target as { stored?: SchemaDoc };
  if (!holder.stored) holder.stored = structuredClone(d.schema);
  const stored = holder.stored;
  const order = stored.field_order ?? Object.keys(stored.fields);
  const name = String(body.name ?? body.field);
  const bump = (doc: SchemaDoc) => `v${Number(String(doc.version).replace(/\D/g, "") || 1) + 1}`;
  if (action === "schema.add_field") {
    if (Object.hasOwn(stored.fields, name)) {
      return { error: { code: "validation_error", message: `field ${name} already exists` } };
    }
    const pos = body.position as { where: string; anchor?: string };
    const at = pos.where === "end" || !pos.anchor ? -1 : order.indexOf(pos.anchor);
    const next = [...order];
    next.splice(at < 0 ? next.length : pos.where === "before" ? at : at + 1, 0, name);
    stored.fields[name] = body.fielddef as FieldDef;
    stored.field_order = next;
    const cols = d.view.columns;
    const colAt = pos.anchor ? cols.findIndex((c) => c.field === pos.anchor) : -1;
    const column = { field: name, width: 160, editable: true };
    if (colAt < 0) cols.push(column);
    else cols.splice(pos.where === "before" ? colAt : colAt + 1, 0, column);
  } else if (action === "schema.update_field") {
    stored.fields[name] = body.fielddef as FieldDef;
  } else {
    stored.fields[name] = { ...(stored.fields[name] as FieldDef), deleted: true };
    d.view.columns = d.view.columns.filter((c) => c.field !== name);
  }
  stored.version = bump(stored);
  const active = Object.fromEntries(
    Object.entries(stored.fields).filter(([, def]) => def.deleted !== true),
  );
  d.schema = {
    ...stored,
    fields: active,
    field_order: (stored.field_order ?? []).filter((f) => Object.hasOwn(active, f)),
  };
  return { schema: structuredClone(stored) };
}

export function fakeServer(
  collections: Record<string, FakeCollection>,
  {
    changes = "no-stream" as ChangesMode,
    onMutate,
    onSchema,
  }: { changes?: ChangesMode; onMutate?: MutateHook; onSchema?: SchemaHook } = {},
) {
  const calls: Call[] = [];
  let inserted = 0;
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();
  const fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const action = (url.split("/udc/")[1] ?? "").split("?")[0] ?? "";
    if (action === "changes") {
      calls.push({ action, body: {} });
      if (changes === "refused") {
        return json("changes", false, { code: "forbidden", message: "no" }, 403);
      }
      if (changes === "no-stream") return new Response(null, { status: 200 });
      let ctl!: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          ctl = c;
          streams.add(c);
          c.enqueue(encoder.encode('event: ready\ndata: {"collections":[]}\n\n'));
        },
        cancel() {
          streams.delete(ctl);
        },
      });
      init?.signal?.addEventListener("abort", () => {
        streams.delete(ctl);
        try {
          ctl.close();
        } catch {
          // Already closed.
        }
      });
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ action, body });
    if (action === "tree.reparent") {
      // The server's move: the parent and order written, depth, ancestor_ids and the two parents'
      // children_count kept consistent (each when the request names its field).
      const target = collections[String(body.collection)];
      const at = target ? target.rows.findIndex((r) => r.__meta.id === body.id) : -1;
      const current = target?.rows[at];
      if (!target || !current) return json(action, false, { code: "not_found", message: "no row" });
      if (
        typeof body.expected_version === "number" &&
        body.expected_version !== current.__meta.version
      ) {
        return json(action, false, { code: "version_conflict", message: "version mismatch" });
      }
      const f = (body.fields ?? {}) as Record<string, string | undefined>;
      const pf = f.parent_field ?? "parent_id";
      const parent = body.parent === null ? null : String(body.parent);
      const parentRow = parent ? target.rows.find((r) => r.__meta.id === parent) : undefined;
      const bump = (id: unknown, by: number) => {
        const i = target.rows.findIndex((r) => r.__meta.id === id);
        const r = target.rows[i];
        if (!r || !f.children_count_field) return;
        target.rows[i] = {
          ...r,
          [f.children_count_field]: Number(r[f.children_count_field] ?? 0) + by,
        };
      };
      bump(current[pf], -1);
      bump(parent, 1);
      const next = {
        ...current,
        [pf]: parent,
        [f.order_field ?? "order"]: body.order,
        ...(f.depth_field
          ? { [f.depth_field]: parentRow ? Number(parentRow[f.depth_field] ?? 0) + 1 : 0 }
          : {}),
        ...(f.ancestor_ids_field
          ? {
              [f.ancestor_ids_field]: parentRow
                ? [...((parentRow[f.ancestor_ids_field] as string[] | undefined) ?? []), parent]
                : [],
            }
          : {}),
        __meta: { ...current.__meta, version: current.__meta.version + 1 },
      } as Row;
      target.rows[target.rows.findIndex((r) => r.__meta.id === body.id)] = next;
      return json(action, true, { row: next, updated: 1 });
    }
    if (action.startsWith("schema.")) {
      const target = collections[String(body.collection)];
      if (!target) return json(action, false, { code: "not_found", message: "no collection" });
      if (!target.describe.capabilities.schema_edit) {
        return json(action, false, { code: "unsupported_op", message: "schema_edit: false" });
      }
      const refused = onSchema?.(action, body);
      if (refused) return json(action, false, refused);
      const out = schemaEdit(target, action, body);
      return "error" in out ? json(action, false, out.error) : json(action, true, out);
    }
    // A host action (`udc.<name>`, or a bulk action's server path): recorded, answered with nothing.
    if (
      action.includes(".") ||
      !["describe", "list", "read", "mutate", "mutate_many", "lookup", "reindex"].includes(action)
    ) {
      return json(action, true, {});
    }
    const target = collections[String(body.collection)];
    if (!target) return json(action, false, { code: "not_found", message: "no such collection" });
    if (action === "describe") return json(action, true, target.describe);
    if (action === "list") {
      const filter = utcInstants(body.filter) as FilterNode | undefined;
      const matched = sortRows(
        target.rows.filter((r) => evaluateFilter(filter, r)),
        body.sort as SortKey[] | undefined,
      );
      const page = (body.page ?? {}) as { limit?: number; offset?: number; cursor?: string };
      const limit = page.limit ?? 50;
      const offset = page.offset ?? (page.cursor ? Number(page.cursor) : 0);
      const next = offset + limit < matched.length ? String(offset + limit) : null;
      return json(action, true, {
        rows: matched.slice(offset, offset + limit),
        next_cursor: next,
        ...(target.describe.capabilities.total_count === false ? {} : { total: matched.length }),
        ...(target.listExtra ?? {}),
      });
    }
    if (action === "read") {
      const row = target.rows.find((r) => r.__meta.id === body.id);
      if (!row) return json(action, false, { code: "not_found", message: "no such row" });
      return json(action, true, { row });
    }
    if (action === "mutate" && body.op === "insert") {
      const row = {
        ...(body.row as Record<string, unknown>),
        __meta: { id: `new-${++inserted}`, version: 1 },
      } as Row;
      target.rows.push(row);
      return json(action, true, { row });
    }
    if (action === "reindex") {
      // Renumbers the scope's rows 100, 200, … in their order (the server's `reindex`).
      const field = String(body.order_field ?? "order");
      const scope = (body.scope ?? {}) as Record<string, unknown>;
      const inScope = sortRows(
        target.rows.filter((r) => Object.entries(scope).every(([k, v]) => r[k] === v)),
        [{ field }],
      );
      inScope.forEach((r, i) => {
        target.rows[target.rows.indexOf(r)] = {
          ...r,
          [field]: (i + 1) * 100,
          __meta: { ...r.__meta, version: r.__meta.version + 1 },
        } as Row;
      });
      return json(action, true, { updated: inScope.length });
    }
    if (action === "mutate" && body.op === "delete") {
      const at = target.rows.findIndex((r) => r.__meta.id === body.id);
      if (at < 0) return json(action, false, { code: "not_found", message: "no such row" });
      target.rows.splice(at, 1);
      return json(action, true, { id: body.id });
    }
    if (action === "mutate_many") {
      // By ids, or by filter minus `except_ids`, as the server answers it.
      const except = new Set((body.except_ids as string[] | undefined) ?? []);
      const ids = body.ids as string[] | undefined;
      const hit = target.rows.filter((r) =>
        ids
          ? ids.includes(r.__meta.id)
          : evaluateFilter(body.filter as FilterNode, r) && !except.has(r.__meta.id),
      );
      if (body.op === "delete") {
        for (const r of hit) target.rows.splice(target.rows.indexOf(r), 1);
      } else {
        for (const r of hit) {
          target.rows[target.rows.indexOf(r)] = {
            ...r,
            ...(body.row as Record<string, unknown>),
            __meta: { ...r.__meta, version: r.__meta.version + 1 },
          } as Row;
        }
      }
      return json(action, true, { updated: hit.length, failed: [] });
    }
    if (action === "mutate" && body.op === "update") {
      const at = target.rows.findIndex((r) => r.__meta.id === body.id);
      const current = target.rows[at];
      if (!current) return json(action, false, { code: "not_found", message: "no such row" });
      const req = {
        collection: String(body.collection),
        id: String(body.id),
        row: (body.row ?? {}) as Record<string, unknown>,
        ...(typeof body.expected_version === "number"
          ? { expected_version: body.expected_version }
          : {}),
      };
      const refused = onMutate?.(req);
      if (refused) return json(action, false, refused);
      if (req.expected_version !== undefined && req.expected_version !== current.__meta.version) {
        return json(action, false, { code: "version_conflict", message: "version mismatch" });
      }
      const next = {
        ...current,
        ...req.row,
        __meta: { ...current.__meta, version: current.__meta.version + 1 },
      } as Row;
      target.rows[at] = next;
      return json(action, true, { row: next });
    }
    throw new Error(`no fake for ${action}`);
  });
  /** Push a change event down every open stream. */
  const emit = (collection: string, op = "update") => {
    const data = `event: change\ndata: ${JSON.stringify({ collection, op })}\n\n`;
    for (const c of streams) c.enqueue(encoder.encode(data));
  };
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls, emit, streams };
}

export const BOTH = createRendererRegistry(tableRenderer, cardsRenderer);

/** Links that record where they were asked to go. */
export function recordingLinks(known: (c: string) => boolean = () => true) {
  const went: string[] = [];
  const links: UdcLinks = {
    href: (collection, search) => {
      if (!known(collection)) return null;
      const qs = search.toString();
      return `/udc/${collection}${qs ? `?${qs}` : ""}`;
    },
    navigate: (href) => {
      went.push(href);
    },
  };
  return { links, went };
}

export async function renderServer(
  ui: ReactNode,
  server: ReturnType<typeof fakeServer>,
  props: Partial<Omit<UdcProviderProps, "client" | "children">> = {},
) {
  const client = new UdcClient({ httpUrl: "http://udc.test", fetch: server.fetch });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      // No GC timer left behind by a mutation (5 min by default): Jest exits when the tests do.
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  });
  const storage = props.storage ?? memoryStorage();
  const utils = await render(
    <UdcProvider
      client={client}
      queryClient={queryClient}
      renderers={BOTH}
      scheme="light"
      {...props}
      storage={storage}
    >
      {ui}
    </UdcProvider>,
  );
  return { ...utils, queryClient, storage };
}

/** The `f` parameter of an href, decoded (base64url JSON, as `encodeFilterParam` writes it). */
export function decodeF(href: string): unknown {
  const raw = new URLSearchParams(href.split("?")[1] ?? "").get("f");
  if (!raw) return null;
  const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
}
