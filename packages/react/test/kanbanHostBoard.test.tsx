// The kanban's host channel on the board (TCKCRNTQPD): `beforeMove`, `canDrop`, `onCardOpen` and
// `board.buckets_editable`. jsdom has no layout, so a drag is driven through the handlers the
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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type {
  KanbanDropAnswer,
  KanbanHostOptions,
  KanbanMove,
  KanbanMoveAnswer,
} from "../src/kanban/host";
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
  },
});

const card = (id: string, bucket: string, order: number): Row =>
  row(id, 1, { bucket_id: bucket, order, title: id, board_id: "B" });

type MutateReply = { ok: unknown } | { err: unknown };

function renderBoard(
  kanban?: KanbanHostOptions,
  board?: Record<string, unknown>,
  mutate?: (body: Record<string, unknown>) => MutateReply,
  /** Held while it is pending: the cards' list answers after it. */
  cardsGate?: () => Promise<void> | undefined,
) {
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
    list: async (body) => {
      if (body.collection === "boards") return { ok: listOf([row("B", 1, { name: "Board" })]) };
      if (body.collection === "buckets")
        return {
          ok: listOf([
            row("b1", 1, { name: "Todo", order: 100, board_id: "B" }),
            row("b2", 1, { name: "Doing", order: 200, board_id: "B" }),
          ]),
        };
      await cardsGate?.();
      return { ok: listOf([card("c1", "b1", 100), card("c2", "b1", 200)]) };
    },
    mutate: mutate ?? ((body) => ({ ok: { row: card("c1", "b1", 100), ...(body as object) } })),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const d = describeOf();
  const describe: DescribeResponse = {
    ...d,
    view: {
      ...d.view,
      kanban_options: { ...opts, board: { ...opts.board, ...board } },
    },
  };
  const props: RendererProps = {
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
    ...(kanban ? { kanban } : {}),
  };
  render(
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <Toaster>
              <MemoryRouter>
                <UdcReactRouterUrlState>
                  <KanbanRenderer {...props} />
                </UdcReactRouterUrlState>
              </MemoryRouter>
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>,
  );
  const mutations = () => mock.calls.filter((c) => c.action === "mutate");
  const cardLists = () =>
    mock.calls.filter((c) => c.action === "list" && c.body.collection === "tickets");
  return { mock, mutations, cardLists };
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

describe("KanbanRenderer: beforeMove", () => {
  it("is asked once per drop with both buckets and the patch; no host sends the kanban's patch", async () => {
    const beforeMove = vi.fn(
      (_m: KanbanMove): KanbanMoveAnswer => ({ bucket_id: "b2", order: 1100 }),
    );
    const { mutations } = renderBoard({ beforeMove });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    const move = beforeMove.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(move[0]).toMatchObject({
      fromBucket: "b1",
      toBucket: "b2",
      fromLane: null,
      toLane: null,
    });
    const {
      order,
      patch,
      row: moved,
    } = move[0] as {
      order: number;
      patch: Record<string, unknown>;
      row: Row;
    };
    expect(moved.__meta.id).toBe("c1");
    expect(patch).toEqual({ bucket_id: "b2", order });
    expect(mutations()[0]?.body).toMatchObject({
      op: "update",
      id: "c1",
      row: { bucket_id: "b2", order: 1100 },
      expected_version: 1,
    });
  });

  it("a returned patch is what is sent, in one update", async () => {
    const { mutations } = renderBoard({ beforeMove: () => ({ stage: "won" }) });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(mutations()[0]?.body).toMatchObject({ op: "update", id: "c1", row: { stage: "won" } });
    expect(mutations()[0]?.body.row).toEqual({ stage: "won" });
  });

  it("a reorder inside a column is asked too, from and to the same bucket", async () => {
    const beforeMove = vi.fn((_m: KanbanMove): KanbanMoveAnswer => false);
    const { mutations } = renderBoard({ beforeMove });
    await screen.findByText("c1");
    await drag("c1", "b1", "c2");
    await waitFor(() => expect(beforeMove).toHaveBeenCalledTimes(1));
    expect(beforeMove.mock.calls[0]?.[0]).toMatchObject({ fromBucket: "b1", toBucket: "b1" });
    const { patch, order } = (
      beforeMove.mock.calls[0] as unknown as [{ patch: unknown; order: number }]
    )[0];
    expect(patch).toEqual({ order });
    expect(mutations()).toHaveLength(0);
  });

  it("false sends nothing and the card is back where it was", async () => {
    const { mutations } = renderBoard({ beforeMove: () => false });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(cardsIn("b1")).toEqual(["c1", "c2"]));
    expect(cardsIn("b2")).toEqual([]);
    expect(mutations()).toHaveLength(0);
  });

  it('"handled" sends nothing and lists the cards again', async () => {
    const { mutations, cardLists } = renderBoard({ beforeMove: async () => "handled" as const });
    await screen.findByText("c1");
    const before = cardLists().length;
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(cardLists().length).toBeGreaterThan(before));
    expect(mutations()).toHaveLength(0);
  });

  it("while the answer is pending the card stays where it was dropped", async () => {
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    const beforeMove = () => new Promise<KanbanMoveAnswer>((r) => (answer = r));
    const { mutations } = renderBoard({ beforeMove });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(cardsIn("b2")).toEqual(["c1"]));
    expect(cardsIn("b1")).toEqual(["c2"]);
    expect(mutations()).toHaveLength(0);
    await act(async () => answer(false));
    await waitFor(() => expect(cardsIn("b1")).toEqual(["c1", "c2"]));
  });

  it("a rejection is shown as a failed move, nothing is sent", async () => {
    const { mutations } = renderBoard({ beforeMove: () => Promise.reject(new Error("nope")) });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    expect(await screen.findByText(/nope/)).toBeInTheDocument();
    expect(mutations()).toHaveLength(0);
    await waitFor(() => expect(cardsIn("b1")).toEqual(["c1", "c2"]));
  });
});

describe("KanbanRenderer: canDrop", () => {
  it("a refused column is dimmed, no target, and a drop there sends nothing", async () => {
    const canDrop = vi.fn((_r: Row, t: { bucket: string }) => t.bucket !== "b2");
    const beforeMove = vi.fn(() => ({}));
    const { mutations } = renderBoard({ canDrop, beforeMove });
    await screen.findByText("c1");
    expect(column("b2")).not.toHaveAttribute("data-drop-refused");
    await act(async () => dnd.props?.onDragStart?.({ active: active("c1", "b1") } as never));
    expect(canDrop).toHaveBeenCalledTimes(1);
    expect(canDrop).toHaveBeenCalledWith(expect.objectContaining({ title: "c1" }), {
      bucket: "b2",
      lane: null,
    });
    expect(column("b2")).toHaveAttribute("data-drop-refused", "true");
    expect(column("b1")).not.toHaveAttribute("data-drop-refused");

    // Not in the collision detection: only the own column's targets are left.
    const detect = dnd.props?.collisionDetection as CollisionDetection;
    const target = (id: string, containerId?: string) => ({
      id,
      key: id,
      data: { current: containerId ? { sortable: { containerId } } : { type: "bucket" } },
      disabled: false,
      node: { current: null },
      rect: { current: { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 } },
    });
    const hits = detect({
      active: { id: "c1", data: { current: { type: "card" } }, rect: { current: {} } },
      collisionRect: { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 },
      droppableRects: new Map(),
      droppableContainers: [target("bucket:b2"), target("x", "cards:b2")],
      pointerCoordinates: null,
    } as never);
    expect(hits).toEqual([]);

    // No placeholder shift, and the drop is refused.
    await act(async () =>
      dnd.props?.onDragOver?.({ active: active("c1", "b1"), over: over("bucket:b2") } as never),
    );
    expect(cardsIn("b2")).toEqual([]);
    await act(async () =>
      dnd.props?.onDragEnd?.({ active: active("c1", "b1"), over: over("bucket:b2") } as never),
    );
    expect(beforeMove).not.toHaveBeenCalled();
    expect(mutations()).toHaveLength(0);
    expect(column("b2")).not.toHaveAttribute("data-drop-refused");
  });
});

describe("KanbanRenderer: onCardOpen and buckets_editable", () => {
  it("onCardOpen is called on click and Enter, and no dialog opens", async () => {
    const onCardOpen = vi.fn();
    renderBoard({ onCardOpen });
    const c1 = (await screen.findByText("c1")).closest("[data-testid=kanban-card]") as HTMLElement;
    fireEvent.click(c1);
    fireEvent.keyDown(c1, { key: "Enter" });
    expect(onCardOpen).toHaveBeenCalledTimes(2);
    expect(onCardOpen.mock.calls[0]?.[0]).toMatchObject({ __meta: { id: "c1" } });
    expect(screen.queryByTestId("kanban-detail")).toBeNull();
  });

  it("without onCardOpen the card opens the kanban's own detail", async () => {
    renderBoard();
    fireEvent.click(await screen.findByText("c1"));
    expect(await screen.findByTestId("kanban-detail")).toBeInTheDocument();
  });

  it("buckets_editable: false hides rename (menu and double click) and delete", async () => {
    renderBoard(undefined, { buckets_editable: false, buckets_sortable: false });
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-column-menu")).toBeNull();
    fireEvent.doubleClick(within(column("b1")).getByTestId("kanban-column-name"));
    expect(screen.queryByTestId("kanban-rename-input")).toBeNull();
    // Adding columns and quick-add stay their own switches.
    expect(screen.getByTestId("kanban-add-bucket")).toBeInTheDocument();
    expect(screen.getAllByTestId("kanban-add-top")).toHaveLength(2);
  });

  it("by default the column menu offers rename and delete", async () => {
    renderBoard();
    await screen.findByText("c1");
    expect(screen.getAllByTestId("kanban-column-menu")).toHaveLength(2);
    fireEvent.doubleClick(within(column("b1")).getByTestId("kanban-column-name"));
    expect(await screen.findByTestId("kanban-rename-input")).toBeInTheDocument();
  });
});

// K2: the column menu — Rename, Move left / right, Collapse, a separator, Delete — and the
// host's `bucketActions`.
const openMenu = (bucket: string) =>
  fireEvent.keyDown(within(column(bucket)).getByTestId("kanban-column-menu"), { key: "Enter" });
/** The open menu's entries in order: item test ids, and "|" for the separator. */
const menuEntries = () =>
  Array.from(
    screen.getByRole("menu").querySelectorAll('[role="menuitem"], [role="separator"]'),
  ).map((el) => (el.getAttribute("role") === "separator" ? "|" : el.getAttribute("data-testid")));
const item = (testId: string) => within(screen.getByRole("menu")).getByTestId(testId);
const isDisabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const ALL_ON = { buckets_sortable: true, buckets_editable: true, buckets_foldable: true };

describe("KanbanRenderer: column menu (K2)", () => {
  it("all three on: the six entries in order, with the fold item", async () => {
    renderBoard(undefined, ALL_ON);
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
    expect(item("kanban-move-left")).toHaveTextContent("Move left");
    expect(item("kanban-move-right")).toHaveTextContent("Move right");
    expect(item("kanban-menu-fold")).toHaveTextContent("Collapse column");
    expect(item("kanban-delete-bucket")).toHaveTextContent("Delete bucket");
  });

  it("Move left is disabled on the first column, Move right on the last", async () => {
    renderBoard(undefined, ALL_ON);
    await screen.findByText("c1");
    openMenu("b1");
    expect(isDisabled(item("kanban-move-left"))).toBe(true);
    expect(isDisabled(item("kanban-move-right"))).toBe(false);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    openMenu("b2");
    expect(isDisabled(item("kanban-move-left"))).toBe(false);
    expect(isDisabled(item("kanban-move-right"))).toBe(true);
  });

  it("Move left writes the column's order before its neighbour, as a head drag does", async () => {
    const { mutations } = renderBoard(undefined, ALL_ON);
    await screen.findByText("c1");
    openMenu("b2");
    fireEvent.click(item("kanban-move-left"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const body = mutations()[0]?.body as { collection: string; id: string; row: { order: number } };
    expect(body).toMatchObject({ op: "update", collection: "buckets", id: "b2" });
    expect(body.row.order).toBeLessThan(100);
  });

  it("Move right writes the column's order after its neighbour", async () => {
    const { mutations } = renderBoard(undefined, ALL_ON);
    await screen.findByText("c1");
    openMenu("b1");
    fireEvent.click(item("kanban-move-right"));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const body = mutations()[0]?.body as { id: string; row: { order: number } };
    expect(body.id).toBe("b1");
    expect(body.row.order).toBeGreaterThan(200);
  });

  it("Collapse column folds the column as its head button does", async () => {
    renderBoard(undefined, ALL_ON);
    await screen.findByText("c1");
    openMenu("b2");
    fireEvent.click(item("kanban-menu-fold"));
    await waitFor(() => expect(column("b2")).toHaveAttribute("data-folded", "true"));
    // A folded column has no menu; its head button opens it again.
    expect(within(column("b2")).queryByTestId("kanban-column-menu")).toBeNull();
    fireEvent.click(within(column("b2")).getByTestId("kanban-column-fold"));
    await waitFor(() => expect(column("b2")).not.toHaveAttribute("data-folded"));
  });

  it("Delete is always labelled Delete; with cards it is disabled with its reason as the title", async () => {
    renderBoard(undefined, ALL_ON);
    await screen.findByText("c1");
    openMenu("b1");
    const del = item("kanban-delete-bucket");
    expect(del).toHaveTextContent("Delete bucket");
    expect(isDisabled(del)).toBe(true);
    expect(del).toHaveAttribute("title", "Only an empty bucket can be deleted");
  });

  it("bucketActions { delete: false } disables Delete on that bucket only, with its reason", async () => {
    const bucketActions = vi.fn((b: Row) => (b.__meta.id === "b2" ? { delete: false } : {}));
    renderBoard({ bucketActions }, ALL_ON);
    await screen.findByText("c1");
    openMenu("b2");
    const del = item("kanban-delete-bucket");
    expect(isDisabled(del)).toBe(true);
    expect(del).toHaveAttribute("title", "This bucket cannot be deleted");
    expect(bucketActions).toHaveBeenCalledWith(expect.objectContaining({ name: "Doing" }));
  });

  it("an empty bucket bucketActions says nothing about can be deleted", async () => {
    const { mock } = renderBoard({ bucketActions: () => ({}) }, ALL_ON);
    await screen.findByText("c1");
    openMenu("b2");
    const del = item("kanban-delete-bucket");
    expect(isDisabled(del)).toBe(false);
    expect(del).not.toHaveAttribute("title");
    fireEvent.click(del);
    // Delete first asks the server whether the column is still empty.
    await waitFor(() =>
      expect(
        mock.calls.some(
          (c) =>
            c.action === "list" &&
            (c.body as { filter?: { value?: unknown } }).filter?.value === "b2",
        ),
      ).toBe(true),
    );
  });

  it("bucketActions { move: false }: both moves disabled and the head is not draggable", async () => {
    renderBoard({ bucketActions: (b) => (b.__meta.id === "b2" ? { move: false } : {}) }, ALL_ON);
    await screen.findByText("c1");
    const head = (b: string) => within(column(b)).getByTestId("kanban-column-header");
    // dnd-kit's attributes are spread on a draggable head only.
    expect(head("b1")).toHaveAttribute("aria-roledescription", "sortable");
    expect(head("b2")).not.toHaveAttribute("aria-roledescription");
    openMenu("b2");
    expect(isDisabled(item("kanban-move-left"))).toBe(true);
    expect(isDisabled(item("kanban-move-right"))).toBe(true);
    // The other column may still be moved past it.
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    openMenu("b1");
    expect(isDisabled(item("kanban-move-right"))).toBe(false);
  });

  it("bucketActions { rename: false }: Rename disabled and no rename on a double click", async () => {
    renderBoard({ bucketActions: () => ({ rename: false }) }, ALL_ON);
    await screen.findByText("c1");
    fireEvent.doubleClick(within(column("b1")).getByTestId("kanban-column-name"));
    expect(screen.queryByTestId("kanban-rename-input")).toBeNull();
    openMenu("b1");
    expect(isDisabled(item("kanban-rename"))).toBe(true);
  });

  it("only buckets_foldable (the Vivex board): the menu offers only Collapse column", async () => {
    renderBoard(undefined, {
      buckets_sortable: false,
      buckets_editable: false,
      buckets_foldable: true,
    });
    await screen.findByText("c1");
    openMenu("b1");
    expect(menuEntries()).toEqual(["kanban-menu-fold"]);
  });

  it("buckets_editable: false with buckets_sortable: Move left / right only, no separator", async () => {
    renderBoard(undefined, { buckets_editable: false, buckets_sortable: true });
    await screen.findByText("c1");
    openMenu("b1");
    expect(menuEntries()).toEqual(["kanban-move-left", "kanban-move-right"]);
  });

  it("buckets_sortable off: no move items; Rename, Collapse, the separator, Delete", async () => {
    renderBoard(undefined, { ...ALL_ON, buckets_sortable: false });
    await screen.findByText("c1");
    openMenu("b1");
    expect(menuEntries()).toEqual([
      "kanban-rename",
      "kanban-menu-fold",
      "|",
      "kanban-delete-bucket",
    ]);
  });

  it("all three off: no menu button", async () => {
    renderBoard(undefined, {
      buckets_sortable: false,
      buckets_editable: false,
      buckets_foldable: false,
    });
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-column-menu")).toBeNull();
  });
});

describe("KanbanRenderer: renderCardBody", () => {
  const mine = (r: Row) => <span data-testid="mine">custom {r.__meta.id}</span>;

  it("draws the host's content in the card; click, Enter and a drop still work", async () => {
    const onCardOpen = vi.fn();
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({ renderCardBody: mine, onCardOpen, beforeMove });
    const c1 = (await screen.findByText("custom c1")).closest(
      "[data-testid=kanban-card]",
    ) as HTMLElement;
    expect(screen.getAllByTestId("mine")).toHaveLength(2);
    expect(screen.queryByTestId("kanban-card-title")).toBeNull();
    // The card around it is still the kanban's: focusable, a button, sortable.
    expect(c1).toHaveAttribute("tabindex", "0");
    expect(c1).toHaveAttribute("role", "button");
    expect(c1).toHaveAttribute("aria-roledescription", "sortable");
    fireEvent.click(c1);
    fireEvent.keyDown(c1, { key: "Enter" });
    expect(onCardOpen).toHaveBeenCalledTimes(2);
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    expect(mutations()[0]?.body).toMatchObject({
      op: "update",
      id: "c1",
      row: { bucket_id: "b2" },
    });
  });

  it("the dragged card under the pointer is the host's content too", async () => {
    renderBoard({ renderCardBody: mine });
    const c1 = (await screen.findByText("custom c1")).closest(
      "[data-testid=kanban-card]",
    ) as HTMLElement;
    // A keyboard drag: dnd-kit's own, so its overlay draws.
    c1.focus();
    fireEvent.keyDown(c1, { key: " ", code: "Space" });
    // The card in its column and its copy in the overlay.
    await waitFor(() => expect(screen.getAllByText("custom c1")).toHaveLength(2));
    fireEvent.keyDown(c1, { key: "Escape", code: "Escape" });
  });

  it("undefined for a row draws the kanban's own body for that card", async () => {
    renderBoard({ renderCardBody: (r) => (r.__meta.id === "c1" ? mine(r) : undefined) });
    await screen.findByText("custom c1");
    expect(screen.getAllByTestId("kanban-card-title").map((t) => t.textContent)).toEqual(["c2"]);
  });
});

describe("KanbanRenderer: data-landed (K3)", () => {
  // The update answers the moved row as the server has it.
  const moved = () => ({ ok: { row: card("c1", "b2", 1100) } });
  const cardEl = (id: string) =>
    screen
      .getAllByTestId("kanban-card")
      .find((c) => c.getAttribute("data-card-id") === id) as HTMLElement;
  const landedIds = () =>
    screen
      .queryAllByTestId("kanban-card")
      .filter((c) => c.hasAttribute("data-landed"))
      .map((c) => c.getAttribute("data-card-id"));

  it("a move with no host marks the card, a bare attribute, on the element that stays; gone ~1.5 s later", async () => {
    const { mutations } = renderBoard(undefined, undefined, moved);
    await screen.findByText("c1");
    expect(landedIds()).toEqual([]);
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(landedIds()).toEqual(["c1"]));
    expect(mutations()).toHaveLength(1);
    const el = cardEl("c1");
    expect(el.getAttribute("data-landed")).toBe("");
    // Not before the update went through: the dragging is over, the attribute is there.
    expect(el).not.toHaveAttribute("data-dragging");
    await waitFor(() => expect(landedIds()).toEqual([]), { timeout: 3000 });
    // The same element all along: a host's animation is not restarted by a remount.
    expect(cardEl("c1")).toBe(el);
  });

  it("is not set while beforeMove is pending, and is set once it answers a patch", async () => {
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    const beforeMove = () => new Promise<KanbanMoveAnswer>((r) => (answer = r));
    renderBoard({ beforeMove }, undefined, moved);
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(cardsIn("b2")).toEqual(["c1"]));
    expect(landedIds()).toEqual([]);
    await act(async () => answer({ stage: "won" }));
    await waitFor(() => expect(landedIds()).toEqual(["c1"]));
  });

  it('"handled" marks the card only after the cards were listed again', async () => {
    let gate: Promise<void> | undefined;
    let open: () => void = () => {};
    const { cardLists } = renderBoard(
      { beforeMove: async () => "handled" as const },
      undefined,
      undefined,
      () => gate,
    );
    await screen.findByText("c1");
    const before = cardLists().length;
    gate = new Promise<void>((r) => (open = r));
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(cardLists().length).toBeGreaterThan(before));
    // The list is still on its way: the card is not marked yet.
    await act(async () => {});
    expect(landedIds()).toEqual([]);
    gate = undefined;
    await act(async () => open());
    await waitFor(() => expect(landedIds()).toEqual(["c1"]));
  });

  it("false, a rejection and a failed update mark nothing", async () => {
    const answers: (() => Promise<KanbanMoveAnswer>)[] = [
      async () => false,
      () => Promise.reject(new Error("nope")),
    ];
    for (const beforeMove of answers) {
      const { mutations } = renderBoard({ beforeMove }, undefined, moved);
      await screen.findByText("c1");
      await drag("c1", "b1", "bucket:b2");
      await waitFor(() => expect(cardsIn("b1")).toEqual(["c1", "c2"]));
      expect(landedIds()).toEqual([]);
      expect(mutations()).toHaveLength(0);
      cleanup();
    }
    const { mutations } = renderBoard(undefined, undefined, () => ({
      err: { code: "version_conflict", message: "stale" },
    }));
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(mutations()).toHaveLength(1));
    await waitFor(() => expect(cardsIn("b1")).toEqual(["c1", "c2"]));
    expect(landedIds()).toEqual([]);
  });

  it("a drop that leaves the card where it was starts no move and marks nothing", async () => {
    const beforeMove = vi.fn(() => ({}));
    const { mutations } = renderBoard({ beforeMove }, undefined, moved);
    await screen.findByText("c1");
    await drag("c1", "b1", "c1");
    await act(async () => {});
    expect(beforeMove).not.toHaveBeenCalled();
    expect(mutations()).toHaveLength(0);
    expect(landedIds()).toEqual([]);
  });
});

describe('KanbanRenderer: pendingMove "origin" (J11)', () => {
  const moved = () => ({ ok: { row: card("c1", "b2", 1100) } });
  const landedIds = () =>
    screen
      .queryAllByTestId("kanban-card")
      .filter((c) => c.hasAttribute("data-landed"))
      .map((c) => c.getAttribute("data-card-id"));
  const pending = () => {
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    const beforeMove = vi.fn(() => new Promise<KanbanMoveAnswer>((r) => (answer = r)));
    return { beforeMove, answer: (a: KanbanMoveAnswer) => answer(a) };
  };

  it("the card stays in its old column while beforeMove is pending, and moves on a patch", async () => {
    const p = pending();
    const { mutations } = renderBoard(
      { beforeMove: p.beforeMove, pendingMove: "origin" },
      undefined,
      moved,
    );
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(p.beforeMove).toHaveBeenCalledTimes(1));
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
    expect(cardsIn("b2")).toEqual([]);
    expect(landedIds()).toEqual([]);
    await act(async () => p.answer({ stage: "won" }));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(mutations()[0]?.body).toMatchObject({ op: "update", id: "c1", row: { stage: "won" } });
    await waitFor(() => expect(landedIds()).toEqual(["c1"]));
  });

  it("false: the board's DOM never changes", async () => {
    const p = pending();
    const { mutations } = renderBoard({ beforeMove: p.beforeMove, pendingMove: "origin" });
    await screen.findByText("c1");
    const board = screen.getByTestId("kanban-scroll");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(p.beforeMove).toHaveBeenCalledTimes(1));
    const seen: MutationRecord[] = [];
    const watch = new MutationObserver((records) => {
      for (const r of records) {
        // A column's drop attributes go when the drag ends; the cards must not move at all.
        if (r.type === "childList" || r.attributeName === "data-card-id") seen.push(r);
      }
    });
    watch.observe(board, { childList: true, subtree: true, attributes: true });
    await act(async () => p.answer(false));
    await act(async () => {});
    watch.disconnect();
    expect(seen).toEqual([]);
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
    expect(mutations()).toHaveLength(0);
    expect(landedIds()).toEqual([]);
  });

  it('"handled": the card moves once the host answers, and is marked', async () => {
    const p = pending();
    const { mutations, cardLists } = renderBoard({
      beforeMove: p.beforeMove,
      pendingMove: "origin",
    });
    await screen.findByText("c1");
    await drag("c1", "b1", "bucket:b2");
    await waitFor(() => expect(p.beforeMove).toHaveBeenCalledTimes(1));
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
    const before = cardLists().length;
    await act(async () => p.answer("handled"));
    await waitFor(() => expect(cardLists().length).toBeGreaterThan(before));
    expect(mutations()).toHaveLength(0);
    await waitFor(() => expect(landedIds()).toEqual(["c1"]));
  });

  it("a keyboard reorder inside a column waits in place too", async () => {
    const p = pending();
    renderBoard({ beforeMove: p.beforeMove, pendingMove: "origin" });
    await screen.findByText("c1");
    await drag("c1", "b1", "c2");
    await waitFor(() => expect(p.beforeMove).toHaveBeenCalledTimes(1));
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
    await act(async () => p.answer(false));
    expect(cardsIn("b1")).toEqual(["c1", "c2"]);
  });
});

describe('KanbanRenderer: canDrop "warn" (J12)', () => {
  const answers = (_r: Row, t: { bucket: string }): KanbanDropAnswer =>
    t.bucket === "b2" ? "warn" : true;

  it("a warned column is marked for the whole drag, is a target, and takes the drop", async () => {
    const beforeMove = vi.fn((m: KanbanMove): KanbanMoveAnswer => m.patch);
    const { mutations } = renderBoard({ canDrop: answers, beforeMove });
    await screen.findByText("c1");
    expect(column("b2")).not.toHaveAttribute("data-drop-warning");
    const a = active("c1", "b1");
    await act(async () => dnd.props?.onDragStart?.({ active: a } as never));
    expect(column("b2").getAttribute("data-drop-warning")).toBe("");
    expect(column("b2")).not.toHaveAttribute("data-drop-refused");
    expect(column("b2")).not.toHaveAttribute("data-drop-target");
    expect(column("b1")).not.toHaveAttribute("data-drop-warning");

    // Still in the collision detection.
    const detect = dnd.props?.collisionDetection as CollisionDetection;
    const hits = detect({
      active: { id: "c1", data: { current: { type: "card" } }, rect: { current: {} } },
      collisionRect: { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 },
      droppableRects: new Map([
        ["bucket:b2", { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 }],
      ]),
      droppableContainers: [
        {
          id: "bucket:b2",
          key: "bucket:b2",
          data: { current: { type: "bucket" } },
          disabled: false,
          node: { current: null },
          rect: { current: { top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 } },
        },
      ],
      pointerCoordinates: null,
    } as never);
    expect(hits.map((h) => h.id)).toEqual(["bucket:b2"]);

    // Hovered: the warning and the target together.
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: over("bucket:b2") } as never));
    expect(column("b2").getAttribute("data-drop-target")).toBe("true");
    expect(column("b2").getAttribute("data-drop-warning")).toBe("");
    expect(column("b1")).not.toHaveAttribute("data-drop-target");
    await act(async () => dnd.props?.onDragEnd?.({ active: a, over: over("bucket:b2") } as never));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    expect(column("b2")).not.toHaveAttribute("data-drop-warning");
    expect(column("b2")).not.toHaveAttribute("data-drop-target");
  });

  it("the three answers side by side: true plain, false refused, warn warned", async () => {
    renderBoard(
      {
        canDrop: (_r, t) =>
          (({ b2: "warn", b3: false }) as Record<string, false | "warn">)[t.bucket] ?? true,
      },
      undefined,
    );
    await screen.findByText("c1");
    await act(async () => dnd.props?.onDragStart?.({ active: active("c1", "b1") } as never));
    expect(column("b2").getAttribute("data-drop-warning")).toBe("");
    expect(column("b2")).not.toHaveAttribute("data-drop-refused");
    expect(column("b1")).not.toHaveAttribute("data-drop-warning");
    expect(column("b1")).not.toHaveAttribute("data-drop-refused");
    await act(async () => dnd.props?.onDragCancel?.({ active: active("c1", "b1") } as never));
    expect(column("b2")).not.toHaveAttribute("data-drop-warning");
  });

  it("a hovered column without canDrop carries data-drop-target; a refused one never does", async () => {
    renderBoard({ canDrop: (_r, t) => t.bucket !== "b2" });
    await screen.findByText("c1");
    const a = active("c1", "b1");
    await act(async () => dnd.props?.onDragStart?.({ active: a } as never));
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: over("c2") } as never));
    expect(column("b1").getAttribute("data-drop-target")).toBe("true");
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: over("bucket:b2") } as never));
    expect(column("b2")).not.toHaveAttribute("data-drop-target");
    expect(column("b1")).not.toHaveAttribute("data-drop-target");
    await act(async () => dnd.props?.onDragOver?.({ active: a, over: null } as never));
    expect(
      screen.getAllByTestId("kanban-column").some((c) => c.hasAttribute("data-drop-target")),
    ).toBe(false);
  });
});

describe("KanbanRenderer: the drag overlay (J13)", () => {
  it('is data-part="drag-overlay" while a card is dragged', async () => {
    renderBoard();
    const c1 = (await screen.findByText("c1")).closest("[data-testid=kanban-card]") as HTMLElement;
    expect(document.querySelector('[data-part="drag-overlay"]')).toBeNull();
    c1.focus();
    fireEvent.keyDown(c1, { key: " ", code: "Space" });
    await waitFor(() => {
      const overlay = document.querySelector('[data-part="drag-overlay"]') as HTMLElement;
      expect(overlay).not.toBeNull();
      expect(overlay.className).toContain("udc:rotate-2");
      expect(within(overlay).getByText("c1")).toBeInTheDocument();
    });
    fireEvent.keyDown(c1, { key: "Escape", code: "Escape" });
  });
});
