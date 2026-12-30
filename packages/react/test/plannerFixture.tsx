// A planner in a DOM for the R10–R14 tests: jobs over days, a row per person, `who` a list of
// names or a lookup; the server filters by the window it is asked for and keeps what is written.
// `layOut` gives jsdom a frame's geometry (it lays nothing out).
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

export const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "mila", label: "Mila" },
  { value: "zoran", label: "Zoran" },
  { value: "vesna", label: "Vesna" },
];

/** `who` a list of names, or (`lookup`) one person of the `people` collection. */
function schemaOf(lookup: boolean) {
  return SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string", required: true },
      from: { type: "date" },
      to: { type: "date" },
      who: lookup
        ? { type: "lookup", lookup: { collection: "people", label_field: "name" } }
        : { type: "string_array" },
    },
  });
}

function describeOf(block: Record<string, unknown>, lookup: boolean): DescribeResponse {
  return {
    collection: "jobs",
    capabilities: {
      mutate: true,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema: schemaOf(lookup),
    view: ViewConfigSchema.parse({
      available_renderers: ["planner", "table"],
      default_renderer: "planner",
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        weeks: 4,
        weeks_before: 1,
        presets: ["weeks", "day"],
        ...block,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

/** Thursday 2027-03-11, noon UTC: the Week's strip starts on Monday 2027-03-01. */
export const NOW = Date.UTC(2027, 2, 11, 12);

const JOBS = [
  { id: "1", title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: "ana" },
  { id: "2", title: "Roof", from: "2027-03-11", to: null, who: "zoran" },
  { id: "3", title: "Attic", from: "2027-03-16", to: null, who: "mila" },
];
export const jobs = (lookup = false): Row[] =>
  JOBS.map(({ id, who, ...r }) => row(id, 1, { ...r, who: lookup ? who : [who] }));

type Cond = { and?: Cond[]; or?: Cond[]; field?: string; op?: string; value?: unknown };
/** The window's filter as a server applies it (`YYYY-MM-DD` compares as text). */
function matches(r: Row, c: Cond | undefined): boolean {
  if (!c) return true;
  if (c.and) return c.and.every((x) => matches(r, x));
  if (c.or) return c.or.some((x) => matches(r, x));
  const v = (r as Record<string, unknown>)[c.field ?? ""];
  if (c.op === "is_null") return v === null || v === undefined;
  if (typeof v !== "string") return false;
  if (c.op === "lte") return v <= String(c.value);
  if (c.op === "gte") return v >= String(c.value);
  return true;
}

export interface PlannerFixture {
  planner?: PlannerHostOptions | undefined;
  /** Over the view's `planner_options`. */
  block?: Record<string, unknown> | undefined;
  /** `who` is a lookup into `people`. */
  lookup?: boolean | undefined;
}

export function renderPlanner({ planner, block = {}, lookup = false }: PlannerFixture) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const store = jobs(lookup);
  const mock = mockUdcFetch({
    list: (body) =>
      body.collection === "people"
        ? { ok: listOf(PEOPLE.map((p) => row(p.value, 1, { name: p.label }))) }
        : { ok: listOf(store.filter((r) => matches(r, body.filter as Cond | undefined))) },
    mutate: (body) => {
      const b = body as { id?: string; row?: Record<string, unknown> };
      const i = store.findIndex((r) => r.__meta.id === b.id);
      store[i] = { ...(store[i] as Row), ...b.row } as Row;
      return { ok: { row: store[i] } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const described = describeOf(block, lookup);
  const qc = createUdcQueryClient();
  const props = (host: PlannerHostOptions | undefined): RendererProps => ({
    collection: "jobs",
    describe: described,
    data: {} as UdcCollectionResult,
    filter: undefined,
    baseFilter: undefined,
    search: "",
    sort: [],
    onSort: () => {},
    mode: "infinite",
    page: 1,
    limit: 50,
    onPage: () => {},
    filtered: false,
    onClearFilters: () => {},
    resetKey: "",
    onCount: () => {},
    ...(host ? { planner: host } : {}),
  });
  const page = (host: PlannerHostOptions | undefined) => (
    <UdcI18nProvider>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={qc}>
              <TooltipProvider>
                <Toaster>
                  <PlannerRenderer {...props(host)} />
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>
  );
  const { rerender } = render(page(planner));
  return { mock, qc, setPlanner: (next: PlannerHostOptions) => rerender(page(next)) };
}

export const frame = () => screen.getByTestId("planner-frame");
export const rowKeys = () =>
  screen.getAllByTestId("planner-row").map((r) => r.getAttribute("data-row"));
export const rowEl = (who: string) => {
  const el = screen.getAllByTestId("planner-row").find((r) => r.dataset.row === who);
  if (!el) throw new Error(`no row ${who}`);
  return el;
};
export const bodyOf = (who: string) =>
  rowEl(who).querySelector('[data-testid="scroll-frame-row-body"]') as HTMLElement;
export const barOf = (id: string) => {
  const el = screen.getAllByTestId("planner-bar").find((b) => b.dataset.id === id);
  if (!el) throw new Error(`no bar ${id}`);
  return el;
};

// ---------------------------------------------------------------------------------------------
// Geometry: what a browser would lay out.

export const COL = 56;
export const ROW_HEAD = 192;

/**
 * Give every scroll container a visible width (`view()`, px), the row heads `ROW_HEAD` and a
 * column `COL`. A write of `scrollLeft` is clamped as a browser's and announced by a scroll event;
 * a smooth `scrollTo` arrives at once. Returns what puts jsdom back.
 */
export function layOut(view: () => number): () => void {
  const saved: [string, PropertyDescriptor | undefined][] = [];
  const define = (key: string, desc: PropertyDescriptor) => {
    saved.push([key, Object.getOwnPropertyDescriptor(Element.prototype, key)]);
    Object.defineProperty(Element.prototype, key, { configurable: true, ...desc });
  };
  const offsets = new WeakMap<Element, number>();
  const content = (el: Element) =>
    Math.max(view(), ROW_HEAD + Number(el.getAttribute("data-columns") ?? 0) * COL);
  define("clientWidth", { get: view });
  define("scrollWidth", {
    get(this: Element) {
      return content(this);
    },
  });
  define("scrollLeft", {
    get(this: Element) {
      return offsets.get(this) ?? 0;
    },
    set(this: Element, v: number) {
      const next = Math.max(0, Math.min(content(this) - view(), v));
      if ((offsets.get(this) ?? 0) === next) return;
      offsets.set(this, next);
      this.dispatchEvent(new Event("scroll"));
    },
  });
  define("scrollTo", {
    value(this: Element, o: ScrollToOptions) {
      this.scrollLeft = o.left ?? 0;
    },
  });
  const rects = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const probe = this.hasAttribute("data-scroll-frame-probe");
      const width = !probe
        ? view()
        : view() === 0
          ? 0
          : this.style.width.includes("row-head")
            ? ROW_HEAD
            : COL;
      return DOMRect.fromRect({ x: 0, y: 0, width, height: 400 });
    });
  return () => {
    rects.mockRestore();
    for (const [key, desc] of saved.splice(0).reverse()) {
      if (desc) Object.defineProperty(Element.prototype, key, desc);
      else delete (Element.prototype as unknown as Record<string, unknown>)[key];
    }
  };
}

/** A frame or two later (the scroll is told at most once a frame). */
export const nextFrame = () =>
  act(async () => {
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
