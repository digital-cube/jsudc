// M1 (TCKMTP6H3W): a card menu supplied by the host (`kanban.cardMenu`) on the plain board and
// the lanes board — its trigger, the built-in "Move to…", `cardMenuMoveTo`, `cardMenuIcon`, the
// trigger placed by `renderCardBody` (`ctx.menu`), the drag and the card's own click kept out —
// and the ui kit's submenu and radio items, with a kit written before them.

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
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { DropdownMenuItem } from "../src/components/ui/dropdown-menu";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { type Messages, UdcI18nProvider } from "../src/i18n/i18n";
import type { KanbanCardMenuContext, KanbanHostOptions, KanbanLanesProp } from "../src/kanban/host";
import { KanbanRenderer } from "../src/kanban/KanbanRenderer";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { UdcUiProvider, useUiKit } from "../src/ui-kit/context";
import { defaultUiKit } from "../src/ui-kit/default";
import type { UiKit } from "../src/ui-kit/types";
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
  /** A UI kit of the host's (`UdcUiProvider`). */
  kit?: UiKit;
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
  const view = render(
    setup.kit ? (
      <UdcUiProvider kit={setup.kit}>{tree(setup.kanbanLanes)}</UdcUiProvider>
    ) : (
      tree(setup.kanbanLanes)
    ),
  );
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

const LANES = { lanes: { field: "priority" } };

const cardEl = (id: string, lane?: string) =>
  screen
    .getAllByTestId("kanban-card")
    .find(
      (c) =>
        c.getAttribute("data-card-id") === id &&
        (lane === undefined || c.getAttribute("data-lane") === lane),
    ) as HTMLElement;
/** The card's sortable box: the card's button and its corner trigger. */
const frameOf = (id: string, lane?: string) => cardEl(id, lane).parentElement as HTMLElement;
/** The card's trigger: in its sortable box (beside it, or in its body); `null` for none. */
const triggerOf = (id: string, lane?: string) => {
  const frame = frameOf(id, lane);
  // A card without a menu on the plain board is its own sortable box, right in the list.
  const box = frame.getAttribute("data-testid") === "kanban-column-cards" ? cardEl(id) : frame;
  return within(box).queryByTestId("kanban-card-menu");
};
/** The board is not dragging (its root's `data-dragging`, the card's). */
const dragging = (lane?: string) =>
  screen.getByTestId(lane === undefined ? "kanban" : "kanban-lanes").getAttribute("data-dragging");
const notDragging = (id: string, lane?: string) => {
  expect(dragging(lane)).toBeNull();
  expect(cardEl(id, lane).getAttribute("data-dragging")).toBeNull();
};
/** Focus is on the menu entry with this test id (Radix moves it after the key). */
const focusOn = (testId: string) =>
  waitFor(() => expect(focused().getAttribute("data-testid")).toBe(testId));
const open = (trigger: HTMLElement) => fireEvent.keyDown(trigger, { key: "Enter" });
/** The open menu's entries in order: item test ids (else text), and "|" for a separator. */
const entries = () =>
  Array.from(
    screen
      .getByRole("menu")
      .querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="separator"]'),
  ).map((el) =>
    el.getAttribute("role") === "separator"
      ? "|"
      : (el.getAttribute("data-testid") ?? el.textContent ?? ""),
  );
const focused = () => document.activeElement as HTMLElement;
const key = (k: string) => fireEvent.keyDown(focused(), { key: k });

/** A host's items: an "Archive" item, a "Move to" submenu of columns, a "Priority" radio group. */
function HostItems({
  row,
  ctx,
  onArchive,
  onMove,
  onPriority,
}: {
  row: Row;
  ctx: KanbanCardMenuContext;
  onArchive?: (id: string) => void;
  onMove?: (id: string, bucket: string) => void;
  onPriority?: (id: string, value: string) => void;
}) {
  const kit = useUiKit();
  return (
    <>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger data-testid="host-move">Move to</kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent data-testid="host-move-menu">
          {["b1", "b2"].map((b) => (
            <kit.DropdownMenuItem
              key={b}
              data-testid={`host-move-${b}`}
              disabled={b === ctx.bucketId}
              onSelect={() => onMove?.(row.__meta.id, b)}
            >
              {b}
            </kit.DropdownMenuItem>
          ))}
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger data-testid="host-priority">
          Priority
        </kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent>
          <kit.DropdownMenuRadioGroup
            value={String(row.priority ?? "")}
            onValueChange={(v) => onPriority?.(row.__meta.id, v)}
          >
            {["low", "high", "critical"].map((p) => (
              <kit.DropdownMenuRadioItem key={p} value={p} data-testid={`host-priority-${p}`}>
                {p}
              </kit.DropdownMenuRadioItem>
            ))}
          </kit.DropdownMenuRadioGroup>
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuItem data-testid="host-archive" onSelect={() => onArchive?.(row.__meta.id)}>
        Archive
      </kit.DropdownMenuItem>
    </>
  );
}

describe("card menu: without cardMenu, as 0.20.0", () => {
  it("the plain board draws no card menu", async () => {
    renderBoard();
    await screen.findByText("c1");
    expect(screen.queryByTestId("kanban-card-menu")).toBeNull();
    // Its card is the sortable box itself, as before.
    expect(cardEl("c1").parentElement?.getAttribute("data-testid")).toBe("kanban-column-cards");
  });

  it("the lanes board: one trigger per card with the one item, Move to…", async () => {
    renderBoard(LANES);
    await screen.findAllByTestId("kanban-card");
    expect(screen.getAllByTestId("kanban-card-menu")).toHaveLength(3);
    open(triggerOf("c1", "high") as HTMLElement);
    expect(entries()).toEqual(["kanban-move-to"]);
  });
});

describe("card menu: the host's items (cardMenu)", () => {
  it("plain board: a trigger per card, the host's items, ctx for the plain board", async () => {
    const cardMenu = vi.fn((row: Row, ctx: KanbanCardMenuContext) => (
      <HostItems row={row} ctx={ctx} />
    ));
    renderBoard({ kanban: { cardMenu } });
    await screen.findByText("c1");
    const trigger = triggerOf("c1") as HTMLElement;
    expect(trigger.getAttribute("data-part")).toBe("card-menu-trigger");
    expect(trigger.getAttribute("aria-label")).toContain("c1");
    // Beside the card's button, not inside it.
    expect(cardEl("c1").contains(trigger)).toBe(false);
    expect(frameOf("c1").className).toContain("udc-lanes-reveal-host");
    const ctx = cardMenu.mock.calls.find(([r]) => r.__meta.id === "c1")?.[1];
    expect(ctx).toMatchObject({ board: "plain", bucketId: "b1", lane: null, readOnly: false });
    expect(ctx?.moveTo).toBeUndefined();
    expect(ctx?.opts.card.title_field).toBe("title");
    open(trigger);
    expect(entries()).toEqual(["host-move", "host-priority", "host-archive"]);
  });

  it("lanes board: the host's items, a separator, then Move to…; ctx with the lane", async () => {
    const cardMenu = vi.fn((row: Row, ctx: KanbanCardMenuContext) => (
      <HostItems row={row} ctx={ctx} />
    ));
    renderBoard({ ...LANES, kanban: { cardMenu } });
    await screen.findAllByTestId("kanban-card");
    const ctx = cardMenu.mock.calls.find(([r]) => r.__meta.id === "c2")?.[1];
    expect(ctx).toMatchObject({
      board: "lanes",
      bucketId: "b2",
      lane: "critical",
      readOnly: false,
    });
    expect(typeof ctx?.moveTo).toBe("function");
    open(triggerOf("c1", "high") as HTMLElement);
    expect(entries()).toEqual([
      "host-move",
      "host-priority",
      "host-archive",
      "|",
      "kanban-move-to",
    ]);
  });

  it("null for a row: no host items there — no trigger on the plain board, Move to… alone on lanes", async () => {
    const cardMenu = (row: Row, ctx: KanbanCardMenuContext) =>
      row.__meta.id === "c3" ? null : <HostItems row={row} ctx={ctx} />;
    renderBoard({ kanban: { cardMenu } });
    await screen.findByText("c1");
    expect(triggerOf("c1")).not.toBeNull();
    expect(triggerOf("c3")).toBeNull();
    // Without a menu, the card is drawn as without the option.
    expect(cardEl("c3").parentElement?.getAttribute("data-testid")).toBe("kanban-column-cards");
    cleanup();
    renderBoard({ ...LANES, kanban: { cardMenu } });
    await screen.findAllByTestId("kanban-card");
    open(triggerOf("c3", "low") as HTMLElement);
    expect(entries()).toEqual(["kanban-move-to"]);
  });

  it("cardMenuMoveTo: false drops the built-in item; with no host items, no trigger; M still moves", async () => {
    const cardMenu = (row: Row, ctx: KanbanCardMenuContext) =>
      row.__meta.id === "c3" ? undefined : <HostItems row={row} ctx={ctx} />;
    renderBoard({ ...LANES, kanban: { cardMenu, cardMenuMoveTo: false } });
    await screen.findAllByTestId("kanban-card");
    expect(triggerOf("c3", "low")).toBeNull();
    open(triggerOf("c1", "high") as HTMLElement);
    expect(entries()).toEqual(["host-move", "host-priority", "host-archive"]);
    key("Escape");
    const c3 = cardEl("c3", "low");
    c3.focus();
    fireEvent.keyDown(c3, { key: "m", code: "KeyM" });
    expect(await screen.findByTestId("kanban-move-to-dialog")).toBeInTheDocument();
  });

  it("ctx.moveTo from a host item opens the built-in Move to… dialog", async () => {
    const cardMenu = (_row: Row, ctx: KanbanCardMenuContext) => {
      return (
        <DropdownMenuItem data-testid="host-move-to" onSelect={ctx.moveTo}>
          Move…
        </DropdownMenuItem>
      );
    };
    renderBoard({ ...LANES, kanban: { cardMenu, cardMenuMoveTo: false } });
    await screen.findAllByTestId("kanban-card");
    open(triggerOf("c2", "critical") as HTMLElement);
    expect(entries()).toEqual(["host-move-to"]);
    fireEvent.click(screen.getByTestId("host-move-to"));
    const dialog = await screen.findByTestId("kanban-move-to-dialog");
    expect((within(dialog).getByTestId("kanban-move-to-bucket") as HTMLSelectElement).value).toBe(
      "b2",
    );
  });

  it("cardMenuIcon draws the host's icon in the trigger", async () => {
    renderBoard({
      kanban: {
        cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} />,
        cardMenuIcon: <span data-testid="host-dots">⋮</span>,
      },
    });
    await screen.findByText("c1");
    expect(within(triggerOf("c1") as HTMLElement).getByTestId("host-dots")).toBeInTheDocument();
  });

  it("P14: the panel carries udc-kanban-card-menu and the host's cardMenuClassName", async () => {
    renderBoard({
      kanban: {
        cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} />,
        cardMenuClassName: "crm-card-menu",
      },
    });
    await screen.findByText("c1");
    open(triggerOf("c1") as HTMLElement);
    const panel = await screen.findByTestId("kanban-card-menu-content");
    expect(panel).toHaveClass("udc-kanban-card-menu", "crm-card-menu", "udc-float");
  });
});

describe("card menu: the keyboard — a submenu and a radio group", () => {
  for (const board of ["plain", "lanes"] as const) {
    it(`${board}: Enter opens, ArrowRight opens a submenu, Enter chooses; Escape gives the focus back`, async () => {
      const onMove = vi.fn();
      const onPriority = vi.fn();
      const onArchive = vi.fn();
      renderBoard({
        ...(board === "lanes" ? LANES : {}),
        kanban: {
          cardMenu: (row, ctx) => (
            <HostItems
              row={row}
              ctx={ctx}
              onMove={onMove}
              onPriority={onPriority}
              onArchive={onArchive}
            />
          ),
        },
      });
      await screen.findAllByTestId("kanban-card");
      const lane = board === "lanes" ? "high" : undefined;
      const trigger = triggerOf("c1", lane) as HTMLElement;
      // Tab from the card reaches its trigger: it is the next focusable element.
      const tabbables = Array.from(
        document.querySelectorAll<HTMLElement>('[tabindex="0"], button:not([tabindex="-1"])'),
      );
      expect(tabbables[tabbables.indexOf(cardEl("c1", lane)) + 1]).toBe(trigger);

      // "Move to" ▸ b2.
      trigger.focus();
      open(trigger);
      await waitFor(() => expect(focused().getAttribute("data-testid")).toBe("host-move"));
      key("ArrowRight");
      await waitFor(() => expect(screen.getByTestId("host-move-menu")).toBeInTheDocument());
      // b1 (its own column) is disabled: the focus is on b2.
      await waitFor(() => expect(focused().getAttribute("data-testid")).toBe("host-move-b2"));
      key("Enter");
      expect(onMove).toHaveBeenCalledWith("c1", "b2");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      await waitFor(() => expect(focused()).toBe(trigger));

      // "Priority" ▸ critical: the radio item marks the current value.
      open(trigger);
      await waitFor(() => expect(focused().getAttribute("data-testid")).toBe("host-move"));
      key("ArrowDown");
      await waitFor(() => expect(focused().getAttribute("data-testid")).toBe("host-priority"));
      key("ArrowRight");
      const high = await screen.findByTestId("host-priority-high");
      expect(high.getAttribute("aria-checked")).toBe("true");
      expect(high.querySelector('[data-part="radio-mark"]')).not.toBeNull();
      expect(screen.getByTestId("host-priority-low").getAttribute("aria-checked")).toBe("false");
      expect(
        screen.getByTestId("host-priority").querySelector('[data-part="sub-chevron"]'),
      ).not.toBeNull();
      await focusOn("host-priority-low");
      key("ArrowDown");
      await focusOn("host-priority-high");
      key("ArrowDown");
      await waitFor(() =>
        expect(focused().getAttribute("data-testid")).toBe("host-priority-critical"),
      );
      key("Enter");
      expect(onPriority).toHaveBeenCalledWith("c1", "critical");

      // Escape closes and gives the focus back to the trigger.
      open(trigger);
      await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument());
      key("Escape");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      await waitFor(() => expect(focused()).toBe(trigger));
      expect(onArchive).not.toHaveBeenCalled();
    });
  }
});

describe("card menu: the drag and the card's own click stay out", () => {
  for (const board of ["plain", "lanes"] as const) {
    it(`${board}: a press on the trigger starts no drag; a click there or on an item does not open the card`, async () => {
      const onCardOpen = vi.fn();
      const onArchive = vi.fn();
      renderBoard({
        ...(board === "lanes" ? LANES : {}),
        kanban: {
          onCardOpen,
          cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} onArchive={onArchive} />,
        },
      });
      await screen.findAllByTestId("kanban-card");
      const lane = board === "lanes" ? "high" : undefined;
      const trigger = triggerOf("c1", lane) as HTMLElement;
      const press = (el: HTMLElement) => {
        fireEvent.pointerDown(el, { button: 0, isPrimary: true, clientX: 10, clientY: 10 });
        fireEvent.pointerMove(document, { clientX: 60, clientY: 60 });
        fireEvent.pointerUp(document, { clientX: 60, clientY: 60 });
      };
      press(trigger);
      fireEvent.click(trigger);
      expect(onCardOpen).not.toHaveBeenCalled();
      // The menu is open (Radix opens on pointerdown): choose Archive with the mouse.
      const archive = await screen.findByTestId("host-archive");
      fireEvent.click(archive);
      expect(onArchive).toHaveBeenCalledWith("c1");
      expect(onCardOpen).not.toHaveBeenCalled();
      notDragging("c1", lane);
      // The card itself still opens, and the same press on it drags.
      fireEvent.click(cardEl("c1", lane));
      expect(onCardOpen).toHaveBeenCalledTimes(1);
      fireEvent.pointerDown(cardEl("c1", lane), {
        button: 0,
        isPrimary: true,
        clientX: 10,
        clientY: 10,
      });
      fireEvent.pointerMove(document, { clientX: 60, clientY: 60 });
      await waitFor(() => expect(dragging(lane)).toBe("card"));
      fireEvent.pointerUp(document, { clientX: 60, clientY: 60 });
    });
  }
});

describe("card menu: placed by renderCardBody (ctx.menu)", () => {
  const renderCardBody: KanbanHostOptions["renderCardBody"] = (row, ctx) => (
    <div data-testid="host-body">
      <div data-testid="host-first-row">
        <span>{String(row.title)}</span>
        {ctx.menu}
      </div>
    </div>
  );

  for (const board of ["plain", "lanes"] as const) {
    it(`${board}: the trigger stands in the host's first row, none in the corner; Enter there opens the menu, not the card`, async () => {
      const onCardOpen = vi.fn();
      renderBoard({
        ...(board === "lanes" ? LANES : {}),
        kanban: {
          onCardOpen,
          renderCardBody,
          cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} />,
        },
      });
      await screen.findAllByTestId("kanban-card");
      const lane = board === "lanes" ? "high" : undefined;
      const frame = frameOf("c1", lane);
      const triggers = within(frame).getAllByTestId("kanban-card-menu");
      expect(triggers).toHaveLength(1);
      const trigger = triggers[0] as HTMLElement;
      expect(within(cardEl("c1", lane)).getByTestId("host-first-row").contains(trigger)).toBe(true);
      expect(trigger.className).toContain("udc-lanes-reveal");
      expect(trigger.className).not.toContain("udc:absolute");
      trigger.focus();
      // Space: the menu, not a keyboard drag.
      fireEvent.keyDown(trigger, { key: " " });
      await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument());
      notDragging("c1", lane);
      key("Escape");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      // A click and Enter: the menu, not the card.
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "Enter" });
      expect(onCardOpen).not.toHaveBeenCalled();
      notDragging("c1", lane);
      await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument());
      // A key in the menu (through its portal) does not reach the card either.
      key("ArrowDown");
      key("Enter");
      expect(onCardOpen).not.toHaveBeenCalled();
    });
  }

  it("a host body that leaves ctx.menu out: the corner trigger is drawn", async () => {
    renderBoard({
      kanban: {
        renderCardBody: (row) => <div>{String(row.title)}</div>,
        cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} />,
      },
    });
    await screen.findByText("c1");
    const trigger = triggerOf("c1") as HTMLElement;
    expect(cardEl("c1").contains(trigger)).toBe(false);
    expect(trigger.className).toContain("udc:absolute");
  });

  it("ctx.menu is null without a menu", async () => {
    const seen: unknown[] = [];
    renderBoard({
      kanban: {
        renderCardBody: (row, ctx) => {
          seen.push(ctx.menu);
          return <div>{String(row.title)}</div>;
        },
      },
    });
    await screen.findByText("c1");
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((m) => m === null)).toBe(true);
  });
});

/** A host kit's Button: the default one, marked. */
const HostButton: UiKit["Button"] = (p) => <defaultUiKit.Button {...p} data-kit="host" />;

describe("ui kit: the submenu and radio slots are optional", () => {
  it("a kit written for 0.20.0 (no new slots) still draws a card menu with a submenu and a radio group", async () => {
    const {
      DropdownMenuSub: _s,
      DropdownMenuSubTrigger: _st,
      DropdownMenuSubContent: _sc,
      DropdownMenuRadioGroup: _rg,
      DropdownMenuRadioItem: _ri,
      ...old
    } = defaultUiKit;
    // A 0.20.0 kit type-checks: the slots are optional.
    const kit: UiKit = { ...old, Button: HostButton };
    const onPriority = vi.fn();
    renderBoard({
      kit,
      kanban: { cardMenu: (row, ctx) => <HostItems row={row} ctx={ctx} onPriority={onPriority} /> },
    });
    await screen.findByText("c1");
    const trigger = triggerOf("c1") as HTMLElement;
    expect(trigger.getAttribute("data-kit")).toBe("host");
    trigger.focus();
    open(trigger);
    await focusOn("host-move");
    key("ArrowDown");
    await focusOn("host-priority");
    key("ArrowRight");
    await screen.findByTestId("host-priority-low");
    await focusOn("host-priority-low");
    key("Enter");
    expect(onPriority).toHaveBeenCalledWith("c1", "low");
  });
});
