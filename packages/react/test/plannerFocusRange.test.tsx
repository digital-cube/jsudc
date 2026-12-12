// `planner.focusRange` in a DOM (Vivex 5/5): the Week loads the whole weeks that hold the range
// (one query per window), marks its day heads and day cells, names them for a screen reader,
// scrolls on a change of its days only, ignores a range 52 weeks away (a development warning,
// once), and does nothing in the Day preset. And the row count's noun per collection
// (`TBL_<COLLECTION>.PLANNER_ROWS`). The scroll itself, with real widths, is the example app's
// Cypress spec (jsdom lays nothing out): here the controller's `reset` is what is asserted.
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { type Messages, UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHostOptions } from "../src/planner/host";
import { plannerFocusDays, plannerFocusExtent } from "../src/planner/model";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import { ScrollFrameController } from "../src/planner/scrollController";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import { parseDayKey } from "../src/time/zoned";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date" },
    to: { type: "date" },
    who: { type: "string_array" },
  },
});

function describeOf(collection: string): DescribeResponse {
  return {
    collection,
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
    schema,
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
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["mila"] }),
];
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "mila", label: "Mila" },
];
const GROUPS = [{ key: "north", label: "North", rows: ["ana", "mila"] }];

// Thursday 2027-03-11, noon UTC. Weeks from Monday: the window is 2027-03-01 … 2027-03-28.
const NOW = Date.UTC(2027, 2, 11, 12);

function mountPlanners(
  planners: { collection: string; planner?: PlannerHostOptions }[],
  messages?: Messages,
) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const propsOf = (collection: string, planner?: PlannerHostOptions): RendererProps => ({
    collection,
    describe: describeOf(collection),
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
    onCount: vi.fn(),
    ...(planner ? { planner } : {}),
  });
  const ui = (list: typeof planners) => (
    <UdcI18nProvider messages={messages} locale="en" htmlLang={false}>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={qc}>
              <TooltipProvider>
                <Toaster>
                  {list.map((p) => (
                    <div key={p.collection} data-testid={`host-${p.collection}`}>
                      <PlannerRenderer {...propsOf(p.collection, p.planner)} />
                    </div>
                  ))}
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>
  );
  const view = render(ui(planners));
  return { mock, rerender: (list: typeof planners) => view.rerender(ui(list)) };
}

/** One planner over `jobs`, its `planner` prop replaced by `set`. */
function mountPlanner(planner: PlannerHostOptions = {}) {
  const out = mountPlanners([{ collection: "jobs", planner }]);
  return {
    ...out,
    set: (next: PlannerHostOptions) => out.rerender([{ collection: "jobs", planner: next }]),
  };
}

const root = () => screen.getByTestId("planner");
const focusedHeads = () =>
  screen
    .getAllByTestId("planner-day")
    .filter((d) => d.hasAttribute("data-focus"))
    .map((d) => d.dataset.day);
/** The focus cells of one row (each row has the same). */
const focusedCells = (rowKey = "ana") => {
  const r = screen.getAllByTestId("planner-row").find((x) => x.dataset.row === rowKey);
  return r
    ? within(r)
        .queryAllByTestId("planner-focus-cell")
        .map((c) => c.dataset.day)
    : [];
};
type Cond = { and?: Cond[]; field?: string; op?: string; value?: unknown };
/** The windows the listing asked for, as `from…to` of the start field's bounds. */
const windowsAsked = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls
    .filter((c) => c.action === "list")
    .map((c) => JSON.stringify((c.body as { filter?: Cond }).filter ?? null));

let reset: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  reset = vi.spyOn(ScrollFrameController.prototype, "reset");
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("focusRange: the model", () => {
  const win = { first: parseDayKey("2027-03-01") ?? { y: 2027, m: 3, d: 1 }, days: 28 };
  it("to before from is the single day from; no from is no range", () => {
    const f = plannerFocusDays({ from: "2027-03-10", to: "2027-03-05" });
    expect(f && [f.first.d, f.last.d]).toEqual([10, 10]);
    expect(plannerFocusDays({ from: "", to: "2027-03-05" })).toBeNull();
    expect(plannerFocusDays(undefined)).toBeNull();
  });
  it("the whole weeks that hold it, at either end; 52 weeks is the most", () => {
    const at = (from: string, to = from) =>
      plannerFocusExtent(
        win,
        plannerFocusDays({ from, to }) as NonNullable<ReturnType<typeof plannerFocusDays>>,
      );
    expect(at("2027-03-08", "2027-03-10")).toEqual({ before: 0, after: 0 });
    expect(at("2027-04-19", "2027-04-21")).toEqual({ before: 0, after: 4 });
    expect(at("2027-02-17")).toEqual({ before: 2, after: 0 });
    expect(at("2028-03-20")).toEqual({ before: 0, after: 52 });
    expect(at("2028-04-03")).toBe("far");
    expect(at("2026-02-01")).toBe("far");
  });
});

describe("focusRange in the Week", () => {
  it("3 weeks after the window: the weeks are loaded, and those day heads and cells are marked", async () => {
    const { mock } = mountPlanner({
      rows: PEOPLE,
      focusRange: { from: "2027-04-19", to: "2027-04-21" },
    });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(root().dataset.days).toBe("56"));
    expect(root().dataset.from).toBe("2027-03-01");
    expect(focusedHeads()).toEqual(["2027-04-19", "2027-04-20", "2027-04-21"]);
    expect(focusedCells("ana")).toEqual(["2027-04-19", "2027-04-20", "2027-04-21"]);
    expect(focusedCells("mila")).toEqual(["2027-04-19", "2027-04-20", "2027-04-21"]);
    // Scrolled to it: a day before its first day at the start (column 49 of the window).
    expect(reset).toHaveBeenLastCalledWith(48);
    // One query per window: the first one, then the grown one; none twice.
    const asked = windowsAsked(mock);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked.at(-1)).toContain("2027-04-25");
  });

  it("a range the window holds: marked, scrolled to, nothing loaded", async () => {
    mountPlanner({ focusRange: { from: "2027-03-15", to: "2027-03-16" } });
    await screen.findAllByTestId("planner-bar");
    expect(root().dataset.days).toBe("28");
    expect(focusedHeads()).toEqual(["2027-03-15", "2027-03-16"]);
    expect(reset).toHaveBeenCalledWith(13);
  });

  it("a range before the window: whole weeks before it, the first day stays a Monday", async () => {
    mountPlanner({ focusRange: { from: "2027-02-17", to: "2027-02-17" } });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(root().dataset.from).toBe("2027-02-15"));
    expect(root().dataset.days).toBe("42");
    expect(focusedHeads()).toEqual(["2027-02-17"]);
    expect(reset).toHaveBeenLastCalledWith(1);
  });

  it("to before from: the one day from", async () => {
    mountPlanner({ focusRange: { from: "2027-03-17", to: "2027-03-12" } });
    await screen.findAllByTestId("planner-bar");
    expect(focusedHeads()).toEqual(["2027-03-17"]);
  });

  it("a marked day head says so to a screen reader; a weekend stays a weekend", async () => {
    mountPlanner({ focusRange: { from: "2027-03-13", to: "2027-03-15" } });
    await screen.findAllByTestId("planner-bar");
    const sat = screen.getAllByTestId("planner-day").find((d) => d.dataset.day === "2027-03-13");
    expect(sat).toHaveAttribute("data-weekend");
    expect(sat).toHaveAttribute("data-focus");
    expect(sat?.getAttribute("aria-label")).toMatch(/Saturday.*in the selected range$/);
    const fri = screen.getAllByTestId("planner-day").find((d) => d.dataset.day === "2027-03-12");
    expect(fri?.getAttribute("aria-label")).not.toMatch(/selected range/);
    // The first and the last day carry the range's edges.
    const cells = within(screen.getAllByTestId("planner-row")[0] as HTMLElement).getAllByTestId(
      "planner-focus-cell",
    );
    expect(
      cells.map((c) => [c.hasAttribute("data-focus-start"), c.hasAttribute("data-focus-end")]),
    ).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
  });

  it("scrolls on a change of its days, not on a render with the same days", async () => {
    const { set } = mountPlanner({ focusRange: { from: "2027-03-15", to: "2027-03-16" } });
    await screen.findAllByTestId("planner-bar");
    const calls = reset.mock.calls.length;
    // A new inline object, the same days: no change.
    set({ focusRange: { from: "2027-03-15", to: "2027-03-16" } });
    set({ focusRange: { from: "2027-03-15", to: "2027-03-16" }, nonWorkingDay: () => false });
    expect(reset.mock.calls.length).toBe(calls);
    set({ focusRange: { from: "2027-03-22", to: "2027-03-22" } });
    expect(reset).toHaveBeenLastCalledWith(20);
    expect(focusedHeads()).toEqual(["2027-03-22"]);
  });

  it("undefined again: the marks go, the strip stays where it is (and the grown window too)", async () => {
    const { set } = mountPlanner({ focusRange: { from: "2027-04-19", to: "2027-04-21" } });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(root().dataset.days).toBe("56"));
    const calls = reset.mock.calls.length;
    set({});
    expect(focusedHeads()).toEqual([]);
    expect(screen.queryAllByTestId("planner-focus-cell")).toEqual([]);
    expect(root().dataset.days).toBe("56");
    expect(reset.mock.calls.length).toBe(calls);
  });

  it("more than 52 weeks away: not followed, and a development build warns once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { set, mock } = mountPlanner({ focusRange: { from: "2028-06-01", to: "2028-06-02" } });
    await screen.findAllByTestId("planner-bar");
    expect(root().dataset.days).toBe("28");
    expect(reset).not.toHaveBeenCalled();
    set({ focusRange: { from: "2025-01-01", to: "2025-01-02" } });
    expect(root().dataset.days).toBe("28");
    expect(root().dataset.from).toBe("2027-03-01");
    const focusWarnings = warn.mock.calls.filter((c) => String(c[0]).includes("focusRange"));
    expect(focusWarnings).toHaveLength(1);
    expect(windowsAsked(mock)).toHaveLength(1);
  });

  it("the Day preset ignores it", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    mountPlanner({ focusRange: { from: "2027-04-19", to: "2027-04-21" } });
    await screen.findAllByTestId("planner-card");
    expect(root().dataset.preset).toBe("day");
    expect(root().dataset.days).toBe("1");
    expect(focusedHeads()).toEqual([]);
    expect(reset).not.toHaveBeenCalled();
  });
});

describe("the row count's noun per collection", () => {
  const MESSAGES: Messages = {
    APP: { PLANNER_ROWS: { en: { one: "{n} person", other: "{n} people" } } },
    TBL_WORK_ORDERS: { PLANNER_ROWS: { en: { one: "{n} machine", other: "{n} machines" } } },
  };
  it("two planners in one app count people and machines", async () => {
    mountPlanners(
      [
        { collection: "jobs", planner: { rows: PEOPLE, groups: GROUPS } },
        { collection: "work_orders", planner: { rows: PEOPLE, groups: GROUPS } },
      ],
      MESSAGES,
    );
    await waitFor(() => expect(screen.getAllByTestId("planner-group-count")).toHaveLength(2));
    const countIn = (c: string) =>
      within(screen.getByTestId(`host-${c}`)).getByTestId("planner-group-count").textContent;
    expect(countIn("jobs")).toBe("2 people");
    expect(countIn("work_orders")).toBe("2 machines");
  });

  it("without either key: the library's rows", async () => {
    mountPlanners([{ collection: "work_orders", planner: { rows: PEOPLE, groups: GROUPS } }]);
    expect((await screen.findByTestId("planner-group-count")).textContent).toBe("2 rows");
  });
});
