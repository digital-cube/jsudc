import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

// TCKTWRXFT5: the unplaced column off for one render (the host's `unplaced: false`), on the
// layout's start side (`unplaced.side: start`), and counted in the toolbar (`onCount` adds the
// undated list). The real pointer and the layout are the example app's Cypress spec.

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date" },
    to: { type: "date" },
    who: { type: "string_array" },
    status: { type: "enum", values: ["planned", "late", "done"] },
  },
});

function describeOf(planner: Record<string, unknown> = {}): DescribeResponse {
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
        ...planner,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"] }),
  row("3", 1, { title: "Attic", from: "2027-03-11", to: null, who: ["ana"] }),
  // Nobody: the column's dated list, else the no-value row.
  row("4", 1, { title: "Gate", from: "2027-03-15", to: "2027-03-15", who: [] }),
];
const UNDATED: Row[] = [row("9", 1, { title: "Pump", from: null, to: null, who: [] })];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

const isUndatedList = (body: Record<string, unknown>) =>
  JSON.stringify(body.filter).includes("is_null");

function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  rows?: Row[];
  undated?: Row[];
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const all = [...(opts.rows ?? ROWS), ...(opts.undated ?? UNDATED)];
  const mock = mockUdcFetch({
    list: (body) => ({
      ok: listOf(isUndatedList(body) ? (opts.undated ?? UNDATED) : (opts.rows ?? ROWS)),
    }),
    mutate: (body) => {
      const base = all.find((r) => r.__meta.id === (body as { id?: unknown }).id) ?? all[0];
      return { ok: { row: { ...base, ...(body.row as object) } } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const onCount = vi.fn();
  const props: RendererProps = {
    collection: "jobs",
    describe: describeOf(opts.block),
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
    onCount,
    ...(opts.planner ? { planner: opts.planner } : {}),
  };
  render(
    <UdcI18nProvider>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={createUdcQueryClient()}>
              <TooltipProvider>
                <Toaster>
                  <PlannerRenderer {...props} />
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>,
  );
  return { mock, onCount };
}

const lists = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "list");
const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");
const rowKeys = () => screen.getAllByTestId("planner-row").map((r) => r.getAttribute("data-row"));
const lastCount = (onCount: ReturnType<typeof vi.fn>) =>
  onCount.mock.calls.filter((c) => c[0] !== null).at(-1)?.[0];

const DAY_BLOCK = { default_preset: "day", presets: ["weeks", "day"] };
const COLUMN = { enabled: true, undated: true };
const COLUMN_BLOCK = { unplaced: COLUMN };
const START_BLOCK = { unplaced: { ...COLUMN, side: "start" } };

/** A pointer drag from `el` to wherever `over` says `elementFromPoint` is. */
function dragTo(el: Element, over: () => Element | null) {
  const doc = document as Document & { elementFromPoint: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => over();
  const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
  fireEvent.pointerDown(el, { ...ev, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(document, { ...ev, clientX: 60, clientY: 60 });
  fireEvent.pointerMove(document, { ...ev, clientX: 80, clientY: 80 });
  fireEvent.pointerUp(document, { ...ev, clientX: 80, clientY: 80 });
  doc.elementFromPoint = before;
}

/** The options "Move to…" offers for a bar (`M` on it). */
async function moveToOptions(id: string) {
  const bars = await screen.findAllByTestId("planner-bar");
  const bar = bars.find((b) => b.dataset.id === id) as HTMLElement;
  act(() => bar.focus());
  fireEvent.keyDown(bar, { key: "m" });
  const dialog = await screen.findByTestId("planner-move-to-dialog");
  const select = within(dialog).getByTestId("planner-move-to-row") as HTMLSelectElement;
  return [...select.options].map((o) => o.value);
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("the host's unplaced: false", () => {
  it("draws no column, sends no undated query, and draws the no-value items nowhere", async () => {
    // Folded through UdcStorage: still no strip.
    localStorage.setItem("udc:planner:unplaced-folded:jobs", "1");
    const { mock, onCount } = renderPlanner({
      block: COLUMN_BLOCK,
      planner: { unplaced: false },
    });
    const bars = await screen.findAllByTestId("planner-bar");
    expect(bars.map((b) => b.dataset.id).sort()).toEqual(["1", "2", "3"]);
    expect(screen.queryByTestId("planner-unplaced")).toBeNull();
    expect(screen.queryByTestId("planner-unplaced-toggle")).toBeNull();
    expect(screen.queryByTestId("planner-layout")).toBeNull();
    // Not in a no-value row of the grid either.
    expect(rowKeys()).not.toContain("");
    expect(lists(mock).length).toBeGreaterThan(0);
    expect(lists(mock).some((c) => isUndatedList(c.body))).toBe(false);
    // The count follows what is drawn: Gate (nobody) is not.
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 3, total: 3 }));
    // "Move to…" offers neither the column nor a no-value row.
    const options = await moveToOptions("2");
    expect(options).not.toContain("\u0000unplaced");
    expect(options).not.toContain("");
    expect(options).toEqual(expect.arrayContaining(["ana", "zoran"]));
  });

  it("over a view with the column off, the no-value row is gone too (unlike enabled: false)", async () => {
    const { onCount } = renderPlanner({ planner: { unplaced: false } });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).not.toContain("");
    expect(screen.queryAllByTestId("planner-bar").map((b) => b.dataset.id)).not.toContain("4");
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 3, total: 3 }));
  });

  it("undefined keeps the view's setting: the column, and with it off the no-value row", async () => {
    const { onCount } = renderPlanner({ planner: { unplaced: undefined } });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toContain("");
    expect(screen.queryByTestId("planner-unplaced")).toBeNull();
    // As on 0.16.0: the window's items.
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 4, total: 4 }));
  });
});

describe("unplaced.side", () => {
  it("end (the default): the column after the grid, its arrow to the right", async () => {
    renderPlanner({ block: COLUMN_BLOCK });
    const column = await screen.findByTestId("planner-unplaced");
    const layout = screen.getByTestId("planner-layout");
    expect(layout.dataset.unplacedSide).toBe("end");
    expect(layout.lastElementChild).toBe(column);
    expect(column.dataset.side).toBe("end");
    const toggle = within(column).getByTestId("planner-unplaced-toggle");
    expect(toggle.querySelector("svg")?.getAttribute("class")).toMatch(/chevron-right/);
    fireEvent.click(toggle);
    await waitFor(() => expect(column.dataset.folded).toBeDefined());
    expect(toggle.querySelector("svg")?.getAttribute("class")).toMatch(/chevron-left/);
  });

  it("start: the layout's first child, before the grid in the DOM, its arrow to the left", async () => {
    renderPlanner({ block: START_BLOCK });
    const column = await screen.findByTestId("planner-unplaced");
    const layout = screen.getByTestId("planner-layout");
    expect(layout.dataset.unplacedSide).toBe("start");
    expect(layout.firstElementChild).toBe(column);
    expect(column.dataset.side).toBe("start");
    // The keyboard reaches it in DOM order: before the grid.
    const frame = screen.getByTestId("planner-frame");
    expect(column.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const toggle = within(column).getByTestId("planner-unplaced-toggle");
    expect(toggle.querySelector("svg")?.getAttribute("class")).toMatch(/chevron-left/);
    // Folded: the strip stays the first child, its arrow the way it unfolds.
    fireEvent.click(toggle);
    await waitFor(() => expect(column.dataset.folded).toBeDefined());
    expect(layout.firstElementChild).toBe(column);
    expect(toggle.querySelector("svg")?.getAttribute("class")).toMatch(/chevron-right/);
  });

  it("start: a bar dropped on the column takes everybody off", async () => {
    const beforeChange = vi.fn(() => false as const);
    renderPlanner({ block: START_BLOCK, planner: { beforeChange } });
    const bars = await screen.findAllByTestId("planner-bar");
    dragTo(bars.find((b) => b.dataset.id === "1") as HTMLElement, () =>
      screen.getByTestId("planner-unplaced"),
    );
    await waitFor(() =>
      expect(beforeChange).toHaveBeenCalledWith(
        expect.objectContaining({ fromRow: "ana", toRow: null, patch: { who: [] }, via: "drag" }),
      ),
    );
  });

  it("start: a card of the column dropped on a person's day assigns and plans it", async () => {
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const { mock } = renderPlanner({
      block: { ...START_BLOCK, ...DAY_BLOCK },
      planner: { beforeChange },
    });
    await screen.findAllByTestId("planner-day-cell");
    const column = screen.getByTestId("planner-unplaced");
    const pump = await waitFor(() => {
      const c = within(column)
        .getAllByTestId("planner-card")
        .find((x) => x.dataset.id === "9");
      if (!c) throw new Error("no card");
      return c;
    });
    const zoran = () =>
      screen.getAllByTestId("planner-row").find((r) => r.dataset.row === "zoran") ?? null;
    dragTo(pump, () => zoran()?.querySelector('[data-testid="planner-day-cell"]') ?? null);
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]?.body).toMatchObject({
      op: "update",
      id: "9",
      row: { who: ["zoran"], from: "2027-03-11" },
    });
  });
});

describe("the count", () => {
  it("a Day with 1 dated item and 2 undated ones in the column reports 3", async () => {
    const { onCount } = renderPlanner({
      block: { ...COLUMN_BLOCK, ...DAY_BLOCK },
      rows: [ROWS[1] as Row],
      undated: [
        UNDATED[0] as Row,
        row("8", 1, { title: "Valve", from: null, to: null, who: ["ana"] }),
      ],
    });
    const column = await screen.findByTestId("planner-unplaced");
    await waitFor(() =>
      expect(
        within(screen.getByTestId("planner-unplaced-undated")).queryAllByTestId("planner-card"),
      ).toHaveLength(2),
    );
    expect(within(column).getByTestId("planner-unplaced-count").textContent).toBe("2");
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 3, total: 3 }));
  });

  it("the Week adds the undated list; a folded column still counts", async () => {
    const { onCount } = renderPlanner({ block: COLUMN_BLOCK });
    const column = await screen.findByTestId("planner-unplaced");
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 5, total: 5 }));
    fireEvent.click(within(column).getByTestId("planner-unplaced-toggle"));
    await waitFor(() => expect(column.dataset.folded).toBeDefined());
    expect(lastCount(onCount)).toEqual({ shown: 5, total: 5 });
  });

  it("counts an item listed in both lists once", async () => {
    // Gate listed in both (an undated list not yet listed again after a write): counted once.
    const stale = { ...(ROWS[3] as Row), from: null, to: null };
    const { onCount } = renderPlanner({
      block: COLUMN_BLOCK,
      undated: [UNDATED[0] as Row, stale],
    });
    await screen.findByTestId("planner-unplaced");
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 5, total: 5 }));
  });

  it("with the view's column off, the window's items as on 0.16.0", async () => {
    const { mock, onCount } = renderPlanner({ block: { unplaced: { enabled: false } } });
    await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(lastCount(onCount)).toEqual({ shown: 4, total: 4 }));
    expect(lists(mock).some((c) => isUndatedList(c.body))).toBe(false);
  });
});
