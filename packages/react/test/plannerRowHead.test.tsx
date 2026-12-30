// TCKMMM5YRU (R8): the row heads' width — `planner.rowHeadWidth`, `rowHeadResize` and its handle —
// alone and in linked planners. jsdom lays nothing out, so the boxes are given here: the planner's
// width, the frame's visible one, what the token measures. The real pointer and the days' edges
// are the example app's Cypress spec (planner-row-head.cy.ts).
import { type DescribeResponse, type Row, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHostOptions } from "../src/planner/host";
import { UdcPlannerLink } from "../src/planner/PlannerLink";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import { rowHeadKeyWidth, rowHeadLimits } from "../src/planner/rowHead";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const SET = "--udc-frame-row-head-set";
const keyOf = (collection: string) => `udc:planner:row-head-width:${collection}`;

// --- the layout -------------------------------------------------------------------------------
/** The planner's own box, and the grid's visible width in it. */
let plannerW = 1200;
let visibleW = 1000;
/** The token's width in each collection's planner. */
let tokens: Record<string, number> = {};
let hidden = new Set<string>();
const collectionOf = (el: Element) =>
  el.closest<HTMLElement>("[data-collection]")?.dataset.collection ?? "";

const observers = new Set<{ cb: () => void; seen: Set<Element> }>();
class Observer {
  private me: { cb: () => void; seen: Set<Element> };
  constructor(cb: () => void) {
    this.me = { cb, seen: new Set() };
    observers.add(this.me);
  }
  observe(el: Element) {
    this.me.seen.add(el);
  }
  unobserve(el: Element) {
    this.me.seen.delete(el);
  }
  disconnect() {
    observers.delete(this.me);
  }
}
/** The boxes changed: every observer hears it, and the frame after it runs. */
async function resized() {
  await act(async () => {
    for (const o of [...observers]) o.cb();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
}

let clientWidth: PropertyDescriptor | undefined;
beforeEach(() => {
  plannerW = 1200;
  visibleW = 1000;
  tokens = {};
  hidden = new Set();
  observers.clear();
  window.history.replaceState(null, "", "/");
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  vi.stubGlobal("ResizeObserver", Observer);
  clientWidth = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return hidden.has(collectionOf(this)) ? 0 : visibleW;
    },
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    let width = plannerW;
    if (this.hasAttribute("data-scroll-frame-probe")) {
      width = this.style.width.startsWith("var(--udc-frame-row-head-width")
        ? (tokens[collectionOf(this)] ?? 192)
        : 56;
    }
    if (hidden.has(collectionOf(this))) width = 0;
    return DOMRect.fromRect({ x: 0, y: 0, width, height: 400 });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (clientWidth) Object.defineProperty(Element.prototype, "clientWidth", clientWidth);
});

// --- a planner --------------------------------------------------------------------------------
const describeOf = (collection: string): DescribeResponse => ({
  collection,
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
  schema: SchemaDocSchema.parse({
    version: "v1",
    fields: {
      title: { type: "string", required: true },
      from: { type: "date" },
      who: { type: "string_array" },
    },
  }),
  view: ViewConfigSchema.parse({
    available_renderers: ["planner"],
    default_renderer: "planner",
    planner_options: {
      start_field: "from",
      row_field: "who",
      title_field: "title",
      weeks: 4,
      weeks_before: 1,
      presets: ["weeks", "day"],
    },
  }),
  filterable: { fields: [] },
  source_kind: "postgres_jsonb",
});
const DESCRIBES: Record<string, DescribeResponse> = {
  jobs: describeOf("jobs"),
  visits: describeOf("visits"),
};
const ROWS: Row[] = [row("1", 1, { title: "Boiler", from: "2027-03-10", who: ["ana"] })];
const NOW = Date.UTC(2027, 2, 11, 12);
const PEOPLE = [{ value: "ana", label: "Ana" }];

function PlannerOf({ c = "jobs", planner }: { c?: string; planner: PlannerHostOptions }) {
  const props: RendererProps = {
    collection: c,
    describe: DESCRIBES[c] as DescribeResponse,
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
    planner: { rows: PEOPLE, ...planner },
  };
  return (
    <div data-collection={c} data-testid={`host-${c}`}>
      <PlannerRenderer {...props} />
    </div>
  );
}
function mount(children: ReactNode) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(ROWS) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const ui = (c: ReactNode) => (
    <UdcI18nProvider locale="en" htmlLang={false}>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={qc}>
              <TooltipProvider>
                <Toaster>{c}</Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>
  );
  const view = render(ui(children));
  return { unmount: view.unmount, set: (c: ReactNode) => view.rerender(ui(c)) };
}
const one = (planner: PlannerHostOptions) => {
  const v = mount(<PlannerOf planner={planner} />);
  return { ...v, update: (p: PlannerHostOptions) => v.set(<PlannerOf planner={p} />) };
};
/** The host that keeps the width, as an app would. */
function Controlled({
  c,
  start,
  heard,
  ...planner
}: { c?: string; start: number; heard: (px: number) => void } & PlannerHostOptions) {
  const [width, setWidth] = useState(start);
  return (
    <PlannerOf
      {...(c ? { c } : {})}
      planner={{
        ...planner,
        rowHeadWidth: width,
        onRowHeadWidthChange: (px) => {
          heard(px);
          setWidth(px);
        },
      }}
    />
  );
}

/** Two linked planners given one width by their page. */
function BothControlled({ start, heard }: { start: number; heard: (px: number) => void }) {
  const [width, setWidth] = useState(start);
  const planner: PlannerHostOptions = {
    rowHeadResize: RESIZE,
    rowHeadWidth: width,
    onRowHeadWidthChange: (px) => {
      heard(px);
      setWidth(px);
    },
  };
  return (
    <UdcPlannerLink>
      <PlannerOf c="jobs" planner={planner} />
      <PlannerOf c="visits" planner={planner} />
    </UdcPlannerLink>
  );
}

const RESIZE = { min: 120, max: 400, minDays: 300 };
const host = (c = "jobs") => screen.getByTestId(`host-${c}`);
const frame = (c = "jobs") =>
  host(c).querySelector<HTMLElement>('[data-testid="planner-frame"]') as HTMLElement;
/** The width drawn over the token's; `""`: the token's. */
const drawn = (c = "jobs") => frame(c).style.getPropertyValue(SET);
const maybeHandle = (c = "jobs") =>
  host(c).querySelector<HTMLElement>('[data-testid="planner-row-head-handle"]');
const handle = (c = "jobs") => maybeHandle(c) as HTMLElement;
const now = (c = "jobs") => handle(c).getAttribute("aria-valuenow");
const press = (key: string, c = "jobs") => fireEvent.keyDown(handle(c), { key });
const down = (c = "jobs") =>
  fireEvent.pointerDown(handle(c), { button: 0, pointerId: 1, clientX: 500 });
const move = (dx: number, c = "jobs") =>
  fireEvent.pointerMove(handle(c), { pointerId: 1, clientX: 500 + dx });
const up = (c = "jobs") => fireEvent.pointerUp(handle(c), { pointerId: 1 });
const drag = (dx: number, c = "jobs") => {
  down(c);
  move(dx / 2, c);
  move(dx, c);
  up(c);
};

describe("the limits and the keys", () => {
  it("from min to max, less what the days need; min stands when both do not fit", () => {
    expect(rowHeadLimits(RESIZE, 1000)).toEqual({ min: 120, max: 400 });
    expect(rowHeadLimits(RESIZE, 600)).toEqual({ min: 120, max: 300 });
    expect(rowHeadLimits(RESIZE, 350)).toEqual({ min: 120, max: 120 });
    // Not laid out: nothing to take the days' room from.
    expect(rowHeadLimits(RESIZE, 0)).toEqual({ min: 120, max: 400 });
  });

  it("arrows by 16px, Home and End to the ends, any other key is not the handle's", () => {
    const l = { min: 120, max: 400 };
    expect(rowHeadKeyWidth("ArrowRight", 200, l)).toBe(216);
    expect(rowHeadKeyWidth("ArrowLeft", 200, l)).toBe(184);
    expect(rowHeadKeyWidth("ArrowLeft", 125, l)).toBe(120);
    expect(rowHeadKeyWidth("ArrowRight", 395, l)).toBe(400);
    expect(rowHeadKeyWidth("Home", 200, l)).toBe(120);
    expect(rowHeadKeyWidth("End", 200, l)).toBe(400);
    expect(rowHeadKeyWidth("ArrowUp", 200, l)).toBeNull();
  });
});

describe("planner.rowHeadWidth", () => {
  it("without either option the token holds, nothing is set and there is no handle", () => {
    localStorage.setItem(keyOf("jobs"), "300");
    one({});
    expect(drawn()).toBe("");
    expect(maybeHandle()).toBeNull();
  });

  it("alone: that many px over the token, with no handle; it follows the host and goes back", () => {
    const { update } = one({ rowHeadWidth: 240 });
    expect(drawn()).toBe("240px");
    expect(maybeHandle()).toBeNull();
    const head = frame().querySelector<HTMLElement>('[data-testid="scroll-frame-row-head"]');
    expect(head?.style.width ?? "").toContain(SET);
    update({ rowHeadWidth: 180 });
    expect(drawn()).toBe("180px");
    update({});
    expect(drawn()).toBe("");
  });

  it("the Day's column is what these heads leave", () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    one({ rowHeadWidth: 240 });
    expect(frame().style.getPropertyValue("--udc-frame-col-width")).toContain(SET);
  });

  it("no number of px counts as not given", () => {
    one({ rowHeadWidth: Number.NaN });
    expect(drawn()).toBe("");
  });

  it("the narrow layout keeps its own width", async () => {
    one({ rowHeadWidth: 240 });
    plannerW = 500;
    await resized();
    expect(drawn()).toBe("");
    plannerW = 1200;
    await resized();
    expect(drawn()).toBe("240px");
  });
});

describe("planner.rowHeadResize", () => {
  it("draws a named, focusable separator beside the grid, not in it", () => {
    one({ rowHeadResize: RESIZE });
    const h = handle();
    expect(h).toHaveAttribute("role", "separator");
    expect(h).toHaveAttribute("aria-orientation", "vertical");
    expect(h).toHaveAccessibleName("Resize the row heads");
    expect(h).toHaveAttribute("tabindex", "0");
    expect(h).toHaveAttribute("aria-valuenow", "192");
    expect(h).toHaveAttribute("aria-valuemin", "120");
    expect(h).toHaveAttribute("aria-valuemax", "400");
    expect(frame()).not.toContainElement(h);
    expect(drawn()).toBe("");
  });

  it("uncontrolled: a drag is drawn as it goes, told and stored once at its end", () => {
    const heard = vi.fn();
    const { unmount } = one({ rowHeadResize: RESIZE, onRowHeadWidthChange: heard });
    down();
    move(20);
    expect(drawn()).toBe("212px");
    expect(now()).toBe("212");
    expect(handle()).toHaveAttribute("data-dragging");
    move(60);
    expect(drawn()).toBe("252px");
    expect(heard).not.toHaveBeenCalled();
    expect(localStorage.getItem(keyOf("jobs"))).toBeNull();
    up();
    expect(heard.mock.calls).toEqual([[252]]);
    expect(localStorage.getItem(keyOf("jobs"))).toBe("252");
    expect(drawn()).toBe("252px");
    expect(handle()).not.toHaveAttribute("data-dragging");
    unmount();
    one({ rowHeadResize: RESIZE });
    expect(drawn()).toBe("252px");
    expect(now()).toBe("252");
  });

  it("a stored value that is no width is none", () => {
    localStorage.setItem(keyOf("jobs"), "wide");
    one({ rowHeadResize: RESIZE });
    expect(drawn()).toBe("");
    expect(now()).toBe("192");
  });

  it("a press without a move, a drag back to where it began, a lost pointer: nothing is told", () => {
    const heard = vi.fn();
    one({ rowHeadResize: RESIZE, onRowHeadWidthChange: heard });
    down();
    move(2);
    up();
    down();
    move(50);
    move(0);
    up();
    down();
    move(50);
    expect(drawn()).toBe("242px");
    fireEvent.pointerCancel(handle(), { pointerId: 1 });
    expect(drawn()).toBe("");
    expect(now()).toBe("192");
    expect(heard).not.toHaveBeenCalled();
  });

  it("controlled: the host's value holds, nothing is stored", () => {
    localStorage.setItem(keyOf("jobs"), "300");
    const heard = vi.fn();
    mount(<Controlled start={200} heard={heard} rowHeadResize={RESIZE} />);
    expect(drawn()).toBe("200px");
    drag(40);
    expect(heard.mock.calls).toEqual([[240]]);
    expect(drawn()).toBe("240px");
    expect(localStorage.getItem(keyOf("jobs"))).toBe("300");
  });

  it("controlled by a host that does not follow: back to its value", () => {
    one({ rowHeadResize: RESIZE, rowHeadWidth: 200 });
    drag(40);
    expect(drawn()).toBe("200px");
    expect(now()).toBe("200");
  });

  it("the keys: 16px a press, Home, End; at an end nothing more is told", () => {
    const heard = vi.fn();
    mount(<Controlled start={200} heard={heard} rowHeadResize={RESIZE} />);
    press("ArrowRight");
    press("ArrowLeft");
    press("ArrowLeft");
    press("Home");
    press("Home");
    press("End");
    press("ArrowRight");
    expect(heard.mock.calls.flat()).toEqual([216, 200, 184, 120, 400]);
    expect(drawn()).toBe("400px");
    // A key with a modifier is not the handle's, and is left to the page.
    expect(fireEvent.keyDown(handle(), { key: "ArrowLeft", ctrlKey: true })).toBe(true);
    expect(press("ArrowLeft")).toBe(false);
    expect(heard).toHaveBeenCalledTimes(6);
  });

  it("a double click: the token's width again; uncontrolled, nothing stays stored", () => {
    const heard = vi.fn();
    one({ rowHeadResize: RESIZE, onRowHeadWidthChange: heard });
    drag(100);
    fireEvent.doubleClick(handle());
    expect(heard.mock.calls.flat()).toEqual([292, 192]);
    expect(drawn()).toBe("");
    expect(localStorage.getItem(keyOf("jobs"))).toBeNull();
    // There already.
    fireEvent.doubleClick(handle());
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("controlled, a double click asks for the token's width, not the first `rowHeadWidth`", () => {
    const heard = vi.fn();
    mount(<Controlled start={300} heard={heard} rowHeadResize={RESIZE} />);
    fireEvent.doubleClick(handle());
    expect(heard.mock.calls).toEqual([[192]]);
    expect(drawn()).toBe("192px");
  });

  it("stops at min and max", () => {
    const heard = vi.fn();
    one({ rowHeadResize: RESIZE, onRowHeadWidthChange: heard });
    drag(900);
    drag(-900);
    expect(heard.mock.calls.flat()).toEqual([400, 120]);
  });

  it("a value or a token outside the limits is drawn within them, and nobody is told", () => {
    const heard = vi.fn();
    const { update } = one({
      rowHeadResize: RESIZE,
      rowHeadWidth: 900,
      onRowHeadWidthChange: heard,
    });
    expect(drawn()).toBe("400px");
    update({ rowHeadResize: { ...RESIZE, min: 220 }, onRowHeadWidthChange: heard });
    expect(drawn()).toBe("220px");
    expect(heard).not.toHaveBeenCalled();
  });

  it("the days keep minDays while the planner shrinks; the width comes back with the room", async () => {
    const heard = vi.fn();
    one({ rowHeadResize: RESIZE, rowHeadWidth: 380, onRowHeadWidthChange: heard });
    expect(drawn()).toBe("380px");
    visibleW = 600;
    await resized();
    expect(drawn()).toBe("300px");
    expect(now()).toBe("300");
    expect(handle()).toHaveAttribute("aria-valuemax", "300");
    visibleW = 1000;
    await resized();
    expect(drawn()).toBe("380px");
    expect(heard).not.toHaveBeenCalled();
  });

  it("under `above` the token's width and no handle, without a word to the host", async () => {
    const heard = vi.fn();
    one({
      rowHeadResize: { ...RESIZE, above: 1100 },
      rowHeadWidth: 260,
      onRowHeadWidthChange: heard,
    });
    expect(drawn()).toBe("260px");
    plannerW = 1099;
    await resized();
    expect(drawn()).toBe("");
    expect(maybeHandle()).toBeNull();
    plannerW = 1100;
    await resized();
    expect(drawn()).toBe("260px");
    expect(maybeHandle()).not.toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });

  it("the narrow layout: its own width and no handle, whatever was dragged", async () => {
    localStorage.setItem(keyOf("jobs"), "300");
    one({ rowHeadResize: RESIZE });
    expect(drawn()).toBe("300px");
    plannerW = 500;
    await resized();
    expect(drawn()).toBe("");
    expect(maybeHandle()).toBeNull();
    expect(localStorage.getItem(keyOf("jobs"))).toBe("300");
  });

  it("the token changes (a stylesheet, the root's type size): the handle goes with it", async () => {
    one({ rowHeadResize: RESIZE });
    tokens = { jobs: 224 };
    await resized();
    expect(now()).toBe("224");
  });
});

describe("linked planners", () => {
  const both = (jobs: PlannerHostOptions, visits: PlannerHostOptions | null) => (
    <UdcPlannerLink>
      <PlannerOf key="jobs" c="jobs" planner={jobs} />
      {visits ? <PlannerOf key="visits" c="visits" planner={visits} /> : null}
    </UdcPlannerLink>
  );
  const widths = () => [drawn("jobs"), drawn("visits")];

  it("uncontrolled: a drag in either moves both, is told by that one and kept by both", () => {
    const [a, b] = [vi.fn(), vi.fn()];
    mount(
      both(
        { rowHeadResize: RESIZE, onRowHeadWidthChange: a },
        { rowHeadResize: RESIZE, onRowHeadWidthChange: b },
      ),
    );
    down("visits");
    move(60, "visits");
    expect(widths()).toEqual(["252px", "252px"]);
    expect([now("jobs"), now("visits")]).toEqual(["252", "252"]);
    up("visits");
    expect(widths()).toEqual(["252px", "252px"]);
    expect(b.mock.calls).toEqual([[252]]);
    expect(a).not.toHaveBeenCalled();
    expect(localStorage.getItem(keyOf("jobs"))).toBe("252");
    expect(localStorage.getItem(keyOf("visits"))).toBe("252");
    press("ArrowLeft", "jobs");
    expect(widths()).toEqual(["236px", "236px"]);
    expect(a.mock.calls).toEqual([[236]]);
    fireEvent.doubleClick(handle("visits"));
    expect(widths()).toEqual(["", ""]);
  });

  it("one without the option follows the other's", () => {
    mount(both({}, { rowHeadResize: RESIZE }));
    drag(-40, "visits");
    // Narrower than the first one's own token: a dragged width is not "the widest".
    expect(widths()).toEqual(["152px", "152px"]);
    expect(localStorage.getItem(keyOf("jobs"))).toBeNull();
  });

  it("both controlled by one value of the host's", () => {
    const heard = vi.fn();
    mount(<BothControlled start={200} heard={heard} />);
    expect(widths()).toEqual(["200px", "200px"]);
    drag(48, "visits");
    expect(heard.mock.calls).toEqual([[248]]);
    expect(widths()).toEqual(["248px", "248px"]);
  });

  it("a controlled one dragged moves an uncontrolled one too", () => {
    const heard = vi.fn();
    mount(
      <UdcPlannerLink>
        <Controlled c="jobs" start={200} heard={heard} rowHeadResize={RESIZE} />
        <PlannerOf c="visits" planner={{ rowHeadResize: RESIZE }} />
      </UdcPlannerLink>,
    );
    expect(widths()).toEqual(["200px", "200px"]);
    drag(30, "jobs");
    expect(widths()).toEqual(["230px", "230px"]);
    expect(localStorage.getItem(keyOf("visits"))).toBe("230");
  });

  it("given different values the first one's holds, with one warning; alone, each its own", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { set } = mount(both({ rowHeadWidth: 200 }, { rowHeadWidth: 260 }));
    await resized();
    expect(widths()).toEqual(["200px", "200px"]);
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said.filter((m) => m.includes("planner.rowHeadWidth"))).toHaveLength(1);
    // The first one in a hidden tab: only the second is shown.
    hidden.add("jobs");
    await resized();
    expect(drawn("visits")).toBe("260px");
    hidden.clear();
    await resized();
    expect(widths()).toEqual(["200px", "200px"]);
    set(
      <UdcPlannerLink>
        <PlannerOf key="visits" c="visits" planner={{ rowHeadWidth: 260 }} />
      </UdcPlannerLink>,
    );
    expect(drawn("visits")).toBe("260px");
  });

  it("warns when one is controlled and another, with the handle, is not", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(both({ rowHeadWidth: 200 }, { rowHeadResize: RESIZE }));
    await resized();
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said.filter((m) => m.includes("rowHeadResize"))).toHaveLength(1);
  });

  it("agreeing values say nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(both({ rowHeadWidth: 200 }, { rowHeadWidth: 200 }));
    await resized();
    expect(warn).not.toHaveBeenCalled();
  });

  it("the one that was dragged leaves: the other's days stay where they are", () => {
    const { set } = mount(both({}, { rowHeadResize: RESIZE }));
    drag(60, "visits");
    set(both({}, null));
    expect(drawn("jobs")).toBe("252px");
  });
});
