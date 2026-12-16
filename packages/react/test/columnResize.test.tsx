// Resizing columns by hand (TCK6Y3UJTW): the layout with manual widths, the settings read
// loosely, the kept widths, and the handle in the table (keyboard, reset, off per table / column).
import { type ColumnConfig, type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";
import { TableRenderer, type TableRendererProps } from "../src/table";
import { layoutColumnWidths } from "../src/table/columnLayout";
import {
  appliedColumnWidths,
  columnResizeBounds,
  columnWidthsStorageKey,
  DEFAULT_COLUMN_RESIZE,
  loadColumnWidths,
  resolveTableResize,
  saveColumnWidths,
  useColumnWidths,
} from "../src/table/columnResize";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const opts = (paneWidth: number | null, extra = {}) => ({
  paneWidth,
  reserved: 0,
  defaultWidth: 160,
  ...extra,
});

describe("layoutColumnWidths with manual widths", () => {
  it("a manual width makes a fixed column that width", () => {
    const cols = [
      { id: "a", config: { width: 210 } },
      { id: "b", config: {} },
    ];
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: 333 } }))).toEqual({
      a: 333,
      b: 160,
    });
  });

  it("a fill column with a manual width is fixed; the other fills share what is left", () => {
    const cols = [
      { id: "a", config: { width: "fill" } },
      { id: "b", config: { width: "fill" } },
      { id: "c", config: { width: 100 } },
    ];
    expect(layoutColumnWidths(cols, opts(1000))).toEqual({ a: 450, b: 450, c: 100 });
    expect(layoutColumnWidths(cols, opts(1000, { manual: { a: 300 } }))).toEqual({
      a: 300,
      b: 600,
      c: 100,
    });
    // The other fills still stop at their floor (water-filling as before).
    const floor = [
      { id: "a", config: { width: "fill" } },
      { id: "b", config: { width: "fill", min_width: 400 } },
    ];
    expect(layoutColumnWidths(floor, opts(1000, { manual: { a: 800 } }))).toEqual({
      a: 800,
      b: 400,
    });
  });

  it("clamps a manual width to the column's bounds and rounds it", () => {
    const cols = [{ id: "a", config: {} }];
    const bounds = { a: { min: 60, max: 800 } };
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: 10 }, bounds })).a).toBe(60);
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: 5000 }, bounds })).a).toBe(800);
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: 99.6 }, bounds })).a).toBe(100);
    const open = { a: { min: 60, max: Number.POSITIVE_INFINITY } };
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: 5000 }, bounds: open })).a).toBe(
      5000,
    );
  });

  it("ignores an ill-formed manual width", () => {
    const cols = [{ id: "a", config: { width: 120 } }];
    expect(layoutColumnWidths(cols, opts(null, { manual: { a: -3 } })).a).toBe(120);
    expect(
      layoutColumnWidths(cols, opts(null, { manual: { a: "wide" as unknown as number } })).a,
    ).toBe(120);
  });
});

describe("resolveTableResize and columnResizeBounds", () => {
  it("absent from the view: the defaults, on", () => {
    expect(resolveTableResize(undefined)).toEqual(DEFAULT_COLUMN_RESIZE);
    expect(DEFAULT_COLUMN_RESIZE).toEqual({
      enabled: true,
      min_width: 60,
      max_width: 800,
      persist: "local",
      keyboard_step: 16,
      reset_on_double_click: true,
      layout: "fixed",
    });
  });

  it("the view's block, false shorthand, junk ignored; the host's prop wins", () => {
    expect(resolveTableResize(false).enabled).toBe(false);
    expect(resolveTableResize({ max_width: null, keyboard_step: "x" })).toEqual({
      ...DEFAULT_COLUMN_RESIZE,
      max_width: null,
    });
    expect(resolveTableResize({ enabled: false }, { enabled: true }).enabled).toBe(true);
    expect(resolveTableResize({ persist: "none" }, { min_width: 90 })).toMatchObject({
      persist: "none",
      min_width: 90,
    });
    expect(resolveTableResize(undefined, false).enabled).toBe(false);
  });

  it("a column's resizable wins both ways; host false wins over everything", () => {
    const on = resolveTableResize(undefined);
    const off = resolveTableResize(false);
    expect(columnResizeBounds(on, {}).resizable).toBe(true);
    expect(columnResizeBounds(on, { resizable: false }).resizable).toBe(false);
    expect(columnResizeBounds(off, {}).resizable).toBe(false);
    expect(columnResizeBounds(off, { resizable: true }).resizable).toBe(true);
    expect(columnResizeBounds(on, { resizable: true }, true).resizable).toBe(false);
  });

  it("the column's min_width is its floor; the ceiling never under it", () => {
    const on = resolveTableResize({ max_width: 200 });
    expect(columnResizeBounds(on, {})).toMatchObject({ min: 60, max: 200 });
    expect(columnResizeBounds(on, { min_width: 300 })).toMatchObject({ min: 300, max: 300 });
    expect(columnResizeBounds(resolveTableResize({ max_width: null }), {}).max).toBe(
      Number.POSITIVE_INFINITY,
    );
  });
});

// A storage the test can see into, in place of localStorage.
let store: Map<string, string>;
const memoryStorage = (): UdcStorage => ({
  get: (k) => store.get(k) ?? null,
  set: (k, v) => {
    store.set(k, v);
  },
});
beforeEach(() => {
  store = new Map();
  setUdcStorage(memoryStorage());
  return () => setUdcStorage(null);
});

describe("the kept widths", () => {
  it("are saved and read back per collection; junk in storage is ignored", () => {
    saveColumnWidths("boards", { description: 500 });
    expect(store.get(columnWidthsStorageKey("boards"))).toBe('{"description":500}');
    expect(loadColumnWidths("boards")).toEqual({ description: 500 });
    expect(loadColumnWidths("tickets")).toEqual({});
    store.set(columnWidthsStorageKey("x"), '{"a":"wide","b":-1,"c":120}');
    expect(loadColumnWidths("x")).toEqual({ c: 120 });
    store.set(columnWidthsStorageKey("y"), "not json");
    expect(loadColumnWidths("y")).toEqual({});
  });

  it("a width of a column that is gone or no longer resizable is ignored", () => {
    const on = resolveTableResize(undefined);
    const bounds = {
      a: columnResizeBounds(on, {}),
      b: columnResizeBounds(on, { resizable: false }),
    };
    expect(appliedColumnWidths({ a: 5000, b: 300, gone: 200 }, bounds)).toEqual({ a: 800 });
  });

  it("local: restored on mount and written on change; none: state only", () => {
    saveColumnWidths("boards", { name: 250 });
    const local = renderHook(() => useColumnWidths("boards", "local"));
    expect(local.result.current.widths).toEqual({ name: 250 });
    act(() => local.result.current.setWidth("key", 120));
    expect(loadColumnWidths("boards")).toEqual({ name: 250, key: 120 });
    act(() => local.result.current.setWidth("name", null));
    expect(loadColumnWidths("boards")).toEqual({ key: 120 });

    const none = renderHook(() => useColumnWidths("boards", "none"));
    expect(none.result.current.widths).toEqual({});
    act(() => none.result.current.setWidth("key", 300));
    expect(none.result.current.widths).toEqual({ key: 300 });
    expect(loadColumnWidths("boards")).toEqual({ key: 120 });
  });
});

// The table.
const ROWS: Row[] = [row("b1", 1, { name: "Ops", key: "OPS", description: "Operations" })];
const COLUMNS = [
  { field: "name", width: 200 },
  { field: "key", width: 90, resizable: false },
  { field: "description", width: 400 },
] as unknown as ColumnConfig[];

function describeWith(columnResize?: unknown, columns = COLUMNS): DescribeResponse {
  const view = ViewConfigSchema.parse({ available_renderers: ["table"], pagination: "pages" });
  return {
    ...describeMessages,
    view: {
      ...view,
      columns,
      ...(columnResize === undefined ? {} : { column_resize: columnResize }),
    } as DescribeResponse["view"],
  };
}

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

function mount(describe: DescribeResponse, extra: Partial<TableRendererProps> = {}) {
  const props: TableRendererProps = {
    collection: "boards",
    describe,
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
const handle = (field: string) => screen.getByTestId(`col-resize-${field}`);

describe("the resize handle in the table", () => {
  it("is on every resizable column by default, a focusable separator with a name", () => {
    mount(describeWith());
    const h = handle("description");
    expect(h).toHaveAttribute("role", "separator");
    expect(h).toHaveAttribute("aria-orientation", "vertical");
    expect(h).toHaveAttribute("aria-valuenow", "400");
    expect(h).toHaveAttribute("aria-valuemin", "60");
    expect(h).toHaveAttribute("aria-valuemax", "800");
    expect(h).toHaveAttribute("tabindex", "0");
    expect(h).toHaveAccessibleName("Resize column Description");
    expect(screen.getByTestId("col-resize-name")).toBeInTheDocument();
    // resizable: false
    expect(screen.queryByTestId("col-resize-key")).toBeNull();
  });

  it("the keys change the width by keyboard_step, Home goes to the floor, Enter resets", () => {
    mount(describeWith({ keyboard_step: 10 }));
    fireEvent.keyDown(handle("description"), { key: "ArrowRight" });
    expect(widthOf("description")).toBe("410px");
    expect(screen.getByTestId("th-description")).toHaveAttribute("data-resized", "true");
    fireEvent.keyDown(handle("description"), { key: "ArrowLeft" });
    fireEvent.keyDown(handle("description"), { key: "ArrowLeft" });
    expect(widthOf("description")).toBe("390px");
    fireEvent.keyDown(handle("description"), { key: "Home" });
    expect(widthOf("description")).toBe("60px");
    expect(loadColumnWidths("boards")).toEqual({ description: 60 });
    fireEvent.keyDown(handle("description"), { key: "Enter" });
    expect(widthOf("description")).toBe("400px");
    expect(screen.getByTestId("th-description")).not.toHaveAttribute("data-resized");
    expect(loadColumnWidths("boards")).toEqual({});
  });

  it("a double click resets, unless reset_on_double_click is false", () => {
    saveColumnWidths("boards", { description: 500 });
    const { unmount } = mount(describeWith());
    expect(widthOf("description")).toBe("500px");
    fireEvent.doubleClick(handle("description"));
    expect(widthOf("description")).toBe("400px");
    unmount();
    saveColumnWidths("boards", { description: 500 });
    mount(describeWith({ reset_on_double_click: false }));
    fireEvent.doubleClick(handle("description"));
    expect(widthOf("description")).toBe("500px");
  });

  it("restores the kept widths and ignores a stale one (gone, or no longer resizable)", () => {
    saveColumnWidths("boards", { name: 260, key: 300, gone: 100, description: 9000 });
    mount(describeWith());
    expect(widthOf("name")).toBe("260px");
    expect(widthOf("key")).toBe("90px");
    // Clamped to the ceiling.
    expect(widthOf("description")).toBe("800px");
  });

  it("persist: none keeps nothing in storage", () => {
    mount(describeWith({ persist: "none" }));
    fireEvent.keyDown(handle("description"), { key: "ArrowRight" });
    expect(widthOf("description")).toBe("416px");
    expect(store.size).toBe(0);
  });

  it("enabled: false shows no handle; a column's resizable: true still has one", () => {
    const cols = [
      { field: "name", width: 200, resizable: true },
      { field: "description", width: 400 },
    ] as unknown as ColumnConfig[];
    mount(describeWith(false, cols));
    expect(screen.getByTestId("col-resize-name")).toBeInTheDocument();
    expect(screen.queryByTestId("col-resize-description")).toBeNull();
  });

  it("the host's columnResize wins: false hides every handle, a block sets keys", () => {
    const { unmount } = mount(describeWith(), { columnResize: false });
    expect(screen.queryAllByRole("separator")).toHaveLength(0);
    unmount();
    mount(describeWith(false), { columnResize: { enabled: true, keyboard_step: 50 } });
    fireEvent.keyDown(handle("description"), { key: "ArrowRight" });
    expect(widthOf("description")).toBe("450px");
  });

  it("a pointer drag follows live, clamped; Escape puts the width back; a release keeps it", () => {
    mount(describeWith());
    const down = (x: number) =>
      fireEvent.pointerDown(handle("description"), { pointerId: 1, button: 0, clientX: x });
    const move = (x: number) => fireEvent.pointerMove(window, { pointerId: 1, clientX: x });
    down(500);
    expect(handle("description")).toHaveAttribute("data-dragging", "true");
    move(550);
    expect(widthOf("description")).toBe("450px");
    move(-1000);
    expect(widthOf("description")).toBe("60px");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(widthOf("description")).toBe("400px");
    expect(handle("description")).not.toHaveAttribute("data-dragging");
    expect(loadColumnWidths("boards")).toEqual({});

    down(500);
    move(620);
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 620 });
    expect(widthOf("description")).toBe("520px");
    expect(loadColumnWidths("boards")).toEqual({ description: 520 });
    // A press without a move keeps what is there.
    down(500);
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 500 });
    expect(loadColumnWidths("boards")).toEqual({ description: 520 });
  });

  it("a press on the handle does not sort", () => {
    const onSort = vi.fn();
    mount(describeWith(), { onSort });
    fireEvent.click(handle("description"));
    expect(onSort).not.toHaveBeenCalled();
  });
});
