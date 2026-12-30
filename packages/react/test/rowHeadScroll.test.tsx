// TCKUY9FREC (R9): the corner as a host slot (`planner.renderCorner`) and the row heads' own
// sideways scroll (`rowHeadScroll`), in the scroll frame and in the planner. jsdom lays nothing
// out, so the widths are given here: a head's cell, and what its content takes (a `data-w` in
// it). The real wheel, pointer, focus and the days' edges are the example app's Cypress spec
// (planner-corner.cy.ts).
import { type DescribeResponse, SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { Toaster } from "../src/components/ui/toast";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import type { PlannerHostOptions } from "../src/planner/host";
import {
  ScrollFrame,
  ScrollFrameHeadCell,
  ScrollFrameHeadLine,
  ScrollFramePanel,
  ScrollFrameRow,
} from "../src/planner/index";
import { UdcPlannerLink } from "../src/planner/PlannerLink";
import { PlannerRenderer } from "../src/planner/PlannerRenderer";
import type { RendererProps } from "../src/renderers/types";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

/** The heads' width, and what is visible of their content (12px of padding at each side). */
let cellW = 200;
let visibleW = 176;

const isScrolled = (el: Element) => el.getAttribute("data-testid") === "scroll-frame-scrolled";
const saved: [string, PropertyDescriptor | undefined, object][] = [];
function define(proto: object, key: string, get: (this: HTMLElement) => number) {
  saved.push([key, Object.getOwnPropertyDescriptor(proto, key), proto]);
  Object.defineProperty(proto, key, { configurable: true, get });
}
const observers = new Set<() => void>();
class Observer {
  constructor(private cb: () => void) {
    observers.add(cb);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    observers.delete(this.cb);
  }
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
async function resized() {
  await act(async () => {
    for (const cb of [...observers]) cb();
  });
  await settle();
}

beforeEach(() => {
  cellW = 200;
  visibleW = 176;
  observers.clear();
  window.history.replaceState(null, "", "/");
  localStorage.setItem("udc-tz", "Europe/Belgrade");
  vi.stubGlobal("ResizeObserver", Observer);
  define(HTMLElement.prototype, "offsetWidth", () => cellW);
  define(Element.prototype, "clientWidth", function () {
    return isScrolled(this) ? visibleW : 1000;
  });
  define(Element.prototype, "scrollWidth", function () {
    const own = this.querySelector("[data-w]")?.getAttribute("data-w");
    return isScrolled(this) ? Math.max(visibleW, Number(own ?? 0)) : 1000;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, desc, proto] of saved.splice(0).reverse()) {
    if (desc) Object.defineProperty(proto, key, desc);
    else delete (proto as Record<string, unknown>)[key];
  }
});

const contents = () => screen.getAllByTestId("scroll-frame-scrolled");
const moves = () => [...new Set(contents().map((c) => c.style.transform))];
const bar = () => screen.getByTestId("scroll-frame-row-head-scrollbar");
const noBar = () => expect(screen.queryByTestId("scroll-frame-row-head-scrollbar")).toBeNull();
const Wide = ({ w = 476, children }: { w?: number; children?: ReactNode }) => (
  <span data-w={w}>{children}</span>
);

const Frame = ({
  on = true,
  rows = 3,
  w = 476,
  pan,
  fixed,
}: {
  on?: boolean;
  rows?: number;
  w?: number;
  pan?: boolean;
  fixed?: ReactNode;
}) => (
  <ScrollFrame
    columns={30}
    aria-label="Plan"
    rowHeadScroll={on}
    pan={pan}
    corner={<Wide w={w}>Town</Wide>}
    cornerFixed={fixed}
    head={
      <ScrollFrameHeadLine>
        <ScrollFrameHeadCell column={0}>1</ScrollFrameHeadCell>
      </ScrollFrameHeadLine>
    }
  >
    <ScrollFramePanel head={<span data-testid="team">Team</span>}>
      {Array.from({ length: rows }, (_, i) => (
        <ScrollFrameRow
          // biome-ignore lint/suspicious/noArrayIndexKey: static rows
          key={i}
          head={
            <Wide w={w}>
              <button type="button">{`Row ${i}`}</button>
            </Wide>
          }
        />
      ))}
    </ScrollFramePanel>
  </ScrollFrame>
);

// ----------------------------------------------------------------------------------------------
describe("ScrollFrame rowHeadScroll", () => {
  const frame = () => screen.getByTestId("scroll-frame");
  const headCell = (i = 0) => screen.getAllByTestId("scroll-frame-row-head")[i] as HTMLElement;

  it("off: the heads are drawn as they were, with no scrollbar", async () => {
    render(<Frame on={false} />);
    await settle();
    expect(screen.queryAllByTestId("scroll-frame-scrolled")).toHaveLength(0);
    expect(headCell().firstElementChild?.getAttribute("data-w")).toBe("476");
    expect(headCell().style.overflow).toBe("");
    noBar();
  });

  it("a wheel over a head moves the corner and every head together, not the days nor a panel's head", async () => {
    render(<Frame />);
    await settle();
    frame().scrollLeft = 120;
    const wheel = new WheelEvent("wheel", { deltaX: 90, bubbles: true, cancelable: true });
    act(() => void headCell(1).dispatchEvent(wheel));
    expect(wheel.defaultPrevented).toBe(true);
    expect(contents()).toHaveLength(4);
    expect(moves()).toEqual(["translateX(-90px)"]);
    expect(frame().scrollLeft).toBe(120);
    expect(screen.getByTestId("team").closest("[data-testid=scroll-frame-scrolled]")).toBeNull();
  });

  it("the days' scroll does not move the heads' content; the cells stay sticky at the left", async () => {
    render(<Frame />);
    await settle();
    frame().scrollLeft = 300;
    fireEvent.scroll(frame());
    expect(moves()).toEqual([""]);
    expect(headCell().style.position).toBe("sticky");
    expect(headCell().style.left).toBe("0px");
    const corner = screen.getByTestId("scroll-frame-corner").parentElement as HTMLElement;
    expect(corner.style.position).toBe("sticky");
    expect(corner.style.left).toBe("0px");
  });

  it("stops at the widest head's end; a wheel there still does not scroll the days", async () => {
    render(<Frame />);
    await settle();
    const wheel = () => {
      const e = new WheelEvent("wheel", { deltaX: 5000, bubbles: true, cancelable: true });
      act(() => void headCell().dispatchEvent(e));
      return e.defaultPrevented;
    };
    expect(wheel()).toBe(true);
    expect(moves()).toEqual(["translateX(-300px)"]);
    expect(wheel()).toBe(true);
  });

  it("up and down a wheel is the browser's; Shift turns it sideways", async () => {
    render(<Frame />);
    await settle();
    const down = new WheelEvent("wheel", { deltaY: 90, bubbles: true, cancelable: true });
    act(() => void headCell().dispatchEvent(down));
    expect(down.defaultPrevented).toBe(false);
    expect(moves()).toEqual([""]);
    const shift = new WheelEvent("wheel", {
      deltaY: 90,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => void headCell().dispatchEvent(shift));
    expect(moves()).toEqual(["translateX(-90px)"]);
  });

  it("content that fits: no scrollbar, no tab stop, and a wheel is the days' as before", async () => {
    render(<Frame w={176} />);
    await settle();
    noBar();
    const wheel = new WheelEvent("wheel", { deltaX: 90, bubbles: true, cancelable: true });
    act(() => void headCell().dispatchEvent(wheel));
    expect(wheel.defaultPrevented).toBe(false);
    expect(headCell().style.touchAction).toBe("");
  });

  it("the scrollbar is a named group beside the grid, its arrows, Home and End scroll", async () => {
    render(<Frame />);
    await settle();
    const group = screen.getByRole("group", { name: "Scroll the row heads" });
    expect(group).toBe(bar());
    expect(group.tabIndex).toBe(0);
    expect(frame().contains(group)).toBe(false);
    fireEvent.keyDown(group, { key: "ArrowRight" });
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(moves()).toEqual(["translateX(-80px)"]);
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(moves()).toEqual(["translateX(-40px)"]);
    fireEvent.keyDown(group, { key: "End" });
    expect(moves()).toEqual(["translateX(-300px)"]);
    fireEvent.keyDown(group, { key: "Home" });
    expect(moves()).toEqual([""]);
    expect(fireEvent.keyDown(group, { key: "ArrowDown" })).toBe(true);
  });

  it("the thumb: as wide as what is seen of it all, dragged to the end", async () => {
    render(<Frame />);
    await settle();
    const thumb = screen.getByTestId("scroll-frame-row-head-thumb");
    // 200 of 500.
    expect(thumb.style.width).toBe("80px");
    fireEvent.pointerDown(bar(), { clientX: 10, button: 0, pointerId: 1 });
    fireEvent.pointerMove(bar(), { clientX: 70, pointerId: 1 });
    expect(moves()).toEqual(["translateX(-150px)"]);
    expect(thumb.style.transform).toBe("translateX(60px)");
    fireEvent.pointerUp(bar(), { clientX: 70, pointerId: 1 });
    fireEvent.pointerMove(bar(), { clientX: 200, pointerId: 1 });
    expect(moves()).toEqual(["translateX(-150px)"]);
  });

  const pointer = (type: string, el: Element, x: number, y: number, pointerType: string) =>
    fireEvent(
      el,
      Object.assign(new MouseEvent(type, { clientX: x, clientY: y, buttons: 1, bubbles: true }), {
        pointerId: 1,
        pointerType,
        isPrimary: true,
      }),
    );

  it.each(["mouse", "touch"])(
    "a %s drag over a head scrolls the heads, not the days",
    async (t) => {
      render(<Frame />);
      await settle();
      frame().scrollLeft = 120;
      pointer("pointerdown", headCell(), 150, 50, t);
      pointer("pointermove", headCell(), 100, 50, t);
      pointer("pointerup", headCell(), 100, 50, t);
      expect(moves()).toEqual(["translateX(-50px)"]);
      expect(frame().scrollLeft).toBe(120);
    },
  );

  it("a swipe up is the browser's; touch over the days is native; pan={false} keeps the swipe", async () => {
    const { rerender } = render(<Frame />);
    await settle();
    expect(headCell().style.touchAction).toBe("pan-y pinch-zoom");
    pointer("pointerdown", headCell(), 150, 50, "touch");
    pointer("pointermove", headCell(), 148, 20, "touch");
    pointer("pointermove", headCell(), 90, 20, "touch");
    pointer("pointerup", headCell(), 90, 20, "touch");
    expect(moves()).toEqual([""]);
    const body = screen.getAllByTestId("scroll-frame-row-body")[0] as HTMLElement;
    pointer("pointerdown", body, 550, 50, "touch");
    pointer("pointermove", body, 500, 50, "touch");
    expect(moves()).toEqual([""]);
    pointer("pointerup", body, 500, 50, "touch");
    rerender(<Frame pan={false} />);
    pointer("pointerdown", headCell(), 150, 50, "touch");
    pointer("pointermove", headCell(), 100, 50, "touch");
    expect(moves()).toEqual(["translateX(-50px)"]);
  });

  it("a head that comes later is where the others are; one that goes gives its room back", async () => {
    const { rerender } = render(<Frame rows={1} />);
    await settle();
    fireEvent.keyDown(bar(), { key: "End" });
    rerender(<Frame rows={4} />);
    await settle();
    expect(contents()).toHaveLength(5);
    expect(moves()).toEqual(["translateX(-300px)"]);
    rerender(<Frame rows={4} w={276} />);
    await resized();
    expect(moves()).toEqual(["translateX(-100px)"]);
  });

  it("wider heads: less to scroll, then none", async () => {
    render(<Frame />);
    await settle();
    fireEvent.keyDown(bar(), { key: "End" });
    cellW = 400;
    visibleW = 376;
    await resized();
    expect(moves()).toEqual(["translateX(-100px)"]);
    cellW = 500;
    visibleW = 476;
    await resized();
    expect(moves()).toEqual([""]);
    noBar();
  });

  it("not laid out for a while (a hidden tab): the position is kept", async () => {
    render(<Frame />);
    await settle();
    fireEvent.keyDown(bar(), { key: "ArrowRight" });
    cellW = 0;
    visibleW = 0;
    await resized();
    expect(moves()).toEqual(["translateX(-40px)"]);
  });

  it("a head the browser scrolled itself takes all of them there", async () => {
    render(<Frame />);
    await settle();
    headCell(2).scrollLeft = 60;
    fireEvent.scroll(headCell(2));
    expect(headCell(2).scrollLeft).toBe(0);
    expect(moves()).toEqual(["translateX(-60px)"]);
  });

  it("a control that gets the focus outside the visible part is scrolled into it", async () => {
    render(<Frame />);
    await settle();
    const button = screen.getByRole("button", { name: "Row 1" });
    vi.spyOn(headCell(1), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 40));
    const at = vi.spyOn(button, "getBoundingClientRect");
    // jsdom's focus() is no key's: a focus by the keyboard.
    vi.spyOn(button, "matches").mockImplementation((s) => s === ":focus-visible");
    at.mockReturnValue(new DOMRect(300, 0, 50, 20));
    act(() => button.focus());
    // Its right edge, 350, to 4px within the cell's 200.
    expect(moves()).toEqual(["translateX(-154px)"]);
    act(() => button.blur());
    at.mockReturnValue(new DOMRect(-50, 0, 50, 20));
    act(() => button.focus());
    expect(moves()).toEqual(["translateX(-100px)"]);
  });

  it("cornerFixed stays in place over a corner that scrolls", async () => {
    render(<Frame fixed={<button type="button">All</button>} />);
    await settle();
    const all = screen.getByRole("button", { name: "All" });
    expect(screen.getByTestId("scroll-frame-corner").contains(all)).toBe(true);
    expect(all.closest("[data-testid=scroll-frame-scrolled]")).toBeNull();
  });
});

// ----------------------------------------------------------------------------------------------
const DESCRIBE: DescribeResponse = {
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
};
const NOW = Date.UTC(2027, 2, 11, 12);
const PEOPLE = [
  { value: "ana", label: "Ana" },
  { value: "bo", label: "Bo" },
];
const GROUPED: PlannerHostOptions = {
  groups: [{ key: "north", label: "North", rows: ["ana", "bo"] }],
};

function PlannerOf({ planner }: { planner: PlannerHostOptions }) {
  const props: RendererProps = {
    collection: "jobs",
    describe: DESCRIBE,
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
  return <PlannerRenderer {...props} />;
}
async function renderPlanner(ui: ReactNode) {
  const rows = [row("1", 1, { title: "Boiler", from: "2027-03-10", who: ["ana"] })];
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(rows) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const view = render(
    <UdcI18nProvider locale="en" htmlLang={false}>
      <UdcClockProvider now={() => NOW}>
        <TimezoneProvider>
          <UdcProvider client={client} renderers={RENDERERS}>
            <QueryClientProvider client={createUdcQueryClient()}>
              <TooltipProvider>
                <Toaster>{ui}</Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcClockProvider>
    </UdcI18nProvider>,
  );
  await screen.findAllByTestId("planner-row");
  await settle();
  return view;
}
const corner = () => screen.getByTestId("scroll-frame-corner");
const host = () => screen.getByTestId("planner-corner-host");
const Filter = () => <button type="button">Filter</button>;

describe("planner.renderCorner", () => {
  it("draws the host's content beside the library's buttons, in no button", async () => {
    const renderCorner = vi.fn(() => <Filter />);
    await renderPlanner(<PlannerOf planner={{ ...GROUPED, renderCorner }} />);
    const button = within(host()).getByRole("button", { name: "Filter" });
    expect(button.parentElement?.closest("button")).toBeNull();
    expect(within(corner()).getByTestId("planner-fold-all")).toBeTruthy();
    expect(within(corner()).getByTestId("planner-today")).toBeTruthy();
    expect(within(host()).queryByTestId("planner-today")).toBeNull();
    expect(renderCorner).toHaveBeenLastCalledWith({ narrow: false, preset: "weeks" });
    fireEvent.click(screen.getByTestId("planner-fold-all"));
    expect(screen.queryAllByTestId("planner-row")).toHaveLength(0);
  });

  it("without groups and with cornerToday: false the corner holds the host's content alone", async () => {
    await renderPlanner(
      <PlannerOf planner={{ renderCorner: () => <Filter />, cornerToday: false }} />,
    );
    expect(within(corner()).getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: "Filter" }),
    ]);
    expect(corner().querySelector(".udc-planner-corner")).toBeNull();
  });

  it("the Day: no Today, ctx.preset says so", async () => {
    window.history.replaceState(null, "", "/?preset=day");
    await renderPlanner(
      <PlannerOf planner={{ renderCorner: (ctx) => <span>{ctx.preset} corner</span> }} />,
    );
    expect(host().textContent).toBe("day corner");
    expect(within(corner()).queryByTestId("planner-today")).toBeNull();
  });

  it("the names' line is as tall as the head's bottom line, in each preset", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const days = this.dataset.testid === "planner-days";
      const line = this.classList.contains("udc-scroll-frame-head-line");
      return new DOMRect(0, 0, 1000, days ? 33 : line ? 25 : 400);
    });
    const { unmount } = await renderPlanner(
      <PlannerOf planner={{ renderCorner: () => <Filter /> }} />,
    );
    const height = () =>
      screen.getByTestId("planner-frame").style.getPropertyValue("--udc-planner-corner-line");
    expect(height()).toBe("33px");
    unmount();
    await renderPlanner(<PlannerOf planner={{}} />);
    expect(height()).toBe("");
    vi.restoreAllMocks();
  });

  it("without it the corner is the library's, as before", async () => {
    await renderPlanner(<PlannerOf planner={GROUPED} />);
    expect(corner().firstElementChild?.className).toBe("udc-planner-corner");
    expect(screen.getByTestId("planner-frame").hasAttribute("data-corner")).toBe(false);
  });

  it("the grid's keys leave the host's controls alone; the controls come before its tab stop", async () => {
    await renderPlanner(
      <PlannerOf planner={{ renderCorner: () => <input aria-label="Find" /> }} />,
    );
    const find = screen.getByLabelText("Find");
    act(() => find.focus());
    for (const key of ["ArrowRight", "ArrowDown", "Home", "End"]) {
      expect(fireEvent.keyDown(find, { key })).toBe(true);
      expect(document.activeElement).toBe(find);
    }
    const stop = screen.getByTestId("planner-frame").querySelector('[data-nav-line][tabindex="0"]');
    expect(stop).toBeTruthy();
    expect(
      find.compareDocumentPosition(stop as Element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("planner.rowHeadScroll", () => {
  const planner: PlannerHostOptions = {
    rowHeadScroll: true,
    renderCorner: () => <Wide>Town</Wide>,
    renderRowHead: (r) => <Wide>{r.label}</Wide>,
  };

  it("scrolls the host's corner and every row head; the library's buttons stay", async () => {
    await renderPlanner(<PlannerOf planner={{ ...planner, ...GROUPED }} />);
    fireEvent.keyDown(bar(), { key: "End" });
    expect(contents()).toHaveLength(3);
    expect(moves()).toEqual(["translateX(-300px)"]);
    const scrolled = "[data-testid=scroll-frame-scrolled]";
    expect(host().closest(scrolled)).toBeTruthy();
    expect(screen.getByTestId("planner-fold-all").closest(scrolled)).toBeNull();
    expect(screen.getByText("North").closest(scrolled)).toBeNull();
  });

  it("without renderCorner the library's corner stays while the heads scroll", async () => {
    const { renderCorner: _, ...heads } = planner;
    await renderPlanner(<PlannerOf planner={heads} />);
    fireEvent.keyDown(bar(), { key: "ArrowRight" });
    expect(contents()).toHaveLength(2);
    expect(
      screen.getByTestId("planner-today").closest("[data-testid=scroll-frame-scrolled]"),
    ).toBeNull();
  });

  it("linked planners scroll their heads each on their own", async () => {
    await renderPlanner(
      <UdcPlannerLink>
        <div data-testid="a">
          <PlannerOf planner={planner} />
        </div>
        <div data-testid="b">
          <PlannerOf planner={planner} />
        </div>
      </UdcPlannerLink>,
    );
    const of = (id: string) => within(screen.getByTestId(id));
    const at = (id: string) => [
      ...new Set(
        of(id)
          .getAllByTestId("scroll-frame-scrolled")
          .map((c) => c.style.transform),
      ),
    ];
    fireEvent.keyDown(of("a").getByTestId("scroll-frame-row-head-scrollbar"), { key: "End" });
    expect(at("a")).toEqual(["translateX(-300px)"]);
    expect(at("b")).toEqual([""]);
  });
});
