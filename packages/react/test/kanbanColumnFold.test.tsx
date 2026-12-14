// K1: a column folds on the plain board (`board.buckets_foldable`, `kanbanColumns`), one state
// with the lanes board. jsdom has no layout, so a drag is driven through the handlers the
// renderer hands dnd-kit's `DndContext` (captured below; the real context still runs).

import type { CollisionDetection, DndContextProps } from "@dnd-kit/core";
import {
  type DescribeResponse,
  KanbanOptionsSchema,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { KanbanColumnsProp, KanbanLanesProp } from "../src/kanban/host";
import { KanbanRenderer } from "../src/kanban/KanbanRenderer";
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

const opts = KanbanOptionsSchema.parse({
  bucket_collection: "buckets",
  bucket_filter_field: "board_id",
  ticket_board_field: "board_id",
  ticket_bucket_field: "bucket_id",
  card: { title_field: "title" },
});

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    board_id: { type: "relation", ref: "boards", label_field: "name" },
    bucket_id: { type: "relation", ref: "buckets" },
    order: { type: "integer" },
    title: { type: "string" },
    priority: { type: "enum", values: ["low", "high"] },
  },
});

const card = (id: string, bucket: string, order: number): Row =>
  row(id, 1, { bucket_id: bucket, order, title: id, board_id: "B", priority: "high" });

interface Setup {
  board?: Record<string, unknown>;
  permissions?: Record<string, unknown>;
  lanes?: Record<string, unknown>;
  kanbanColumns?: KanbanColumnsProp;
  kanbanLanes?: KanbanLanesProp;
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
            row("b1", 1, { name: "Todo", order: 100, board_id: "B" }),
            row("b2", 1, { name: "Doing", order: 200, board_id: "B" }),
          ]),
        };
      return { ok: listOf([card("c1", "b1", 100), card("c2", "b1", 200), card("c3", "b2", 100)]) };
    },
    mutate: (body) => ({ ok: { row: card("c1", "b1", 100), ...(body as object) } }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const d = describeOf();
  const describe: DescribeResponse = {
    ...d,
    view: {
      ...d.view,
      kanban_options: {
        ...opts,
        board: { ...opts.board, ...setup.board },
        permissions: { ...opts.permissions, ...setup.permissions },
        ...(setup.lanes ? { lanes: KanbanOptionsSchema.shape.lanes.parse(setup.lanes) } : {}),
      },
    },
  };
  const props = (p: Pick<Setup, "kanbanColumns" | "kanbanLanes">): RendererProps => ({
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
    ...(p.kanbanColumns ? { kanbanColumns: p.kanbanColumns } : {}),
    ...(p.kanbanLanes ? { kanbanLanes: p.kanbanLanes } : {}),
  });
  const queryClient = createUdcQueryClient();
  const tree = (p: Pick<Setup, "kanbanColumns" | "kanbanLanes">): ReactElement => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster>
              <MemoryRouter>
                <UdcReactRouterUrlState>
                  <KanbanRenderer {...props(p)} />
                </UdcReactRouterUrlState>
              </MemoryRouter>
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
  const view = render(tree(setup));
  const mutations = () => mock.calls.filter((c) => c.action === "mutate");
  return {
    mock,
    mutations,
    rerender: (p: Pick<Setup, "kanbanColumns" | "kanbanLanes">) => view.rerender(tree(p)),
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
      kanban_options: opts,
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const active = (id: string, bucketId: string) => ({
  id,
  data: { current: { type: "card", bucketId } },
  rect: { current: { initial: null, translated: null } },
});
const over = (id: string) => ({
  id,
  rect: { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 },
  data: { current: {} },
  disabled: false,
});

/** Drag `id` (in `from`) over `to` (a card id or `bucket:<id>`) and drop it there. */
async function drag(id: string, from: string, to: string) {
  const a = active(id, from);
  await act(async () => dnd.props?.onDragStart?.({ active: a } as never));
  await act(async () => dnd.props?.onDragOver?.({ active: a, over: over(to) } as never));
  await act(async () => dnd.props?.onDragEnd?.({ active: a, over: over(to) } as never));
}

const column = (bucket: string) =>
  screen
    .getAllByTestId("kanban-column")
    .find((c) => c.getAttribute("data-bucket-id") === bucket) as HTMLElement;
const cardsIn = (bucket: string) =>
  within(column(bucket))
    .queryAllByTestId("kanban-card")
    .map((c) => c.getAttribute("data-card-id"));

const header = (bucket: string) =>
  screen
    .getAllByTestId("kanban-column-header")
    .find(
      (h) => h.closest("[data-bucket-id]")?.getAttribute("data-bucket-id") === bucket,
    ) as HTMLElement;
const foldButton = (bucket: string) => within(header(bucket)).getByTestId("kanban-column-fold");
const STORE = "udc:kanban:lanes:tickets:B";
const FOLDABLE = { board: { buckets_foldable: true } };

afterEach(() => {
  dnd.props = null;
});

describe("K1: the plain board's columns fold", () => {
  it("without buckets_foldable: no fold button, the 0.17.0 column", async () => {
    renderBoard();
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-column-fold")).toBeNull();
    expect(column("b1")).not.toHaveAttribute("data-folded");
    expect(header("b1").className).not.toContain("udc-lanes-reveal-host");
    // A stored fold (the lanes board's) is not drawn where the plain board does not fold.
    cleanup();
    localStorage.setItem(STORE, JSON.stringify({ columns: ["b1"], lanes: {}, phoneLane: {} }));
    renderBoard();
    await screen.findByText("c1");
    expect(column("b1")).not.toHaveAttribute("data-folded");
  });

  it("folds to a strip with its name and count, opens by the same button, survives a remount", async () => {
    const onFoldedChange = vi.fn();
    renderBoard({ ...FOLDABLE, kanbanColumns: { onFoldedChange } });
    await screen.findByText("c1");
    const fold = foldButton("b1");
    expect(fold.tagName).toBe("BUTTON");
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("aria-label", "Collapse Todo");
    expect(fold).toHaveClass("udc-lanes-reveal");
    expect(header("b1")).toHaveClass("udc-lanes-reveal-host");
    fireEvent.click(fold);

    const b1 = column("b1");
    expect(b1).toHaveAttribute("data-folded", "true");
    expect(b1).toHaveAttribute("data-count", "2");
    expect(b1.style.width).toBe("8.5rem");
    expect(within(b1).queryByTestId("kanban-column-cards")).toBeNull();
    expect(within(b1).queryAllByTestId("kanban-card")).toHaveLength(0);
    expect(within(b1).queryByTestId(/^kanban-add-(top|bottom)$/)).toBeNull();
    expect(within(b1).queryByTestId("kanban-column-menu")).toBeNull();
    expect(within(b1).getByTestId("kanban-column-name")).toHaveTextContent("Todo");
    expect(within(b1).getByTestId("kanban-column-count")).toHaveTextContent("2");
    expect(within(b1).getByTestId("kanban-column-folded")).toHaveTextContent("Todo");
    expect(foldButton("b1")).toHaveAttribute("aria-expanded", "false");
    expect(foldButton("b1")).toHaveAttribute("data-folded", "true");
    expect(foldButton("b1")).toHaveAttribute("aria-label", "Expand Todo");
    // The other column is untouched.
    expect(cardsIn("b2")).toEqual(["c3"]);
    expect(onFoldedChange).toHaveBeenLastCalledWith(["b1"]);
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null")).toEqual({
      columns: ["b1"],
      lanes: {},
      phoneLane: {},
    });

    cleanup();
    renderBoard(FOLDABLE);
    await screen.findByText("c3");
    expect(column("b1")).toHaveAttribute("data-folded", "true");
    fireEvent.click(foldButton("b1"));
    expect(column("b1")).not.toHaveAttribute("data-folded");
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null").columns).toEqual([]);
  });

  it("its button starts no column drag: Space on it toggles nothing but the fold", async () => {
    renderBoard(FOLDABLE);
    await screen.findByText("c1");
    const board = screen.getByTestId("kanban");
    fireEvent.pointerDown(foldButton("b1"));
    fireEvent.keyDown(foldButton("b1"), { key: " ", code: "Space" });
    expect(board).not.toHaveAttribute("data-dragging");
    // On the head itself, Space does pick the column up (the keyboard move).
    fireEvent.keyDown(header("b1"), { key: " ", code: "Space" });
    expect(board).toHaveAttribute("data-dragging", "bucket");
    fireEvent.keyDown(header("b1"), { key: "Escape", code: "Escape" });
  });

  it("controlled by kanbanColumns.folded: draws exactly the prop and stores nothing", async () => {
    const onFoldedChange = vi.fn();
    const { rerender } = renderBoard({
      ...FOLDABLE,
      kanbanColumns: { folded: ["b2", "gone"], onFoldedChange },
    });
    await screen.findByText("c1");
    expect(column("b2")).toHaveAttribute("data-folded", "true");
    expect(column("b1")).not.toHaveAttribute("data-folded");
    fireEvent.click(foldButton("b1"));
    expect(onFoldedChange).toHaveBeenLastCalledWith(["b2", "gone", "b1"]);
    expect(column("b1")).not.toHaveAttribute("data-folded");
    rerender({ kanbanColumns: { folded: ["b1"], onFoldedChange } });
    expect(column("b1")).toHaveAttribute("data-folded", "true");
    expect(column("b2")).not.toHaveAttribute("data-folded");
    expect(localStorage.getItem(STORE)).toBeNull();
  });

  it("a folded column takes no drop, and the collision detection leaves it out", async () => {
    const { mutations } = renderBoard({
      ...FOLDABLE,
      kanbanColumns: { folded: ["b2"] },
    });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await act(async () => {});
    expect(mutations()).toHaveLength(0);
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);

    // The keyboard move asks the collision detection: a folded column is never what it finds.
    const detect = dnd.props?.collisionDetection as CollisionDetection;
    const target = (id: string, data: Record<string, unknown>) => ({
      id,
      key: id,
      data: { current: data },
      disabled: false,
      node: { current: null },
      rect: { current: { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 } },
    });
    const rect = { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 };
    const hits = detect({
      active: { id: "c1", data: { current: { type: "card" } }, rect: { current: {} } },
      collisionRect: rect,
      droppableRects: new Map([
        ["bucket:b1", rect],
        ["bucket:b2", rect],
      ]),
      droppableContainers: [
        target("bucket:b2", { type: "bucket" }),
        target("bucket:b1", { type: "bucket" }),
      ],
      pointerCoordinates: null,
    } as never);
    expect(hits.map((h) => h.id)).toEqual(["bucket:b1"]);
    // A column still meets it: folded columns reorder.
    const forBucket = detect({
      active: { id: "bucket:b1", data: { current: { type: "bucket" } }, rect: { current: {} } },
      collisionRect: rect,
      droppableRects: new Map([["bucket:b2", rect]]),
      droppableContainers: [target("bucket:b2", { type: "bucket" })],
      pointerCoordinates: null,
    } as never);
    expect(forBucket.map((h) => h.id)).toEqual(["bucket:b2"]);
  });

  it("a folded column still moves by its head", async () => {
    const { mutations } = renderBoard({ ...FOLDABLE, kanbanColumns: { folded: ["b2"] } });
    await screen.findByText("c1");
    const head = header("b2");
    expect(head).toHaveAttribute("role", "button");
    const bucket = {
      id: "bucket:b2",
      data: { current: { type: "bucket" } },
      rect: { current: {} },
    };
    await act(async () => dnd.props?.onDragStart?.({ active: bucket } as never));
    await act(async () =>
      dnd.props?.onDragEnd?.({ active: bucket, over: over("bucket:b1") } as never),
    );
    await act(async () => {});
    expect(mutations()).toHaveLength(1);
    expect(mutations()[0]?.body).toMatchObject({ collection: "buckets", id: "b2" });
  });

  it("a read-only board folds too", async () => {
    renderBoard({ ...FOLDABLE, permissions: { read_only: true } });
    await screen.findByText("c1");
    fireEvent.click(foldButton("b1"));
    expect(column("b1")).toHaveAttribute("data-folded", "true");
  });

  it("buckets_foldable: false takes the lanes board's column fold button away", async () => {
    localStorage.setItem(STORE, JSON.stringify({ columns: ["b1"], lanes: {}, phoneLane: {} }));
    renderBoard({ board: { buckets_foldable: false }, lanes: { field: "priority" } });
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-column-fold")).toBeNull();
    expect(screen.getAllByTestId("kanban-lane-fold").length).toBeGreaterThan(0);
    expect(header("b1")).not.toHaveAttribute("data-folded");
  });
});

describe("K1: one fold state for the plain board and the lanes board", () => {
  it("a column folded on the plain board is folded on the lanes board, and back", async () => {
    renderBoard({ ...FOLDABLE, lanes: { fields: ["priority"] } });
    await screen.findByText("c1");
    fireEvent.click(foldButton("b1"));
    expect(column("b1")).toHaveAttribute("data-folded", "true");

    fireEvent.change(screen.getByTestId("kanban-lanes-select"), { target: { value: "priority" } });
    expect(await screen.findByTestId("kanban-lanes")).toBeInTheDocument();
    expect(header("b1")).toHaveAttribute("data-folded", "true");
    fireEvent.click(foldButton("b1"));
    fireEvent.click(foldButton("b2"));
    expect(header("b2")).toHaveAttribute("data-folded", "true");

    fireEvent.change(screen.getByTestId("kanban-lanes-select"), { target: { value: "" } });
    await screen.findAllByTestId("kanban-column");
    expect(column("b1")).not.toHaveAttribute("data-folded");
    expect(column("b2")).toHaveAttribute("data-folded", "true");
    expect(JSON.parse(localStorage.getItem(STORE) ?? "null")).toMatchObject({ columns: ["b2"] });
  });

  it("kanbanColumns.onFoldedChange hears the lanes board's column folds, kanbanLanes' callback as in 0.17.0", async () => {
    const onColumns = vi.fn();
    const onLanes = vi.fn();
    renderBoard({
      lanes: { field: "priority" },
      kanbanColumns: { onFoldedChange: onColumns },
      kanbanLanes: { onFoldedChange: onLanes },
    });
    await screen.findByText("c1");
    fireEvent.click(foldButton("b2"));
    expect(onColumns).toHaveBeenLastCalledWith(["b2"]);
    expect(onLanes).toHaveBeenLastCalledWith({ columns: ["b2"], lanes: [] });
    fireEvent.click(
      within(screen.getAllByTestId("kanban-lane")[0] as HTMLElement).getByTestId(
        "kanban-lane-fold",
      ),
    );
    expect(onColumns).toHaveBeenCalledTimes(1);
    expect(onLanes).toHaveBeenCalledTimes(2);
  });

  it("kanbanColumns.folded goes before kanbanLanes.folded.columns on the lanes board", async () => {
    renderBoard({
      lanes: { field: "priority" },
      kanbanColumns: { folded: ["b1"] },
      kanbanLanes: { folded: { columns: ["b2"], lanes: [] } },
    });
    await screen.findByText("c3");
    expect(header("b1")).toHaveAttribute("data-folded", "true");
    expect(header("b2")).not.toHaveAttribute("data-folded");
  });
});
