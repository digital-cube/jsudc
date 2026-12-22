// Column sizing against the table's pane (0.6.0): `width: fill` takes the pane's free width
// (`grow`, `min_width`), `hide_below` drops a column on a narrow pane. The keys are read loosely,
// so the table works with `@jsudc/core` ^0.5.0, whose schema does not know them.
import { type ColumnConfig, type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { useRowSelection } from "../src/headless";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { TableRenderer, type TableRendererProps } from "../src/table";
import {
  hiddenAtWidth,
  isFillWidth,
  layoutColumnWidths,
  pinnedAtWidth,
} from "../src/table/columnLayout";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const opts = (paneWidth: number | null, reserved = 0) => ({
  paneWidth,
  reserved,
  defaultWidth: 160,
});

describe("layoutColumnWidths", () => {
  it("fixed columns only: their width, else the default, whatever the pane", () => {
    const cols = [
      { id: "a", config: { width: 210 } },
      { id: "b", config: {} },
    ];
    expect(layoutColumnWidths(cols, opts(null))).toEqual({ a: 210, b: 160 });
    expect(layoutColumnWidths(cols, opts(2000))).toEqual({ a: 210, b: 160 });
  });

  it("a fill column takes what the pane has left after the fixed columns and the reserved", () => {
    const cols = [
      { id: "from", config: { width: 210 } },
      { id: "subject", config: { width: "fill", min_width: 240 } },
      { id: "date", config: { width: 84 } },
    ];
    expect(layoutColumnWidths(cols, opts(1000, 40)).subject).toBe(1000 - 40 - 210 - 84);
    // Never below its floor: the table then scrolls sideways.
    expect(layoutColumnWidths(cols, opts(420)).subject).toBe(240);
    // Not measured yet: the floor; no min_width: the view's default width.
    expect(layoutColumnWidths(cols, opts(null)).subject).toBe(240);
    expect(layoutColumnWidths([{ id: "s", config: { width: "fill" } }], opts(null)).s).toBe(160);
  });

  it("several fill columns share by grow, rounded down", () => {
    const cols = [
      { id: "a", config: { width: "fill", grow: 2 } },
      { id: "b", config: { width: "fill" } },
    ];
    expect(layoutColumnWidths(cols, opts(901))).toEqual({ a: 600, b: 300 });
  });

  it("a fill column pinned at its floor leaves the rest to the others", () => {
    const cols = [
      { id: "a", config: { width: "fill", min_width: 500 } },
      { id: "b", config: { width: "fill", min_width: 100 } },
      { id: "c", config: { width: "fill", min_width: 100 } },
    ];
    // An equal share would be 300; a is held at 500 and b, c split the other 400.
    expect(layoutColumnWidths(cols, opts(900))).toEqual({ a: 500, b: 200, c: 200 });
    // Too narrow for all of them: every one at its floor.
    expect(layoutColumnWidths(cols, opts(300))).toEqual({ a: 500, b: 100, c: 100 });
  });

  it("ignores ill-formed sizes: a column of a server that sent junk gets the default", () => {
    const cols = [
      { id: "a", config: { width: "auto" } },
      { id: "b", config: { width: -5 } },
      { id: "c", config: { width: "fill", grow: "x", min_width: 0 } },
    ];
    expect(layoutColumnWidths(cols, opts(1000))).toEqual({ a: 160, b: 160, c: 680 });
  });
});

describe("hiddenAtWidth and isFillWidth", () => {
  it("hides a column only on a measured pane narrower than hide_below", () => {
    expect(hiddenAtWidth({ hide_below: 600 }, 599)).toBe(true);
    expect(hiddenAtWidth({ hide_below: 600 }, 600)).toBe(false);
    expect(hiddenAtWidth({ hide_below: 600 }, null)).toBe(false);
    expect(hiddenAtWidth({ hide_below: 600 }, 0)).toBe(false);
    expect(hiddenAtWidth({}, 100)).toBe(false);
    expect(hiddenAtWidth({ hide_below: "600" }, 100)).toBe(false);
  });

  it("reads fill only from width", () => {
    expect(isFillWidth({ width: "fill" })).toBe(true);
    expect(isFillWidth({ width: 100 })).toBe(false);
    expect(isFillWidth({})).toBe(false);
  });
});

describe("pinnedAtWidth", () => {
  it("a pin without pin_above holds at every width, measured or not", () => {
    for (const w of [null, 0, 100, 2000]) {
      expect(pinnedAtWidth({ pin: "left" }, w)).toBe("left");
      expect(pinnedAtWidth({ pin: "right" }, w)).toBe("right");
      expect(pinnedAtWidth({ pin: null }, w)).toBeNull();
      expect(pinnedAtWidth({}, w)).toBeNull();
    }
  });

  it("pin_above pins only a measured pane at least that wide", () => {
    const c = { pin: "left", pin_above: 640 };
    expect(pinnedAtWidth(c, 639)).toBeNull();
    expect(pinnedAtWidth(c, 640)).toBe("left");
    expect(pinnedAtWidth(c, null)).toBeNull();
    expect(pinnedAtWidth(c, 0)).toBeNull();
    expect(pinnedAtWidth({ pin: "right", pin_above: 640 }, 900)).toBe("right");
  });

  it("does nothing without a pin, and an ill-formed value is no threshold", () => {
    expect(pinnedAtWidth({ pin_above: 640 }, 900)).toBeNull();
    expect(pinnedAtWidth({ pin: "left", pin_above: "640" }, 100)).toBe("left");
    expect(pinnedAtWidth({ pin: "left", pin_above: -1 }, 100)).toBe("left");
  });
});

// The table in jsdom: the pane's clientWidth is set by the test, a resize is announced through a
// ResizeObserver the test drives.
let paneWidth = 0;
const observers = new Set<() => void>();
class TestResizeObserver {
  constructor(private cb: () => void) {}
  observe() {
    observers.add(this.cb);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.cb);
  }
}
const originalWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
const originalRO = globalThis.ResizeObserver;
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.testid === "table-scroll" ? paneWidth : 0;
    },
  });
  globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;
});
afterAll(() => {
  if (originalWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", originalWidth);
  globalThis.ResizeObserver = originalRO;
});
beforeEach(() => {
  paneWidth = 0;
  observers.clear();
});
const resizeTo = (w: number) =>
  act(() => {
    paneWidth = w;
    for (const cb of observers) cb();
  });

/** The webmail list of the ticket; the columns go in raw, as a newer server would send them. */
const MAIL_COLUMNS = [
  { field: "from", width: 210, hide_below: 560 },
  { field: "subject", width: "fill", min_width: 240 },
  { field: "folder", width: 84, align: "right" },
] as unknown as ColumnConfig[];

function describeWith(columns: ColumnConfig[]): DescribeResponse {
  const view = ViewConfigSchema.parse({ available_renderers: ["table"], pagination: "pages" });
  return { ...describeMessages, view: { ...view, columns } };
}

const ROWS: Row[] = [row("m1", 1, { subject: "Hello", from: "ana", folder: "inbox" })];

function data(): UdcCollectionResult {
  return {
    rows: ROWS,
    total: 1,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    fetchedAt: null,
    stale: false,
  };
}

function mount(columns: ColumnConfig[], extra: Partial<TableRendererProps> = {}) {
  const props: TableRendererProps = {
    collection: "messages",
    describe: describeWith(columns),
    data: data(),
    mode: "pages",
    page: 1,
    limit: 50,
    onPage: vi.fn(),
    sort: [],
    onSort: vi.fn(),
    filtered: false,
    onClearFilters: vi.fn(),
    resetKey: "",
    ...extra,
  };
  const mock = mockUdcFetch({
    describe: () => ({ ok: props.describe }),
    list: () => ({ ok: listOf(ROWS) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  return render(
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <Toaster>
              <TableRenderer {...props} />
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>,
  );
}

const widthOf = (field: string) => screen.getByTestId(`th-${field}`).style.width;
const tableWidth = () => screen.getByTestId("udc-table").style.width;

describe("the table lays its columns out to its pane", () => {
  it("a fill column takes the pane's free width and follows a resize", async () => {
    paneWidth = 1000;
    mount(MAIL_COLUMNS);
    expect(widthOf("from")).toBe("210px");
    expect(widthOf("subject")).toBe(`${1000 - 210 - 84}px`);
    expect(widthOf("folder")).toBe("84px");
    expect(tableWidth()).toBe("1000px");
    resizeTo(1400);
    expect(widthOf("subject")).toBe(`${1400 - 210 - 84}px`);
  });

  it("a narrow pane drops the hide_below column and gives its room to the fill column", () => {
    paneWidth = 420;
    mount(MAIL_COLUMNS);
    expect(screen.queryByTestId("th-from")).toBeNull();
    expect(screen.queryByTestId("cell-from")).toBeNull();
    expect(widthOf("subject")).toBe(`${420 - 84}px`);
    expect(screen.getByTestId("cell-folder")).toHaveTextContent("inbox");
    resizeTo(800);
    expect(screen.getByTestId("th-from")).toBeInTheDocument();
    expect(widthOf("subject")).toBe(`${800 - 210 - 84}px`);
  });

  it("the checkbox column is taken off the free width", () => {
    paneWidth = 1000;
    const { result } = renderHook(() => useRowSelection({ rows: ROWS, total: 1, resetKey: "" }));
    mount(MAIL_COLUMNS, { selection: result.current });
    expect(widthOf("subject")).toBe(`${1000 - 40 - 210 - 84}px`);
  });

  it("without fill or hide_below the widths are fixed, as before", () => {
    paneWidth = 1000;
    mount([{ field: "subject", width: 300 }, { field: "from" }] as ColumnConfig[]);
    expect(widthOf("subject")).toBe("300px");
    expect(widthOf("from")).toBe("160px");
    expect(tableWidth()).toBe("460px");
  });

  it("with no layout (clientWidth 0) nothing hides and a fill column is its floor", () => {
    mount(MAIL_COLUMNS);
    expect(screen.getByTestId("th-from")).toBeInTheDocument();
    expect(widthOf("subject")).toBe("240px");
  });
});

/** The columns of a devices table: two pinned left and one right, each only from 640 px. */
const DEVICE_COLUMNS = [
  { field: "folder", pin: "right", pin_above: 640, width: 60, editable: true },
  { field: "subject", pin: "left", pin_above: 640, width: 235, editable: true },
  { field: "from", pin: "left", pin_above: 640, width: 124 },
  { field: "lat", width: 400 },
  { field: "lng", width: 400 },
] as unknown as ColumnConfig[];

const th = (field: string) => screen.getByTestId(`th-${field}`);
const isStuck = (el: HTMLElement) => el.classList.contains("udc:sticky");
const hasShadow = (el: HTMLElement, side: "after" | "before") =>
  el.classList.contains(`udc:${side}:absolute`);
const headerOrder = () =>
  [...document.querySelectorAll("th[data-col-id]")].map((el) => el.getAttribute("data-col-id"));

describe("pin_above (Q5): pinned only while the pane is at least that wide", () => {
  const ORDER = ["subject", "from", "lat", "lng", "folder"];

  it("a wide pane pins them at their offsets, the shadow at the group's edge", () => {
    paneWidth = 1200;
    mount(DEVICE_COLUMNS);
    expect(headerOrder()).toEqual(ORDER);
    expect(ORDER.filter((f) => isStuck(th(f)))).toEqual(["subject", "from", "folder"]);
    expect(th("subject").style.left).toBe("0px");
    expect(th("from").style.left).toBe("235px");
    expect(th("folder").style.right).toBe("0px");
    expect(hasShadow(th("subject"), "after")).toBe(false);
    expect(hasShadow(th("from"), "after")).toBe(true);
    expect(hasShadow(th("folder"), "before")).toBe(true);
    expect(isStuck(screen.getByTestId("cell-from"))).toBe(true);
  });

  it("a narrow pane pins none, in the same places", () => {
    paneWidth = 390;
    mount(DEVICE_COLUMNS);
    expect(headerOrder()).toEqual(ORDER);
    for (const f of ORDER) {
      for (const el of [th(f), screen.getByTestId(`cell-${f}`)]) {
        expect(isStuck(el)).toBe(false);
        expect(el.style.left + el.style.right).toBe("");
        expect(hasShadow(el, "after") || hasShadow(el, "before")).toBe(false);
      }
    }
  });

  it("with no layout (clientWidth 0) they are not pinned, a plain pin is", () => {
    mount([
      { field: "subject", pin: "left" },
      { field: "from", pin: "left", pin_above: 640 },
    ] as unknown as ColumnConfig[]);
    expect(isStuck(th("subject"))).toBe(true);
    expect(isStuck(th("from"))).toBe(false);
  });

  it("crossing it keeps every element, and the open editor with what was typed", () => {
    paneWidth = 1200;
    const wide = describeWith(DEVICE_COLUMNS);
    mount(DEVICE_COLUMNS, {
      describe: { ...wide, capabilities: { ...wide.capabilities, mutate: true } },
    });
    for (const field of ["subject", "folder"]) {
      resizeTo(1200);
      const kept = () => [
        screen.getByTestId("udc-table"),
        ...document.querySelectorAll("th, td, col"),
      ];
      fireEvent.doubleClick(screen.getByTestId(`cell-${field}`));
      const input = screen.getByTestId(`cell-${field}`).querySelector("input");
      expect(input).not.toBeNull();
      fireEvent.change(input as HTMLInputElement, { target: { value: "typed" } });
      const before = kept();
      resizeTo(390);
      expect(isStuck(th(field))).toBe(false);
      const after = kept();
      expect(after).toHaveLength(before.length);
      expect(after.every((el, i) => el === before[i])).toBe(true);
      expect(input).toBeInTheDocument();
      expect(input).toHaveValue("typed");
      resizeTo(1200);
      expect(isStuck(th(field))).toBe(true);
      expect(input).toBeInTheDocument();
      fireEvent.keyDown(input as HTMLInputElement, { key: "Escape" });
    }
  });

  it("a column still pinned skips the ones that are not: its offset and the shadow", () => {
    paneWidth = 390;
    const { result } = renderHook(() => useRowSelection({ rows: ROWS, total: 1, resetKey: "" }));
    mount(
      [
        { field: "subject", pin: "left", pin_above: 640, width: 235 },
        { field: "from", pin: "left", width: 124 },
        { field: "folder", pin: "left", pin_above: 640, width: 100 },
        { field: "lng", width: 400 },
      ] as unknown as ColumnConfig[],
      { selection: result.current },
    );
    expect(isStuck(th("from"))).toBe(true);
    expect(hasShadow(th("from"), "after")).toBe(true);
    expect(hasShadow(th("folder"), "after")).toBe(false);
    // Right after the checkbox column, not after the unpinned subject.
    expect(th("from").style.left).not.toContain("235");
    // The shadow waits until `from` has reached the edge, past the 235 px subject.
    const pane = screen.getByTestId("table-scroll");
    const shown = () => th("from").classList.contains("udc:after:opacity-100");
    pane.scrollLeft = 200;
    fireEvent.scroll(pane);
    expect(shown()).toBe(false);
    pane.scrollLeft = 240;
    fireEvent.scroll(pane);
    expect(shown()).toBe(true);
  });

  it("the checkbox column is the shadow's edge while nothing else is pinned", () => {
    paneWidth = 390;
    const { result } = renderHook(() => useRowSelection({ rows: ROWS, total: 1, resetKey: "" }));
    mount(DEVICE_COLUMNS, { selection: result.current });
    expect(hasShadow(th("select"), "after")).toBe(true);
    resizeTo(1200);
    expect(hasShadow(th("select"), "after")).toBe(false);
  });
});
