// TCKXCHNXQX (R7): `<UdcPlannerLink>`, two planners of two collections on the same days. jsdom lays
// nothing out, so the geometry a browser would give is mocked: a frame 800px wide, its content as
// wide as its row heads and columns, `scrollLeft` clamped to it and announced by a `scroll` event
// that comes later, as a browser's does (`frames()` delivers them), every write counted. The real
// layout, wheel and paint are the example app's Cypress spec (planner-link.cy.ts).
import {
  type DescribeResponse,
  type PlannerOptionsInput,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef, type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHandle, PlannerHostOptions, PlannerView } from "../src/planner/host";
import { UdcPlannerLink } from "../src/planner/PlannerLink";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { createMemoryUrlStateAdapter } from "../src/url-state/adapters";
import { UdcUrlStateProvider } from "../src/url-state/UrlState";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const COL = 56;
const VIEW_W = 800;

// --- geometry -------------------------------------------------------------------------------
/** The row heads' own width of each collection's planner. */
let rowHeads: Record<string, number> = {};
/** Collections whose planner is in a hidden tab (not laid out). */
let hidden = new Set<string>();
const offsets = new WeakMap<Element, number>();
const writes = new WeakMap<Element, number>();
let announced = new Set<Element>();
/** Smooth scrolls under way: where to. A plain write ends one. */
let smooth = new Map<Element, number>();
const collectionOf = (el: Element) =>
  el.closest<HTMLElement>("[data-collection]")?.dataset.collection ?? "";
const isHidden = (el: Element) => hidden.has(collectionOf(el));

const saved: [object, string, PropertyDescriptor | undefined][] = [];
function define(proto: object, key: string, desc: PropertyDescriptor) {
  saved.push([proto, key, Object.getOwnPropertyDescriptor(proto, key)]);
  Object.defineProperty(proto, key, { configurable: true, ...desc });
}
const contentWidth = (el: Element) => {
  const cols = Number(el.getAttribute("data-columns") ?? 0);
  return 192 + cols * COL;
};
function put(el: Element, left: number) {
  const next = Math.max(0, Math.min(Math.max(0, contentWidth(el) - VIEW_W), left));
  if (isHidden(el) || (offsets.get(el) ?? 0) === next) return;
  offsets.set(el, next);
  announced.add(el);
}

beforeEach(() => {
  rowHeads = {};
  hidden = new Set();
  announced = new Set();
  smooth = new Map();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  define(Element.prototype, "scrollLeft", {
    get(this: Element) {
      return isHidden(this) ? 0 : (offsets.get(this) ?? 0);
    },
    set(this: Element, v: number) {
      writes.set(this, (writes.get(this) ?? 0) + 1);
      smooth.delete(this);
      put(this, v);
    },
  });
  define(Element.prototype, "scrollTo", {
    value(this: Element, o: ScrollToOptions) {
      if (o.behavior === "smooth") smooth.set(this, o.left ?? 0);
      else {
        smooth.delete(this);
        put(this, o.left ?? 0);
      }
    },
  });
  define(Element.prototype, "clientWidth", {
    get(this: Element) {
      return isHidden(this) ? 0 : VIEW_W;
    },
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    let width = VIEW_W;
    if (this.hasAttribute("data-scroll-frame-probe")) {
      const w = this.style.width;
      if (isHidden(this)) width = 0;
      else if (w.startsWith("var(--udc-frame-row-head-width"))
        width = rowHeads[collectionOf(this)] ?? 192;
      else width = COL;
    }
    return DOMRect.fromRect({ x: 0, y: 0, width, height: 400 });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const [proto, key, desc] of saved.splice(0).reverse()) {
    if (desc) Object.defineProperty(proto, key, desc);
    else delete (proto as Record<string, unknown>)[key];
  }
});

/** Deliver the scroll events there are, and the frame after them, until nothing moves. */
async function frames(n = 4) {
  for (let i = 0; i < n; i++) {
    await act(async () => {
      const now = [...announced];
      announced.clear();
      for (const el of now) el.dispatchEvent(new Event("scroll"));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
  }
}
/** The user scrolls a planner to `left`; only this frame's scroll events are delivered. */
function userScroll(el: Element, left: number) {
  put(el, left);
  act(() => {
    const now = [...announced];
    announced.clear();
    for (const e of now) e.dispatchEvent(new Event("scroll"));
  });
}

// --- two collections ------------------------------------------------------------------------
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
  options: Partial<PlannerOptionsInput> = {},
): DescribeResponse {
  return {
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
    schema,
    view: ViewConfigSchema.parse({
      available_renderers: ["planner"],
      default_renderer: "planner",
      planner_options: {
        start_field: "from",
        end_field: "to",
        row_field: "who",
        title_field: "title",
        weeks: 8,
        weeks_before: 2,
        presets: ["weeks", "day"],
        ...options,
      },
    }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}
const ROWS: Row[] = [
  row("1", 1, { title: "Boiler", from: "2027-03-10", to: "2027-03-12", who: ["ana"] }),
];
const PEOPLE = [{ value: "ana", label: "Ana" }];
// Thursday 2027-03-11: the window of 8 weeks, 2 before, is 2027-02-22 … 2027-04-18, today's
// column 17, the strip opens at column 15.
const NOW = Date.UTC(2027, 2, 11, 12);
const OPEN = 15 * COL;

interface Spec {
  collection: string;
  options?: Partial<PlannerOptionsInput>;
  planner?: PlannerHostOptions;
  /** Its data view has a URL state of its own (`urlState`). */
  memory?: ReturnType<typeof createMemoryUrlStateAdapter>;
}
const describes = new Map<string, DescribeResponse>();
function PlannerOf({ collection, options, planner, memory }: Spec) {
  const key = `${collection} ${JSON.stringify(options ?? {})}`;
  const doc = describes.get(key) ?? describeOf(collection, options);
  describes.set(key, doc);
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
    planner: { rows: PEOPLE, ...planner },
  };
  const ui = (
    <div data-collection={collection} data-testid={`host-${collection}`}>
      <PlannerRenderer {...props} />
    </div>
  );
  return memory ? <UdcUrlStateProvider adapter={memory}>{ui}</UdcUrlStateProvider> : ui;
}

function mount(children: ReactNode, linked = true) {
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
                <Toaster>{linked ? <UdcPlannerLink>{c}</UdcPlannerLink> : c}</Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>
  );
  const view = render(ui(children));
  return {
    mock,
    unmount: view.unmount,
    set: (c: ReactNode) => view.rerender(ui(c)),
    windows: (collection: string) =>
      mock.calls
        .filter((c) => c.action === "list" && c.body.collection === collection)
        .map((c) => JSON.stringify(c.body.filter)),
  };
}

const host = (c: string) => screen.getByTestId(`host-${c}`);
const root = (c: string) =>
  host(c).querySelector<HTMLElement>(':scope > [data-testid="planner"]') as HTMLElement;
const frame = (c: string) =>
  root(c).querySelector<HTMLElement>(
    '.udc-planner-layout [data-testid="planner-frame"]',
  ) as HTMLElement;
const window_ = (c: string) => [root(c).dataset.from, root(c).dataset.days];
/** The day at the left edge, as days (and a part) from 1970: what must be the same in all. */
const dayAtEdge = (c: string) =>
  Date.parse(`${root(c).dataset.from}T00:00:00Z`) / 86_400_000 + frame(c).scrollLeft / COL;
const expectAligned = (a = "jobs", b = "visits") =>
  expect(dayAtEdge(b)).toBeCloseTo(dayAtEdge(a), 6);
const today = (c: string) =>
  [...root(c).querySelectorAll<HTMLElement>('[data-testid="planner-day"][data-today]')].map(
    (d) => d.dataset.day,
  );

const both = (jobs: Partial<Spec> = {}, visits: Partial<Spec> | null = {}) => (
  <>
    <PlannerOf key="jobs" collection="jobs" {...jobs} />
    {visits ? <PlannerOf key="visits" collection="visits" {...visits} /> : null}
  </>
);
/** The second planner in the first one's dock. */
const docked = (visits: Partial<Spec> | null = {}) => (
  <PlannerOf
    collection="jobs"
    planner={{
      dock: {
        render: () => (visits ? <PlannerOf collection="visits" {...visits} /> : <p>table</p>),
      },
    }}
  />
);

describe("without a link", () => {
  it("two planners are each on their own", async () => {
    mount(both({}, { options: { weeks: 4, weeks_before: 1 } }), false);
    await frames();
    expect(window_("jobs")).toEqual(["2027-02-22", "56"]);
    expect(window_("visits")).toEqual(["2027-03-01", "28"]);
    const before = frame("visits").scrollLeft;
    userScroll(frame("jobs"), 1200);
    await frames();
    expect(frame("visits").scrollLeft).toBe(before);
    expect(root("jobs")).not.toHaveAttribute("data-linked");
    expect(frame("jobs").style.overflowY).toBe("auto");
  });
});

describe("the strip", () => {
  it("is the first planner's in document order; each lists its own collection once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { windows } = mount(
      both({}, { options: { weeks: 4, weeks_before: 1, today_offset_days: 5, day_width: 40 } }),
    );
    await frames();
    expect(window_("jobs")).toEqual(["2027-02-22", "56"]);
    expect(window_("visits")).toEqual(["2027-02-22", "56"]);
    expect(frame("jobs").scrollLeft).toBe(OPEN);
    expect(frame("visits").scrollLeft).toBe(OPEN);
    expect(today("visits")).toEqual(["2027-03-11"]);
    expect(windows("jobs")).toHaveLength(1);
    // Not its own window first.
    expect(windows("visits")).toEqual(windows("jobs"));
    const said = warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("strip"));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('"visits" follows the strip of "jobs"');
    expect(said[0]).toMatch(
      /weeks 4 \(jobs: 8\), weeks_before 1 \(jobs: 2\), today_offset_days 5 \(jobs: 2\), day_width 40/,
    );
    expect(said[0]).not.toContain("load_weeks");
  });

  it("says nothing when the options agree", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(both());
    await frames();
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("UdcPlannerLink"))).toEqual([]);
  });

  it("holds in the first one's dock, whose planner commits first", async () => {
    mount(docked({ options: { weeks: 20, weeks_before: 9 } }));
    await frames();
    expect(window_("jobs")).toEqual(["2027-02-22", "56"]);
    expect(window_("visits")).toEqual(["2027-02-22", "56"]);
    expectAligned();
  });

  it("a leader that arrives after its follower takes the strip over", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const small = { options: { weeks: 4, weeks_before: 1 } };
    const { set } = mount([<PlannerOf key="visits" collection="visits" {...small} />]);
    await frames();
    expect(window_("visits")).toEqual(["2027-03-01", "28"]);
    set([
      <PlannerOf key="jobs" collection="jobs" />,
      <PlannerOf key="visits" collection="visits" {...small} />,
    ]);
    await frames();
    // Nobody had moved it: opened as the leader's view says.
    expect(window_("visits")).toEqual(["2027-02-22", "56"]);
    expect(frame("jobs").scrollLeft).toBe(OPEN);
    expectAligned();
  });

  it("moved already, it keeps the day at the edge and what is loaded", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const big = { options: { weeks: 12, weeks_before: 4, load_weeks: 0 } };
    const { set } = mount([<PlannerOf key="visits" collection="visits" {...big} />]);
    await frames();
    userScroll(frame("visits"), 1000);
    await frames();
    const day = dayAtEdge("visits");
    set([
      <PlannerOf key="jobs" collection="jobs" />,
      <PlannerOf key="visits" collection="visits" {...big} />,
    ]);
    await frames();
    expect(window_("jobs")).toEqual(["2027-02-08", "84"]);
    expect(window_("visits")).toEqual(["2027-02-08", "84"]);
    expect(dayAtEdge("visits")).toBeCloseTo(day, 6);
    expectAligned();
  });

  it("grows for both when either reaches an end, once, and nothing on screen moves", async () => {
    const { windows } = mount(both());
    await frames();
    userScroll(frame("visits"), 100);
    const day = dayAtEdge("visits");
    await frames();
    expect(window_("jobs")).toEqual(["2027-01-25", "84"]);
    expect(window_("visits")).toEqual(["2027-01-25", "84"]);
    expect(dayAtEdge("visits")).toBeCloseTo(day, 6);
    expectAligned();
    expect(windows("jobs")).toHaveLength(2);
    expect(windows("visits")).toEqual(windows("jobs"));
    // The other end, from the other planner.
    userScroll(frame("jobs"), 99_999);
    await frames(2);
    expect(window_("visits")).toEqual(["2027-01-25", "112"]);
    expectAligned();
  });

  it("holds under StrictMode's double effects", async () => {
    mount(<StrictMode>{both()}</StrictMode>);
    await frames();
    userScroll(frame("visits"), 1100);
    expect(frame("jobs").scrollLeft).toBe(1100);
    expect(
      root("jobs").querySelectorAll('[data-scroll-frame-probe][aria-hidden="true"]'),
    ).toHaveLength(1);
  });
});

describe("the sideways scroll", () => {
  it("one planner's scroll is the other's in the same event, both ways, with no echo", async () => {
    mount(both());
    await frames();
    const a = frame("jobs");
    const b = frame("visits");
    const wrote = writes.get(a) ?? 0;
    // Momentum: a scroll event a frame, the echo of the last one's write among them.
    for (let left = OPEN; left < OPEN + 400; left += 37) {
      userScroll(a, left);
      expect(b.scrollLeft).toBe(left);
    }
    await frames();
    expect(a.scrollLeft).toBe(b.scrollLeft);
    // The planner under the fingers was never written to.
    expect(writes.get(a) ?? 0).toBe(wrote);
    const wroteB = writes.get(b) ?? 0;
    userScroll(b, 700);
    expect(a.scrollLeft).toBe(700);
    await frames();
    expect(b.scrollLeft).toBe(700);
    expect(writes.get(b) ?? 0).toBe(wroteB);
  });

  it("up and down each scrolls on its own", async () => {
    mount(both());
    await frames();
    const wrote = writes.get(frame("visits")) ?? 0;
    act(() => {
      frame("jobs").scrollTop = 120;
      frame("jobs").dispatchEvent(new Event("scroll"));
    });
    expect(frame("visits").scrollTop).toBe(0);
    expect(writes.get(frame("visits")) ?? 0).toBe(wrote);
  });

  it("the handle of either moves both; a new command stops the other's smooth scroll", async () => {
    const a = createRef<PlannerHandle>();
    const b = createRef<PlannerHandle>();
    mount(both({ planner: { handle: a } }, { planner: { handle: b } }));
    await frames();
    act(() => b.current?.step(1));
    expect(smooth.get(frame("visits"))).toBe(OPEN + 7 * COL);
    // Its frames move the first planner too.
    userScroll(frame("visits"), OPEN + 200);
    expect(frame("jobs").scrollLeft).toBe(OPEN + 200);
    act(() => a.current?.today());
    expect(smooth.has(frame("visits"))).toBe(false);
    expect(smooth.get(frame("jobs"))).toBe(OPEN);
    // So does the user's own gesture.
    act(() => void fireEvent.wheel(frame("visits")));
    expect(smooth.has(frame("jobs"))).toBe(false);
  });

  it("a planner in a hidden tab joins where the others went when it is shown", async () => {
    const observers: { cb: () => void; seen: Element[] }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        me: { cb: () => void; seen: Element[] };
        constructor(cb: () => void) {
          this.me = { cb, seen: [] };
          observers.push(this.me);
        }
        observe(el: Element) {
          this.me.seen.push(el);
        }
        unobserve() {}
        disconnect() {
          this.me.seen = [];
        }
      },
    );
    hidden.add("visits");
    const handle = createRef<PlannerHandle>();
    mount(both({}, { planner: { handle } }));
    await frames();
    userScroll(frame("jobs"), 1111);
    await frames();
    // A command of the hidden one scrolls one that is on screen.
    act(() => handle.current?.today());
    expect(smooth.get(frame("jobs"))).toBe(OPEN);
    hidden.clear();
    act(() => {
      for (const o of observers) if (o.seen.includes(frame("visits"))) o.cb();
    });
    await frames();
    expect(frame("jobs").scrollLeft).toBe(1111);
    expect(frame("visits").scrollLeft).toBe(1111);
    vi.unstubAllGlobals();
  });

  it("the row heads are as wide as the widest; the scrollbar is there in both", async () => {
    rowHeads = { jobs: 192, visits: 240 };
    const { set } = mount(both());
    await frames();
    const shared = (c: string) => frame(c).style.getPropertyValue("--udc-frame-row-head-linked");
    expect(shared("jobs")).toBe("240px");
    expect(shared("visits")).toBe("");
    expect(
      root("jobs").querySelector<HTMLElement>('[data-testid="scroll-frame-row-head"]')?.style.width,
    ).toContain("--udc-frame-row-head-linked");
    for (const c of ["jobs", "visits"]) expect(frame(c).style.overflowY).toBe("scroll");
    // The wider one leaves: the days of the one that stays do not move.
    set(both({}, null));
    await frames();
    expect(shared("jobs")).toBe("240px");
  });
});

describe("the preset and the Day's days", () => {
  const day = (c: string) => [root(c).dataset.preset, root(c).dataset.from, root(c).dataset.days];

  it("one ?preset= for both, written once by a switch in either", async () => {
    const views: Record<string, PlannerView[]> = { jobs: [], visits: [] };
    const heard = { jobs: vi.fn(), visits: vi.fn() };
    const of = (c: "jobs" | "visits") => ({
      planner: {
        onViewChange: (v: PlannerView) => void views[c]?.push(v),
        onPresetChange: heard[c],
      },
    });
    mount(both(of("jobs"), of("visits")));
    await frames();
    expect(views.visits?.map((v) => v.preset)).toEqual(["weeks"]);
    const replace = vi.spyOn(window.history, "replaceState");
    fireEvent.click(within(root("visits")).getByTestId("planner-preset-day"));
    await frames();
    expect(new URLSearchParams(window.location.search).get("preset")).toBe("day");
    expect(replace).toHaveBeenCalledTimes(1);
    expect(day("jobs")).toEqual(["day", "2027-03-11", "1"]);
    expect(day("visits")).toEqual(["day", "2027-03-11", "1"]);
    for (const c of ["jobs", "visits"] as const) {
      expect(views[c]?.map((v) => v.preset)).toEqual(["weeks", "day"]);
      expect(heard[c].mock.calls).toEqual([["day"]]);
    }
  });

  it("the leader's URL state counts, not a follower's own", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-15&to=2027-03-17");
    const memory = createMemoryUrlStateAdapter({ preset: "weeks" });
    const handle = createRef<PlannerHandle>();
    const { set } = mount(both({}, { memory, planner: { handle } }));
    await frames();
    expect(day("visits")).toEqual(["day", "2027-03-15", "3"]);
    act(() => handle.current?.step(1));
    await frames();
    expect(day("jobs")).toEqual(["day", "2027-03-18", "3"]);
    expect(day("visits")).toEqual(["day", "2027-03-18", "3"]);
    expect(new URLSearchParams(window.location.search).get("date")).toBe("2027-03-18");
    expect(memory.get().toString()).toBe("preset=weeks");
    // The leader goes: the other stays on what it shows, in its own URL state from now on.
    set([<PlannerOf key="visits" collection="visits" memory={memory} planner={{ handle }} />]);
    await frames();
    expect(day("visits")).toEqual(["day", "2027-03-18", "3"]);
    expect(memory.get().get("preset")).toBe("day");
    act(() => handle.current?.setPreset("weeks"));
    await frames();
    expect(root("visits").dataset.preset).toBe("weeks");
  });

  it("a preset and a range the host gives one of them hold for all, and are asked of it", async () => {
    const onPresetChange = vi.fn();
    const onDayRangeChange = vi.fn();
    const given: PlannerHostOptions = {
      preset: "day",
      onPresetChange,
      dayRange: { from: "2027-03-20", to: "2027-03-21" },
      onDayRangeChange,
    };
    const { set } = mount(both({}, { planner: given }));
    await frames();
    expect(day("jobs")).toEqual(["day", "2027-03-20", "2"]);
    fireEvent.click(within(root("jobs")).getByTestId("planner-day-next"));
    expect(onDayRangeChange).toHaveBeenLastCalledWith({ from: "2027-03-22", to: "2027-03-23" });
    fireEvent.click(within(root("jobs")).getByTestId("planner-preset-weeks"));
    expect(onPresetChange).toHaveBeenLastCalledWith("weeks");
    expect(window.location.search).toBe("");
    expect(day("jobs")).toEqual(["day", "2027-03-20", "2"]);
    set(both({}, { planner: { ...given, preset: "weeks" } }));
    await frames();
    expect(root("jobs").dataset.preset).toBe("weeks");
    expectAligned();
  });

  it("on a conflict the leader's holds, with a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(both({ planner: { preset: "weeks" } }, { planner: { preset: "day" } }));
    await frames();
    expect(root("visits").dataset.preset).toBe("weeks");
    const said = warn.mock.calls.map((c) => String(c[0]));
    expect(said.filter((m) => m.includes("planner.preset"))).toHaveLength(1);
    expect(said[0]).toContain('that of "jobs" holds for all');
  });

  it("a follower whose view lacks the preset stays on its own, with a warning; it offers no other", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11");
    mount(both({}, { options: { presets: ["weeks"] } }));
    await frames();
    expect(root("jobs").dataset.preset).toBe("day");
    expect(root("visits").dataset.preset).toBe("weeks");
    expect(within(root("visits")).queryByTestId("planner-presets")).toBeNull();
    expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("no preset"))).toEqual(
      [expect.stringContaining('the view of "visits" has no preset "day"')],
    );
    // Back in the Week the leader joins it where it is.
    userScroll(frame("visits"), 900);
    fireEvent.click(within(root("jobs")).getByTestId("planner-preset-weeks"));
    await frames();
    expect(frame("jobs").scrollLeft).toBe(900);
  });
});

describe("focusRange", () => {
  const marks = (c: string) =>
    [...root(c).querySelectorAll<HTMLElement>('[data-testid="planner-day"][data-focus]')].map(
      (d) => d.dataset.day,
    );
  const range = { from: "2027-05-03", to: "2027-05-04" };

  it("given to one: marked in both, its weeks loaded once, scrolled to in both", async () => {
    const { set, windows } = mount(both());
    await frames();
    set(both({}, { planner: { focusRange: range } }));
    await frames();
    expect(marks("jobs")).toEqual(["2027-05-03", "2027-05-04"]);
    expect(marks("visits")).toEqual(["2027-05-03", "2027-05-04"]);
    expect(window_("jobs")).toEqual(window_("visits"));
    expect(Number(root("jobs").dataset.days)).toBeGreaterThanOrEqual(77);
    // A day before it at the edge.
    expect(dayAtEdge("jobs")).toBe(Date.parse("2027-05-02T00:00:00Z") / 86_400_000);
    expectAligned();
    expect(new Set(windows("jobs")).size).toBe(windows("jobs").length);
  });

  it("the planner that has it mounts again: marked, not scrolled to again; set again, it is", async () => {
    const near = { from: "2027-03-29", to: "2027-03-30" };
    const { set } = mount(both({}, { planner: { focusRange: near } }));
    await frames();
    userScroll(frame("jobs"), 800);
    await frames();
    set(both({}, null));
    await frames();
    expect(marks("jobs")).toEqual([]);
    set(both({}, { planner: { focusRange: near } }));
    await frames();
    expect(marks("jobs")).toEqual(["2027-03-29", "2027-03-30"]);
    expect(frame("jobs").scrollLeft).toBe(800);
    expect(frame("visits").scrollLeft).toBe(800);
    set(both({}, { planner: {} }));
    await frames();
    set(both({}, { planner: { focusRange: near } }));
    await frames();
    expect(dayAtEdge("jobs")).toBe(Date.parse("2027-03-28T00:00:00Z") / 86_400_000);
    expectAligned();
  });
});

describe("mounting and unmounting", () => {
  it("a dock's planner goes and comes back; the other does not move", async () => {
    const { set } = mount(docked());
    await frames();
    userScroll(frame("jobs"), 60);
    await frames();
    const [day, win] = [dayAtEdge("jobs"), window_("jobs")];
    const wrote = writes.get(frame("jobs"));
    set(docked(null));
    await frames();
    expect(dayAtEdge("jobs")).toBe(day);
    expect(window_("jobs")).toEqual(win);
    set(docked());
    await frames();
    expect(window_("visits")).toEqual(win);
    expect(dayAtEdge("jobs")).toBe(day);
    expect(writes.get(frame("jobs"))).toBe(wrote);
    expectAligned();
  });

  it("the leader goes: the follower keeps its strip and its place", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const small = { options: { weeks: 4, weeks_before: 1 } };
    const { set } = mount(both({}, small));
    await frames();
    userScroll(frame("visits"), 1234);
    await frames();
    const [day, win] = [dayAtEdge("visits"), window_("visits")];
    set([<PlannerOf key="visits" collection="visits" {...small} />]);
    await frames();
    expect(window_("visits")).toEqual(win);
    expect(dayAtEdge("visits")).toBe(day);
  });

  it("a provider in a provider starts a group of its own", async () => {
    mount(
      <>
        <PlannerOf collection="jobs" />
        <UdcPlannerLink>
          <PlannerOf collection="visits" options={{ weeks: 4, weeks_before: 1 }} />
        </UdcPlannerLink>
      </>,
    );
    await frames();
    expect(window_("visits")).toEqual(["2027-03-01", "28"]);
    const before = frame("visits").scrollLeft;
    userScroll(frame("jobs"), 1200);
    expect(frame("visits").scrollLeft).toBe(before);
  });
});

describe("head: false", () => {
  it("draws no head line and no corner; the keyboard and the cells' names stay", async () => {
    mount(both({}, { planner: { head: false } }));
    await frames();
    await waitFor(() => expect(within(root("visits")).getByTestId("planner-bar")).toBeVisible());
    const v = within(root("visits"));
    expect(v.queryByTestId("scroll-frame-head")).toBeNull();
    expect(v.queryByTestId("planner-day")).toBeNull();
    expect(v.queryByTestId("planner-today")).toBeNull();
    expect(within(root("jobs")).getByTestId("scroll-frame-head")).toBeVisible();
    expect(frame("visits")).toHaveAttribute("aria-rowcount", "1");
    // Off the bar, onto the first empty day after it.
    const at = () => root("visits").querySelector<HTMLElement>('[data-nav-line][tabindex="0"]');
    act(() => at()?.focus());
    fireEvent.keyDown(at() as HTMLElement, { key: "ArrowRight" });
    expect(v.getByTestId("planner-cell")).toHaveAccessibleName(/Ana.*Saturday, March 13, 2027/);
  });

  it("the first row is the top: Up stays there", async () => {
    mount(both({}, { planner: { head: false } }));
    await frames();
    const at = () => root("visits").querySelector<HTMLElement>('[data-nav-line][tabindex="0"]');
    act(() => at()?.focus());
    fireEvent.keyDown(at() as HTMLElement, { key: "ArrowUp" });
    expect(document.activeElement).toBe(at());
    expect(at()?.dataset.navLine).toBe("row:ana");
  });

  it("the Day's cells keep their names too", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-15&to=2027-03-16");
    mount(both({}, { planner: { head: false } }));
    await frames();
    const cells = within(root("visits")).getAllByTestId("planner-day-cell");
    expect(cells.map((c) => c.getAttribute("aria-label"))).toEqual([
      expect.stringMatching(/Ana.*Monday, March 15, 2027/),
      expect.stringMatching(/Ana.*Tuesday, March 16, 2027/),
    ]);
  });
});

describe("what the host must keep", () => {
  it("one time zone: another one is warned of", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount(
      <>
        <PlannerOf collection="jobs" />
        <TimezoneProvider zone="America/New_York">
          <PlannerOf collection="visits" />
        </TimezoneProvider>
      </>,
    );
    await frames();
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
      expect.stringContaining("America/New_York"),
    ]);
  });
});
