import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { type PlannerDragSnapshot, usePlannerDrag, usePlannerDraggable } from "../src/planner/dnd";
import type { PlannerChange, PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// R5 in a DOM: with `rowHeadDrop`, a row's head takes the planner's drag as "this row, on the
// item's own day", whatever it is dragged from; without it nothing changes. The real pointer and
// the scroll are the example app's Cypress spec (planner-row-head-drop.cy.ts).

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

const mutations = (mock: ReturnType<typeof mockUdcFetch>) =>
  mock.calls.filter((c) => c.action === "mutate");

const PUMP = UNDATED[0] as Row;
const GATE = ROWS[3] as Row;
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "zoran", label: "Zoran" },
];
const COLUMN_BLOCK = { unplaced: { enabled: true, label: "Nedodeljeno", undated: true } };
const RANGE_URL = "/?preset=day&date=2027-03-10&to=2027-03-12";
const RANGE_BLOCK = { ...COLUMN_BLOCK, presets: ["weeks", "day"] };

/** A row of the host's own list, a source of the drag. */
function HostItem({ row: r }: { row: Row }) {
  const d = usePlannerDraggable({ collection: "jobs", row: r });
  return (
    <button type="button" data-testid={`host-item-${r.__meta.id}`} {...d.props}>
      {String(r.title)}
    </button>
  );
}
/** What a host hears of the drag. */
let heard: PlannerDragSnapshot | null = null;
function Listener() {
  heard = usePlannerDrag();
  return null;
}
const rowOf = (who: string) =>
  screen.getAllByTestId("planner-row").find((r) => r.dataset.row === who) as HTMLElement;
const headOf = (who: string) => within(rowOf(who)).getByTestId("scroll-frame-row-head");
/** Inside the head, as a pointer hits it: its label. */
const inHead = (who: string) => headOf(who).querySelector(".udc-planner-row-label");
const cardOf = async (within_: () => HTMLElement, id: string) =>
  waitFor(() => {
    const el = within(within_())
      .queryAllByTestId("planner-card")
      .find((c) => c.dataset.id === id);
    if (!el) throw new Error(`no card ${id}`);
    return el;
  });
const column = () => screen.getByTestId("planner-unplaced");
const cellOf = (who: string, day: string) =>
  screen
    .getAllByTestId("planner-row")
    .find((r) => r.dataset.row === who)
    ?.querySelector(`[data-planner-day="${day}"]`) ?? null;
const barOf = async (id: string) => {
  const bars = await screen.findAllByTestId("planner-bar");
  return bars.find((b) => b.dataset.id === id) as HTMLElement;
};

const doc = document as Document & {
  elementFromPoint: (x: number, y: number) => Element | null;
};
const elementFromPoint = doc.elementFromPoint;
const mouse = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
const under = (el: () => Element | null) => {
  doc.elementFromPoint = () => el();
};
const press = (el: Element, ev = mouse) =>
  fireEvent.pointerDown(el, { ...ev, clientX: 10, clientY: 10 });
const moveTo = (x: number, y: number, ev = mouse) =>
  fireEvent.pointerMove(document, { ...ev, clientX: x, clientY: y });
const release = (x: number, y: number, ev = mouse) =>
  fireEvent.pointerUp(document, { ...ev, clientX: x, clientY: y });
/** Pressed and carried there, not let go. */
function carry(el: Element, over: () => Element | null) {
  under(over);
  press(el);
  moveTo(60, 60);
  moveTo(80, 80);
}
function dragTo(el: Element, over: () => Element | null) {
  carry(el, over);
  release(80, 80);
}
const settle = () => new Promise((r) => setTimeout(r, 20));

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  doc.elementFromPoint = elementFromPoint;
  window.history.replaceState(null, "", "/");
});

const answered = () => vi.fn((c: PlannerChange) => c.patch);
const DAY_BLOCK = { ...COLUMN_BLOCK, default_preset: "day", presets: ["weeks", "day"] };
const ZORAN_HEAD = { rowValue: "zoran", rowHead: true };

/** Each source of the drag: where it is, its item, and what the item's own days are. */
const SOURCES: {
  name: string;
  url?: string;
  block: Record<string, unknown>;
  source: () => Promise<HTMLElement>;
  item: Row;
  extra?: React.ReactNode;
  days: [string, string];
  from: string | null;
}[] = [
  {
    name: "a bar of the Week",
    block: COLUMN_BLOCK,
    source: () => barOf("1"),
    item: ROWS[0] as Row,
    days: ["2027-03-10", "2027-03-12"],
    from: "ana",
  },
  {
    name: "a card of the Day",
    block: DAY_BLOCK,
    source: () => cardOf(() => rowOf("ana"), "1"),
    item: ROWS[0] as Row,
    days: ["2027-03-10", "2027-03-12"],
    from: "ana",
  },
  {
    name: "a card of a Day range, taken from its last day",
    url: RANGE_URL,
    block: RANGE_BLOCK,
    source: () => cardOf(() => cellOf("ana", "2027-03-12") as HTMLElement, "1"),
    item: ROWS[0] as Row,
    days: ["2027-03-10", "2027-03-12"],
    from: "ana",
  },
  {
    name: "a dated card of the unplaced column",
    block: COLUMN_BLOCK,
    source: () => cardOf(column, "4"),
    item: GATE,
    days: ["2027-03-15", "2027-03-15"],
    from: null,
  },
  {
    name: "an undated card of the unplaced column",
    block: COLUMN_BLOCK,
    source: () => cardOf(column, "9"),
    item: PUMP,
    days: ["", ""],
    from: null,
  },
  {
    name: "an undated card, onto the Day",
    block: DAY_BLOCK,
    source: () => cardOf(column, "9"),
    item: PUMP,
    days: ["", ""],
    from: null,
  },
  {
    name: "a host element's dated row",
    block: {},
    source: async () => screen.getByTestId("host-item-4"),
    item: GATE,
    extra: <HostItem row={GATE} />,
    days: ["2027-03-15", "2027-03-15"],
    from: null,
  },
  {
    name: "a host element's undated row, onto a Day range",
    url: RANGE_URL,
    block: RANGE_BLOCK,
    source: async () => screen.getByTestId("host-item-9"),
    item: PUMP,
    extra: <HostItem row={PUMP} />,
    days: ["", ""],
    from: null,
  },
];

describe("a drop on a row's head (`rowHeadDrop`)", () => {
  it.each(SOURCES)("$name: that row, the days its own", async (s) => {
    if (s.url) window.history.replaceState(null, "", s.url);
    const beforeChange = answered();
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({
      block: s.block,
      planner: { rows: PEOPLE, rowHeadDrop: true, beforeChange, canDrop },
      extra: s.extra,
    });
    await screen.findAllByTestId("planner-row");
    dragTo(await s.source(), () => inHead("zoran"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenLastCalledWith(s.item, { ...ZORAN_HEAD, day: s.days[0] });
    expect(beforeChange.mock.calls).toStrictEqual([
      [
        {
          row: s.item,
          kind: "move",
          patch: { who: ["zoran"] },
          fromRow: s.from,
          toRow: "zoran",
          day: s.days[0],
          lastDay: s.days[1],
          rowHead: true,
          via: "drag",
        },
      ],
    ]);
    // The row field only: no day field, not even with the value it has.
    expect(mutations(mock)[0]?.body.row).toEqual({ who: ["zoran"] });
  });

  it("an item with no day: the host's answer plans it", async () => {
    const mock = renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        rows: PEOPLE,
        rowHeadDrop: true,
        beforeChange: (c) => (c.rowHead && !c.day ? { ...c.patch, from: "2027-03-16" } : c.patch),
      },
    });
    dragTo(await cardOf(column, "9"), () => inHead("zoran"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]?.body.row).toEqual({ who: ["zoran"], from: "2027-03-16" });
  });

  it("an end before the start stays as it is: the drop writes no day", async () => {
    const odd = row("5", 1, {
      title: "Odd",
      from: "2027-03-11",
      to: "2027-03-09",
      who: ["ana"],
      status: "planned",
    });
    const mock = renderPlanner({ rows: [odd], planner: { rows: PEOPLE, rowHeadDrop: true } });
    dragTo(await barOf("5"), () => inHead("zoran"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(mutations(mock)[0]?.body.row).toEqual({ who: ["zoran"] });
  });

  it("the no-value row's head takes the row value off", async () => {
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({ planner: { rows: PEOPLE, rowHeadDrop: true, canDrop } });
    dragTo(await barOf("2"), () => inHead(""));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenLastCalledWith(ROWS[1], {
      rowValue: null,
      rowHead: true,
      day: "2027-03-11",
    });
    expect(mutations(mock)[0]?.body.row).toEqual({ who: [] });
  });

  it("while over it: the head's `data-drop`, the hooks' `head`, no preview in the grid", async () => {
    renderPlanner({
      planner: { rows: PEOPLE, rowHeadDrop: true, beforeChange: () => false },
      extra: <Listener />,
    });
    carry(await barOf("1"), () => inHead("zoran"));
    expect(headOf("zoran").dataset.drop).toBe("allowed");
    expect(headOf("ana").dataset.drop).toBeUndefined();
    expect(screen.queryByTestId("planner-bar-preview")).toBeNull();
    expect(heard).toEqual({
      collection: "jobs",
      id: "1",
      over: { type: "row", key: "zoran", head: true },
      moved: true,
      allowed: true,
    });
    // On to the row's days: the head is let go, the preview is back.
    under(() => rowOf("zoran").querySelector('[data-testid="scroll-frame-row-body"]'));
    moveTo(90, 90);
    expect(headOf("zoran").dataset.drop).toBeUndefined();
    expect(screen.getByTestId("planner-bar-preview")).toBeTruthy();
    expect(heard?.over).toStrictEqual({ type: "row", key: "zoran" });
    release(90, 90);
  });

  it.each([
    ["the Week", COLUMN_BLOCK, () => barOf("1")],
    ["the Day", DAY_BLOCK, () => cardOf(() => rowOf("ana"), "1")],
  ])("`canDrop` refuses (%s): `data-drop=refused`, nothing written", async (_n, block, source) => {
    const beforeChange = vi.fn();
    const canDrop = vi.fn((_r: Row, t: { rowHead?: boolean }) => t.rowHead !== true);
    renderPlanner({
      block,
      planner: { rows: PEOPLE, rowHeadDrop: true, beforeChange, canDrop },
      extra: <Listener />,
    });
    await screen.findAllByTestId("planner-row");
    carry(await source(), () => inHead("zoran"));
    expect(headOf("zoran").dataset.drop).toBe("refused");
    // The row's days are not what refuses.
    expect(rowOf("zoran").dataset.refused).toBeUndefined();
    expect(heard).toMatchObject({ moved: true, allowed: false });
    release(80, 80);
    expect(headOf("zoran").dataset.drop).toBeUndefined();
    await settle();
    expect(beforeChange).not.toHaveBeenCalled();
  });

  it("the head of the row it is in changes nothing", async () => {
    const beforeChange = vi.fn();
    const canDrop = vi.fn(() => true);
    renderPlanner({
      planner: { rows: PEOPLE, rowHeadDrop: true, beforeChange, canDrop },
      extra: <Listener />,
    });
    carry(await barOf("1"), () => inHead("ana"));
    expect(headOf("ana").dataset.drop).toBeUndefined();
    expect(heard).toMatchObject({ over: { key: "ana", head: true }, moved: false, allowed: false });
    release(80, 80);
    await settle();
    expect(canDrop).not.toHaveBeenCalled();
    expect(beforeChange).not.toHaveBeenCalled();
  });

  it("between two heads (a group's head) the bar stays on the last one, no day chosen", async () => {
    const beforeChange = answered();
    renderPlanner({
      planner: {
        rows: PEOPLE,
        groups: [
          { key: "north", label: "North", rows: ["ana"] },
          { key: "south", label: "South", rows: ["zoran"] },
        ],
        rowHeadDrop: true,
        beforeChange,
      },
    });
    carry(await barOf("1"), () => inHead("zoran"));
    under(() => screen.getAllByTestId("planner-group-toggle")[1] ?? null);
    moveTo(82, 82);
    expect(headOf("zoran").dataset.drop).toBe("allowed");
    release(82, 82);
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(beforeChange.mock.calls[0]?.[0]).toMatchObject({
      rowHead: true,
      day: "2027-03-10",
      patch: { who: ["zoran"] },
    });
  });

  it("a resize never lands there", async () => {
    const canDrop = vi.fn(() => true);
    renderPlanner({
      planner: { rows: PEOPLE, rowHeadDrop: true, canDrop },
      extra: <Listener />,
    });
    const bar = await barOf("1");
    carry(within(bar).getByTestId("planner-bar-end"), () => inHead("zoran"));
    expect(heard?.over).toStrictEqual({ type: "row", key: "ana" });
    expect(headOf("zoran").dataset.drop).toBeUndefined();
    release(80, 80);
    for (const [, target] of canDrop.mock.calls as unknown as [Row, object][]) {
      expect(target).not.toHaveProperty("rowHead");
    }
  });
});

describe("without `rowHeadDrop` a head is its row, at the pointer's day (as before)", () => {
  it.each([
    ["a bar", COLUMN_BLOCK, () => barOf("2"), "ana", "2027-03-11", { who: ["ana"] }],
    [
      "an undated card, onto the Day",
      DAY_BLOCK,
      () => cardOf(column, "9"),
      "ana",
      "2027-03-11",
      { who: ["ana"], from: "2027-03-11" },
    ],
  ])("%s", async (_n, block, source, who, day, patch) => {
    const canDrop = vi.fn(() => true);
    const beforeChange = answered();
    renderPlanner({
      block,
      planner: { rows: PEOPLE, canDrop, beforeChange },
      extra: <Listener />,
    });
    await screen.findAllByTestId("planner-row");
    carry(await source(), () => inHead(who));
    expect(headOf(who).dataset.drop).toBeUndefined();
    expect(heard?.over).toStrictEqual({ type: "row", key: who });
    release(80, 80);
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(canDrop.mock.calls.at(-1)?.at(1 as never)).toStrictEqual({ rowValue: who, day });
    expect(beforeChange.mock.calls[0]?.[0]).not.toHaveProperty("rowHead");
    expect(beforeChange.mock.calls[0]?.[0]).toMatchObject({ toRow: who, day, patch });
  });
});
