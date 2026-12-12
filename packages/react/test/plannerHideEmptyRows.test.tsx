// `planner.hideEmptyRows` in a DOM (Vivex 2/5): only the host's rows with an item in the loaded
// window, groups with no row left not drawn, the row set frozen while a drag and its write last,
// "Move to…" offering every row. More weeks loaded by the strip's scroll, with the real pointer,
// are the example app's Cypress spec (jsdom lays nothing out).
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerChangeAnswer, PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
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
        presets: ["weeks", "day"],
        ...planner,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

// Four people; items for three of them (Vesna is free).
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "mila", label: "Mila" },
  { value: "zoran", label: "Zoran" },
  { value: "vesna", label: "Vesna" },
];
const GROUPS = [
  { key: "north", label: "North", rows: ["ana", "mila"] },
  { key: "south", label: "South", rows: ["zoran"] },
  { key: "west", label: "West", rows: ["vesna"] },
];
const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"] }),
  row("3", 1, { title: "Attic", from: "2027-03-16", to: null, who: ["mila"] }),
];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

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

/** The server: `listed()` answers each list (in the window asked for), a write is kept in it. */
function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  listed?: () => Row[];
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const store = [...ROWS];
  const mock = mockUdcFetch({
    list: (body) => {
      const all = opts.listed ? opts.listed() : store;
      return { ok: listOf(all.filter((r) => matches(r, body.filter as Cond | undefined))) };
    },
    mutate: (body) => {
      const b = body as { id?: string; row?: Record<string, unknown> };
      const i = store.findIndex((r) => r.__meta.id === b.id);
      const next = { ...(store[i] as Row), ...b.row } as Row;
      store[i] = next;
      return { ok: { row: next } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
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
    onCount: vi.fn(),
    ...(opts.planner ? { planner: opts.planner } : {}),
  };
  const qc = createUdcQueryClient();
  render(
    <UdcI18nProvider>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={qc}>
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
  return { mock, qc };
}

const rowKeys = () => screen.getAllByTestId("planner-row").map((r) => r.getAttribute("data-row"));
const rowEl = (who: string) =>
  screen.getAllByTestId("planner-row").find((r) => r.dataset.row === who) ?? null;
const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

describe("hideEmptyRows", () => {
  it("rows of 4 people, items for 3 in the window: 3 rows, in the host's order", async () => {
    renderPlanner({ planner: { rows: PEOPLE, hideEmptyRows: true } });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    expect(screen.getByTestId("planner-frame").getAttribute("aria-rowcount")).toBe("6");
  });

  it("without it, every row of the host's, the free one too (as on 0.16.0)", async () => {
    renderPlanner({ planner: { rows: PEOPLE } });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran", "vesna"]);
  });

  it("without rows it does nothing: the rows come from the items", async () => {
    renderPlanner({ planner: { hideEmptyRows: true } });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
  });

  it("an item of the hidden person arrives: the row appears in its place", async () => {
    let more = false;
    const { qc } = renderPlanner({
      planner: { rows: PEOPLE, hideEmptyRows: true },
      listed: () =>
        more
          ? [...ROWS, row("5", 1, { title: "Pump", from: "2027-03-22", to: null, who: ["vesna"] })]
          : ROWS,
    });
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    more = true;
    await act(() => qc.invalidateQueries());
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "mila", "zoran", "vesna"]));
  });

  it("a group with no row left is not drawn, head included; the count is of the rows drawn", async () => {
    renderPlanner({ planner: { rows: PEOPLE, groups: GROUPS, hideEmptyRows: true } });
    await screen.findAllByTestId("planner-bar");
    const toggles = screen.getAllByTestId("planner-group-toggle");
    expect(toggles.map((t) => t.dataset.group)).toEqual(["north", "south"]);
    expect(screen.getAllByTestId("planner-group-count").map((c) => c.textContent)).toEqual([
      "2 rows",
      "1 row",
    ]);
  });

  it("a folded group keeps its fold while its rows come and go", async () => {
    let free = false;
    const { qc } = renderPlanner({
      planner: { rows: PEOPLE, groups: GROUPS, hideEmptyRows: true },
      // Zoran's only order goes away, then comes back.
      listed: () => (free ? ROWS.filter((r) => r.__meta.id !== "2") : ROWS),
    });
    await screen.findAllByTestId("planner-bar");
    const south = () =>
      screen.queryAllByTestId("planner-group-toggle").find((t) => t.dataset.group === "south");
    fireEvent.click(south() as HTMLElement);
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "mila"]));
    free = true;
    await act(() => qc.invalidateQueries());
    await waitFor(() => expect(south()).toBeUndefined());
    free = false;
    await act(() => qc.invalidateQueries());
    await waitFor(() => expect(south()?.getAttribute("aria-expanded")).toBe("false"));
    expect(rowKeys()).toEqual(["ana", "mila"]);
  });

  it("the Day: the rows with an item on its day", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-16");
    renderPlanner({ planner: { rows: PEOPLE, hideEmptyRows: true } });
    await waitFor(() => expect(rowKeys()).toEqual(["mila"]));
  });

  it("the Day over a range: the rows with an item in any of its days", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11&to=2027-03-12");
    renderPlanner({ planner: { rows: PEOPLE, hideEmptyRows: true } });
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "zoran"]));
  });

  it("picking up the only bar of a row keeps the row while dragging and until the write settles", async () => {
    let settle: (a: PlannerChangeAnswer) => void = () => {};
    const beforeChange = vi.fn(
      (c: { patch: Record<string, unknown> }) =>
        new Promise<PlannerChangeAnswer>((res) => {
          settle = () => res(c.patch);
        }),
    );
    const { mock } = renderPlanner({
      planner: { rows: PEOPLE, hideEmptyRows: true, beforeChange },
    });
    const bars = await screen.findAllByTestId("planner-bar");
    const roof = bars.find((b) => b.dataset.id === "2") as HTMLElement;
    const doc = document as Document & {
      elementFromPoint: (x: number, y: number) => Element | null;
    };
    const before = doc.elementFromPoint;
    doc.elementFromPoint = () => rowEl("ana");
    const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
    fireEvent.pointerDown(roof, { ...ev, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(document, { ...ev, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(document, { ...ev, clientX: 80, clientY: 80 });
    // Dragging over Ana: Zoran's row is still there, nobody else's appeared.
    expect(screen.getByTestId("planner").dataset.dragging).toBe("");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    fireEvent.pointerUp(document, { ...ev, clientX: 80, clientY: 80 });
    doc.elementFromPoint = before;
    // Dropped, the write pending: Roof is drawn in Ana's row, Zoran's row stays.
    await waitFor(() => expect(beforeChange).toHaveBeenCalled());
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    expect(
      within(rowEl("ana") as HTMLElement)
        .getAllByTestId("planner-bar")
        .map((b) => b.dataset.id),
    ).toContain("2");
    // Settled: recomputed, Zoran has nothing left.
    await act(async () => settle({}));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "mila"]));
  });

  it('"Move to…" offers every person, the hidden ones too', async () => {
    renderPlanner({ planner: { rows: PEOPLE, groups: GROUPS, hideEmptyRows: true } });
    const bars = await screen.findAllByTestId("planner-bar");
    const roof = bars.find((b) => b.dataset.id === "2") as HTMLElement;
    act(() => roof.focus());
    fireEvent.keyDown(roof, { key: "m" });
    const dialog = await screen.findByTestId("planner-move-to-dialog");
    const select = within(dialog).getByTestId("planner-move-to-row") as HTMLSelectElement;
    const values = [...select.querySelectorAll("option")].map((o) => o.value);
    for (const p of PEOPLE) expect(values).toContain(p.value);
  });
});
