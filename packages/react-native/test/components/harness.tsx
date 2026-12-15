// A data view under test: a fake UDC backend over an array of rows (filters evaluated as the
// server does, `evaluateFilter`), the native provider with a synchronous storage, and a query
// client that does not retry.

import {
  type DescribeResponse,
  evaluateFilter,
  type FilterNode,
  type Row,
  SchemaDocSchema,
  type SortKey,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import type { UdcStorage } from "@jsudc/react/headless";
import type { UdcI18nProviderProps } from "@jsudc/react/i18n";
import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { cardsRenderer } from "../../src/cards";
import { UdcProvider } from "../../src/provider/UdcProvider";
import { createRendererRegistry, type RendererRegistry } from "../../src/renderers/types";
import type { UdcScheme } from "../../src/theme/theme";

export interface Call {
  action: string;
  body: Record<string, unknown>;
}

const CITIES = ["Beograd", "Novi Sad", "Niš"];

/** `n` companies: every third in Beograd, every fourth inactive. */
export function companies(n = 120): Row[] {
  return Array.from({ length: n }, (_, i) => ({
    __meta: { id: `c${i + 1}`, version: 1 },
    pib: String(100000000 + i),
    name: `company ${String(i + 1).padStart(3, "0")}`,
    city: CITIES[i % 3],
    employees: (i * 37) % 1000,
    active: i % 4 !== 0,
    history: [i % 5, (i + 2) % 7, (i + 4) % 3],
  }));
}

export function describeCompanies(view: Record<string, unknown> = {}): DescribeResponse {
  return {
    collection: "companies",
    capabilities: {
      mutate: false,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema: SchemaDocSchema.parse({
      version: "v1",
      fields: {
        pib: { type: "string" },
        name: { type: "string" },
        city: { type: "string" },
        employees: { type: "integer" },
        active: { type: "bool" },
        history: { type: "json" },
      },
    }),
    view: ViewConfigSchema.parse({
      available_renderers: ["table", "cards"],
      default_renderer: "cards",
      pagination: "infinite",
      page_size_default: 50,
      columns: [
        { field: "pib", pin: "left" },
        { field: "name", transform: "titlecase", color: "info" },
        { field: "city" },
        { field: "employees", render: "number_format", align: "right" },
        { field: "active", render: "bool", render_options: { style: "check_x" } },
      ],
      search: { fields: ["name", "city"], case_insensitive: true },
      filters: [
        { field: "city", kind: "select", label: "City", options: CITIES },
        { field: "active", kind: "bool", label: "Active" },
        { field: "employees", kind: "range", label: "Employees", min: 0, max: 1000, step: 50 },
      ],
      card_options: {
        title_field: "name",
        subtitle_field: "pib",
        meta_fields: ["city", "employees", "active"],
        sparkline: { field: "history" },
      },
      row_color: { field: "active", rules: [{ value: false, color: "muted" }] },
      ...view,
    }),
    filterable: { fields: [] },
  } as unknown as DescribeResponse;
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

/** A fetch answering `describe` and `list` (offset or cursor paging) from `rows`. */
export function fakeBackend(
  rows: Row[],
  describe: DescribeResponse,
  opts: { fail?: Error; delayMs?: number } = {},
) {
  const calls: Call[] = [];
  const fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const action = String(input).split("/udc/")[1] ?? "";
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ action, body });
    if (opts.delayMs && action === "list") await new Promise((r) => setTimeout(r, opts.delayMs));
    let payload: unknown;
    let ok = true;
    if (opts.fail && action === "list") {
      ok = false;
      const f = opts.fail as { code?: string; details?: unknown };
      payload = {
        code: f.code ?? "internal",
        message: opts.fail.message,
        ...(f.details === undefined ? {} : { details: f.details }),
      };
    } else if (action === "describe") {
      payload = describe;
    } else if (action === "list") {
      const filter = body.filter as FilterNode | undefined;
      const matched = sortRows(
        rows.filter((r) => evaluateFilter(filter, r)),
        body.sort as SortKey[] | undefined,
      );
      const page = (body.page ?? {}) as { limit?: number; offset?: number; cursor?: string };
      const limit = page.limit ?? 50;
      const offset = page.offset ?? (page.cursor ? Number(page.cursor) : 0);
      const slice = matched.slice(offset, offset + limit);
      const next = offset + limit < matched.length ? String(offset + limit) : null;
      payload = { rows: slice, next_cursor: next, total: matched.length };
    } else {
      throw new Error(`no fake for ${action}`);
    }
    return new Response(
      JSON.stringify({ kind: `udc.${action}.${ok ? "ok" : "err"}`, id: "", payload }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

/** A synchronous storage (no hydration), its data open to the test. */
export function memoryStorage(initial: Record<string, string> = {}): UdcStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      if (v === null) data.delete(k);
      else data.set(k, v);
    },
  } as UdcStorage & { data: Map<string, string> };
}

export const RENDERERS: RendererRegistry = createRendererRegistry(cardsRenderer);

export async function renderWith(
  ui: ReactNode,
  {
    rows = companies(),
    describe = describeCompanies(),
    renderers = RENDERERS,
    storage = memoryStorage(),
    scheme = "light",
    locale,
    fail,
    delayMs,
    messages,
  }: {
    rows?: Row[];
    describe?: DescribeResponse;
    renderers?: RendererRegistry;
    storage?: UdcStorage;
    scheme?: UdcScheme;
    locale?: "en" | "sr" | "de" | "it";
    fail?: Error;
    delayMs?: number;
    /** The host's i18n messages (`UdcProvider i18n.messages`). */
    messages?: NonNullable<UdcI18nProviderProps["messages"]>;
  } = {},
) {
  const backend = fakeBackend(rows, describe, {
    ...(fail ? { fail } : {}),
    ...(delayMs ? { delayMs } : {}),
  });
  const client = new UdcClient({ httpUrl: "http://udc.test", fetch: backend.fetch });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      // No GC timer left behind by a mutation (5 min by default): Jest exits when the tests do.
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  });
  const utils = await render(
    <UdcProvider
      client={client}
      queryClient={queryClient}
      renderers={renderers}
      storage={storage}
      scheme={scheme}
      i18n={{ ...(locale ? { locale } : {}), ...(messages ? { messages } : {}) }}
    >
      {ui}
    </UdcProvider>,
  );
  return { ...utils, backend, queryClient, storage };
}

/** The view's own `list` calls so far (not the filter sheet's `limit: 1` counts), newest last. */
export function lists(calls: Call[]): Record<string, unknown>[] {
  return calls
    .filter((c) => c.action === "list" && (c.body.page as { limit?: number })?.limit !== 1)
    .map((c) => c.body);
}
