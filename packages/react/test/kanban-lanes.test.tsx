// The kanban's lanes mode (TCK3FD7NKT): cells bucket × lane, one update per drop with the bucket,
// the lane and the order, `beforeMove` / `canDrop` with lanes, a card with two lane values drawn
// twice, the lane switch keeping the board and its scroll container. jsdom has no layout, so a
// drag is driven through the handlers the lanes board hands dnd-kit's `DndContext`.

import type { DndContextProps } from "@dnd-kit/core";
import {
  type DescribeResponse,
  KanbanOptionsSchema,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { type Messages, UdcI18nProvider } from "../src/i18n/i18n";
import type {
  KanbanHostOptions,
  KanbanLanesProp,
  KanbanMove,
  KanbanMoveAnswer,
} from "../src/kanban/host";
import { KanbanRenderer } from "../src/kanban/KanbanRenderer";
import { cellKey } from "../src/kanban/lanes/model";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const dnd = vi.hoisted(() => ({ props: null as DndContextProps | null }));
vi.mock("@dnd-kit/core", async (importOriginal) => {
  const real = await importOriginal<typeof import("@dnd-kit/core")>();
  const { createElement } = await import("react");
  return {
    ...real,
    DndContext: (p: DndContextProps) => {
      dnd.props = p;
      return createElement(real.DndContext, p);
    },
  };
});

const baseOpts = {
  bucket_collection: "buckets",
  bucket_filter_field: "board_id",
  ticket_board_field: "board_id",
  ticket_bucket_field: "bucket_id",
  card: { title_field: "title", priority_field: "priority", assignees_field: "assignees" },
};

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    board_id: { type: "relation", ref: "boards", label_field: "name" },
    bucket_id: { type: "relation", ref: "buckets" },
    order: { type: "integer" },
    title: { type: "string" },
    priority: { type: "enum", values: ["low", "medium", "high", "critical"] },
    type: { type: "enum", values: ["bug", "task"] },
    assignees: { type: "lookup_array", lookup: { collection: "users", label_field: "name" } },
    estimate: { type: "integer" },
  },
});

const card = (id: string, bucket: string, order: number, extra: Record<string, unknown>): Row =>
  row(id, 1, { bucket_id: bucket, order, title: id, board_id: "B", ...extra });

// b1 "New", b2 "In progress".
const CARDS = [
  card("c1", "b1", 100, { priority: "high", type: "bug", assignees: ["ana", "bob"] }),
  card("c3", "b1", 200, { priority: "low", type: "task", assignees: ["cy"] }),
  card("c2", "b2", 100, { priority: "critical", type: "bug", assignees: [] }),
];

interface Setup {
  lanes?: Record<string, unknown>;
  buckets?: Record<string, unknown>;
  kanban?: KanbanHostOptions;
  kanbanLanes?: KanbanLanesProp;
  locale?: string;
  messages?: Messages;
  /** A server with state: the cards it lists now, and its `update` (K3). */
  server?: { rows: () => Row[]; mutate: (body: Record<string, unknown>) => { ok: unknown } };
}

function renderBoard(setup: Setup = {}) {
  const mock = mockUdcFetch({
    describe: () => ({
      ok: {
        collection: "boards",
        capabilities: describeOf().capabilities,
        schema: SchemaDocSchema.parse({
          version: "v1",
          fields: { name: { type: "string" }, order: { type: "integer" } },
        }),
        view: ViewConfigSchema.parse({}),
        filterable: { fields: [] },
        source_kind: "postgres_jsonb",
      },
    }),
    list: (body) => {
      if (body.collection === "boards") return { ok: listOf([row("B", 1, { name: "Board" })]) };
      if (body.collection === "buckets")
        return {
          ok: listOf([
            row("b1", 1, { name: "New", order: 100, board_id: "B" }),
            row("b2", 1, { name: "In progress", order: 200, board_id: "B" }),
          ]),
        };
      if (body.collection === "users")
        return {
          ok: listOf([
            row("ana", 1, { name: "Ana" }),
            row("bob", 1, { name: "Bob" }),
            row("cy", 1, { name: "Cy" }),
          ]),
        };
      return { ok: listOf(setup.server?.rows() ?? CARDS) };
    },
    mutate: (body) => setup.server?.mutate(body) ?? { ok: { row: CARDS[0] } },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const queryClient = createUdcQueryClient();
  const d = describeOf();
  const opts = KanbanOptionsSchema.parse({
    ...baseOpts,
    ...(setup.lanes ? { lanes: setup.lanes } : {}),
    ...(setup.buckets ? { buckets: setup.buckets } : {}),
  });
  const describe: DescribeResponse = { ...d, view: { ...d.view, kanban_options: opts } };
  const propsFor = (kanbanLanes: KanbanLanesProp | undefined): RendererProps => ({
    collection: "tickets",
    describe,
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
    ...(setup.kanban ? { kanban: setup.kanban } : {}),
    ...(kanbanLanes ? { kanbanLanes } : {}),
  });
  const tree = (kanbanLanes: KanbanLanesProp | undefined): ReactElement => (
    <UdcI18nProvider
      {...(setup.locale ? { locale: setup.locale } : {})}
      {...(setup.messages ? { messages: setup.messages } : {})}
    >
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster>
              <MemoryRouter>
                <UdcReactRouterUrlState>
                  <KanbanRenderer {...propsFor(kanbanLanes)} />
                </UdcReactRouterUrlState>
              </MemoryRouter>
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
  const view = render(tree(setup.kanbanLanes));
  const mutations = () => mock.calls.filter((c) => c.action === "mutate");
  const reads = () => mock.calls.filter((c) => c.action !== "mutate");
  return {
    mock,
    mutations,
    reads,
    rerender: (kanbanLanes: KanbanLanesProp | undefined) => view.rerender(tree(kanbanLanes)),
  };
}

function describeOf(): DescribeResponse {
  return {
    collection: "tickets",
    capabilities: {
      mutate: true,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: true,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema,
    view: ViewConfigSchema.parse({
      available_renderers: ["kanban"],
      default_renderer: "kanban",
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const cellId = (bucket: string, lane: string) => `cell:${cellKey(bucket, lane)}`;

const active = (copy: string, bucket: string, lane: string) => ({
  id: copy,
  data: { current: { type: "card", cell: cellKey(bucket, lane) } },
  rect: { current: { initial: null, translated: null } },
});
const over = (id: string) => ({
  id,
  rect: { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 },
  data: { current: {} },
  disabled: false,
});

/** Start dragging `copy` (`<card>@<lane>`, in `bucket` × `lane`). */
async function start(copy: string, bucket: string, lane: string) {
  const a = active(copy, bucket, lane);
  await act(async () => dnd.props?.onDragStart?.({ active: a } as never));
  return a;
}

/** Drag `copy` over `to` (a copy id or a cell id) and drop it there. */
async function drag(copy: string, bucket: string, lane: string, to: string) {
  const a = await start(copy, bucket, lane);
  await act(async () => dnd.props?.onDragOver?.({ active: a, over: over(to) } as never));
  await act(async () => dnd.props?.onDragEnd?.({ active: a, over: over(to) } as never));
}

const cell = (bucket: string, lane: string) =>
  screen
    .getAllByTestId("kanban-cell")
    .find(
      (c) => c.getAttribute("data-bucket-id") === bucket && c.getAttribute("data-lane") === lane,
    ) as HTMLElement;
const cardsIn = (bucket: string, lane: string) =>
  within(cell(bucket, lane))
    .queryAllByTestId("kanban-card")
    .map((c) => c.getAttribute("data-card-id"));
const laneKeys = () => screen.getAllByTestId("kanban-lane").map((l) => l.getAttribute("data-lane"));

describe("KanbanRenderer: lanes", () => {
  it("without a lane option draws the plain board", async () => {
    renderBoard();
    expect(await screen.findAllByTestId("kanban-column")).toHaveLength(2);
    expect(screen.queryByTestId("kanban-lanes")).toBeNull();
    expect(screen.queryByTestId("kanban-lanes-select")).toBeNull();
    expect(screen.queryByTestId("kanban-cell")).toBeNull();
  });

  it("draws bucket × lane cells from an enum, the no-value lane last, with counts", async () => {
    renderBoard({ lanes: { field: "priority" } });
    const root = await screen.findByTestId("kanban-lanes");
    await screen.findByText("c1");
    expect(root.getAttribute("data-board-id")).toBe("B");
    expect(root.getAttribute("data-lane-field")).toBe("priority");
    expect(laneKeys()).toEqual(["low", "medium", "high", "critical", ""]);
    expect(screen.getAllByTestId("kanban-cell")).toHaveLength(10);
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    expect(cardsIn("b1", "low")).toEqual(["c3"]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    const counts = screen.getAllByTestId("kanban-lane-count").map((c) => c.textContent);
    expect(counts).toEqual(["1", "0", "1", "1", "0"]);
    const columns = screen.getAllByTestId("kanban-column-count").map((c) => c.textContent);
    expect(columns).toEqual(["2", "1"]);
    // The lane says the priority: the card does not repeat it.
    expect(screen.queryByTestId("kanban-priority-dot")).toBeNull();
    // A quick-add per cell.
    expect(within(cell("b1", "medium")).getByTestId("kanban-add-bottom")).toBeInTheDocument();
  });

  it("renderCardBody draws the lanes board's cards too, and a drop still moves them", async () => {
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({
      lanes: { field: "priority" },
      kanban: {
        beforeMove,
        renderCardBody: (r) => <span data-testid="mine">custom {r.__meta.id}</span>,
      },
    });
    await screen.findByText("custom c1");
    expect(screen.getAllByTestId("mine")).toHaveLength(3);
    expect(screen.queryByTestId("kanban-card-title")).toBeNull();
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
  });

  it("a drop in another bucket and lane asks beforeMove once and sends one update", async () => {
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({ lanes: { field: "priority" }, kanban: { beforeMove } });
    await screen.findByText("c1");
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    const move = beforeMove.mock.calls[0]?.[0] as KanbanMove;
    expect(move).toMatchObject({
      fromBucket: "b1",
      toBucket: "b2",
      fromLane: "high",
      toLane: "critical",
    });
    // After c2 (100), the bucket's last card.
    expect(move.order).toBe(200);
    expect(move.patch).toEqual({ bucket_id: "b2", priority: "critical", order: 200 });
    expect(mutations()[0]?.body).toMatchObject({
      op: "update",
      id: "c1",
      row: { bucket_id: "b2", priority: "critical", order: 200 },
      expected_version: 1,
    });
  });

  it("beforeMove false sends nothing and leaves the card where it was", async () => {
    const beforeMove = vi.fn((): KanbanMoveAnswer => false);
    const { mutations } = renderBoard({ lanes: { field: "priority" }, kanban: { beforeMove } });
    await screen.findByText("c1");
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(cardsIn("b1", "high")).toEqual(["c1"]));
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    expect(mutations()).toHaveLength(0);
  });

  it("a lane change alone writes the lane and an order, not the bucket", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    await drag("c1@high", "b1", "high", cellId("b1", "medium"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const sent = mutations()[0]?.body.row as Record<string, unknown>;
    expect(sent).toEqual({ priority: "medium", order: expect.any(Number) });
  });

  it("a non-droppable lane refuses a lane change and takes a bucket change in its own lane", async () => {
    const canDrop = vi.fn(() => true);
    const kanbanLanes: KanbanLanesProp = {
      lanes: [
        { value: "high", label: "High", color: "warning" },
        { value: "critical", label: "Critical", color: "danger", droppable: false },
        { value: "low", label: "Low" },
      ],
    };
    const { mutations } = renderBoard({
      lanes: { field: "priority" },
      kanbanLanes,
      kanban: { canDrop },
    });
    await screen.findByText("c1");
    expect(laneKeys()).toEqual(["high", "critical", "low", ""]);
    // From high into critical: refused, drawn so, nothing sent.
    const a = await start("c1@high", "b1", "high");
    expect(cell("b1", "critical").getAttribute("data-drop-refused")).toBe("true");
    expect(cell("b2", "critical").getAttribute("data-drop-refused")).toBe("true");
    expect(cell("b2", "high").getAttribute("data-drop-refused")).toBeNull();
    // canDrop is asked with the lane values, the no-value lane as null, never for the own cell.
    expect(canDrop).toHaveBeenCalledWith(expect.anything(), { bucket: "b2", lane: "high" });
    expect(canDrop).toHaveBeenCalledWith(expect.anything(), { bucket: "b1", lane: null });
    expect(canDrop).not.toHaveBeenCalledWith(expect.anything(), { bucket: "b1", lane: "high" });
    const target = over(cellId("b1", "critical"));
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: target } as never));
    await act(async () => dnd.props?.onDragEnd?.({ active: a, over: target } as never));
    expect(cell("b1", "critical").getAttribute("data-drop-refused")).toBeNull();
    expect(mutations()).toHaveLength(0);
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    // A critical card changing bucket inside its lane: allowed.
    await drag("c2@critical", "b2", "critical", cellId("b1", "critical"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(mutations()[0]?.body).toMatchObject({ id: "c2", row: { bucket_id: "b1" } });
    expect(mutations()[0]?.body.row).not.toHaveProperty("priority");
  });

  it("draws a two-assignee card twice, and a drop replaces the lane it was dragged from", async () => {
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({ lanes: { field: "assignees" }, kanban: { beforeMove } });
    await screen.findAllByText("c1");
    // Lanes by label, from the users lookup.
    await waitFor(() =>
      expect(screen.getAllByTestId("kanban-lane-label").map((l) => l.textContent)).toEqual([
        "Ana",
        "Bob",
        "Cy",
        "No value",
      ]),
    );
    expect(cardsIn("b1", "ana")).toEqual(["c1"]);
    expect(cardsIn("b1", "bob")).toEqual(["c1"]);
    expect(
      screen.getAllByTestId("kanban-card").filter((c) => c.getAttribute("data-card-id") === "c1"),
    ).toHaveLength(2);
    // A lane counts the card; its column counts it once.
    expect(screen.getAllByTestId("kanban-lane-count").map((c) => c.textContent)).toEqual([
      "1",
      "1",
      "1",
      "1",
    ]);
    expect(screen.getAllByTestId("kanban-column-count").map((c) => c.textContent)).toEqual([
      "2",
      "1",
    ]);
    await drag("c1@ana", "b1", "ana", cellId("b1", "cy"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const move = beforeMove.mock.calls[0]?.[0] as KanbanMove;
    expect(move).toMatchObject({ fromBucket: "b1", toBucket: "b1", fromLane: "ana", toLane: "cy" });
    expect(move.patch.assignees).toEqual(["cy", "bob"]);
    expect(mutations()[0]?.body.row).toMatchObject({ assignees: ["cy", "bob"] });
    expect(mutations()[0]?.body.row).not.toHaveProperty("bucket_id");
  });

  it("switching the lane field (and to none and back) keeps the board, its scroll and its data", async () => {
    const onFieldChange = vi.fn();
    const { reads } = renderBoard({
      lanes: { field: "priority", fields: ["priority", "type"] },
      kanbanLanes: { onFieldChange },
    });
    await screen.findByText("c1");
    await waitFor(() => expect(screen.getByTestId("kanban-lanes")).toBeInTheDocument());
    const scroll = screen.getByTestId("kanban-scroll");
    const lanesRoot = screen.getByTestId("kanban-lanes");
    scroll.scrollLeft = 140;
    scroll.scrollTop = 60;
    const before = reads().length;
    const select = screen.getByTestId("kanban-lanes-select") as HTMLSelectElement;
    expect(select.value).toBe("priority");

    fireEvent.change(select, { target: { value: "type" } });
    expect(onFieldChange).toHaveBeenLastCalledWith("type");
    expect(screen.getByTestId("kanban-lanes").getAttribute("data-lane-field")).toBe("type");
    expect(screen.getByTestId("kanban-lanes")).toBe(lanesRoot);
    expect(laneKeys()).toEqual(["bug", "task", ""]);

    fireEvent.change(select, { target: { value: "" } });
    expect(onFieldChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByTestId("kanban-lanes")).toBeNull();
    expect(screen.getAllByTestId("kanban-column")).toHaveLength(2);
    expect(screen.getByTestId("kanban-scroll")).toBe(scroll);

    fireEvent.change(select, { target: { value: "priority" } });
    expect(screen.getByTestId("kanban-lanes").getAttribute("data-lane-field")).toBe("priority");
    expect(screen.getByTestId("kanban-scroll")).toBe(scroll);
    expect(scroll.scrollLeft).toBe(140);
    expect(scroll.scrollTop).toBe(60);
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    // Nothing was listed or described again.
    await act(async () => {});
    expect(reads().length).toBe(before);
  });

  it("the lanes board's scroll box has no scroll anchoring; the plain board's keeps it", async () => {
    // A hovered card grows its lane; with anchoring the browser shifts the board under the
    // pointer and the card ping-pongs between two lanes ("Maximum update depth", TCKPFXRCM6).
    renderBoard({ lanes: { field: "priority", fields: ["priority"] } });
    await screen.findByText("c1");
    await waitFor(() => expect(screen.getByTestId("kanban-lanes")).toBeInTheDocument());
    expect(screen.getByTestId("kanban-scroll").className).toContain("udc:[overflow-anchor:none]");
    fireEvent.change(screen.getByTestId("kanban-lanes-select"), { target: { value: "" } });
    expect(screen.getByTestId("kanban-scroll").className).not.toContain("overflow-anchor");
  });

  it("a host's field controls the lanes: no select, and null is the plain board", async () => {
    const { rerender } = renderBoard({
      lanes: { field: "priority", fields: ["priority", "type"] },
      kanbanLanes: { field: "type" },
    });
    await screen.findByText("c1");
    await waitFor(() =>
      expect(screen.getByTestId("kanban-lanes").getAttribute("data-lane-field")).toBe("type"),
    );
    expect(screen.queryByTestId("kanban-lanes-select")).toBeNull();
    const scroll = screen.getByTestId("kanban-scroll");
    rerender({ field: null });
    expect(screen.queryByTestId("kanban-lanes")).toBeNull();
    expect(screen.getByTestId("kanban-scroll")).toBe(scroll);
    rerender({ field: "assignees", emptyLabel: "Unassigned", hideEmpty: true });
    await waitFor(() =>
      expect(screen.getByTestId("kanban-lanes").getAttribute("data-lane-field")).toBe("assignees"),
    );
    // c2 has no assignee: the no-value lane has a card, so it stays; its label is the host's.
    expect(laneKeys()).toEqual(["ana", "bob", "cy", ""]);
    expect(screen.getAllByTestId("kanban-lane-label").at(-1)?.textContent).toBe("Unassigned");
  });

  // K4: stable hooks.
  it("K4: column and lane dots carry data-part; buckets.show_color_dot: false drops the column dots only", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const heads = screen.getAllByTestId("kanban-column-header");
    expect(heads).toHaveLength(2);
    for (const h of heads) expect(h.querySelectorAll('[data-part="column-dot"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-part="lane-dot"]')).toHaveLength(5);
    cleanup();
    renderBoard({ lanes: { field: "priority" }, buckets: { show_color_dot: false } });
    await screen.findByText("c1");
    expect(screen.getAllByTestId("kanban-column-header")).toHaveLength(2);
    expect(document.querySelector('[data-part="column-dot"]')).toBeNull();
    // The lane's dot is the lane's colour, not a column's: it stays.
    expect(document.querySelectorAll('[data-part="lane-dot"]')).toHaveLength(5);
  });

  it("K4: the corner prints the field's name, or kanbanLanes.cornerLabel; an empty one no text", async () => {
    const { rerender } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const corner = screen.getByTestId("kanban-lanes-corner");
    expect(corner).toHaveAttribute("role", "columnheader");
    const label = () => corner.querySelector('[data-part="corner-label"]');
    expect(label()?.textContent).toBe("Priority");
    rerender({ cornerLabel: "Prioritet" });
    expect(label()?.textContent).toBe("Prioritet");
    expect(corner).not.toHaveTextContent("Priority");
    rerender({ cornerLabel: "" });
    expect(label()).toBeNull();
    expect(corner.textContent).toBe("");
    // The fold-all button stays.
    expect(within(corner).getByTestId("kanban-fold-all")).toBeInTheDocument();
  });

  it("L2: the lane-names column stands on one surface, the corner on its own, both read the two variables", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const surfaces = [...document.querySelectorAll<HTMLElement>('[data-part="lane-head-surface"]')];
    expect(surfaces).toHaveLength(2);
    const [corner, lanes] = surfaces;
    expect(corner?.parentElement).toBe(screen.getByTestId("kanban-lanes-corner"));
    // The lanes' one: a grid item over every lane's row, from the scroller's edge to the gap's end.
    expect(lanes?.parentElement).toBe(screen.getByRole("grid"));
    expect(lanes?.style.gridRow).toBe("2 / span 5");
    expect(lanes?.style.gridColumn).toBe("1");
    expect(lanes?.style.width).toBe("calc(100% + 1.75rem)");
    expect(lanes?.style.marginLeft).toBe("-1rem");
    for (const s of surfaces) {
      expect(s).toHaveAttribute("aria-hidden", "true");
      expect(s.style.background).toBe("var(--udc-kanban-lane-head-bg, var(--background))");
      expect(s.style.getPropertyValue("backdrop-filter")).toBe(
        "var(--udc-kanban-lane-head-backdrop, none)",
      );
    }
    // The heads and the corner draw no paint of their own, and no strips.
    for (const el of [
      screen.getByTestId("kanban-lanes-corner"),
      ...screen.getAllByTestId("kanban-lane-header"),
    ]) {
      expect(el.className).not.toMatch(/bg-background|before:|after:/);
      expect(el).toHaveClass("udc:sticky", "udc:left-4");
    }
    // The rows are placed, so the surface's span does not push them.
    expect(screen.getByTestId("kanban-lanes-header").style.gridRow).toBe("1");
    expect(screen.getAllByTestId("kanban-lane").map((l) => l.style.gridRow)).toEqual([
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);
  });

  it("hide_empty leaves out the lanes without a card", async () => {
    renderBoard({ lanes: { field: "priority", hide_empty: true } });
    await screen.findByText("c1");
    expect(laneKeys()).toEqual(["low", "high", "critical"]);
  });

  it("a lane field of another type is a configuration error", async () => {
    renderBoard({ lanes: { field: "estimate" } });
    expect(await screen.findByTestId("kanban-lanes-invalid")).toHaveTextContent("estimate");
    expect(screen.queryByTestId("kanban-lanes")).toBeNull();
  });

  it("a quick-add in a cell carries the bucket, the lane and an order after the bucket's last", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    fireEvent.click(within(cell("b1", "medium")).getByTestId("kanban-add-bottom"));
    const input = within(cell("b1", "medium")).getByTestId("kanban-add-input-bottom");
    fireEvent.change(input, { target: { value: "New one" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(mutations()[0]?.body).toMatchObject({
      op: "insert",
      row: { title: "New one", board_id: "B", bucket_id: "b1", priority: "medium", order: 300 },
    });
  });
});

const lane = (key: string) =>
  screen
    .getAllByTestId("kanban-lane")
    .find((l) => l.getAttribute("data-lane") === key) as HTMLElement;
const columnHeader = (bucket: string) =>
  screen
    .getAllByTestId("kanban-column-header")
    .find((h) => h.getAttribute("data-bucket-id") === bucket) as HTMLElement;
const STORE = "udc:kanban:lanes:tickets:B";

describe("KanbanRenderer: lanes folding (TCK672TUCJ)", () => {
  it("folds a lane to its header with each cell's count, and keeps it folded after a remount", async () => {
    const onFoldedChange = vi.fn();
    renderBoard({ lanes: { field: "priority" }, kanbanLanes: { onFoldedChange } });
    await screen.findByText("c1");
    const fold = within(lane("high")).getByTestId("kanban-lane-fold");
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("aria-label", "Collapse high");
    fireEvent.click(fold);

    expect(lane("high")).toHaveAttribute("data-folded", "true");
    expect(within(lane("high")).getByTestId("kanban-lane-fold")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(within(lane("high")).getByTestId("kanban-lane-fold")).toHaveAttribute(
      "aria-label",
      "Expand high",
    );
    // No cards, no quick-add: the lane's total and each cell's count ("–" for none).
    expect(within(lane("high")).queryAllByTestId("kanban-card")).toHaveLength(0);
    expect(within(lane("high")).queryByTestId("kanban-add-bottom")).toBeNull();
    expect(within(lane("high")).getByTestId("kanban-lane-count")).toHaveTextContent("1");
    expect(
      within(lane("high"))
        .getAllByTestId("kanban-cell-count")
        .map((c) => c.textContent),
    ).toEqual(["1", "–"]);
    // Other lanes keep their cards.
    expect(cardsIn("b1", "low")).toEqual(["c3"]);
    expect(onFoldedChange).toHaveBeenLastCalledWith({ columns: [], lanes: ["high"] });
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null")).toMatchObject({
      columns: [],
      lanes: { priority: ["high"] },
    });

    cleanup();
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c3");
    expect(lane("high")).toHaveAttribute("data-folded", "true");
    expect(within(lane("high")).queryAllByTestId("kanban-card")).toHaveLength(0);
  });

  it("a folded lane is no drop target", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    fireEvent.click(within(lane("critical")).getByTestId("kanban-lane-fold"));
    expect(cell("b2", "critical")).toHaveAttribute("data-folded", "true");
    // A drag over it ends nowhere: its cells are disabled droppables, so nothing lands.
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await act(async () => {});
    expect(mutations()).toHaveLength(0);
  });

  it("keeps the folds per lane field, and ignores ids the board no longer has", async () => {
    localStorage.setItem(
      STORE,
      JSON.stringify({ columns: ["gone"], lanes: { priority: ["low", "removed"], type: ["bug"] } }),
    );
    renderBoard({ lanes: { field: "priority", fields: ["priority", "type"] } });
    await screen.findByText("c1");
    expect(lane("low")).toHaveAttribute("data-folded", "true");
    expect(lane("high")).not.toHaveAttribute("data-folded");
    expect(columnHeader("b1")).not.toHaveAttribute("data-folded");
    fireEvent.change(screen.getByTestId("kanban-lanes-select"), { target: { value: "type" } });
    expect(lane("bug")).toHaveAttribute("data-folded", "true");
    expect(lane("task")).not.toHaveAttribute("data-folded");
  });

  it("host-controlled folds: drawn as given, changes reported, nothing stored", async () => {
    const onFoldedChange = vi.fn();
    const { rerender } = renderBoard({
      lanes: { field: "priority" },
      kanbanLanes: { folded: { lanes: ["low"], columns: ["b2"] }, onFoldedChange },
    });
    await screen.findByText("c1");
    expect(lane("low")).toHaveAttribute("data-folded", "true");
    expect(columnHeader("b2")).toHaveAttribute("data-folded", "true");
    fireEvent.click(within(lane("high")).getByTestId("kanban-lane-fold"));
    expect(onFoldedChange).toHaveBeenLastCalledWith({ lanes: ["low", "high"], columns: ["b2"] });
    // Controlled: nothing changes until the host says so.
    expect(lane("high")).not.toHaveAttribute("data-folded");
    rerender({ folded: { lanes: ["low", "high"], columns: [] }, onFoldedChange });
    expect(lane("high")).toHaveAttribute("data-folded", "true");
    expect(columnHeader("b2")).not.toHaveAttribute("data-folded");
    expect(localStorage.getItem(STORE)).toBeNull();
  });

  it("folds a column to count pills, and every lane from the corner", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const fold = within(columnHeader("b1")).getByTestId("kanban-column-fold");
    expect(fold).toHaveAttribute("aria-label", "Collapse New");
    fireEvent.click(fold);
    expect(columnHeader("b1")).toHaveAttribute("data-folded", "true");
    expect(within(columnHeader("b1")).getByTestId("kanban-column-fold")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // No column menu while folded.
    expect(within(columnHeader("b1")).queryByTestId("kanban-column-menu")).toBeNull();
    expect(within(cell("b1", "high")).getByTestId("kanban-cell-count")).toHaveTextContent("1");
    expect(within(cell("b1", "medium")).getByTestId("kanban-cell-count")).toHaveTextContent("–");
    expect(cardsIn("b1", "high")).toEqual([]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    // Its cells take no drop.
    await drag("c2@critical", "b2", "critical", cellId("b1", "critical"));
    await act(async () => {});
    expect(mutations()).toHaveLength(0);

    const all = screen.getByTestId("kanban-fold-all");
    expect(all).toHaveAttribute("aria-label", "Collapse every lane");
    fireEvent.click(all);
    expect(screen.getAllByTestId("kanban-lane").every((l) => l.hasAttribute("data-folded"))).toBe(
      true,
    );
    expect(screen.getByTestId("kanban-fold-all")).toHaveAttribute(
      "aria-label",
      "Expand every lane",
    );
    fireEvent.click(screen.getByTestId("kanban-fold-all"));
    expect(screen.getAllByTestId("kanban-lane").some((l) => l.hasAttribute("data-folded"))).toBe(
      false,
    );
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null")).toMatchObject({
      columns: ["b1"],
      lanes: { priority: [] },
    });
  });

  it("the plain board gets no fold button, no move action and no grid", async () => {
    renderBoard();
    await screen.findByText("c1");
    expect(screen.queryByTestId(/^kanban-(lane-fold|column-fold|fold-all|card-menu)$/)).toBeNull();
    expect(screen.queryByRole("grid")).toBeNull();
  });
});

describe("KanbanRenderer: lanes Move to… (TCK672TUCJ)", () => {
  const openMoveTo = async (cardId: string, laneKey: string) => {
    const card = screen
      .getAllByTestId("kanban-card")
      .find(
        (c) => c.getAttribute("data-card-id") === cardId && c.getAttribute("data-lane") === laneKey,
      ) as HTMLElement;
    card.focus();
    fireEvent.keyDown(card, { key: "m", code: "KeyM" });
    return screen.findByTestId("kanban-move-to-dialog");
  };
  const options = (testId: string) =>
    [...(screen.getByTestId(testId) as HTMLSelectElement).options].map((o) => o.value);

  it("moves (new, high) to (in progress, critical): one beforeMove, one update, focus on the card", async () => {
    // The answer waits: the card stays drawn where it went meanwhile.
    let answer: () => void = () => {};
    const beforeMove = vi.fn(
      (m: KanbanMove) =>
        new Promise<KanbanMoveAnswer>((resolve) => {
          answer = () => resolve(m.patch);
        }),
    );
    const { mutations } = renderBoard({ lanes: { field: "priority" }, kanban: { beforeMove } });
    await screen.findByText("c1");
    // The lane it goes to is folded: it opens.
    fireEvent.click(within(lane("critical")).getByTestId("kanban-lane-fold"));
    await openMoveTo("c1", "high");
    expect((screen.getByTestId("kanban-move-to-bucket") as HTMLSelectElement).value).toBe("b1");
    expect((screen.getByTestId("kanban-move-to-lane") as HTMLSelectElement).value).toBe("high");
    fireEvent.change(screen.getByTestId("kanban-move-to-bucket"), { target: { value: "b2" } });
    fireEvent.change(screen.getByTestId("kanban-move-to-lane"), { target: { value: "critical" } });
    fireEvent.change(screen.getByTestId("kanban-move-to-position"), {
      target: { value: "bottom" },
    });
    fireEvent.click(screen.getByTestId("kanban-move-to-confirm"));

    await waitFor(() => expect(screen.queryByTestId("kanban-move-to-dialog")).toBeNull());
    expect(lane("critical")).not.toHaveAttribute("data-folded");
    expect(cardsIn("b2", "critical")).toEqual(["c2", "c1"]);
    await waitFor(() => {
      const focused = document.activeElement as HTMLElement;
      expect(focused.getAttribute("data-card-id")).toBe("c1");
      expect(focused.getAttribute("data-lane")).toBe("critical");
      expect(focused.getAttribute("data-bucket-id")).toBe("b2");
    });
    await act(async () => answer());
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    expect(beforeMove.mock.calls[0]?.[0]).toMatchObject({
      fromBucket: "b1",
      toBucket: "b2",
      fromLane: "high",
      toLane: "critical",
      order: 200,
      patch: { bucket_id: "b2", priority: "critical", order: 200 },
    });
    expect(mutations()[0]?.body).toMatchObject({
      op: "update",
      id: "c1",
      row: { bucket_id: "b2", priority: "critical", order: 200 },
    });
  });

  it("at the top of the cell orders before its first card", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    await openMoveTo("c1", "high");
    fireEvent.change(screen.getByTestId("kanban-move-to-bucket"), { target: { value: "b2" } });
    fireEvent.change(screen.getByTestId("kanban-move-to-lane"), { target: { value: "critical" } });
    fireEvent.click(screen.getByTestId("kanban-move-to-confirm"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const sent = mutations()[0]?.body.row as Record<string, number>;
    expect(sent.order).toBeLessThan(100);
  });

  it("offers only what canDrop and non-droppable lanes allow", async () => {
    const canDrop = vi.fn(
      (_row: Row, t: { bucket: string; lane: string | null }) =>
        !(t.bucket === "b2" && t.lane === "low"),
    );
    renderBoard({
      lanes: { field: "priority" },
      kanbanLanes: {
        lanes: [
          { value: "high", label: "High" },
          { value: "critical", label: "Critical", droppable: false },
          { value: "low", label: "Low" },
        ],
      },
      kanban: { canDrop },
    });
    await screen.findByText("c1");
    await openMoveTo("c1", "high");
    expect(options("kanban-move-to-bucket")).toEqual(["b1", "b2"]);
    expect(options("kanban-move-to-lane")).toEqual(["high", "low", ""]);
    fireEvent.change(screen.getByTestId("kanban-move-to-bucket"), { target: { value: "b2" } });
    expect(options("kanban-move-to-lane")).toEqual(["high", ""]);
  });

  it("opens from the card's menu; a multi-value card replaces the lane it was opened from", async () => {
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({ lanes: { field: "assignees" }, kanban: { beforeMove } });
    await screen.findAllByText("c1");
    await waitFor(() => expect(cardsIn("b1", "bob")).toEqual(["c1"]));
    const host = cell("b1", "bob");
    const trigger = within(host).getByTestId("kanban-card-menu");
    expect(trigger).toHaveAttribute("aria-label", "Actions for c1");
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByTestId("kanban-move-to"));
    await screen.findByTestId("kanban-move-to-dialog");
    expect((screen.getByTestId("kanban-move-to-lane") as HTMLSelectElement).value).toBe("bob");
    fireEvent.change(screen.getByTestId("kanban-move-to-lane"), { target: { value: "cy" } });
    fireEvent.click(screen.getByTestId("kanban-move-to-confirm"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    expect(beforeMove.mock.calls[0]?.[0]).toMatchObject({ fromLane: "bob", toLane: "cy" });
    expect(mutations()[0]?.body.row).toMatchObject({ assignees: ["ana", "cy"] });
  });
});

describe("KanbanRenderer: lanes as a grid (TCK672TUCJ)", () => {
  it("has row and column headers, and cells labelled by both", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const grid = screen.getByRole("grid");
    expect(grid).toHaveAttribute("aria-rowcount", "6");
    expect(grid).toHaveAttribute("aria-colcount", "4");
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByRole("columnheader", { name: /New/ })).toHaveAttribute(
      "data-bucket-id",
      "b1",
    );
    expect(screen.getByRole("rowheader", { name: /critical/ })).toBeInTheDocument();
    const gridcell = screen.getByRole("gridcell", { name: "In progress critical" });
    expect(gridcell).toBe(cell("b2", "critical"));
    expect(within(gridcell).getByTestId("kanban-card")).toHaveAttribute("role", "button");
    expect(screen.getAllByRole("gridcell")).toHaveLength(10);
  });
});

describe("KanbanRenderer: column widths as CSS variables (L1)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("the lanes grid's tracks are variables; width_px is their fallback; the grid does not stretch", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const grid = screen.getByRole("grid");
    expect(grid.style.gridTemplateColumns).toBe(
      "var(--udc-kanban-lane-head-w, 8.5rem) var(--udc-kanban-bucket-track, minmax(14rem, 1fr)) var(--udc-kanban-bucket-track, minmax(14rem, 1fr)) auto",
    );
    expect(grid).toHaveClass("udc:justify-start");
    cleanup();
    renderBoard({ lanes: { field: "priority" }, buckets: { width_px: 330 } });
    await screen.findByText("c1");
    expect(screen.getByRole("grid").style.gridTemplateColumns).toBe(
      "var(--udc-kanban-lane-head-w, 8.5rem) var(--udc-kanban-bucket-track, 330px) var(--udc-kanban-bucket-track, 330px) auto",
    );
  });

  it("the plain board's column: --udc-kanban-bucket-width (width_px, else min_width_px) and -grow", async () => {
    renderBoard();
    const [col] = await screen.findAllByTestId("kanban-column");
    expect(col?.style.width).toBe("var(--udc-kanban-bucket-width, 280px)");
    expect(col?.style.minWidth).toBe("var(--udc-kanban-bucket-width, 280px)");
    expect(col?.style.flexGrow).toBe("var(--udc-kanban-bucket-grow, 0)");
    cleanup();
    renderBoard({ buckets: { width_px: 330, min_width_px: 200 } });
    const [fixed] = await screen.findAllByTestId("kanban-column");
    expect(fixed?.style.width).toBe("var(--udc-kanban-bucket-width, 330px)");
  });

  it("a phone-width lanes board's column: min(<bucket width>, 85%)", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    renderBoard({ lanes: { field: "priority" }, buckets: { width_px: 330 } });
    await screen.findByText("c3");
    const head = screen.getAllByTestId("kanban-column-header")[0];
    expect(head?.parentElement?.style.width).toBe(
      "min(var(--udc-kanban-bucket-width, 330px), 85%)",
    );
  });
});

describe("KanbanRenderer: lanes at phone width (TCK672TUCJ)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows one lane, picked above, kept with the folds", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c3");
    const root = screen.getByTestId("kanban-lanes");
    expect(root).toHaveAttribute("data-layout", "phone");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByTestId("kanban-lane-header")).toBeNull();
    const picker = screen.getByTestId("kanban-lane-picker") as HTMLSelectElement;
    expect([...picker.options].map((o) => o.textContent)).toEqual([
      "low (1)",
      "medium (0)",
      "high (1)",
      "critical (1)",
      "No value (0)",
    ]);
    expect(laneKeys()).toEqual(["low"]);
    expect(screen.getAllByTestId("kanban-cell")).toHaveLength(2);
    fireEvent.change(picker, { target: { value: "critical" } });
    expect(laneKeys()).toEqual(["critical"]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null")).toMatchObject({
      phoneLane: { priority: "critical" },
    });
    cleanup();
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c2");
    expect(laneKeys()).toEqual(["critical"]);
  });
});

describe("KanbanRenderer: lanesNarrow / lanes.narrow (O6)", () => {
  afterEach(() => vi.restoreAllMocks());

  const expectGrid = async () => {
    await screen.findByText("c3");
    const root = screen.getByTestId("kanban-lanes");
    expect(root).not.toHaveAttribute("data-layout");
    expect(root).toHaveAttribute("role", "grid");
    expect(screen.queryByTestId("kanban-lane-picker")).toBeNull();
    // Every lane on the page, each with its head; the wide board's tracks (the add slot too).
    expect(laneKeys()).toEqual(["low", "medium", "high", "critical", ""]);
    expect(screen.getAllByTestId("kanban-lane-header")).toHaveLength(5);
    expect(screen.getAllByTestId("kanban-cell")).toHaveLength(10);
    expect(root.style.gridTemplateColumns).toBe(
      "var(--udc-kanban-lane-head-w, 8.5rem) var(--udc-kanban-bucket-track, 240px) var(--udc-kanban-bucket-track, 240px) auto",
    );
    return root;
  };

  it('"grid" on the host keeps the wide grid in a 360px container, with folds and the corner', async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    renderBoard({
      lanes: { field: "priority" },
      buckets: { width_px: 240 },
      kanbanLanes: { lanesNarrow: "grid" },
    });
    await expectGrid();
    expect(screen.getAllByTestId("kanban-column-fold")).toHaveLength(2);
    fireEvent.click(within(lane("low")).getByTestId("kanban-lane-fold"));
    expect(lane("low")).toHaveAttribute("data-folded", "true");
    fireEvent.click(screen.getByTestId("kanban-fold-all"));
    for (const key of ["low", "medium", "high", "critical", ""]) {
      expect(lane(key)).toHaveAttribute("data-folded", "true");
    }
  });

  it('lanes.narrow: "grid" in the YAML does the same; the host\'s "picker" goes before it', async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    renderBoard({ lanes: { field: "priority", narrow: "grid" }, buckets: { width_px: 240 } });
    await expectGrid();
    cleanup();
    renderBoard({
      lanes: { field: "priority", narrow: "grid" },
      kanbanLanes: { lanesNarrow: "picker" },
    });
    await screen.findByText("c3");
    expect(screen.getByTestId("kanban-lanes")).toHaveAttribute("data-layout", "phone");
  });

  it('without the option, and with "picker", a narrow container draws the phone layout', async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    for (const kanbanLanes of [undefined, { lanesNarrow: "picker" as const }]) {
      renderBoard({ lanes: { field: "priority" }, ...(kanbanLanes ? { kanbanLanes } : {}) });
      await screen.findByText("c3");
      expect(screen.getByTestId("kanban-lanes")).toHaveAttribute("data-layout", "phone");
      expect(screen.getByTestId("kanban-lane-picker")).toBeInTheDocument();
      expect(laneKeys()).toEqual(["low"]);
      cleanup();
    }
  });

  it('"grid" changes nothing in a wide container', async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
    renderBoard({
      lanes: { field: "priority" },
      buckets: { width_px: 240 },
      kanbanLanes: { lanesNarrow: "grid" },
    });
    await expectGrid();
  });
});

/** The container of a cell's "+ Add ticket" row (the button's or the open form's parent). */
const addRowIn = (scope: HTMLElement) =>
  (
    within(scope).queryByTestId("kanban-add-bottom") ??
    within(scope).getByTestId("kanban-add-input-bottom")
  ).parentElement as HTMLElement;

describe("KanbanRenderer: add_ticket_visibility (TCK59FPQC5)", () => {
  it("not set: a lanes cell's row is hover-only, in the document, focusable and not hidden", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    for (const c of screen.getAllByTestId("kanban-cell")) {
      expect(c).toHaveClass("udc-add-reveal-host");
      const add = within(c).getByTestId("kanban-add-bottom");
      expect(add.parentElement).toHaveAttribute("data-add-visibility", "hover");
      expect(add.parentElement).toHaveClass("udc-add-reveal");
      expect(add).not.toHaveAttribute("aria-hidden");
      expect(add.closest("[aria-hidden]")).toBeNull();
      expect(add.style.display).not.toBe("none");
      expect(add.style.visibility).not.toBe("hidden");
    }
    const add = within(cell("b1", "medium")).getByTestId("kanban-add-bottom");
    act(() => add.focus());
    expect(add).toHaveFocus();
  });

  it("not set: the plain board keeps its rows always (no marker, no host class)", async () => {
    renderBoard();
    const columns = await screen.findAllByTestId("kanban-column");
    for (const col of columns) {
      expect(col).not.toHaveClass("udc-add-reveal-host");
      for (const where of ["top", "bottom"]) {
        const row = within(col).getByTestId(`kanban-add-${where}`).parentElement as HTMLElement;
        expect(row).not.toHaveAttribute("data-add-visibility");
        expect(row).not.toHaveClass("udc-add-reveal");
      }
    }
  });

  it("always, set: the lanes cells draw their rows always", async () => {
    renderBoard({ lanes: { field: "priority" }, buckets: { add_ticket_visibility: "always" } });
    await screen.findByText("c1");
    for (const c of screen.getAllByTestId("kanban-cell")) {
      expect(c).not.toHaveClass("udc-add-reveal-host");
      expect(addRowIn(c)).not.toHaveAttribute("data-add-visibility");
    }
  });

  it("hover, set: the plain board's top and bottom rows follow their column", async () => {
    renderBoard({ buckets: { add_ticket_visibility: "hover" } });
    const columns = await screen.findAllByTestId("kanban-column");
    for (const col of columns) {
      expect(col).toHaveClass("udc-add-reveal-host");
      for (const where of ["top", "bottom"]) {
        const add = within(col).getByTestId(`kanban-add-${where}`);
        expect(add.parentElement).toHaveAttribute("data-add-visibility", "hover");
        expect(add).not.toHaveAttribute("aria-hidden");
      }
    }
  });

  it("hover, set: the lanes board too", async () => {
    renderBoard({ lanes: { field: "priority" }, buckets: { add_ticket_visibility: "hover" } });
    await screen.findByText("c1");
    expect(addRowIn(cell("b2", "low"))).toHaveAttribute("data-add-visibility", "hover");
  });

  it("show_add_ticket_button: false still draws no row under hover", async () => {
    renderBoard({ lanes: { field: "priority" }, buckets: { show_add_ticket_button: false } });
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-add-bottom")).toBeNull();
    expect(screen.getAllByTestId("kanban-cell")[0]).not.toHaveClass("udc-add-reveal-host");
  });

  it("the open form is unaffected, and stays marked open while it holds text", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    fireEvent.click(within(cell("b1", "medium")).getByTestId("kanban-add-bottom"));
    const input = within(cell("b1", "medium")).getByTestId("kanban-add-input-bottom");
    expect(input).toHaveFocus();
    expect(input.parentElement).toHaveAttribute("data-open");
    expect(input.parentElement).toHaveAttribute("data-add-visibility", "hover");
    fireEvent.change(input, { target: { value: "Half typed" } });
    fireEvent.blur(input);
    expect(within(cell("b1", "medium")).getByTestId("kanban-add-input-bottom")).toHaveValue(
      "Half typed",
    );
    expect(addRowIn(cell("b1", "medium"))).toHaveAttribute("data-open");
  });

  it("marks the lanes board's root while a card is dragged", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    const root = screen.getByTestId("kanban-lanes");
    expect(root).not.toHaveAttribute("data-dragging");
    const a = await start("c1@high", "b1", "high");
    expect(screen.getByTestId("kanban-lanes")).toHaveAttribute("data-dragging", "card");
    await act(async () => dnd.props?.onDragCancel?.({ active: a } as never));
    expect(screen.getByTestId("kanban-lanes")).not.toHaveAttribute("data-dragging");
  });

  it("marks the plain board's root while a card is dragged", async () => {
    renderBoard({ buckets: { add_ticket_visibility: "hover" } });
    await screen.findByText("c1");
    expect(screen.getByTestId("kanban")).not.toHaveAttribute("data-dragging");
    const a = {
      id: "c1",
      data: { current: { type: "card" } },
      rect: { current: { initial: null, translated: null } },
    };
    await act(async () => dnd.props?.onDragStart?.({ active: a } as never));
    expect(screen.getByTestId("kanban")).toHaveAttribute("data-dragging", "card");
    await act(async () => dnd.props?.onDragCancel?.({ active: a } as never));
    expect(screen.getByTestId("kanban")).not.toHaveAttribute("data-dragging");
  });
});

describe("KanbanRenderer: header looks (J5)", () => {
  const TICKETS: Messages = {
    TBL_TICKETS: {
      KANBAN_LANE_COUNT_LABEL: {
        en: { one: "{n} ticket", other: "{n} tickets" },
        sr: { one: "{n} tiket", few: "{n} tiketa", other: "{n} tiketa" },
      },
    },
  };
  const countStyles = () =>
    screen.getAllByTestId("kanban-column-count").map((c) => c.getAttribute("data-count-style"));
  const names = () => screen.getAllByTestId("kanban-column-name");

  it("defaults keep today's look: a pill count, one cut line, the bare lane number", async () => {
    renderBoard({ lanes: { field: "type" } });
    await screen.findByText("c1");
    expect(countStyles()).toEqual(["pill", "pill"]);
    for (const c of screen.getAllByTestId("kanban-column-count"))
      expect(c.className).toContain("udc:rounded-full");
    for (const n of names()) {
      expect(n.getAttribute("data-overflow")).toBe("ellipsis");
      expect(n.className).toContain("udc:truncate");
    }
    for (const h of screen.getAllByTestId("kanban-column-header"))
      expect(h.className).toContain("udc:h-11");
    const lane = screen.getAllByTestId("kanban-lane-count");
    expect(lane.map((c) => c.textContent)).toEqual(["2", "1", "0"]);
    expect(lane[0]?.getAttribute("title")).toBe("2 in this lane");
    expect(lane[0]?.hasAttribute("data-count-label")).toBe(false);
  });

  it("count_style: plain draws the count as muted text, on the plain board and the lanes board", async () => {
    renderBoard({ buckets: { count_style: "plain" } });
    await screen.findByText("c1");
    expect(countStyles()).toEqual(["plain", "plain"]);
    const first = screen.getAllByTestId("kanban-column-count")[0] as HTMLElement;
    expect(first.textContent).toBe("2");
    expect(first.className).not.toContain("udc:rounded-full");
    expect(first.className).toContain("udc:text-muted-foreground");
    cleanup();
    renderBoard({ buckets: { count_style: "plain" }, lanes: { field: "type" } });
    await screen.findByText("c1");
    expect(countStyles()).toEqual(["plain", "plain"]);
    // A folded cell keeps its pill: it stands for the cell's cards, not a header's count.
  });

  it("name_overflow: wrap clamps the name to two lines; the header grows; rename still works", async () => {
    renderBoard({ buckets: { name_overflow: "wrap" } });
    await screen.findByText("c1");
    const name = names()[1] as HTMLElement;
    expect(name.getAttribute("data-overflow")).toBe("wrap");
    expect(name.className).not.toContain("udc:truncate");
    expect(name.style.webkitLineClamp).toBe("2");
    const header = screen.getAllByTestId("kanban-column-header")[1] as HTMLElement;
    expect(header.className).toContain("udc:min-h-11");
    expect(header.className).not.toContain("udc:h-11 ");
    expect(header.style.minHeight).toBe("var(--udc-kanban-head-h, 2.75rem)");
    fireEvent.doubleClick(name);
    const input = (await screen.findByTestId("kanban-rename-input")) as HTMLInputElement;
    expect(input.value).toBe("In progress");
  });

  it("name_overflow: wrap gives every header the tallest one's height", async () => {
    const tall = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute("data-testid") !== "kanban-column-header") return 0;
        return this.closest('[data-bucket-name="In progress"]') ? 62 : 44;
      });
    try {
      renderBoard({ buckets: { name_overflow: "wrap" } });
      await screen.findByText("c1");
      await waitFor(() =>
        expect(
          screen.getByTestId("kanban-scroll").style.getPropertyValue("--udc-kanban-head-h"),
        ).toBe("62px"),
      );
    } finally {
      tall.mockRestore();
    }
    cleanup();
    // Off: no variable.
    renderBoard();
    await screen.findByText("c1");
    expect(screen.getByTestId("kanban-scroll").style.getPropertyValue("--udc-kanban-head-h")).toBe(
      "",
    );
  });

  it("lanes.count_label: the library's neutral noun, plural by the locale", async () => {
    renderBoard({ lanes: { field: "type", count_label: true }, locale: "sr" });
    await screen.findByText("c1");
    const lane = screen.getAllByTestId("kanban-lane-count");
    expect(lane.map((c) => c.textContent)).toEqual(["2 kartice", "1 kartica", "0 kartica"]);
    // The full label for a screen reader stays.
    expect(lane[0]?.getAttribute("title")).toBe("2 u ovoj traci");
    expect(lane[0]?.getAttribute("data-count-label")).toBe("true");
  });

  it("lanes.count_label: a collection's own noun from TBL_<COLLECTION>, en and sr", async () => {
    renderBoard({ lanes: { field: "type", count_label: true }, messages: TICKETS, locale: "en" });
    await screen.findByText("c1");
    expect(screen.getAllByTestId("kanban-lane-count").map((c) => c.textContent)).toEqual([
      "2 tickets",
      "1 ticket",
      "0 tickets",
    ]);
    cleanup();
    renderBoard({ lanes: { field: "type", count_label: true }, messages: TICKETS, locale: "sr" });
    await screen.findByText("c1");
    expect(screen.getAllByTestId("kanban-lane-count").map((c) => c.textContent)).toEqual([
      "2 tiketa",
      "1 tiket",
      "0 tiketa",
    ]);
  });

  it("lanes.count_label: a folded lane keeps the label on its one line", async () => {
    renderBoard({ lanes: { field: "type", count_label: true }, messages: TICKETS, locale: "en" });
    await screen.findByText("c1");
    const fold = screen.getAllByTestId("kanban-lane-fold")[0] as HTMLElement;
    fireEvent.click(fold);
    const head = (await screen.findAllByTestId("kanban-lane-header"))[0] as HTMLElement;
    await waitFor(() => expect(head.getAttribute("data-folded")).toBe("true"));
    expect(within(head).getByTestId("kanban-lane-count").textContent).toBe("2 tickets");
  });
});

// K2: the column menu on the lanes board's column heads.
describe("KanbanRenderer: lanes column menu (K2)", () => {
  const openMenu = (bucket: string) =>
    fireEvent.keyDown(within(columnHeader(bucket)).getByTestId("kanban-column-menu"), {
      key: "Enter",
    });
  const menuEntries = () =>
    Array.from(
      screen.getByRole("menu").querySelectorAll('[role="menuitem"], [role="separator"]'),
    ).map((el) => (el.getAttribute("role") === "separator" ? "|" : el.getAttribute("data-testid")));
  const item = (testId: string) => within(screen.getByRole("menu")).getByTestId(testId);

  it("offers the six entries in order on a column head", async () => {
    renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    openMenu("b1");
    expect(menuEntries()).toEqual([
      "kanban-rename",
      "kanban-move-left",
      "kanban-move-right",
      "kanban-menu-fold",
      "|",
      "kanban-delete-bucket",
    ]);
    expect(item("kanban-move-left")).toHaveAttribute("aria-disabled", "true");
    expect(item("kanban-move-right")).not.toHaveAttribute("aria-disabled");
  });

  it("Move right writes the column's order after its neighbour", async () => {
    const { mutations } = renderBoard({ lanes: { field: "priority" } });
    await screen.findByText("c1");
    openMenu("b1");
    fireEvent.click(item("kanban-move-right"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const body = mutations()[0]?.body as { collection: string; id: string; row: { order: number } };
    expect(body).toMatchObject({ op: "update", collection: "buckets", id: "b1" });
    expect(body.row.order).toBeGreaterThan(200);
  });

  it("Collapse column folds it as the head button does, through the same onFoldedChange", async () => {
    const onFoldedChange = vi.fn();
    renderBoard({ lanes: { field: "priority" }, kanbanLanes: { onFoldedChange } });
    await screen.findByText("c1");
    openMenu("b2");
    fireEvent.click(item("kanban-menu-fold"));
    expect(columnHeader("b2")).toHaveAttribute("data-folded", "true");
    expect(onFoldedChange).toHaveBeenLastCalledWith({ lanes: [], columns: ["b2"] });
  });

  it("bucketActions { move: false }: the moves are disabled and the head is not draggable", async () => {
    renderBoard({
      lanes: { field: "priority" },
      kanban: { bucketActions: (b) => (b.__meta.id === "b1" ? { move: false } : {}) },
    });
    await screen.findByText("c1");
    expect(columnHeader("b1")).not.toHaveAttribute("aria-roledescription");
    expect(columnHeader("b2")).toHaveAttribute("aria-roledescription", "sortable");
    openMenu("b1");
    expect(item("kanban-move-right")).toHaveAttribute("aria-disabled", "true");
  });
});

describe("KanbanRenderer: lanes data-landed (K3)", () => {
  /** A server that keeps what it was sent: the lists answer the moved card where it went. */
  const serverOf = () => {
    let rows = CARDS.map((r) => ({ ...r }));
    return {
      rows: () => rows,
      mutate: (body: Record<string, unknown>) => {
        const id = body.id as string;
        const patch = body.row as Record<string, unknown>;
        rows = rows.map((r) =>
          r.__meta.id === id
            ? { ...r, ...patch, __meta: { id, version: r.__meta.version + 1 } }
            : r,
        );
        return { ok: { row: rows.find((r) => r.__meta.id === id) } };
      },
    };
  };
  const copiesOf = (id: string) =>
    screen.queryAllByTestId("kanban-card").filter((c) => c.getAttribute("data-card-id") === id);
  const landed = () =>
    screen
      .queryAllByTestId("kanban-card")
      .filter((c) => c.hasAttribute("data-landed"))
      .map((c) => `${c.getAttribute("data-card-id")}@${c.getAttribute("data-lane")}`);

  it("a drop marks only the copy in the lane it landed in, on the element that stays", async () => {
    renderBoard({ lanes: { field: "assignees" }, server: serverOf() });
    await screen.findAllByText("c1");
    await waitFor(() => expect(cardsIn("b1", "bob")).toEqual(["c1"]));
    await drag("c1@ana", "b1", "ana", cellId("b1", "cy"));
    await waitFor(() => expect(landed()).toEqual(["c1@cy"]));
    expect(cardsIn("b1", "cy")).toContain("c1");
    expect(
      copiesOf("c1")
        .map((c) => c.getAttribute("data-lane"))
        .sort(),
    ).toEqual(["bob", "cy"]);
    const el = within(cell("b1", "cy"))
      .getAllByTestId("kanban-card")
      .find((c) => c.getAttribute("data-card-id") === "c1") as HTMLElement;
    expect(el.getAttribute("data-landed")).toBe("");
    await waitFor(() => expect(landed()).toEqual([]), { timeout: 3000 });
    expect(
      within(cell("b1", "cy"))
        .getAllByTestId("kanban-card")
        .find((c) => c.getAttribute("data-card-id") === "c1"),
    ).toBe(el);
  });

  it("Move to… marks the card in its new cell", async () => {
    renderBoard({ lanes: { field: "priority" }, server: serverOf() });
    await screen.findByText("c1");
    const card = copiesOf("c1")[0] as HTMLElement;
    card.focus();
    fireEvent.keyDown(card, { key: "m", code: "KeyM" });
    await screen.findByTestId("kanban-move-to-dialog");
    fireEvent.change(screen.getByTestId("kanban-move-to-bucket"), { target: { value: "b2" } });
    fireEvent.change(screen.getByTestId("kanban-move-to-lane"), { target: { value: "critical" } });
    fireEvent.click(screen.getByTestId("kanban-move-to-confirm"));
    await waitFor(() => expect(landed()).toEqual(["c1@critical"]));
    expect(cardsIn("b2", "critical")).toContain("c1");
  });

  it("beforeMove false marks nothing; a drop back where the card was starts no move", async () => {
    const beforeMove = vi.fn((): KanbanMoveAnswer => false);
    const { mutations } = renderBoard({ lanes: { field: "priority" }, kanban: { beforeMove } });
    await screen.findByText("c1");
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(cardsIn("b1", "high")).toEqual(["c1"]));
    expect(landed()).toEqual([]);
    await drag("c1@high", "b1", "high", "c1@high");
    await act(async () => {});
    expect(beforeMove).toHaveBeenCalledTimes(1);
    expect(mutations()).toHaveLength(0);
    expect(landed()).toEqual([]);
  });
});

describe("KanbanRenderer: lanes, J11 + J12 + J13", () => {
  it('pendingMove "origin": a drop waits in its old cell, moves on a patch; false changes nothing', async () => {
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    const beforeMove = vi.fn(() => new Promise<KanbanMoveAnswer>((r) => (answer = r)));
    const { mutations } = renderBoard({
      lanes: { field: "priority" },
      kanban: { beforeMove, pendingMove: "origin" },
    });
    await screen.findByText("c1");
    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(1));
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    await act(async () => answer(false));
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    expect(mutations()).toHaveLength(0);

    await drag("c1@high", "b1", "high", cellId("b2", "critical"));
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(2));
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    await act(async () => answer({ bucket_id: "b2", priority: "critical", order: 200 }));
    await waitFor(() => expect(mutations()).toHaveLength(1));
  });

  it('pendingMove "origin": Move to… leaves the card in its cell until beforeMove answers', async () => {
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    const beforeMove = vi.fn(() => new Promise<KanbanMoveAnswer>((r) => (answer = r)));
    renderBoard({ lanes: { field: "priority" }, kanban: { beforeMove, pendingMove: "origin" } });
    const c1 = (await screen.findByText("c1")).closest("[data-testid=kanban-card]") as HTMLElement;
    c1.focus();
    fireEvent.keyDown(c1, { key: "m", code: "KeyM" });
    await screen.findByTestId("kanban-move-to-dialog");
    fireEvent.change(screen.getByTestId("kanban-move-to-bucket"), { target: { value: "b2" } });
    fireEvent.change(screen.getByTestId("kanban-move-to-lane"), { target: { value: "critical" } });
    fireEvent.click(screen.getByTestId("kanban-move-to-confirm"));
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(1));
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
    expect(cardsIn("b2", "critical")).toEqual(["c2"]);
    await act(async () => answer(false));
    expect(cardsIn("b1", "high")).toEqual(["c1"]);
  });

  it('canDrop "warn": the cell is marked for the whole drag, data-drop-target when hovered, takes the drop', async () => {
    const canDrop = vi.fn((_r: Row, t: { bucket: string; lane: string | null }) =>
      t.bucket === "b2" && t.lane === "critical" ? ("warn" as const) : t.lane !== "low",
    );
    const { mutations } = renderBoard({ lanes: { field: "priority" }, kanban: { canDrop } });
    await screen.findByText("c1");
    const a = await start("c1@high", "b1", "high");
    expect(cell("b2", "critical").getAttribute("data-drop-warning")).toBe("");
    expect(cell("b2", "critical")).not.toHaveAttribute("data-drop-refused");
    expect(cell("b2", "critical")).not.toHaveAttribute("data-drop-target");
    expect(cell("b1", "low").getAttribute("data-drop-refused")).toBe("true");
    expect(cell("b1", "low")).not.toHaveAttribute("data-drop-warning");
    expect(cell("b2", "high")).not.toHaveAttribute("data-drop-warning");
    const target = over(cellId("b2", "critical"));
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: target } as never));
    expect(cell("b2", "critical").getAttribute("data-drop-target")).toBe("true");
    expect(cell("b2", "critical").getAttribute("data-drop-warning")).toBe("");
    await act(async () => dnd.props?.onDragEnd?.({ active: a, over: target } as never));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(cell("b2", "critical")).not.toHaveAttribute("data-drop-warning");
  });

  it('the drag overlay is data-part="drag-overlay"', async () => {
    renderBoard({ lanes: { field: "priority" } });
    const c1 = (await screen.findByText("c1")).closest("[data-testid=kanban-card]") as HTMLElement;
    c1.focus();
    fireEvent.keyDown(c1, { key: " ", code: "Space" });
    await waitFor(() => {
      const overlay = document.querySelector('[data-part="drag-overlay"]') as HTMLElement;
      expect(overlay).not.toBeNull();
      expect(within(overlay).getByText("c1")).toBeInTheDocument();
    });
    fireEvent.keyDown(c1, { key: "Escape", code: "Escape" });
  });
});
