// The kanban renderer (spec 2026-11-30 §5.4, §8.4; React Native 11/19) over the fake server, the
// phone's kanban.cy.ts and tasks.cy.ts: the first board with its columns and counts; the gesture-to-
// plan wiring (a long-press lifts a card, the board takes the touch, the drop lands on its own
// slot, between two cards, into an empty column; a long-press let go sends nothing; the edge
// turns the board); "Move to…"; a collision reindexes and retries; a conflict is a toast;
// quick-add at the bottom with last + 100; rename, add, delete and move a bucket; the switcher and
// `board`; search narrows the cards; the read-only detail; fixed columns and `read_only`; the
// table and cards tabs still work; the column widths, "show more" and the card's options.
import { orderBetween, type Row } from "@jsudc/core";
import type { KanbanHostOptions, KanbanMove, KanbanMoveAnswer } from "@jsudc/react/headless";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { AllRowsStatus, UdcDataView } from "../../src";
import { cardsRenderer } from "../../src/cards";
import { toneFill } from "../../src/cells/tone";
import { EDGE_DWELL_MS, kanbanRenderer } from "../../src/kanban";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { lightTheme } from "../../src/theme/themes.generated";
import { describeOf, fakeServer, type MutateHook, renderServer } from "./backend";

const RENDERERS = createRendererRegistry(kanbanRenderer, tableRenderer, cardsRenderer);

const BOARDS: Row[] = [
  { __meta: { id: "b1", version: 1 }, id: "b1", name: "Product roadmap", order: 100 },
  { __meta: { id: "b2", version: 1 }, id: "b2", name: "Web", order: 200 },
  { __meta: { id: "b3", version: 1 }, id: "b3", name: "Mobile", order: 300 },
];

const bucket = (id: string, board: string, name: string, order: number, color?: string): Row => ({
  __meta: { id, version: 1 },
  id,
  board_id: board,
  name,
  order,
  ...(color ? { color } : {}),
});

const BUCKETS = (): Row[] => [
  bucket("backlog", "b1", "Backlog", 100, "muted"),
  bucket("ready", "b1", "Ready", 200, "info"),
  bucket("progress", "b1", "In progress", 300, "accent"),
  bucket("review", "b1", "Review", 400, "warning"),
  bucket("done", "b1", "Done", 500, "success"),
  bucket("todo2", "b2", "To do", 100),
  bucket("doing2", "b2", "Doing", 200),
  bucket("later3", "b3", "Later", 100),
];

const ticket = (
  id: string,
  bucketId: string,
  order: number,
  title: string,
  extra: Record<string, unknown> = {},
  board = "b1",
): Row => ({
  __meta: { id, version: 1 },
  board_id: board,
  bucket_id: bucketId,
  order,
  key: id.toUpperCase(),
  title,
  priority: "normal",
  tags: [],
  ...extra,
});

const TICKETS = (): Row[] => [
  ticket("t1", "backlog", 100, "Saved filters per user", {
    body: "Blocked until the related change is merged.",
    priority: "high",
    tags: ["ux", "api", "docs", "mobile", "qa", "infra"],
    assignees: ["Ana Babić", "Marko Marković"],
  }),
  ticket("t2", "backlog", 200, "Export the current view", { due: "2020-01-02" }),
  ticket("t3", "backlog", 300, "Keyboard shortcuts"),
  ticket("t4", "progress", 100, "Pinned columns jump"),
  ticket("t5", "progress", 200, "Filter sheet range slider"),
  ticket("t6", "review", 100, "Calendar agenda empty day"),
  ticket("w1", "todo2", 100, "A web ticket", {}, "b2"),
];

const KANBAN = {
  bucket_collection: "buckets",
  bucket_filter_field: "board_id",
  bucket_order_field: "order",
  bucket_label_field: "name",
  bucket_color_field: "color",
  ticket_board_field: "board_id",
  ticket_bucket_field: "bucket_id",
  ticket_order_field: "order",
  card: {
    title_field: "title",
    body_field: "body",
    priority_field: "priority",
    tags_field: "tags",
    due_field: "due",
    assignees_field: "assignees",
    footer_fields: ["key"],
  },
};

function server(
  opts: {
    kanban?: Record<string, unknown>;
    tickets?: Row[];
    onMutate?: MutateHook;
    mutate?: boolean;
    /** The tickets view's columns (`describe.view.columns`). */
    columns?: Record<string, unknown>[];
  } = {},
) {
  const tickets = opts.tickets ?? TICKETS();
  const buckets = BUCKETS();
  const s = fakeServer(
    {
      tickets: {
        rows: tickets,
        describe: describeOf(
          "tickets",
          {
            board_id: { type: "lookup", lookup: { collection: "boards", label_field: "name" } },
            bucket_id: { type: "lookup", lookup: { collection: "buckets", label_field: "name" } },
            order: { type: "integer" },
            key: { type: "string" },
            title: { type: "string" },
            body: { type: "text" },
            priority: { type: "enum", values: ["low", "normal", "high", "urgent"] },
            tags: { type: "string_array" },
            due: { type: "date" },
            assignees: { type: "string_array" },
          },
          {
            available_renderers: ["kanban", "table", "cards"],
            default_renderer: "kanban",
            columns: opts.columns ?? [{ field: "key" }, { field: "title" }, { field: "priority" }],
            search: { fields: ["title", "body", "key"], case_insensitive: true },
            card_options: { title_field: "title", subtitle_field: "key" },
            kanban_options: { ...KANBAN, ...opts.kanban },
          },
          { mutate: opts.mutate ?? true },
        ),
      },
      boards: {
        rows: BOARDS,
        describe: describeOf(
          "boards",
          { id: { type: "string" }, name: { type: "string" }, order: { type: "integer" } },
          {
            columns: [{ field: "name" }],
          },
        ),
      },
      buckets: {
        rows: buckets,
        describe: describeOf(
          "buckets",
          {
            id: { type: "string" },
            board_id: { type: "string" },
            name: { type: "string" },
            order: { type: "integer" },
            color: { type: "string" },
          },
          { columns: [{ field: "name" }] },
          { mutate: true },
        ),
      },
    },
    opts.onMutate ? { onMutate: opts.onMutate } : {},
  );
  return { ...s, tickets, buckets };
}

type Server = ReturnType<typeof server>;

async function open(s: Server, initialParams: Record<string, string> = {}, cards = 6) {
  const r = await renderServer(
    <UdcDataView collection="tickets" initialParams={initialParams} />,
    s,
    { renderers: RENDERERS },
  );
  await screen.findByText(`Showing ${cards} of ${cards}`);
  return r;
}

const column = (name: string) => screen.getByTestId(`kanban-column:${name}`);
const columnNames = () => screen.getAllByTestId("kanban-column-name").map((n) => n.props.children);
const cardIds = (name: string) =>
  within(column(name))
    .queryAllByTestId(/^kanban-card:/)
    .map((c) => String(c.props.testID).slice("kanban-card:".length));
const mutates = (s: Server) => s.calls.filter((c) => c.action === "mutate").map((c) => c.body);
const press = async (el: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => {
    fireEvent.press(el);
  });
};
const cardPress = (id: string) =>
  within(screen.getByTestId(`kanban-card:${id}`)).getByTestId("kanban-card-press");

/**
 * The layout the board reads a finger by: the pane (400 dp: columns of 340, a step of 350), each
 * column's card list 48 dp under its top, and the cards' frames (80 dp tall, 8 apart).
 */
async function lay(width = 400) {
  await act(async () => {
    fireEvent(screen.getByTestId("kanban"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 700 } },
    });
  });
  await act(async () => {
    for (const col of screen.getAllByTestId(/^kanban-column:/)) {
      fireEvent(within(col).getByTestId("kanban-column-cards"), "layout", {
        nativeEvent: { layout: { x: 0, y: 48, width: 340, height: 500 } },
      });
      within(col)
        .queryAllByTestId(/^kanban-card:/)
        .forEach((card, i) => {
          fireEvent(card, "layout", {
            nativeEvent: { layout: { x: 8, y: i * 88, width: 324, height: 80 } },
          });
        });
    }
  });
}

/** Scroll the board sideways to `x` (what a swipe or the edge scroll leaves). */
async function scrollBoard(x: number) {
  await act(async () => {
    fireEvent.scroll(screen.getByTestId("kanban-scroll"), {
      nativeEvent: {
        contentOffset: { x, y: 0 },
        contentSize: { width: 2000, height: 700 },
        layoutMeasurement: { width: 400, height: 700 },
      },
    });
  });
}

const at = (x: number, y: number) => ({
  nativeEvent: { pageX: x, pageY: y, locationX: 20, locationY: 20 },
});

/** Long-press a card, then move the finger through `points` and let go: a real drag's events. */
async function drag(id: string, points: [number, number][], release = true) {
  const board = screen.getByTestId("kanban-board");
  const [x0, y0] = points[0] ?? [0, 0];
  await act(async () => {
    fireEvent(cardPress(id), "longPress", at(x0, y0));
  });
  // The first move: the board asks for the touch in the capture phase and takes it.
  expect(board.props.onMoveShouldSetResponderCapture()).toBe(true);
  await act(async () => {
    fireEvent(board, "responderGrant", at(x0, y0));
    fireEvent(cardPress(id), "pressOut", at(x0, y0));
  });
  for (const [x, y] of points.slice(1)) {
    await act(async () => {
      fireEvent(board, "responderMove", at(x, y));
    });
  }
  if (release) {
    await act(async () => {
      fireEvent(board, "responderRelease", at(0, 0));
    });
  }
}

/** The y of a finger over slot `slot` of a column whose cards were laid out by `lay`. */
const slotFinger = (slot: number) => 12 + 48 + slot * 88 - 4;

describe("the board", () => {
  it("opens on the first board: its 5 columns in order, the seeded counts, the switcher", async () => {
    const s = server();
    await open(s);
    expect(columnNames()).toEqual(["Backlog", "Ready", "In progress", "Review", "Done"]);
    const count = (name: string) =>
      within(column(name)).getByTestId("kanban-column-count").props.children;
    expect(count("Backlog")).toBe("3");
    expect(count("Ready")).toBe("0");
    expect(count("In progress")).toBe("2");
    expect(count("Review")).toBe("1");
    expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]);
    expect(within(column("Ready")).getByTestId("kanban-empty-column")).toBeOnTheScreen();
    expect(await screen.findByTestId("board-switcher-value")).toHaveTextContent("Product roadmap");
    // No paging on the board: the footer counts the board's cards.
    expect(screen.queryByTestId("pager")).toBeNull();
  });

  it("columns are 85 % of a phone's pane; a tablet fits several of min_width_px", async () => {
    const s = server();
    await open(s);
    await lay(400);
    expect(StyleSheet.flatten(column("Backlog").props.style).width).toBe(340);
    // Six snapping positions (five columns and "+ Add bucket"), the first one current.
    expect(screen.getAllByTestId(/^kanban-page-dot/)).toHaveLength(6);
    expect(screen.getByTestId("kanban-scroll").props.snapToInterval).toBe(350);
    await lay(1000);
    // (1000 − 24 + 10) / (280 + 10) → 3 columns of (976 − 20) / 3.
    expect(StyleSheet.flatten(column("Backlog").props.style).width).toBe(318);
    expect(screen.getAllByTestId(/^kanban-page-dot/)).toHaveLength(4);
  });

  it("the page indicator follows the board's scroll", async () => {
    await open(server());
    await lay(400);
    await scrollBoard(700);
    const dots = screen.getAllByTestId(/^kanban-page-dot/);
    expect(dots.map((d) => d.props.testID).indexOf("kanban-page-dot-active")).toBe(2);
    expect(screen.getByTestId("kanban-pages").props.accessibilityLabel).toBe("Column 3 of 6");
  });

  it("draws a card's options: tags then +N, the footer, the overdue date, initials, the tone", async () => {
    await open(
      server({ kanban: { cards: { tags_max_visible: 4, title_lines: 2, body_lines: 1 } } }),
    );
    const t1 = screen.getByTestId("kanban-card:t1");
    expect(within(t1).getByTestId("kanban-card-title").props.numberOfLines).toBe(2);
    expect(within(t1).getByTestId("kanban-card-body").props.numberOfLines).toBe(1);
    expect(within(t1).getByTestId("kanban-card-tags-more")).toHaveTextContent("+2");
    expect(within(t1).getByTestId("kanban-card-footer")).toHaveTextContent("T1");
    expect(within(t1).getByTestId("kanban-card-assignees")).toHaveTextContent("ABMM");
    // `high` is the third of four values: the warning tone, also the left border.
    expect(within(t1).getByTestId("kanban-card-priority-warning")).toHaveTextContent("high");
    expect(StyleSheet.flatten(t1.props.style).borderLeftWidth).toBe(3);
    const t2 = screen.getByTestId("kanban-card:t2");
    expect(within(t2).getByTestId("kanban-card-due-overdue")).toBeOnTheScreen();
  });

  it("a scalar tags_field is one tag; tags_color: field takes the badge's tone; body_icon before the body", async () => {
    await open(
      server({
        kanban: {
          card: {
            ...KANBAN.card,
            tags_field: "priority",
            tags_color: "field",
            body_icon: "building-2",
          },
        },
        columns: [
          { field: "title" },
          { field: "priority", render: "badge", render_options: { map: { high: "danger" } } },
        ],
      }),
    );
    const t1 = screen.getByTestId("kanban-card:t1");
    const high = within(t1).getByTestId("kanban-card-tag:high");
    const fill = StyleSheet.flatten(high.props.style);
    expect(fill.backgroundColor).toBe(toneFill(lightTheme, "danger").bg);
    expect(fill.borderWidth).toBe(0);
    // Hidden from a screen reader (the web's aria-hidden), so asked for with the hidden ones.
    const hidden = { includeHiddenElements: true };
    expect(within(t1).getByTestId("kanban-card-body-icon", hidden)).toBeTruthy();
    expect(within(t1).queryByTestId("kanban-card-body-icon")).toBeNull();
    // Not in the map: muted, the muted fill (as the native badge).
    const normal = within(screen.getByTestId("kanban-card:t2")).getByTestId(
      "kanban-card-tag:normal",
    );
    expect(StyleSheet.flatten(normal.props.style).backgroundColor).toBe(lightTheme.colors.muted);
    // No body: no icon.
    expect(
      within(screen.getByTestId("kanban-card:t2")).queryByTestId("kanban-card-body-icon", hidden),
    ).toBeNull();
  });

  it("without the new options: grey bordered tags, a text-only body", async () => {
    await open(server());
    const t1 = screen.getByTestId("kanban-card:t1");
    const ux = StyleSheet.flatten(within(t1).getByTestId("kanban-card-tag:ux").props.style);
    expect(ux.backgroundColor).toBe(lightTheme.colors.muted);
    expect(ux.borderColor).toBe(lightTheme.colors.border);
    expect(
      within(t1).queryByTestId("kanban-card-body-icon", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("density compact, no left border, body_lines 0", async () => {
    await open(
      server({
        kanban: { cards: { density: "compact", show_priority_left_border: false, body_lines: 0 } },
      }),
    );
    const t1 = screen.getByTestId("kanban-card:t1");
    expect(StyleSheet.flatten(t1.props.style).borderLeftWidth).toBeUndefined();
    expect(within(t1).queryByTestId("kanban-card-body")).toBeNull();
  });

  it("name_overflow: a column name on one line by default", async () => {
    await open(server());
    for (const n of screen.getAllByTestId("kanban-column-name"))
      expect(n.props.numberOfLines).toBe(1);
  });

  it("name_overflow: wrap gives a name two lines; count_style changes nothing on the phone", async () => {
    await open(server({ kanban: { buckets: { name_overflow: "wrap", count_style: "plain" } } }));
    for (const n of screen.getAllByTestId("kanban-column-name"))
      expect(n.props.numberOfLines).toBe(2);
    // The phone's count is muted text already: plain and pill draw it alike.
    expect(screen.getAllByTestId("kanban-column-count").length).toBeGreaterThan(0);
  });

  it("K4: every column head draws its colour dot by default", async () => {
    await open(server());
    expect(screen.getAllByTestId("kanban-column-dot")).toHaveLength(
      screen.getAllByTestId("kanban-column-name").length,
    );
  });

  it("K4: buckets.show_color_dot: false draws no column dot", async () => {
    await open(server({ kanban: { buckets: { show_color_dot: false } } }));
    expect(screen.getAllByTestId("kanban-column-name").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("kanban-column-dot")).toBeNull();
  });

  it("show_count off; past max_visible_tickets a column says Show N more", async () => {
    await open(server({ kanban: { buckets: { max_visible_tickets: 2, show_count: false } } }));
    expect(screen.queryByTestId("kanban-column-count")).toBeNull();
    expect(cardIds("Backlog")).toEqual(["t1", "t2"]);
    const more = within(column("Backlog")).getByTestId("kanban-show-more");
    expect(more).toHaveTextContent("Show 1 more");
    await press(more);
    expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]);
  });
});

describe("drag: the gesture-to-plan wiring", () => {
  it("a drop on the card's own slot sends nothing", async () => {
    const s = server();
    await open(s);
    await lay();
    await drag("t1", [
      [100, slotFinger(0)],
      [110, slotFinger(0) + 10],
    ]);
    expect(screen.queryByTestId("kanban-lifted-card")).toBeNull();
    expect(mutates(s)).toEqual([]);
    expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]);
  });

  it("lifts the card, shows the drop slot, and drops it at the top of In progress", async () => {
    const s = server();
    await open(s);
    await lay();
    await scrollBoard(700);
    await drag(
      "t1",
      [
        [100, slotFinger(0)],
        [200, slotFinger(0)],
      ],
      false,
    );
    expect(screen.getByTestId("kanban-lifted-card")).toBeOnTheScreen();
    expect(within(column("In progress")).getByTestId("kanban-drop-slot")).toBeOnTheScreen();
    expect(within(column("Backlog")).queryByTestId("kanban-drop-slot")).toBeNull();
    // The lists hold still under the finger.
    expect(screen.getByTestId("kanban-scroll").props.scrollEnabled).toBe(false);
    await act(async () => {
      fireEvent(screen.getByTestId("kanban-board"), "responderRelease", at(200, slotFinger(0)));
    });
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]).toEqual({
      collection: "tickets",
      op: "update",
      id: "t1",
      row: { bucket_id: "progress", order: orderBetween(null, 100) },
      expected_version: 1,
    });
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t1", "t4", "t5"]));
    expect(cardIds("Backlog")).toEqual(["t2", "t3"]);
  });

  it("between two cards: the order between its neighbours", async () => {
    const s = server();
    await open(s);
    await lay();
    await scrollBoard(700);
    await drag("t3", [
      [100, slotFinger(2)],
      [200, slotFinger(1)],
    ]);
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]?.row).toEqual({ bucket_id: "progress", order: 150 });
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t4", "t3", "t5"]));
  });

  it("into an empty column", async () => {
    const s = server();
    await open(s);
    await lay();
    await scrollBoard(350);
    await drag("t2", [
      [100, slotFinger(1)],
      [150, slotFinger(0) + 30],
    ]);
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]?.row).toEqual({ bucket_id: "ready", order: orderBetween(null, null) });
    await waitFor(() => expect(cardIds("Ready")).toEqual(["t2"]));
  });

  it("within its own column: below the next card", async () => {
    const s = server();
    await open(s);
    await lay();
    // t1 still takes 0–80 of the column (it is drawn faded where it was): past t2's middle.
    await drag("t1", [
      [100, slotFinger(0)],
      [100, slotFinger(2)],
    ]);
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    // Without t1 the column is t2 (200), t3 (300): slot 1 sits between them.
    expect(mutates(s)[0]?.row).toEqual({ order: 250 });
  });

  it("a long-press let go without moving is no drag", async () => {
    const s = server();
    await open(s);
    await lay();
    await act(async () => {
      fireEvent(cardPress("t1"), "longPress", at(100, 80));
    });
    expect(screen.getByTestId("kanban-lifted-card")).toBeOnTheScreen();
    await act(async () => {
      fireEvent(cardPress("t1"), "pressOut", at(100, 80));
    });
    expect(screen.queryByTestId("kanban-lifted-card")).toBeNull();
    expect(screen.getByTestId("kanban-board").props.onMoveShouldSetResponderCapture()).toBe(false);
    expect(mutates(s)).toEqual([]);
  });

  it("resting at the screen's right edge turns the board one column, and again", async () => {
    jest.useFakeTimers();
    try {
      const s = server();
      await open(s);
      await lay();
      await drag(
        "t1",
        [
          [100, slotFinger(0)],
          [395, slotFinger(0)],
        ],
        false,
      );
      const active = () =>
        screen
          .getAllByTestId(/^kanban-page-dot/)
          .map((d) => d.props.testID)
          .indexOf("kanban-page-dot-active");
      expect(active()).toBe(0);
      await act(async () => {
        jest.advanceTimersByTime(EDGE_DWELL_MS + 10);
      });
      expect(active()).toBe(1);
      await act(async () => {
        jest.advanceTimersByTime(EDGE_DWELL_MS + 10);
      });
      expect(active()).toBe(2);
      // Scrolled by two columns, the finger at the edge is over the next one peeking: Review.
      expect(within(column("Review")).getByTestId("kanban-drop-slot")).toBeOnTheScreen();
      // Back from the edge: the board stops turning.
      await act(async () => {
        fireEvent(screen.getByTestId("kanban-board"), "responderMove", at(200, slotFinger(0)));
        jest.advanceTimersByTime(EDGE_DWELL_MS * 3);
      });
      expect(active()).toBe(2);
      await act(async () => {
        fireEvent(screen.getByTestId("kanban-board"), "responderRelease", at(200, slotFinger(0)));
      });
      await act(async () => {
        jest.runOnlyPendingTimers();
      });
      expect(mutates(s)[0]?.row).toEqual({ bucket_id: "progress", order: orderBetween(null, 100) });
    } finally {
      jest.useRealTimers();
    }
  });

  it("a collision reindexes the bucket, then moves between the renumbered neighbours", async () => {
    const tickets = TICKETS().map((t) => (t.__meta.id === "t5" ? { ...t, order: 101 } : t));
    const s = server({ tickets });
    await open(s);
    await lay();
    await scrollBoard(700);
    await drag("t1", [
      [100, slotFinger(0)],
      [200, slotFinger(1)],
    ]);
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    const reindex = s.calls.find((c) => c.action === "reindex");
    expect(reindex?.body).toEqual({
      collection: "tickets",
      scope: { bucket_id: "progress" },
      order_field: "order",
    });
    expect(mutates(s)[0]).toMatchObject({
      id: "t1",
      row: { bucket_id: "progress", order: 150 },
      expected_version: 1,
    });
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t4", "t1", "t5"]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a conflict is a toast, and the card goes back", async () => {
    const s = server({
      onMutate: () => ({ code: "version_conflict", message: "version mismatch" }),
    });
    await open(s);
    await lay();
    await scrollBoard(700);
    await drag("t1", [
      [100, slotFinger(0)],
      [200, slotFinger(0)],
    ]);
    expect(await screen.findByText(/Someone else moved this card/)).toBeOnTheScreen();
    await waitFor(() => expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]));
  });

  it("a column header lifts the column; dropped over In progress it lands there", async () => {
    const s = server();
    await open(s);
    await lay();
    const header = within(column("Backlog")).getByTestId("kanban-column-header");
    const board = screen.getByTestId("kanban-board");
    await act(async () => {
      fireEvent(header, "longPress", at(100, 30));
    });
    await act(async () => {
      fireEvent(board, "responderGrant", at(100, 30));
      fireEvent(header, "pressOut", at(100, 30));
    });
    await scrollBoard(700);
    await act(async () => {
      fireEvent(board, "responderMove", at(200, 30));
    });
    expect(screen.getByTestId("kanban-column-slot")).toBeOnTheScreen();
    await act(async () => {
      fireEvent(board, "responderRelease", at(0, 0));
    });
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    // Backlog after In progress: between In progress (300) and Review (400).
    expect(mutates(s)[0]).toMatchObject({
      collection: "buckets",
      id: "backlog",
      row: { order: 350 },
    });
    await waitFor(() =>
      expect(columnNames()).toEqual(["Ready", "In progress", "Backlog", "Review", "Done"]),
    );
  });
});

describe("Move to…", () => {
  async function moveTo(id: string, columnName: string, position: string) {
    await press(within(screen.getByTestId(`kanban-card:${id}`)).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-move"));
    expect(screen.getByTestId("move-to-sheet")).toBeOnTheScreen();
    await press(screen.getByTestId(`move-to-column:${columnName}`));
    await press(screen.getByTestId(position));
  }

  it("the first Backlog card to the top of In progress", async () => {
    const s = server();
    await open(s);
    await moveTo("t1", "In progress", "move-to-top");
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]?.row).toEqual({ bucket_id: "progress", order: orderBetween(null, 100) });
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t1", "t4", "t5"]));
  });

  it("before a card, and to the bottom", async () => {
    const s = server();
    await open(s);
    await moveTo("t1", "In progress", "move-to-before-1");
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t4", "t1", "t5"]));
    await moveTo("t2", "Review", "move-to-bottom");
    await waitFor(() => expect(cardIds("Review")).toEqual(["t6", "t2"]));
    expect(mutates(s).map((m) => m.row)).toEqual([
      { bucket_id: "progress", order: 150 },
      { bucket_id: "review", order: 200 },
    ]);
  });

  it("its own slot reads Here now and cannot be picked", async () => {
    const s = server();
    await open(s);
    await press(within(screen.getByTestId("kanban-card:t2")).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-move"));
    // Backlog is chosen first (its own column); t2 sits in slot 1, "before t3".
    expect(screen.getByTestId("move-to-before-1")).toBeDisabled();
    expect(screen.getByTestId("move-to-before-1")).toHaveTextContent(/Here now/);
    expect(screen.getByTestId("move-to-top")).not.toBeDisabled();
  });

  it("is the card's accessibility action too", async () => {
    await open(server());
    await act(async () => {
      fireEvent(cardPress("t1"), "accessibilityAction", { nativeEvent: { actionName: "move" } });
    });
    expect(screen.getByTestId("move-to-sheet")).toBeOnTheScreen();
  });
});

describe("quick-add and buckets", () => {
  it("quick-adds at the bottom of Review with order last + 100", async () => {
    const s = server();
    await open(s);
    await lay();
    await press(within(column("Review")).getByTestId("kanban-add-bottom"));
    // The board turns to the column whose field opened (a focused field scrolls it off its snap).
    const dots = screen.getAllByTestId(/^kanban-page-dot/).map((d) => d.props.testID);
    expect(dots.indexOf("kanban-page-dot-active")).toBe(3);
    const input = within(column("Review")).getByTestId("kanban-add-input-bottom");
    await act(async () => {
      fireEvent.changeText(input, "Phone quick add");
    });
    await act(async () => {
      fireEvent(input, "submitEditing");
    });
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(mutates(s)[0]).toEqual({
      collection: "tickets",
      op: "insert",
      row: { title: "Phone quick add", board_id: "b1", bucket_id: "review", order: 200 },
    });
    await waitFor(() => expect(cardIds("Review")).toEqual(["t6", "new-1"]));
    expect(screen.queryByTestId("kanban-pending-card")).toBeNull();
  });

  it("renames a bucket and adds one after the last", async () => {
    const s = server();
    await open(s);
    await press(within(column("Ready")).getByTestId("kanban-column-menu"));
    await press(screen.getByTestId("kanban-bucket-rename"));
    const input = within(column("Ready")).getByTestId("kanban-rename-input");
    await act(async () => {
      fireEvent.changeText(input, "Up next");
    });
    await act(async () => {
      fireEvent(input, "submitEditing");
    });
    await waitFor(() => expect(column("Up next")).toBeOnTheScreen());
    expect(mutates(s)[0]).toEqual({
      collection: "buckets",
      op: "update",
      id: "ready",
      row: { name: "Up next" },
      expected_version: 1,
    });

    await press(screen.getByTestId("kanban-add-bucket"));
    const add = screen.getByTestId("kanban-add-bucket-input");
    await act(async () => {
      fireEvent.changeText(add, "Blocked");
    });
    await act(async () => {
      fireEvent(screen.getByTestId("kanban-add-bucket-input"), "submitEditing");
    });
    await waitFor(() => expect(columnNames()).toHaveLength(6));
    expect(columnNames().at(-1)).toBe("Blocked");
    expect(mutates(s)[1]).toEqual({
      collection: "buckets",
      op: "insert",
      row: { name: "Blocked", board_id: "b1", order: 600 },
    });
  });

  it("deletes an empty bucket; a bucket with cards cannot be deleted", async () => {
    const s = server();
    await open(s);
    await press(within(column("Backlog")).getByTestId("kanban-column-menu"));
    expect(screen.getByTestId("kanban-bucket-delete")).toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-delete")).toHaveTextContent(
      "Only an empty bucket can be deleted",
    );
    await act(async () => {
      fireEvent(screen.getByTestId("kanban-bucket"), "requestClose");
    });
    await press(within(column("Done")).getByTestId("kanban-column-menu"));
    await press(screen.getByTestId("kanban-bucket-delete"));
    await waitFor(() =>
      expect(columnNames()).toEqual(["Backlog", "Ready", "In progress", "Review"]),
    );
    expect(mutates(s)).toEqual([
      { collection: "buckets", op: "delete", id: "done", expected_version: 1 },
    ]);
  });

  it("Move left / right reorders the columns", async () => {
    const s = server();
    await open(s);
    await press(within(column("Review")).getByTestId("kanban-column-menu"));
    expect(screen.getByTestId("kanban-bucket-right")).not.toBeDisabled();
    await press(screen.getByTestId("kanban-bucket-left"));
    await waitFor(() =>
      expect(columnNames()).toEqual(["Backlog", "Ready", "Review", "In progress", "Done"]),
    );
    expect(mutates(s)[0]).toMatchObject({
      collection: "buckets",
      id: "review",
      row: { order: 250 },
    });
    await press(within(column("Backlog")).getByTestId("kanban-column-menu"));
    expect(screen.getByTestId("kanban-bucket-left")).toBeDisabled();
  });

  it("fixed columns (tasks): no add bucket, no reorder; cards still add and move", async () => {
    const s = server({
      kanban: { board: { extendable_with_buckets: false, buckets_sortable: false } },
    });
    await open(s);
    expect(screen.queryByTestId("kanban-add-bucket")).toBeNull();
    await press(within(column("Backlog")).getByTestId("kanban-column-menu"));
    expect(screen.queryByTestId("kanban-bucket-left")).toBeNull();
    expect(screen.queryByTestId("kanban-bucket-right")).toBeNull();
    // A header long-press lifts nothing.
    expect(
      within(column("Backlog")).getByTestId("kanban-column-header").props.onLongPress,
    ).toBeUndefined();
    expect(within(column("Backlog")).getByTestId("kanban-add-bottom")).toBeOnTheScreen();
  });

  it("read_only turns every write off: no add, no menus, no Move to…, no drag", async () => {
    const s = server({ kanban: { permissions: { read_only: true } } });
    await open(s);
    expect(screen.queryByTestId("kanban-add-bottom")).toBeNull();
    expect(screen.queryByTestId("kanban-add-bucket")).toBeNull();
    expect(screen.queryByTestId("kanban-column-menu")).toBeNull();
    expect(cardPress("t1").props.onLongPress).toBeUndefined();
    await press(within(screen.getByTestId("kanban-card:t1")).getByTestId("kanban-card-menu"));
    expect(screen.getByTestId("kanban-card-actions-details")).toBeOnTheScreen();
    expect(screen.queryByTestId("kanban-card-actions-move")).toBeNull();
  });
});

describe("boards, search, detail, tabs", () => {
  it("switches boards with the switcher", async () => {
    const s = server();
    await open(s);
    await press(await screen.findByTestId("board-switcher"));
    await press(screen.getByTestId("board-picker-option-b2"));
    await waitFor(() => expect(columnNames()).toEqual(["To do", "Doing"]));
    expect(screen.getByTestId("board-switcher-value")).toHaveTextContent("Web");
    expect(cardIds("To do")).toEqual(["w1"]);
  });

  it("opens the board named in `board`", async () => {
    await renderServer(
      <UdcDataView collection="tickets" initialParams={{ board: "b3" }} />,
      server(),
      { renderers: RENDERERS },
    );
    await waitFor(() => expect(columnNames()).toEqual(["Later"]));
    expect(await screen.findByTestId("board-switcher-value")).toHaveTextContent("Mobile");
  });

  it("search narrows the cards on the board; the count says so", async () => {
    await open(server());
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("search-input"), "export");
    });
    await screen.findByText("Showing 1 of 6");
    expect(screen.getAllByTestId(/^kanban-card:/)).toHaveLength(1);
    expect(cardIds("Backlog")).toEqual(["t2"]);
  });

  it("a card tap opens the read-only detail, ids by their names", async () => {
    await open(server());
    await press(cardPress("t1"));
    const detail = screen.getByTestId("kanban-detail");
    expect(within(detail).getByTestId("kanban-detail-body")).toHaveTextContent(
      "Blocked until the related change is merged.",
    );
    expect(within(detail).getByTestId("kanban-detail-priority")).toHaveTextContent(/high$/);
    await waitFor(() =>
      expect(within(detail).getByTestId("kanban-detail-bucket_id")).toHaveTextContent(/Backlog$/),
    );
    expect(within(detail).getByTestId("kanban-detail-board_id")).toHaveTextContent(
      /Product roadmap$/,
    );
    expect(within(detail).queryByTestId(/^editor-/)).toBeNull();
  });

  it("the table and cards tabs still work on tickets", async () => {
    await open(server());
    await press(screen.getByTestId("tab-table"));
    await waitFor(() => expect(screen.getAllByTestId("row").length).toBe(7));
    await press(screen.getByTestId("tab-cards"));
    await waitFor(() => expect(screen.getAllByTestId("card").length).toBe(7));
    await press(screen.getByTestId("tab-kanban"));
    await waitFor(() => expect(screen.getAllByTestId(/^kanban-column:/)).toHaveLength(5));
  });
});

describe("AllRowsStatus", () => {
  it("a bar while the pages load, the notice when the cap cut the rows", async () => {
    const base = {
      rows: [] as Row[],
      total: 12000,
      isLoading: false,
      isFetching: true,
      error: null,
      refetch: async () => undefined,
      capped: false,
      progress: { loaded: 3000, total: 12000 },
      fetchedAt: null,
      stale: false,
    };
    await renderServer(<AllRowsStatus result={base} />, server(), { renderers: RENDERERS });
    expect(screen.getByTestId("all-rows-progress").props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 25,
    });
    expect(screen.queryByTestId("all-rows-capped")).toBeNull();
  });

  it("the capped notice says how many of how many", async () => {
    const rows = TICKETS();
    await renderServer(
      <AllRowsStatus
        result={{
          rows,
          total: 12000,
          isLoading: false,
          isFetching: false,
          error: null,
          refetch: async () => undefined,
          capped: true,
          progress: null,
          fetchedAt: null,
          stale: false,
        }}
      />,
      server(),
      { renderers: RENDERERS },
    );
    expect(screen.queryByTestId("all-rows-progress")).toBeNull();
    expect(screen.getByTestId("all-rows-capped")).toHaveTextContent(/7.*12,000/);
  });
});

describe("the host's kanban prop (beforeMove, canDrop, onCardOpen) and buckets_editable", () => {
  async function openWith(s: Server, kanban: KanbanHostOptions) {
    await renderServer(<UdcDataView collection="tickets" kanban={kanban} />, s, {
      renderers: RENDERERS,
    });
    await screen.findByText("Showing 6 of 6");
  }
  async function moveTo(id: string, columnName: string, position: string) {
    await press(within(screen.getByTestId(`kanban-card:${id}`)).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-move"));
    await press(screen.getByTestId(`move-to-column:${columnName}`));
    await press(screen.getByTestId(position));
  }
  const ticketLists = (s: Server) =>
    s.calls.filter((c) => c.action === "list" && c.body.collection === "tickets").length;

  it("Move to…: beforeMove is asked once with both buckets and the patch; its patch is sent", async () => {
    const s = server();
    const beforeMove = jest.fn(
      (_m: KanbanMove): KanbanMoveAnswer => ({ bucket_id: "progress", stage: 2 }),
    );
    await openWith(s, { beforeMove });
    await moveTo("t1", "In progress", "move-to-top");
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
    expect(beforeMove).toHaveBeenCalledTimes(1);
    const order = orderBetween(null, 100);
    expect(beforeMove.mock.calls[0]?.[0]).toMatchObject({
      fromBucket: "backlog",
      toBucket: "progress",
      fromLane: null,
      toLane: null,
      order,
      patch: { bucket_id: "progress", order },
      row: { __meta: { id: "t1" } },
    });
    expect(mutates(s)[0]).toEqual({
      collection: "tickets",
      op: "update",
      id: "t1",
      row: { bucket_id: "progress", stage: 2 },
      expected_version: 1,
    });
  });

  it("false sends nothing and the card is back", async () => {
    const s = server();
    await openWith(s, { beforeMove: () => false });
    await moveTo("t1", "In progress", "move-to-top");
    await waitFor(() => expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]));
    expect(cardIds("In progress")).toEqual(["t4", "t5"]);
    expect(mutates(s)).toHaveLength(0);
  });

  it('"handled" sends nothing and lists the cards again', async () => {
    const s = server();
    await openWith(s, { beforeMove: async () => "handled" as const });
    const before = ticketLists(s);
    await moveTo("t1", "In progress", "move-to-top");
    await waitFor(() => expect(ticketLists(s)).toBeGreaterThan(before));
    expect(mutates(s)).toHaveLength(0);
  });

  it("while the answer is pending the card stays where it was moved; a rejection is a failed move", async () => {
    const s = server();
    let answer: (e: Error) => void = () => {};
    await openWith(s, {
      beforeMove: () => new Promise<KanbanMoveAnswer>((_ok, no) => (answer = no)),
    });
    await moveTo("t1", "In progress", "move-to-top");
    await waitFor(() => expect(cardIds("In progress")).toEqual(["t1", "t4", "t5"]));
    await act(async () => answer(new Error("not now")));
    expect(await screen.findByText(/not now/)).toBeOnTheScreen();
    await waitFor(() => expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]));
    expect(mutates(s)).toHaveLength(0);
  });

  it('pendingMove "origin": Move to… leaves the card in its column until beforeMove answers', async () => {
    const s = server();
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    await openWith(s, {
      pendingMove: "origin",
      beforeMove: () => new Promise<KanbanMoveAnswer>((ok) => (answer = ok)),
    });
    await moveTo("t1", "In progress", "move-to-top");
    await act(async () => {});
    expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]);
    expect(cardIds("In progress")).toEqual(["t4", "t5"]);
    expect(mutates(s)).toHaveLength(0);
    await act(async () => answer({ bucket_id: "progress", order: 1 }));
    await waitFor(() => expect(mutates(s)).toHaveLength(1));
  });

  it('pendingMove "origin": false leaves the board as it was', async () => {
    const s = server();
    let answer: (a: KanbanMoveAnswer) => void = () => {};
    await openWith(s, {
      pendingMove: "origin",
      beforeMove: () => new Promise<KanbanMoveAnswer>((ok) => (answer = ok)),
    });
    await moveTo("t1", "In progress", "move-to-top");
    await act(async () => answer(false));
    expect(cardIds("Backlog")).toEqual(["t1", "t2", "t3"]);
    expect(cardIds("In progress")).toEqual(["t4", "t5"]);
    expect(mutates(s)).toHaveLength(0);
  });

  it('canDrop "warn" is allowed: the column is offered by Move to…', async () => {
    await openWith(server(), {
      canDrop: (_r, t) => (t.bucket === "review" ? "warn" : t.bucket !== "done"),
    });
    await press(within(screen.getByTestId("kanban-card:t1")).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-move"));
    expect(screen.getByTestId("move-to-column:Review")).toBeOnTheScreen();
    expect(screen.queryByTestId("move-to-column:Done")).toBeNull();
  });

  it("canDrop: a refused column is not offered by Move to…", async () => {
    const canDrop = jest.fn((_r: Row, t: { bucket: string }) => t.bucket !== "review");
    await openWith(server(), { canDrop });
    await press(within(screen.getByTestId("kanban-card:t1")).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-move"));
    expect(screen.getByTestId("move-to-column:In progress")).toBeOnTheScreen();
    expect(screen.getByTestId("move-to-column:Backlog")).toBeOnTheScreen();
    expect(screen.queryByTestId("move-to-column:Review")).toBeNull();
    // Asked for every other bucket, never the card's own.
    expect(canDrop.mock.calls.map((c) => c[1])).toEqual(
      ["ready", "progress", "review", "done"].map((bucket) => ({ bucket, lane: null })),
    );
  });

  it("canDrop: a refused column is dimmed while a card is lifted and takes no drop", async () => {
    const s = server();
    const beforeMove = jest.fn(() => ({}));
    await openWith(s, { canDrop: (_r, t) => t.bucket !== "progress", beforeMove });
    await lay();
    await scrollBoard(700);
    await drag(
      "t1",
      [
        [100, slotFinger(0)],
        [200, slotFinger(0)],
      ],
      false,
    );
    expect(StyleSheet.flatten(column("In progress").props.style).opacity).toBe(0.45);
    expect(StyleSheet.flatten(column("Backlog").props.style).opacity).toBeUndefined();
    expect(within(column("In progress")).queryByTestId("kanban-drop-slot")).toBeNull();
    await act(async () => {
      fireEvent(screen.getByTestId("kanban-board"), "responderRelease", at(200, slotFinger(0)));
    });
    expect(beforeMove).not.toHaveBeenCalled();
    expect(mutates(s)).toHaveLength(0);
    expect(StyleSheet.flatten(column("In progress").props.style).opacity).toBeUndefined();
  });

  it("onCardOpen replaces the detail: a tap and Details call it", async () => {
    const onCardOpen = jest.fn();
    await openWith(server(), { onCardOpen });
    await press(cardPress("t1"));
    expect(onCardOpen).toHaveBeenCalledTimes(1);
    expect(onCardOpen.mock.calls[0]?.[0]).toMatchObject({ __meta: { id: "t1" } });
    await press(within(screen.getByTestId("kanban-card:t2")).getByTestId("kanban-card-menu"));
    await press(screen.getByTestId("kanban-card-actions-details"));
    expect(onCardOpen).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId("kanban-detail")).toBeNull();
  });

  it("buckets_editable: false hides rename and delete; Move left / right stay", async () => {
    await open(server({ kanban: { board: { buckets_editable: false } } }));
    await press(within(column("Ready")).getByTestId("kanban-column-menu"));
    expect(screen.queryByTestId("kanban-bucket-rename")).toBeNull();
    expect(screen.queryByTestId("kanban-bucket-delete")).toBeNull();
    expect(screen.getByTestId("kanban-bucket-left")).toBeOnTheScreen();
  });

  it("bucketActions (K2): an action answered false is drawn disabled, a missing key keeps it", async () => {
    const bucketActions = jest.fn((b: Row) =>
      b.__meta.id === "done" ? { rename: false, move: false, delete: false } : {},
    );
    await openWith(server(), { bucketActions });
    expect(bucketActions).toHaveBeenCalledWith(expect.objectContaining({ name: "Done" }));
    // move: false — the header is no pressable (its long-press lifts nothing); Ready's is.
    const pressable = (name: string) =>
      within(column(name)).getByTestId("kanban-column-header").props.onStartShouldSetResponder;
    expect(pressable("Done")).toBeUndefined();
    expect(pressable("Ready")).toBeDefined();
    await press(within(column("Done")).getByTestId("kanban-column-menu"));
    expect(screen.getByTestId("kanban-bucket-rename")).toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-left")).toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-right")).toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-delete")).toBeDisabled();
    expect(screen.getByText("This bucket cannot be deleted")).toBeOnTheScreen();
  });

  it("bucketActions (K2): a bucket it answers nothing for keeps every action", async () => {
    const bucketActions = (b: Row) => (b.__meta.id === "done" ? { delete: false } : {});
    await openWith(server(), { bucketActions });
    // Ready: empty, no answer — everything as the board allows it.
    await press(within(column("Ready")).getByTestId("kanban-column-menu"));
    expect(screen.getByTestId("kanban-bucket-rename")).not.toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-left")).not.toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-right")).not.toBeDisabled();
    expect(screen.getByTestId("kanban-bucket-delete")).not.toBeDisabled();
  });

  it("buckets_editable and buckets_sortable both off: no column menu at all", async () => {
    await open(server({ kanban: { board: { buckets_editable: false, buckets_sortable: false } } }));
    expect(screen.queryByTestId("kanban-column-menu")).toBeNull();
    expect(within(column("Backlog")).getByTestId("kanban-add-bottom")).toBeOnTheScreen();
  });
});
