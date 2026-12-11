import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { usePlannerDropTarget } from "../src/planner/dnd";
import type { PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// J8c in a DOM: the Day preset and its URL state, the unplaced column (its two lists, its fold,
// a drop on it), "Move to…" through beforeChange's three answers, the grid's roles and its one
// tab stop the arrows move. The real pointer, the layout and the scroll are the example app's
// Cypress spec (jsdom lays nothing out).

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
      columns: [{ field: "status", render: "badge", render_options: { map: { late: "danger" } } }],
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        color_field: "status",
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
  row("1", 1, {
    title: "Boiler",
    from: "2027-03-10",
    to: "2027-03-12",
    who: ["ana"],
    status: "planned",
  }),
  row("2", 1, { title: "Roof", from: "2027-03-11", to: null, who: ["zoran"], status: "late" }),
  row("3", 1, { title: "Attic", from: "2027-03-11", to: null, who: ["ana"], status: "planned" }),
  row("4", 1, { title: "Gate", from: "2027-03-15", to: "2027-03-15", who: [], status: "planned" }),
];
const UNDATED: Row[] = [
  row("9", 1, { title: "Pump", from: null, to: null, who: [], status: "planned" }),
];

// Thursday 2027-03-11, noon UTC.
const NOW = Date.UTC(2027, 2, 11, 12);

const isUndatedList = (body: Record<string, unknown>) =>
  JSON.stringify(body.filter).includes("is_null");

function renderPlanner(opts: {
  planner?: PlannerHostOptions;
  block?: Record<string, unknown>;
  rows?: Row[];
  extra?: React.ReactNode;
}) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({
    list: (body) => ({ ok: listOf(isUndatedList(body) ? UNDATED : (opts.rows ?? ROWS)) }),
    // The written row back, as a server answers: the one whose id was sent.
    mutate: (body) => {
      const base =
        [...ROWS, ...UNDATED].find((r) => r.__meta.id === (body as { id?: unknown }).id) ?? ROWS[0];
      return { ok: { row: { ...base, ...(body.row as object) } } };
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
  render(
    <UdcI18nProvider>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={createUdcQueryClient()}>
              <TooltipProvider>
                <Toaster>
                  <PlannerRenderer {...props} />
                  {opts.extra}
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>,
  );
  return mock;
}

const lists = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "list");
const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");
const rowKeys = () => screen.getAllByTestId("planner-row").map((r) => r.getAttribute("data-row"));
const cardsIn = (who: string) =>
  within(screen.getAllByTestId("planner-row").find((r) => r.dataset.row === who) as HTMLElement)
    .queryAllByTestId("planner-card")
    .map((c) => c.dataset.id);

const DAY_BLOCK = { default_preset: "day", presets: ["weeks", "day"] };
const COLUMN_BLOCK = {
  unplaced: {
    enabled: true,
    label: "Nedodeljeno",
    undated: true,
    undated_filter: { field: "status", op: "neq", value: "done" },
  },
};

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

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

/** A host's own drop target of the planner's drag. */
function HostBin() {
  const t = usePlannerDropTarget({ collection: "jobs" });
  return (
    <div data-testid="host-bin" data-over={t.over || undefined} {...t.props}>
      bin
    </div>
  );
}

describe("the Day preset", () => {
  it("default_preset: day lists that one day and draws each row's items as cards side by side", async () => {
    const mock = renderPlanner({ block: DAY_BLOCK });
    await screen.findAllByTestId("planner-card");
    const planner = screen.getByTestId("planner");
    expect(planner.dataset.preset).toBe("day");
    expect(planner.dataset.from).toBe("2027-03-11");
    expect(planner.dataset.days).toBe("1");
    expect(lists(mock)[0]?.body.filter).toEqual({
      and: [
        { field: "from", op: "lte", value: "2027-03-11" },
        {
          or: [
            { field: "to", op: "gte", value: "2027-03-11" },
            { field: "from", op: "gte", value: "2027-03-11" },
          ],
        },
      ],
    });
    // Ana: Boiler (running since the 10th) before Attic; one cell, the cards in it, wrapping.
    expect(cardsIn("ana")).toEqual(["1", "3"]);
    expect(cardsIn("zoran")).toEqual(["2"]);
    const cell = screen.getAllByTestId("planner-day-cell")[0] as HTMLElement;
    expect(cell.getAttribute("role")).toBe("gridcell");
    expect(cell.className).toContain("udc-planner-day-cards");
    expect(screen.getAllByTestId("planner-day")).toHaveLength(1);
    expect(screen.getByTestId("planner-day-label").textContent).toBe("Thursday, March 11, 2027");
  });

  it("previous / next / today step the day through ?date=, and the window follows", async () => {
    const mock = renderPlanner({ block: DAY_BLOCK });
    await screen.findAllByTestId("planner-card");
    fireEvent.click(screen.getByTestId("planner-day-next"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.from).toBe("2027-03-12"));
    expect(new URLSearchParams(window.location.search).get("date")).toBe("2027-03-12");
    await waitFor(() =>
      expect(JSON.stringify(lists(mock).at(-1)?.body.filter)).toContain("2027-03-12"),
    );
    fireEvent.click(screen.getByTestId("planner-day-prev"));
    fireEvent.click(screen.getByTestId("planner-day-prev"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.from).toBe("2027-03-10"));
    fireEvent.click(screen.getByTestId("planner-day-today"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.from).toBe("2027-03-11"));
  });

  it("the day and the preset come from the URL (a reload, a link)", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-15");
    renderPlanner({ block: { presets: ["weeks", "day"] } });
    await screen.findAllByTestId("planner-card");
    expect(screen.getByTestId("planner").dataset.from).toBe("2027-03-15");
    expect(cardsIn("")).toEqual(["4"]);
  });

  it("the presets control switches; the folds are kept", async () => {
    renderPlanner({
      block: { presets: ["weeks", "day"] },
      planner: {
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
        groups: [
          { key: "north", label: "North", rows: ["ana"] },
          { key: "south", label: "South", rows: ["zoran"] },
        ],
      },
    });
    await screen.findAllByTestId("planner-bar");
    fireEvent.click(screen.getAllByTestId("planner-group-toggle")[1] as HTMLElement);
    await waitFor(() => expect(rowKeys()).toEqual(["ana", ""]));
    fireEvent.click(screen.getByTestId("planner-preset-day"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.preset).toBe("day"));
    // South (Zoran) stays folded in the Day.
    await waitFor(() => expect(rowKeys()).not.toContain("zoran"));
    expect(rowKeys()).toContain("ana");
    expect(screen.getAllByTestId("planner-group-toggle")[1]?.getAttribute("aria-expanded")).toBe(
      "false",
    );
    fireEvent.click(screen.getByTestId("planner-preset-weeks"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.preset).toBe("weeks"));
    await screen.findAllByTestId("planner-bar");
    expect(rowKeys()).toEqual(["ana", ""]);
  });

  it("a day of the Week's head opens the Day on it when the host has no onDayOpen", async () => {
    renderPlanner({ block: { presets: ["weeks", "day"] } });
    await screen.findAllByTestId("planner-bar");
    const day = screen
      .getAllByTestId("planner-day")
      .find((d) => d.dataset.day === "2027-03-15") as HTMLElement;
    fireEvent.click(within(day).getByTestId("planner-day-open"));
    await waitFor(() => expect(screen.getByTestId("planner").dataset.preset).toBe("day"));
    expect(screen.getByTestId("planner").dataset.from).toBe("2027-03-15");
  });

  it("without the new options the Week is J8b's: no toolbar, no column, the no-value row", async () => {
    renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    expect(screen.queryByTestId("planner-toolbar")).toBeNull();
    expect(screen.queryByTestId("planner-unplaced")).toBeNull();
    expect(rowKeys()).toContain("");
    // No day head button without onDayOpen and without the Day preset.
    expect(screen.queryAllByTestId("planner-day-open")).toHaveLength(0);
  });
});

describe("the unplaced column", () => {
  it("lists the window's items with nobody and, read on their own, those with no day", async () => {
    const mock = renderPlanner({ block: COLUMN_BLOCK });
    const column = await screen.findByTestId("planner-unplaced");
    await waitFor(() =>
      expect(
        within(screen.getByTestId("planner-unplaced-undated"))
          .queryAllByTestId("planner-card")
          .map((c) => c.dataset.id),
      ).toEqual(["9"]),
    );
    expect(
      within(screen.getByTestId("planner-unplaced-dated"))
        .getAllByTestId("planner-card")
        .map((c) => c.dataset.id),
    ).toEqual(["4"]);
    expect(within(column).getByTestId("planner-unplaced-count").textContent).toBe("2");
    expect(within(column).getByText("Nedodeljeno")).toBeTruthy();
    // The grid has no no-value row: those items are in the column.
    expect(rowKeys()).not.toContain("");
    const undated = lists(mock).find((c) => isUndatedList(c.body));
    expect(undated?.body.filter).toEqual({
      and: [
        { field: "from", op: "is_null" },
        { field: "status", op: "neq", value: "done" },
      ],
    });
    const card9 = within(column)
      .getAllByTestId("planner-card")
      .find((c) => c.dataset.id === "9");
    expect(card9?.getAttribute("aria-label")).toBe("Pump, no date, planned");
  });

  it("folds to a strip with its count, kept through UdcStorage", async () => {
    renderPlanner({ block: COLUMN_BLOCK });
    const column = await screen.findByTestId("planner-unplaced");
    fireEvent.click(within(column).getByTestId("planner-unplaced-toggle"));
    await waitFor(() => expect(column.dataset.folded).toBeDefined());
    expect(within(column).queryByTestId("planner-unplaced-body")).toBeNull();
    expect(within(column).getByTestId("planner-unplaced-count")).toBeTruthy();
    expect(localStorage.getItem("udc:planner:unplaced-folded:jobs")).toBe("1");
  });

  it("a bar dropped on it takes everybody off: beforeChange with toRow null; handled lists both again", async () => {
    const beforeChange = vi.fn(async () => "handled" as const);
    const mock = renderPlanner({ block: COLUMN_BLOCK, planner: { beforeChange } });
    const bars = await screen.findAllByTestId("planner-bar");
    await waitFor(() => expect(lists(mock).some((c) => isUndatedList(c.body))).toBe(true));
    const listedBefore = lists(mock).length;
    const boiler = bars.find((b) => b.dataset.id === "1") as HTMLElement;
    dragTo(boiler, () => screen.getByTestId("planner-unplaced"));
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "move",
        fromRow: "ana",
        toRow: null,
        patch: { who: [] },
        day: "2027-03-10",
        lastDay: "2027-03-12",
        via: "drag",
      }),
    );
    await waitFor(() => expect(lists(mock).length).toBeGreaterThanOrEqual(listedBefore + 2));
    const again = lists(mock).slice(listedBefore);
    expect(again.some((c) => isUndatedList(c.body))).toBe(true);
    expect(again.some((c) => !isUndatedList(c.body))).toBe(true);
    expect(mutations(mock)).toHaveLength(0);
  });

  it("a card of the column dropped on a person's day assigns and plans it", async () => {
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const mock = renderPlanner({
      block: { ...COLUMN_BLOCK, ...DAY_BLOCK },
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
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ fromRow: null, toRow: "zoran", day: "2027-03-11" }),
    );
    expect(mutations(mock)[0]?.body).toMatchObject({
      op: "update",
      id: "9",
      row: { who: ["zoran"], from: "2027-03-11" },
    });
  });

  it("a host's own element is a drop target of the same drag (usePlannerDropTarget)", async () => {
    const beforeChange = vi.fn(() => false as const);
    renderPlanner({ planner: { beforeChange }, extra: <HostBin /> });
    const bars = await screen.findAllByTestId("planner-bar");
    dragTo(bars.find((b) => b.dataset.id === "2") as HTMLElement, () =>
      screen.getByTestId("host-bin"),
    );
    await waitFor(() =>
      expect(beforeChange).toHaveBeenCalledWith(
        expect.objectContaining({ toRow: null, fromRow: "zoran", patch: { who: [] } }),
      ),
    );
  });
});

describe("a drag on the grid (J8b's, through the same path)", () => {
  it("a bar dropped on another row asks beforeChange and writes", async () => {
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const mock = renderPlanner({ planner: { beforeChange } });
    const bars = await screen.findAllByTestId("planner-bar");
    const roof = bars.find((b) => b.dataset.id === "2") as HTMLElement;
    dragTo(
      roof,
      () => screen.getAllByTestId("planner-row").find((r) => r.dataset.row === "ana") ?? null,
    );
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ fromRow: "zoran", toRow: "ana", via: "drag", kind: "move" }),
    );
  });
});

describe("Move to…", () => {
  const openOn = async (id: string) => {
    const bars = await screen.findAllByTestId("planner-bar");
    const bar = bars.find((b) => b.dataset.id === id) as HTMLElement;
    act(() => bar.focus());
    fireEvent.keyDown(bar, { key: "m" });
    return screen.findByTestId("planner-move-to-dialog");
  };
  const choose = (dialog: HTMLElement, rowKey: string) =>
    fireEvent.change(within(dialog).getByTestId("planner-move-to-row"), {
      target: { value: rowKey },
    });

  it("the focus follows the bar to its new row once the dialog has closed", async () => {
    // A server that keeps the write: the list after it holds Roof in Ana's row.
    const rows = [...ROWS];
    const mock = renderPlanner({
      rows,
      planner: {
        beforeChange: (c: { patch: Record<string, unknown> }) => {
          const i = rows.findIndex((r) => r.__meta.id === "2");
          rows[i] = { ...(rows[i] as Row), ...c.patch };
          return c.patch;
        },
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
      },
    });
    const dialog = await openOn("2");
    choose(dialog, "ana");
    fireEvent.click(within(dialog).getByTestId("planner-move-to-confirm"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    await waitFor(() => {
      const f = document.activeElement as HTMLElement;
      expect(f.dataset.id).toBe("2");
      expect(f.dataset.row).toBe("ana");
    });
  });

  it("M on a bar: a row chosen goes through beforeChange; its patch is sent", async () => {
    const beforeChange = vi.fn(() => ({ who: ["mila"], note: "host" }));
    const mock = renderPlanner({
      planner: {
        beforeChange,
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
      },
    });
    const dialog = await openOn("2");
    expect(within(dialog).getByText("Move Roof")).toBeTruthy();
    choose(dialog, "ana");
    fireEvent.click(within(dialog).getByTestId("planner-move-to-confirm"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "move",
        fromRow: "zoran",
        toRow: "ana",
        patch: { who: ["ana"] },
        via: "move-to",
      }),
    );
    expect(mutations(mock)[0]?.body.row).toEqual({ who: ["mila"], note: "host" });
  });

  it("false sends nothing; handled sends nothing and lists again", async () => {
    const answers: (false | "handled")[] = [false, "handled"];
    const beforeChange = vi.fn(() => answers.shift() ?? false);
    const mock = renderPlanner({ block: COLUMN_BLOCK, planner: { beforeChange } });
    let dialog = await openOn("2");
    choose(dialog, "\u0000unplaced");
    fireEvent.click(within(dialog).getByTestId("planner-move-to-confirm"));
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(beforeChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ toRow: null, patch: { who: [] }, via: "move-to" }),
    );
    const listed = lists(mock).length;
    dialog = await openOn("2");
    choose(dialog, "\u0000unplaced");
    fireEvent.click(within(dialog).getByTestId("planner-move-to-confirm"));
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(lists(mock).length).toBeGreaterThan(listed));
    expect(mutations(mock)).toHaveLength(0);
  });

  it("a place canDrop refuses cannot be confirmed", async () => {
    const beforeChange = vi.fn();
    renderPlanner({
      planner: { beforeChange, canDrop: (_r, target) => target.rowValue !== "ana" },
    });
    const dialog = await openOn("2");
    choose(dialog, "ana");
    expect(within(dialog).getByTestId("planner-move-to-refused")).toBeTruthy();
    expect(
      (within(dialog).getByTestId("planner-move-to-confirm") as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("the item's menu offers it too (touch, pointer)", async () => {
    renderPlanner({});
    await screen.findAllByTestId("planner-bar");
    const menus = screen.getAllByTestId("planner-item-menu");
    expect(menus[0]?.getAttribute("aria-label")).toMatch(/^Actions for /);
  });
});

describe("the grid's keyboard and roles", () => {
  it("rows, row heads, column heads, cells; one tab stop the arrows move", async () => {
    renderPlanner({
      planner: {
        rows: [
          { value: "ana", label: "Ana" },
          { value: "zoran", label: "Zoran" },
        ],
      },
    });
    await screen.findAllByTestId("planner-bar");
    const grid = screen.getByRole("grid");
    expect(grid.getAttribute("tabindex")).toBe("-1");
    expect(within(grid).getAllByRole("row").length).toBeGreaterThan(3);
    expect(within(grid).getAllByRole("rowheader").length).toBeGreaterThanOrEqual(2);
    expect(within(grid).getAllByRole("columnheader").length).toBeGreaterThan(28);
    const stops = () => [...grid.querySelectorAll('[tabindex="0"]')];
    // The corner's buttons are tab stops of their own; inside the grid's body, one.
    const inBody = () => stops().filter((e) => e.hasAttribute("data-nav-line"));
    expect(inBody()).toHaveLength(1);
    // It opens on today's cell of the first row: Ana has Attic (the 11th) there.
    const start = inBody()[0] as HTMLElement;
    expect(start.dataset.navLine).toBe("row:ana");
    expect(start.getAttribute("aria-label")).toMatch(/^Attic|^Boiler/);
    act(() => start.focus());
    // Down: Ana's second line first (Boiler and Attic share the 11th), then Zoran's row.
    fireEvent.keyDown(start, { key: "ArrowDown" });
    await waitFor(() => expect((document.activeElement as HTMLElement).dataset.id).toBe("3"));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowDown" });
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).dataset.navLine).toBe("row:zoran"),
    );
    expect((document.activeElement as HTMLElement).dataset.id).toBe("2");
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).dataset.testid).toBe("planner-cell"),
    );
    const cell = document.activeElement as HTMLElement;
    expect(cell.getAttribute("role")).toBe("gridcell");
    expect(cell.getAttribute("aria-label")).toBe("Zoran, Friday, March 12, 2027");
    expect(cell.getAttribute("aria-colindex")).toBe("13");
    fireEvent.keyDown(cell, { key: "Home" });
    await waitFor(() => expect((document.activeElement as HTMLElement).dataset.navCol).toBe("0"));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowLeft" });
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).getAttribute("role")).toBe("rowheader"),
    );
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Home", ctrlKey: true });
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).dataset.navLine).toBe("head"),
    );
    expect(inBody()).toHaveLength(1);
  });
});
