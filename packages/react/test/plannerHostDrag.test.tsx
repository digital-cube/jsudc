import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import {
  type PlannerDraggableArgs,
  usePlannerDraggable,
  usePlannerDropTarget,
} from "../src/planner/dnd";
import type { PlannerHandle, PlannerHostOptions } from "../src/planner/host";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

// R2-R4 in a DOM: a host's own elements as the source and the target of the planner's drag with
// the built-in column off, the carried card a source draws, `handle.openMoveTo` for a row the
// grid does not draw, and "Move to…" that takes everybody off. The real pointer is the example
// app's Cypress spec (planner-host-drag.cy.ts).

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
/** Assigned, with no day: in the host's list, drawn nowhere in the grid. */
const HATCH = row("8", 1, {
  title: "Hatch",
  from: null,
  to: null,
  who: ["ana"],
  status: "planned",
});
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "zoran", label: "Zoran" },
];
const COLUMN_BLOCK = { unplaced: { enabled: true, label: "Nedodeljeno", undated: true } };
const RANGE_URL = "/?preset=day&date=2027-03-10&to=2027-03-12";
const RANGE_BLOCK = { ...COLUMN_BLOCK, presets: ["weeks", "day"] };

/** A row of the host's list: a source of the drag. */
function HostItem(props: Omit<PlannerDraggableArgs, "collection">) {
  const d = usePlannerDraggable({ collection: "jobs", ...props });
  return (
    <button type="button" data-testid={`host-item-${props.row.__meta.id}`} {...d.props}>
      {`${props.row.title}${d.dragging ? " (dragged)" : ""}`}
    </button>
  );
}
/** The host's list as a target. */
function HostList({ disabled }: { disabled?: boolean }) {
  const t = usePlannerDropTarget({ collection: "jobs", disabled });
  return (
    <div data-testid="host-list" data-over={t.over} data-allowed={t.allowed} {...t.props}>
      list
    </div>
  );
}
const item = (id: string) => screen.getByTestId(`host-item-${id}`);
const card = () => screen.queryByTestId("planner-drag-card");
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
function dragTo(el: Element, over: () => Element | null) {
  under(over);
  press(el);
  moveTo(60, 60);
  moveTo(80, 80);
  release(80, 80);
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  doc.elementFromPoint = elementFromPoint;
  window.history.replaceState(null, "", "/");
});

describe("a host's elements with the column off (`unplaced: false`)", () => {
  const answered = () => vi.fn((c: { patch: Record<string, unknown> }) => c.patch);

  it.each([
    ["no day", PUMP, { who: ["zoran"], from: "2027-03-11" }],
    ["a day", GATE, { who: ["zoran"], from: "2027-03-11", to: "2027-03-11" }],
  ])("a source with %s lands on a row and a day", async (_name, source, sent) => {
    window.history.replaceState(null, "", RANGE_URL);
    const beforeChange = answered();
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({
      block: RANGE_BLOCK,
      planner: { rows: PEOPLE, unplaced: false, beforeChange, canDrop },
      extra: <HostItem row={source} />,
    });
    await screen.findAllByTestId("planner-card");
    dragTo(item(source.__meta.id), () => cellOf("zoran", "2027-03-11"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenCalledWith(source, { rowValue: "zoran", day: "2027-03-11" });
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fromRow: null,
        toRow: "zoran",
        day: "2027-03-11",
        via: "drag",
      }),
    );
    expect(mutations(mock)[0]?.body).toMatchObject({ op: "update", id: source.__meta.id });
    expect(mutations(mock)[0]?.body.row).toMatchObject(sent);
  });

  it("a bar dropped on a host target is taken off everybody, its days kept", async () => {
    const beforeChange = answered();
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({
      block: COLUMN_BLOCK,
      planner: { rows: PEOPLE, unplaced: false, beforeChange, canDrop },
      extra: <HostList />,
    });
    dragTo(await barOf("1"), () => screen.getByTestId("host-list"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenCalledWith(ROWS[0], {
      rowValue: null,
      day: "2027-03-10",
      unplaced: true,
    });
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ fromRow: "ana", toRow: null, day: "2027-03-10", via: "drag" }),
    );
    expect(mutations(mock)[0]?.body.row).toEqual({ who: [] });
  });

  it("an assigned item with no day, from a host source to a host target", async () => {
    const beforeChange = answered();
    const mock = renderPlanner({
      block: COLUMN_BLOCK,
      planner: { rows: PEOPLE, unplaced: false, beforeChange },
      extra: (
        <>
          <HostItem row={HATCH} />
          <HostList />
        </>
      ),
    });
    await barOf("1");
    dragTo(item("8"), () => screen.getByTestId("host-list"));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ fromRow: "ana", toRow: null, day: "", lastDay: "" }),
    );
    expect(mutations(mock)[0]?.body.row).toEqual({ who: [] });
  });

  it("a press on a source selects no text and starts no native drag", async () => {
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false },
      extra: <HostItem row={PUMP} />,
    });
    await barOf("1");
    // `fireEvent` answers false when the event's default was prevented.
    expect(
      fireEvent(item("9"), new Event("selectstart", { bubbles: true, cancelable: true })),
    ).toBe(true);
    press(item("9"));
    for (const type of ["selectstart", "dragstart"]) {
      expect(fireEvent(item("9"), new Event(type, { bubbles: true, cancelable: true }))).toBe(
        false,
      );
    }
    release(10, 10);
    expect(
      fireEvent(item("9"), new Event("selectstart", { bubbles: true, cancelable: true })),
    ).toBe(true);
  });
});

describe("the carried card (`preview`)", () => {
  const small = () => <b>Pump, small</b>;

  it("follows the pointer from the threshold to the drop, over everything, out of the way", async () => {
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, beforeChange: () => false },
      extra: <HostItem row={PUMP} preview={small} />,
    });
    await barOf("1");
    under(() => null);
    press(item("9"));
    moveTo(11, 11);
    expect(card()).toBeNull();
    moveTo(60, 70);
    const el = card() as HTMLElement;
    expect(el.textContent).toBe("Pump, small");
    expect(el.parentElement).toBe(document.body);
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.className).toContain("udc-planner-drag-card");
    const at = el.style.transform;
    expect(at).toContain("translate");
    moveTo(160, 170);
    expect(card()).toBe(el);
    expect(el.style.transform).not.toBe(at);
    release(160, 170);
    expect(card()).toBeNull();
  });

  it("goes with Escape, and with a cancelled pointer; nothing is written", async () => {
    const beforeChange = vi.fn();
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, beforeChange },
      extra: <HostItem row={PUMP} preview={small} />,
    });
    await barOf("1");
    under(() => screen.getAllByTestId("planner-row")[0] ?? null);
    press(item("9"));
    moveTo(60, 60);
    expect(card()).not.toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(card()).toBeNull();
    release(60, 60);
    press(item("9"));
    moveTo(60, 60);
    expect(card()).not.toBeNull();
    fireEvent.pointerCancel(document, { ...mouse });
    expect(card()).toBeNull();
    expect(beforeChange).not.toHaveBeenCalled();
  });

  it("touch: from the still press on, where the finger rests; a swipe draws none", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const touch = { pointerId: 7, pointerType: "touch", button: 0, buttons: 1 };
      renderPlanner({
        planner: { rows: PEOPLE, unplaced: false },
        extra: <HostItem row={PUMP} preview={small} />,
      });
      await barOf("1");
      under(() => null);
      press(item("9"), touch);
      moveTo(10, 50, touch);
      act(() => {
        vi.advanceTimersByTime(350);
      });
      expect(card()).toBeNull();
      release(10, 50, touch);

      press(item("9"), touch);
      expect(card()).toBeNull();
      act(() => {
        vi.advanceTimersByTime(350);
      });
      const at = card()?.style.transform;
      expect(at).toContain("translate");
      moveTo(60, 60, touch);
      expect(card()?.style.transform).not.toBe(at);
      release(60, 60, touch);
      expect(card()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("without `preview`, or with one that draws nothing, there is no box", async () => {
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false },
      extra: (
        <>
          <HostItem row={PUMP} />
          <HostItem row={GATE} preview={() => null} />
        </>
      ),
    });
    await barOf("1");
    under(() => null);
    for (const id of ["9", "4"]) {
      press(item(id));
      moveTo(60, 60);
      expect(item(id).textContent).toContain("(dragged)");
      expect(card()).toBeNull();
      release(60, 60);
    }
  });

  it("the source carries `data-drag-source` while it is dragged, and only it", async () => {
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false },
      extra: (
        <>
          <HostItem row={PUMP} />
          <HostItem row={GATE} />
        </>
      ),
    });
    await barOf("1");
    under(() => null);
    press(item("9"));
    expect(item("9").hasAttribute("data-drag-source")).toBe(false);
    moveTo(60, 60);
    expect(item("9").hasAttribute("data-drag-source")).toBe(true);
    expect(item("4").hasAttribute("data-drag-source")).toBe(false);
    release(60, 60);
    expect(item("9").hasAttribute("data-drag-source")).toBe(false);
  });
});

describe("a disabled target", () => {
  it("is none: no attribute, never `over`, a drop there writes nothing", async () => {
    const beforeChange = vi.fn();
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, beforeChange },
      extra: <HostList disabled />,
    });
    const bar = await barOf("2");
    const list = screen.getByTestId("host-list");
    expect(list.hasAttribute("data-planner-drop")).toBe(false);
    expect(list.hasAttribute("data-planner-collection")).toBe(false);
    under(() => list);
    press(bar);
    moveTo(60, 60);
    expect(list.dataset.over).toBe("false");
    release(60, 60);
    await new Promise((r) => setTimeout(r, 20));
    expect(beforeChange).not.toHaveBeenCalled();
  });
});

/** The host's own button for a row of its list. */
const opener = (handle: React.RefObject<PlannerHandle | null>, of: Row) => (
  <button type="button" data-testid="opener" onClick={() => handle.current?.openMoveTo(of)}>
    Move to
  </button>
);
const openFromHost = async () => {
  const button = screen.getByTestId("opener");
  act(() => button.focus());
  fireEvent.click(button);
  return screen.findByTestId("planner-move-to-dialog");
};
const select = (dialog: HTMLElement) =>
  within(dialog).getByTestId("planner-move-to-row") as HTMLSelectElement;
const confirm = (dialog: HTMLElement) =>
  within(dialog).getByTestId("planner-move-to-confirm") as HTMLButtonElement;
const optionsOf = (dialog: HTMLElement) => [...select(dialog).options].map((o) => o.text);
const UNPLACED = "\u0000unplaced";

describe("handle.openMoveTo(row)", () => {
  it("a row the grid does not draw goes to a person; the focus is back where it was", async () => {
    const handle = createRef<PlannerHandle>();
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({
      block: COLUMN_BLOCK,
      planner: { rows: PEOPLE, unplaced: false, handle, beforeChange, canDrop },
      extra: opener(handle, PUMP),
    });
    await barOf("1");
    const dialog = await openFromHost();
    expect(within(dialog).getByText("Move Pump")).toBeTruthy();
    // No row is chosen for the person: nothing to confirm until they choose one.
    expect(select(dialog).value).toBe("");
    expect(confirm(dialog).disabled).toBe(true);
    fireEvent.change(select(dialog), { target: { value: "zoran" } });
    expect(confirm(dialog).disabled).toBe(false);
    fireEvent.click(confirm(dialog));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(canDrop).toHaveBeenCalledWith(PUMP, { rowValue: "zoran", day: "2027-03-11" });
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fromRow: null,
        toRow: "zoran",
        day: "2027-03-11",
        via: "move-to",
      }),
    );
    expect(mutations(mock)[0]?.body.row).toMatchObject({ who: ["zoran"], from: "2027-03-11" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("opener")));
  });

  it("cancelled: the focus is back too, nothing asked", async () => {
    const handle = createRef<PlannerHandle>();
    const beforeChange = vi.fn();
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, handle, beforeChange },
      extra: opener(handle, PUMP),
    });
    await barOf("1");
    const dialog = await openFromHost();
    fireEvent.click(within(dialog).getByTestId("planner-move-to-cancel"));
    await waitFor(() => expect(screen.queryByTestId("planner-move-to-dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("opener")));
    expect(beforeChange).not.toHaveBeenCalled();
  });

  it("`canDrag` false: nothing opens", async () => {
    const handle = createRef<PlannerHandle>();
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, handle, canDrag: () => false },
      extra: opener(handle, PUMP),
    });
    await barOf("1");
    fireEvent.click(screen.getByTestId("opener"));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("planner-move-to-dialog")).toBeNull();
  });
});

describe("`moveToUnplaced`: Move to… takes everybody off with the column off", () => {
  const openOn = async (id: string) => {
    const bar = await barOf(id);
    act(() => bar.focus());
    fireEvent.keyDown(bar, { key: "m" });
    return screen.findByTestId("planner-move-to-dialog");
  };

  it("offers the label; choosing it is a drop on a host target", async () => {
    const beforeChange = vi.fn((c: { patch: Record<string, unknown> }) => c.patch);
    const canDrop = vi.fn(() => true);
    const mock = renderPlanner({
      block: COLUMN_BLOCK,
      planner: {
        rows: PEOPLE,
        unplaced: false,
        moveToUnplaced: { label: "Nobody" },
        beforeChange,
        canDrop,
      },
    });
    const dialog = await openOn("1");
    expect(optionsOf(dialog)).toEqual(["Nobody", "Ana", "Zoran"]);
    expect(select(dialog).value).toBe("ana");
    fireEvent.change(select(dialog), { target: { value: UNPLACED } });
    expect(canDrop).toHaveBeenLastCalledWith(ROWS[0], {
      rowValue: null,
      day: "2027-03-10",
      unplaced: true,
    });
    fireEvent.click(confirm(dialog));
    await waitFor(() => expect(mutations(mock)).toHaveLength(1));
    expect(beforeChange).toHaveBeenCalledWith(
      expect.objectContaining({ fromRow: "ana", toRow: null, via: "move-to" }),
    );
    expect(mutations(mock)[0]?.body.row).toEqual({ who: [] });
    // The bar is gone: the keyboard stays in the grid, on the day it was on.
    await waitFor(() => {
      const f = document.activeElement as HTMLElement;
      expect(f.dataset.navLine).toBe("row:ana");
    });
  });

  it("`canDrop` refuses it: it cannot be confirmed", async () => {
    renderPlanner({
      planner: {
        rows: PEOPLE,
        unplaced: false,
        moveToUnplaced: { label: "Nobody" },
        canDrop: (_r, target) => target.unplaced !== true,
      },
    });
    const dialog = await openOn("1");
    fireEvent.change(select(dialog), { target: { value: UNPLACED } });
    expect(within(dialog).getByTestId("planner-move-to-refused")).toBeTruthy();
    expect(confirm(dialog).disabled).toBe(true);
  });

  it("a row opened by the handle starts on it", async () => {
    const handle = createRef<PlannerHandle>();
    renderPlanner({
      planner: { rows: PEOPLE, unplaced: false, handle, moveToUnplaced: { label: "Nobody" } },
      extra: opener(handle, PUMP),
    });
    await barOf("1");
    const dialog = await openFromHost();
    expect(select(dialog).value).toBe(UNPLACED);
  });

  it("the built-in column's own entry stays, the option ignored", async () => {
    renderPlanner({
      block: COLUMN_BLOCK,
      planner: { rows: PEOPLE, moveToUnplaced: { label: "Nobody" } },
    });
    expect(optionsOf(await openOn("1"))).toEqual(["Nedodeljeno", "Ana", "Zoran"]);
  });

  it("without the option the column off offers no such place (as before)", async () => {
    renderPlanner({ block: COLUMN_BLOCK, planner: { rows: PEOPLE, unplaced: false } });
    expect(optionsOf(await openOn("1"))).toEqual(["Ana", "Zoran"]);
  });
});
