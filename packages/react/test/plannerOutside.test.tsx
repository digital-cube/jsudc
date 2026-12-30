import {
  type DescribeResponse,
  type PlannerOptionsInput,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import {
  type PlannerDragSnapshot,
  type PlannerPayloadDraggableArgs,
  usePlannerDrag,
  usePlannerDraggable,
  usePlannerDropTarget,
} from "../src/planner/dnd";
import type { PlannerHandle, PlannerHostOptions } from "../src/planner/host";
import { UdcPlannerLink } from "../src/planner/PlannerLink";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// R6 in a DOM: a payload that is no row of the planner it lands on, from a host's element and from
// another planner's bar, card and row head; `canDropOutside`, `onOutsideDrop`, what is listed
// again, and the way without a pointer. The real pointer is the example app's Cypress spec
// (planner-outside.cy.ts).

const COL = 56;
const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    title: { type: "string", required: true },
    from: { type: "date" },
    to: { type: "date" },
    who: { type: "string_array" },
  },
});

function describeOf(
  collection: string,
  options: Partial<PlannerOptionsInput>,
  mutate: boolean,
): DescribeResponse {
  return {
    collection,
    capabilities: {
      mutate,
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
      available_renderers: ["planner"],
      default_renderer: "planner",
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        weeks: 4,
        weeks_before: 1,
        presets: ["weeks", "day"],
        ...options,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

// Thursday 2027-03-11, noon UTC: the window of 4 weeks, 1 before, starts on Monday 2027-03-01.
const NOW = Date.UTC(2027, 2, 11, 12);
const ROWS: Record<string, Row[]> = {
  jobs: [row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] })],
  visits: [
    row("v1", 1, { title: "Lift check", from: "2027-03-11", to: "2027-03-11", who: ["north"] }),
    row("v2", 1, { title: "Fire check", from: "2027-03-12", to: "2027-03-12", who: ["south"] }),
  ],
};
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "zoran", label: "Zoran" },
];
const SITES = [
  { value: "north", label: "North site" },
  { value: "south", label: "South site" },
];

interface Spec {
  collection: string;
  planner: PlannerHostOptions;
  options?: Partial<PlannerOptionsInput>;
  mutate?: boolean;
}
const docs = new Map<string, DescribeResponse>();
function PlannerOf({ collection, planner, options = {}, mutate = true }: Spec) {
  const key = `${collection} ${mutate} ${JSON.stringify(options)}`;
  const doc = docs.get(key) ?? describeOf(collection, options, mutate);
  docs.set(key, doc);
  const props: RendererProps = {
    collection,
    describe: doc,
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
    onCount: () => {},
    planner,
  };
  return (
    <div data-testid={`host-${collection}`}>
      <PlannerRenderer {...props} />
    </div>
  );
}

function mount(children: ReactNode) {
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  const mock = mockUdcFetch({
    list: (body) => ({ ok: listOf(ROWS[String(body.collection)] ?? []) }),
    mutate: (body) => ({
      ok: { row: { ...ROWS[String(body.collection)]?.[0], ...(body.row as object) } },
    }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  render(
    <UdcI18nProvider locale="en" htmlLang={false}>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={createUdcQueryClient()}>
              <TooltipProvider>
                <Toaster>{children}</Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>,
  );
  return {
    lists: (collection: string) =>
      mock.calls.filter((c) => c.action === "list" && c.body.collection === collection).length,
    mutations: () => mock.calls.filter((c) => c.action === "mutate"),
  };
}

// --- the page's parts -------------------------------------------------------------------------
function HostItem(props: Omit<PlannerPayloadDraggableArgs, "collection" | "row">) {
  const d = usePlannerDraggable(props);
  return (
    <button type="button" data-testid="host-item" {...d.props}>
      item
    </button>
  );
}
function HostList({ collection = "jobs" }: { collection?: string }) {
  const t = usePlannerDropTarget({ collection });
  return (
    <div
      data-testid="host-list"
      data-dragging={t.dragging}
      data-over={t.over}
      data-allowed={t.allowed}
      data-refused={t.refused}
      {...t.props}
    />
  );
}
let heard: PlannerDragSnapshot | null = null;
function Listener() {
  heard = usePlannerDrag();
  return null;
}
const host = (c: string) => within(screen.getByTestId(`host-${c}`));
const rowOf = (c: string, key: string) =>
  host(c)
    .getAllByTestId("planner-row")
    .find((r) => r.dataset.row === key) as HTMLElement;
const headOf = (c: string, key: string) =>
  within(rowOf(c, key)).getByTestId("scroll-frame-row-head");
const bodyOf = (c: string, key: string) =>
  within(rowOf(c, key)).getByTestId("scroll-frame-row-body");
const itemOf = (c: string, id: string, testid = "planner-bar") =>
  waitFor(() => {
    const el = host(c)
      .queryAllByTestId(testid)
      .find((b) => b.dataset.id === id);
    if (!el) throw new Error(`no ${testid} ${id}`);
    return el;
  });
const cell = () => screen.queryByTestId("planner-drop-cell");
const card = () => screen.queryByTestId("planner-drag-card");

const doc = document as Document & { elementFromPoint: (x: number, y: number) => Element | null };
const elementFromPoint = doc.elementFromPoint;
const mouse = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
const press = (el: Element, ev = mouse) =>
  fireEvent.pointerDown(el, { ...ev, clientX: 500, clientY: 500 });
/** Over `el`, at the middle of the week's column `column`. */
const moveOver = (el: Element | null, column = 0, ev = mouse) => {
  doc.elementFromPoint = () => el;
  fireEvent.pointerMove(document, { ...ev, clientX: column * COL + 20, clientY: 80 });
};
const release = (column = 0, ev = mouse) =>
  fireEvent.pointerUp(document, { ...ev, clientX: column * COL + 20, clientY: 80 });
function drag(from: Element, to: Element | null, column = 0) {
  press(from);
  moveOver(to, column);
  release(column);
}
/** 2027-03-11 is column 10 of the Week. */
const THURSDAY = 10;
const DAY = "2027-03-11";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  heard = null;
  // The Week's columns are measured with a probe.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const width = this.hasAttribute("data-scroll-frame-probe") ? COL : 800;
    return DOMRect.fromRect({ x: 0, y: 0, width, height: 400 });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  doc.elementFromPoint = elementFromPoint;
  window.history.replaceState(null, "", "/");
});

/** A drop's promise, settled by the test. */
function later() {
  let done!: () => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<void>((a, b) => {
    done = a;
    fail = b;
  });
  return { promise, done, fail };
}
const VISIT = { kind: "visit", site: 7 };

describe("a host's element with a payload", () => {
  it("onto a row and a day: the cell is marked, the host is called, nothing is written", async () => {
    const onOutsideDrop = vi.fn();
    const canDropOutside = vi.fn(() => true);
    const canDrop = vi.fn(() => true);
    const beforeChange = vi.fn();
    const api = mount(
      <>
        <PlannerOf
          collection="jobs"
          planner={{ rows: PEOPLE, onOutsideDrop, canDropOutside, canDrop, beforeChange }}
        />
        <HostItem payload={VISIT} to="jobs" preview={() => <b>Visit 7</b>} />
        <Listener />
      </>,
    );
    await itemOf("jobs", "1");
    const listed = api.lists("jobs");
    press(screen.getByTestId("host-item"));
    expect(heard).toBeNull();
    moveOver(null);
    expect(heard).toEqual({
      collection: "",
      id: "",
      over: null,
      moved: false,
      allowed: false,
      payload: true,
      to: ["jobs"],
    });
    expect(card()?.textContent).toBe("Visit 7");
    expect(screen.getByTestId("host-item").hasAttribute("data-drag-source")).toBe(true);
    moveOver(bodyOf("jobs", "zoran"), THURSDAY);
    expect(cell()?.dataset.drop).toBe("allowed");
    expect(cell()?.style.gridColumn).toBe(`${THURSDAY + 1} / span 1`);
    expect(rowOf("jobs", "zoran").contains(cell())).toBe(true);
    expect(screen.queryByTestId("planner-bar-preview")).toBeNull();
    expect(heard).toMatchObject({
      collection: "jobs",
      over: { type: "row", key: "zoran" },
      allowed: true,
      payload: true,
    });
    release(THURSDAY);
    const target = { rowValue: "zoran", day: DAY };
    expect(canDropOutside).toHaveBeenLastCalledWith(VISIT, target);
    expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(VISIT, target);
    expect(heard).toBeNull();
    expect(card()).toBeNull();
    expect(screen.getByTestId("host-item").hasAttribute("data-drag-source")).toBe(false);
    await waitFor(() => expect(api.lists("jobs")).toBe(listed + 1));
    await waitFor(() => expect(cell()).toBeNull());
    expect(canDrop).not.toHaveBeenCalled();
    expect(beforeChange).not.toHaveBeenCalled();
    expect(api.mutations()).toHaveLength(0);
  });

  it("in the Day, one day or a range, the day cell itself is marked", async () => {
    for (const [url, day] of [
      [`/?preset=day&date=${DAY}`, DAY],
      ["/?preset=day&date=2027-03-10&to=2027-03-12", "2027-03-12"],
    ] as const) {
      window.history.replaceState(null, "", url);
      const onOutsideDrop = vi.fn();
      mount(
        <>
          <PlannerOf collection="jobs" planner={{ rows: PEOPLE, onOutsideDrop }} />
          <HostItem payload={VISIT} />
        </>,
      );
      await itemOf("jobs", "1", "planner-card");
      const at = rowOf("jobs", "zoran").querySelector(
        `[data-testid="planner-day-cell"][data-day="${day}"]`,
      ) as HTMLElement;
      press(screen.getByTestId("host-item"));
      moveOver(at);
      expect(at.dataset.drop).toBe("allowed");
      release();
      expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(VISIT, { rowValue: "zoran", day });
      await waitFor(() => expect(at.dataset.pending).toBeUndefined());
      cleanup();
    }
  });

  it("`canDropOutside` refuses: the cell says so, a drop does nothing", async () => {
    const onOutsideDrop = vi.fn();
    mount(
      <>
        <PlannerOf
          collection="jobs"
          planner={{
            rows: PEOPLE,
            onOutsideDrop,
            canDropOutside: (_p, t) => t.rowValue !== "zoran",
          }}
        />
        <HostItem payload={VISIT} />
      </>,
    );
    await itemOf("jobs", "1");
    press(screen.getByTestId("host-item"));
    moveOver(bodyOf("jobs", "ana"), THURSDAY);
    expect(cell()?.dataset.drop).toBe("allowed");
    moveOver(bodyOf("jobs", "zoran"), THURSDAY);
    expect(cell()?.dataset.drop).toBe("refused");
    release(THURSDAY);
    expect(cell()).toBeNull();
    expect(onOutsideDrop).not.toHaveBeenCalled();
  });

  it("a head is a target of its own under `rowHeadDrop`, else its row on the day under it", async () => {
    const onOutsideDrop = vi.fn();
    const planner = { rows: PEOPLE, onOutsideDrop };
    mount(
      <>
        <PlannerOf collection="jobs" planner={{ ...planner, rowHeadDrop: true }} />
        <PlannerOf collection="visits" planner={planner} />
        <HostItem payload={VISIT} />
      </>,
    );
    await itemOf("jobs", "1");
    await itemOf("visits", "v1").catch(() => null);
    const head = headOf("jobs", "ana");
    press(screen.getByTestId("host-item"));
    moveOver(head);
    expect(head.dataset.drop).toBe("allowed");
    expect(cell()).toBeNull();
    release();
    expect(onOutsideDrop).toHaveBeenLastCalledWith(VISIT, {
      rowValue: "ana",
      rowHead: true,
      day: "",
    });
    drag(screen.getByTestId("host-item"), headOf("visits", "ana"), 3);
    expect(onOutsideDrop).toHaveBeenLastCalledWith(VISIT, { rowValue: "ana", day: "2027-03-04" });
  });

  it("onto the unplaced column and a host's target: `unplaced`, no day", async () => {
    const onOutsideDrop = vi.fn();
    mount(
      <>
        <PlannerOf
          collection="jobs"
          options={{ unplaced: { enabled: true } }}
          planner={{ rows: PEOPLE, onOutsideDrop }}
        />
        <HostItem payload={VISIT} />
        <HostList />
      </>,
    );
    await itemOf("jobs", "1");
    const target = { rowValue: null, unplaced: true, day: "" };
    const list = screen.getByTestId("host-list");
    press(screen.getByTestId("host-item"));
    moveOver(null);
    expect(list.dataset).toMatchObject({ dragging: "true", over: "false" });
    moveOver(list);
    expect(list.dataset).toMatchObject({ over: "true", allowed: "true", refused: "false" });
    release();
    expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(VISIT, target);
    drag(screen.getByTestId("host-item"), screen.getByTestId("planner-unplaced"));
    expect(onOutsideDrop).toHaveBeenCalledTimes(2);
    expect(onOutsideDrop).toHaveBeenLastCalledWith(VISIT, target);
  });

  it("no drag without a planner that takes it: no `onOutsideDrop`, another `to`, disabled", async () => {
    const canDropOutside = vi.fn(() => true);
    const onOutsideDrop = vi.fn();
    const page = (planner: PlannerHostOptions, source: { to?: string[]; disabled?: boolean }) => (
      <>
        <PlannerOf collection="jobs" planner={{ rows: PEOPLE, canDropOutside, ...planner }} />
        <HostItem payload={VISIT} {...source} preview={() => "card"} />
        <Listener />
      </>
    );
    for (const ui of [
      page({}, {}),
      page({ onOutsideDrop }, { to: ["visits"] }),
      page({ onOutsideDrop }, { disabled: true }),
    ]) {
      mount(ui);
      await itemOf("jobs", "1");
      press(screen.getByTestId("host-item"));
      moveOver(bodyOf("jobs", "ana"), 3);
      expect(heard).toBeNull();
      expect(card()).toBeNull();
      expect(cell()).toBeNull();
      release(3);
      cleanup();
    }
    expect(canDropOutside).not.toHaveBeenCalled();
    expect(onOutsideDrop).not.toHaveBeenCalled();
  });

  it("Escape cancels; a finger takes it after a still press, a swipe does not", async () => {
    const onOutsideDrop = vi.fn();
    mount(
      <>
        <PlannerOf collection="jobs" planner={{ rows: PEOPLE, onOutsideDrop }} />
        <HostItem payload={VISIT} preview={() => "card"} />
      </>,
    );
    await itemOf("jobs", "1");
    const source = screen.getByTestId("host-item");
    press(source);
    moveOver(bodyOf("jobs", "ana"), 3);
    expect(cell()).not.toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(cell()).toBeNull();
    expect(card()).toBeNull();
    release(3);
    expect(onOutsideDrop).not.toHaveBeenCalled();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const touch = { pointerId: 7, pointerType: "touch", button: 0, buttons: 1 };
      press(source, touch);
      moveOver(bodyOf("jobs", "ana"), 3, touch);
      act(() => void vi.advanceTimersByTime(350));
      expect(cell()).toBeNull();
      release(3, touch);
      press(source, touch);
      act(() => void vi.advanceTimersByTime(350));
      expect(card()).not.toBeNull();
      moveOver(bodyOf("jobs", "ana"), 3, touch);
      release(3, touch);
      expect(onOutsideDrop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("another planner's items and rows, under one <UdcPlannerLink>", () => {
  const linked = (
    jobs: PlannerHostOptions,
    visits: PlannerHostOptions,
    more: { mutate?: boolean; extra?: ReactNode } = {},
  ) =>
    mount(
      <UdcPlannerLink>
        <PlannerOf collection="jobs" planner={{ rows: PEOPLE, ...jobs }} />
        <PlannerOf
          collection="visits"
          planner={{ rows: SITES, ...visits }}
          mutate={more.mutate ?? true}
        />
        <Listener />
        {more.extra}
      </UdcPlannerLink>,
    );
  const ofRow = (r: Row) => ({ visit: r.__meta.id });

  it("a bar carries its payload out; both planners are listed again once the drop settles", async () => {
    const drop = later();
    const onOutsideDrop = vi.fn(() => drop.promise);
    const beforeChange = vi.fn();
    const api = linked({ onOutsideDrop }, { dragPayload: ofRow, beforeChange });
    const bar = await itemOf("visits", "v1");
    await itemOf("jobs", "1");
    const before = [api.lists("jobs"), api.lists("visits")];
    press(bar);
    // Within its own grid it is moved as ever: the preview, no card.
    moveOver(bodyOf("visits", "south"), THURSDAY);
    expect(heard).toMatchObject({ collection: "visits", id: "v1" });
    expect(heard?.payload).toBeUndefined();
    expect(screen.getAllByTestId("planner-bar-preview")).toHaveLength(1);
    expect(card()).toBeNull();
    // Over the other one: no preview, the card, the cell.
    moveOver(bodyOf("jobs", "zoran"), 12);
    expect(heard).toMatchObject({ collection: "jobs", id: "", payload: true, allowed: true });
    expect(screen.queryByTestId("planner-bar-preview")).toBeNull();
    expect(card()?.textContent).toBe("Lift check");
    expect(cell()?.dataset.drop).toBe("allowed");
    expect(bar.hasAttribute("data-drag-source")).toBe(true);
    release(12);
    expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(
      { visit: "v1" },
      { rowValue: "zoran", day: "2027-03-13" },
    );
    expect(cell()?.dataset).toMatchObject({ pending: "true" });
    expect(cell()?.dataset.drop).toBeUndefined();
    expect([api.lists("jobs"), api.lists("visits")]).toEqual(before);
    await act(async () => drop.done());
    await waitFor(() =>
      expect([api.lists("jobs"), api.lists("visits")]).toEqual(before.map((n) => n + 1)),
    );
    await waitFor(() => expect(cell()).toBeNull());
    expect(beforeChange).not.toHaveBeenCalled();
    expect(api.mutations()).toHaveLength(0);
  });

  it("dropped within its own grid the bar is moved, with no payload", async () => {
    const onOutsideDrop = vi.fn();
    const beforeChange = vi.fn((_change: { toRow: string | null }) => false as const);
    linked({ onOutsideDrop }, { dragPayload: ofRow, beforeChange });
    const bar = await itemOf("visits", "v1");
    press(bar);
    moveOver(bodyOf("jobs", "zoran"), 3);
    moveOver(bodyOf("visits", "south"), 3);
    expect(cell()).toBeNull();
    release(3);
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(beforeChange.mock.calls[0]?.[0].toRow).toBe("south");
    expect(onOutsideDrop).not.toHaveBeenCalled();
  });

  it("dropped on neither, a bar with a payload goes nowhere", async () => {
    const onOutsideDrop = vi.fn();
    const beforeChange = vi.fn();
    linked({ onOutsideDrop }, { dragPayload: ofRow, beforeChange });
    drag(await itemOf("visits", "v1"), document.body, 3);
    expect(onOutsideDrop).not.toHaveBeenCalled();
    expect(beforeChange).not.toHaveBeenCalled();
  });

  it("an item that cannot be moved is draggable for its payload alone", async () => {
    const onOutsideDrop = vi.fn();
    const onOwn = vi.fn();
    linked(
      { onOutsideDrop },
      {
        dragPayload: (r) => (r.__meta.id === "v1" ? ofRow(r) : undefined),
        // Its own planner takes payloads too: not this one.
        onOutsideDrop: onOwn,
        renderDragPayload: (p) => <i>{`visit ${(p as { visit: string }).visit}`}</i>,
      },
      { mutate: false },
    );
    const bar = await itemOf("visits", "v1");
    const other = await itemOf("visits", "v2");
    expect(bar.dataset.draggable).toBe("true");
    expect(within(bar).queryByTestId("planner-bar-end")).toBeNull();
    expect(other.dataset.draggable).toBeUndefined();
    press(bar);
    moveOver(bodyOf("visits", "south"), 3);
    expect(card()?.textContent).toBe("visit v1");
    expect(cell()).toBeNull();
    moveOver(bodyOf("jobs", "ana"), 3);
    expect(cell()?.dataset.drop).toBe("allowed");
    release(3);
    expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(
      { visit: "v1" },
      { rowValue: "ana", day: "2027-03-04" },
    );
    expect(onOwn).not.toHaveBeenCalled();
  });

  it("a row's head carries the row; a control in it stays a control", async () => {
    const onOutsideDrop = vi.fn();
    const api = linked(
      { onOutsideDrop },
      {
        rowDragPayload: (r) => (r.value === "north" ? { site: r.value } : undefined),
        renderRowHead: (r) => (
          <span>
            <span data-testid={`label-${r.value}`}>{r.label}</span>
            <button type="button" data-testid={`control-${r.value}`}>
              +
            </button>
          </span>
        ),
      },
    );
    await itemOf("visits", "v1");
    const before = api.lists("visits");
    const head = headOf("visits", "north");
    expect(head.dataset.draggable).toBe("true");
    expect(headOf("visits", "south").dataset.draggable).toBeUndefined();
    for (const id of ["control-north", "label-south"]) {
      drag(screen.getByTestId(id), bodyOf("jobs", "ana"), 3);
    }
    expect(onOutsideDrop).not.toHaveBeenCalled();
    press(screen.getByTestId("label-north"));
    moveOver(bodyOf("jobs", "ana"), 3);
    expect(card()?.textContent).toBe("North site");
    expect(head.hasAttribute("data-drag-source")).toBe(true);
    release(3);
    expect(head.hasAttribute("data-drag-source")).toBe(false);
    expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(
      { site: "north" },
      { rowValue: "ana", day: "2027-03-04" },
    );
    await waitFor(() => expect(api.lists("visits")).toBe(before + 1));
  });

  it("a rejection is a failed write; both are listed again, the cell is free", async () => {
    const drop = later();
    const api = linked({ onOutsideDrop: () => drop.promise }, { dragPayload: ofRow });
    const bar = await itemOf("visits", "v1");
    await itemOf("jobs", "1");
    const before = [api.lists("jobs"), api.lists("visits")];
    drag(bar, bodyOf("jobs", "ana"), 3);
    expect(cell()?.dataset.pending).toBe("true");
    await act(async () => drop.fail(new Error("No contract")));
    expect(await screen.findByText("No contract")).toBeTruthy();
    await waitFor(() =>
      expect([api.lists("jobs"), api.lists("visits")]).toEqual(before.map((n) => n + 1)),
    );
    await waitFor(() => expect(cell()).toBeNull());
  });

  it("with no planner to take it, `dragPayload` changes nothing of the ordinary drag", async () => {
    const beforeChange = vi.fn((_change: { day: string }) => false as const);
    linked({}, { dragPayload: ofRow, rowDragPayload: () => 1, beforeChange });
    // Off the grid it stays on its row, as without a payload.
    const bar = await itemOf("visits", "v1");
    fireEvent.pointerDown(bar, { ...mouse, clientX: THURSDAY * COL + 20, clientY: 80 });
    moveOver(bodyOf("jobs", "ana"), 12);
    release(12);
    await waitFor(() => expect(beforeChange).toHaveBeenCalledTimes(1));
    expect(beforeChange.mock.calls[0]?.[0].day).toBe("2027-03-13");
    drag(headOf("visits", "north"), bodyOf("jobs", "ana"), 3);
    expect(heard).toBeNull();
  });

  describe("without a pointer", () => {
    const setup = (visits: PlannerHostOptions = {}, mutate = true) => {
      const handle = createRef<PlannerHandle>();
      const onOutsideDrop = vi.fn();
      const onPayloadMenu = vi.fn((p: unknown) =>
        handle.current?.openDropTo(p, { title: "the visit" }),
      );
      const api = linked(
        {
          onOutsideDrop,
          handle,
          canDropOutside: (_p, t) => t.rowValue !== "zoran",
        },
        {
          dragPayload: ofRow,
          rowDragPayload: (r) => ({ site: r.value }),
          onPayloadMenu,
          ...visits,
        },
        { mutate },
      );
      return { handle, onOutsideDrop, onPayloadMenu, api };
    };
    const dialog = () => screen.findByTestId("planner-drop-to-dialog");

    it("M on a row head opens the other's dialog: a row, a day, `canDropOutside`", async () => {
      const { onOutsideDrop, onPayloadMenu, api } = setup();
      await itemOf("visits", "v1");
      const before = [api.lists("jobs"), api.lists("visits")];
      const head = headOf("visits", "north");
      expect(head.getAttribute("aria-keyshortcuts")).toBe("M");
      act(() => head.focus());
      fireEvent.keyDown(head, { key: "m" });
      expect(onPayloadMenu).toHaveBeenCalledExactlyOnceWith({ site: "north" });
      const box = within(await dialog());
      expect(box.getByText("Place the visit")).toBeTruthy();
      // Nobody is chosen yet.
      const confirm = box.getByTestId("planner-move-to-confirm") as HTMLButtonElement;
      const select = box.getByTestId("planner-move-to-row") as HTMLSelectElement;
      expect(confirm.disabled).toBe(true);
      expect(select.selectedOptions[0]?.textContent).toBe("Choose…");
      expect(box.queryByTestId("planner-move-to-last")).toBeNull();
      fireEvent.change(select, { target: { value: "zoran" } });
      expect(box.getByTestId("planner-move-to-refused")).toBeTruthy();
      expect(confirm.disabled).toBe(true);
      fireEvent.change(select, { target: { value: "ana" } });
      expect(confirm.disabled).toBe(false);
      fireEvent.click(confirm);
      expect(onOutsideDrop).toHaveBeenCalledExactlyOnceWith(
        { site: "north" },
        { rowValue: "ana", day: DAY },
      );
      // The payload's planner is not known here: every linked one is listed again.
      await waitFor(() =>
        expect([api.lists("jobs"), api.lists("visits")]).toEqual(before.map((n) => n + 1)),
      );
      await waitFor(() => expect(document.activeElement).toBe(head));
    });

    it("an item that moves keeps M for its own dialog; its menu has both", async () => {
      const { onPayloadMenu } = setup();
      const bar = await itemOf("visits", "v1");
      act(() => bar.focus());
      fireEvent.keyDown(bar, { key: "m" });
      expect(await screen.findByTestId("planner-move-to-dialog")).toBeTruthy();
      expect(onPayloadMenu).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId("planner-move-to-cancel"));
      await waitFor(() => expect(screen.queryByTestId("planner-move-to-dialog")).toBeNull());
      act(() => bar.focus());
      fireEvent.keyDown(bar, { key: "F10", shiftKey: true });
      expect(await screen.findByTestId("planner-move-to")).toBeTruthy();
      fireEvent.click(screen.getByTestId("planner-payload-menu"));
      expect(onPayloadMenu).toHaveBeenCalledExactlyOnceWith({ visit: "v1" });
      expect(await dialog()).toBeTruthy();
    });

    it("an item that does not move: M and Shift+F10 are the payload's", async () => {
      const { onPayloadMenu } = setup({ onPayloadMenu: undefined }, false);
      let bar = await itemOf("visits", "v1");
      expect(bar.getAttribute("aria-keyshortcuts")).toBeNull();
      expect(onPayloadMenu).not.toHaveBeenCalled();
      cleanup();
      const next = setup({}, false);
      bar = await itemOf("visits", "v1");
      expect(bar.getAttribute("aria-keyshortcuts")).toBe("M");
      act(() => bar.focus());
      fireEvent.keyDown(bar, { key: "m" });
      expect(next.onPayloadMenu).toHaveBeenCalledTimes(1);
      fireEvent.click(within(await dialog()).getByTestId("planner-move-to-cancel"));
      await waitFor(() => expect(screen.queryByTestId("planner-drop-to-dialog")).toBeNull());
      act(() => bar.focus());
      fireEvent.keyDown(bar, { key: "F10", shiftKey: true });
      expect(next.onPayloadMenu).toHaveBeenCalledTimes(2);
    });

    it("`openDropTo` does nothing on a planner that takes no payload", async () => {
      const handle = createRef<PlannerHandle>();
      linked({ handle }, {});
      await itemOf("jobs", "1");
      act(() => handle.current?.openDropTo(VISIT));
      expect(screen.queryByTestId("planner-drop-to-dialog")).toBeNull();
    });
  });
});
