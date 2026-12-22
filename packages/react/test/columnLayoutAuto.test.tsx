// J5 (TCKEPKE36R): `column_resize.layout: auto` (content-sized until the first drag freezes the
// columns) and a column's `max_width` (a cap in both layouts, the content cut with an ellipsis).
import { type ColumnConfig, type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";
import { TableRenderer, type TableRendererProps } from "../src/table";
import { autoColumnFloor, columnCap, layoutColumnWidths } from "../src/table/columnLayout";
import {
  appliedColumnWidths,
  columnResizeBounds,
  freezeColumnWidths,
  loadColumnWidths,
  resolveTableResize,
  saveColumnWidths,
} from "../src/table/columnResize";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { describeMessages } from "./embedFixture";
import { listOf, mockUdcFetch, row } from "./fetchMock";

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

describe("resolveTableResize: layout", () => {
  it("is fixed unless the view or the host says auto; junk is ignored", () => {
    expect(resolveTableResize(undefined).layout).toBe("fixed");
    expect(resolveTableResize({ layout: "auto" }).layout).toBe("auto");
    expect(resolveTableResize({ layout: "content" }).layout).toBe("fixed");
    expect(resolveTableResize({ layout: "auto" }, { layout: "fixed" }).layout).toBe("fixed");
    expect(resolveTableResize(undefined, { layout: "auto" }).layout).toBe("auto");
    // `false` turns the handles off, the layout stays the view's.
    expect(resolveTableResize({ layout: "auto" }, false)).toMatchObject({
      enabled: false,
      layout: "auto",
    });
  });
});

describe("max_width: the bounds and the layout", () => {
  const table = resolveTableResize(undefined);

  it("is the column's drag ceiling, lowers the floor, and the table's ceiling still holds", () => {
    expect(columnResizeBounds(table, { max_width: 192 })).toMatchObject({ min: 60, max: 192 });
    expect(columnResizeBounds(table, { max_width: 40 })).toMatchObject({ min: 40, max: 40 });
    expect(columnResizeBounds(table, { max_width: 1200 }).max).toBe(800);
    const open = resolveTableResize({ max_width: null });
    expect(columnResizeBounds(open, { max_width: 300 }).max).toBe(300);
    expect(columnResizeBounds(open, {}).max).toBe(Number.POSITIVE_INFINITY);
    expect(columnResizeBounds(table, { max_width: "wide" }).max).toBe(800);
  });

  it("caps a px width, the default width, a manual width and a fill share", () => {
    const opts = { paneWidth: 1000, reserved: 0, defaultWidth: 220 };
    expect(columnCap({ max_width: 192 })).toBe(192);
    expect(columnCap({})).toBe(Number.POSITIVE_INFINITY);
    const w = layoutColumnWidths(
      [
        { id: "px", config: { width: 300, max_width: 192 } },
        { id: "def", config: { max_width: 192 } },
        { id: "free", config: { width: 100 } },
      ],
      opts,
    );
    expect(w).toEqual({ px: 192, def: 192, free: 100 });
    expect(
      layoutColumnWidths([{ id: "a", config: { max_width: 192 } }], {
        ...opts,
        manual: { a: 500 },
      }).a,
    ).toBe(192);
  });

  it("a capped fill column gives the rest of the pane to the other fill columns", () => {
    const w = layoutColumnWidths(
      [
        { id: "a", config: { width: "fill", min_width: 100, max_width: 192 } },
        { id: "b", config: { width: "fill", min_width: 100 } },
      ],
      { paneWidth: 1000, reserved: 0, defaultWidth: 120 },
    );
    expect(w).toEqual({ a: 192, b: 808 });
    // Alone, capped: the rest of the pane is the filler's.
    expect(
      layoutColumnWidths([{ id: "a", config: { width: "fill", max_width: 192 } }], {
        paneWidth: 1000,
        reserved: 0,
        defaultWidth: 120,
      }).a,
    ).toBe(192);
  });

  it("a view without max_width lays out as before", () => {
    const cols = [
      { id: "a", config: { width: 140 } },
      { id: "b", config: { width: "fill", grow: 2 } },
      { id: "c", config: { width: "fill" } },
    ];
    expect(layoutColumnWidths(cols, { paneWidth: 1000, reserved: 40, defaultWidth: 120 })).toEqual({
      a: 140,
      b: 546,
      c: 273,
    });
  });
});

describe("the auto layout's pure parts", () => {
  it("autoColumnFloor: the drag floor, raised to a px width, never over the ceiling", () => {
    expect(autoColumnFloor({}, 60, 800)).toBe(60);
    expect(autoColumnFloor({ width: 200 }, 60, 800)).toBe(200);
    expect(autoColumnFloor({ width: "fill" }, 60, 800)).toBe(60);
    expect(autoColumnFloor({ width: 300 }, 60, 192)).toBe(192);
    expect(autoColumnFloor({}, 40, 40)).toBe(40);
  });

  it("freezeColumnWidths: whole px, never under the floor nor over the ceiling", () => {
    const table = resolveTableResize(undefined);
    const bounds = {
      a: columnResizeBounds(table, {}),
      b: columnResizeBounds(table, {}),
      c: columnResizeBounds(table, { max_width: 192 }),
      d: columnResizeBounds(table, { resizable: false }),
    };
    expect(
      freezeColumnWidths({ a: 123.4, b: 41.7, c: 250, d: 88.6, gone: 100, e: 0 }, bounds),
    ).toEqual({ a: 123, b: 60, c: 192, d: 89 });
  });

  it("appliedColumnWidths keeps a frozen column without a handle only for an auto table", () => {
    const table = resolveTableResize(undefined);
    const bounds = {
      a: columnResizeBounds(table, {}),
      b: columnResizeBounds(table, { resizable: false }),
    };
    expect(appliedColumnWidths({ a: 100, b: 90 }, bounds)).toEqual({ a: 100 });
    expect(appliedColumnWidths({ a: 100, b: 90 }, bounds, true)).toEqual({ a: 100, b: 90 });
  });
});

// The table.
const ROWS: Row[] = [
  row("b1", 1, { name: "Ops", key: "OPS", description: "Operations", owner: "Ana" }),
];
const COLUMNS = [
  { field: "name", width: 200 },
  { field: "key", resizable: false },
  { field: "description", width: "fill" },
  { field: "owner", max_width: 192 },
] as unknown as ColumnConfig[];

function describeWith(columnResize?: unknown, columns = COLUMNS, extra = {}): DescribeResponse {
  const view = ViewConfigSchema.parse({ available_renderers: ["table"], pagination: "pages" });
  return {
    ...describeMessages,
    view: {
      ...view,
      ...extra,
      columns,
      ...(columnResize === undefined ? {} : { column_resize: columnResize }),
    } as DescribeResponse["view"],
  };
}

function data(rows = ROWS): UdcCollectionResult {
  return {
    rows,
    total: rows.length,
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

function props(describe: DescribeResponse, extra: Partial<TableRendererProps> = {}) {
  return {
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
  } satisfies TableRendererProps;
}

function tree(p: TableRendererProps) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: p.describe }),
    list: () => ({ ok: listOf(ROWS) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  return (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <Toaster>
              <TableRenderer {...p} />
            </Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
}

const mount = (d: DescribeResponse, extra: Partial<TableRendererProps> = {}) =>
  render(tree(props(d, extra)));

// jsdom lays nothing out: a header's drawn width is what the test says it is.
let drawn: Record<string, number> = {};
beforeEach(() => {
  drawn = { name: 212.4, key: 48.2, description: 131.6, owner: 192 };
  const real = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const id = this.getAttribute("data-col-id");
    if (id === null) return real.call(this);
    return {
      width: drawn[id] ?? 0,
      height: 32,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
    } as DOMRect;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const table = () => screen.getByTestId("udc-table");
const th = (field: string) => screen.getByTestId(`th-${field}`);
const handle = (field: string) => screen.getByTestId(`col-resize-${field}`);
const cols = () =>
  Array.from(table().querySelectorAll(":scope > colgroup > col")).map(
    (c) => (c as HTMLElement).style.width,
  );

describe("layout: auto in the table", () => {
  it("lays out by content: table-layout auto, max-content wide, each column a floor", () => {
    mount(describeWith({ layout: "auto" }));
    expect(table()).toHaveAttribute("data-layout", "auto");
    expect(table().style.tableLayout).toBe("auto");
    expect(table().style.width).toBe("max-content");
    expect(table().style.minWidth).toBe("100%");
    // name: its px width is a minimum; key, description (fill), owner: the 60 px drag floor.
    expect(cols()).toEqual(["200px", "60px", "60px", "60px", ""]);
    expect(th("name").style.width).toBe("200px");
    // The handles start from the drawn widths.
    expect(handle("name")).toHaveAttribute("aria-valuenow", "212.4");
    expect(loadColumnWidths("boards")).toEqual({});
  });

  it("the first resize freezes every drawn column at its measured width and switches to fixed", () => {
    mount(describeWith({ layout: "auto", keyboard_step: 10 }));
    fireEvent.keyDown(handle("description"), { key: "ArrowRight" });
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(table().style.tableLayout).toBe("fixed");
    // Rounded (≤ 0.5 px), the floor respected (key 48 → 60), the column without a handle too.
    expect(loadColumnWidths("boards")).toEqual({
      name: 212,
      key: 60,
      description: 142,
      owner: 192,
    });
    expect(cols()).toEqual(["212px", "60px", "142px", "192px", ""]);
    expect(th("name")).toHaveAttribute("data-resized", "true");
  });

  it("a drag freezes on its first move, not on a press", () => {
    mount(describeWith({ layout: "auto" }));
    const h = handle("name");
    fireEvent.pointerDown(h, { button: 0, pointerId: 1, clientX: 300 });
    expect(table()).toHaveAttribute("data-layout", "auto");
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300 });
    expect(table()).toHaveAttribute("data-layout", "auto");
    expect(loadColumnWidths("boards")).toEqual({});

    fireEvent.pointerDown(h, { button: 0, pointerId: 2, clientX: 300 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 340 });
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(th("name").style.width).toBe("252px");
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 340 });
    expect(loadColumnWidths("boards")).toMatchObject({ name: 252, key: 60, owner: 192 });
  });

  it("stored widths start fixed; clearing the last one returns the table to auto", () => {
    saveColumnWidths("boards", { name: 250, description: 300 });
    mount(describeWith({ layout: "auto" }));
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(th("name").style.width).toBe("250px");
    // A reset drops that column's width only; the table stays fixed.
    fireEvent.keyDown(handle("name"), { key: "Enter" });
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(th("name").style.width).toBe("200px");
    fireEvent.keyDown(handle("description"), { key: "Enter" });
    expect(loadColumnWidths("boards")).toEqual({});
    expect(table()).toHaveAttribute("data-layout", "auto");
  });

  it("a column hidden at the freeze comes back at its view width (J4)", () => {
    const view = describeWith({ layout: "auto", keyboard_step: 10 });
    const r = render(tree(props(view, { hiddenColumns: ["name"] })));
    expect(screen.queryByTestId("th-name")).toBeNull();
    fireEvent.keyDown(handle("description"), { key: "ArrowRight" });
    expect(loadColumnWidths("boards")).toEqual({ key: 60, description: 142, owner: 192 });
    r.rerender(tree(props(view, { hiddenColumns: [] })));
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(th("name").style.width).toBe("200px");
  });

  it("the second pinned column follows the first one's width when it changes without a render (Q6)", () => {
    const observers: { run: () => void; seen: Set<Element> }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        seen = new Set<Element>();
        constructor(cb: () => void) {
          observers.push({ run: cb, seen: this.seen });
        }
        observe(el: Element) {
          this.seen.add(el);
        }
        unobserve(el: Element) {
          this.seen.delete(el);
        }
        disconnect() {
          this.seen.clear();
        }
      },
    );
    const resized = (el: Element) =>
      act(() => {
        for (const o of observers) if (o.seen.has(el)) o.run();
      });
    const pinned = [
      { field: "name", pin: "left" },
      { field: "key", pin: "left" },
      { field: "owner" },
    ] as unknown as ColumnConfig[];
    mount(describeWith({ layout: "auto", keyboard_step: 10 }, pinned));
    expect(th("key").style.left).toBe("212.4px");
    // A late font, a token, a host's cell: the header cell is wider, the table did not render.
    drawn = { ...drawn, name: 260 };
    resized(th("name"));
    expect(th("key").style.left).toBe("260px");
    expect(screen.getByTestId("cell-key").style.left).toBe("260px");
    // Frozen, the widths are the kept ones: the header cells are not watched any more.
    fireEvent.keyDown(handle("name"), { key: "ArrowRight" });
    expect(th("key").style.left).toBe("270px");
    expect(observers.some((o) => o.seen.has(th("name")))).toBe(false);
    vi.unstubAllGlobals();
  });

  it("max_width keeps the content to the ceiling while the table is sized by content", () => {
    mount(describeWith({ layout: "auto" }));
    const cap = th("owner").querySelector<HTMLElement>("button, div");
    expect(cap?.style.maxWidth).toBe("192px");
    const cell = screen.getByTestId("cell-owner").firstElementChild as HTMLElement;
    expect(cell.style.maxWidth).toBe("calc(192px - 2 * var(--udc-table-cell-px, 0.75rem))");
    // Without a max_width of its own a column is held to the table's ceiling (800).
    expect(th("key").querySelector<HTMLElement>("button, div")?.style.maxWidth).toBe("800px");
    // The handle stops there.
    expect(handle("owner")).toHaveAttribute("aria-valuemax", "192");
  });

  it("max_width caps the column in the fixed layout too, a drag included", () => {
    mount(
      describeWith(undefined, [{ field: "owner", max_width: 192 }] as unknown as ColumnConfig[], {
        default_column_width: 220,
      }),
    );
    expect(table()).toHaveAttribute("data-layout", "fixed");
    // The default width (220) is over the cap.
    expect(th("owner").style.width).toBe("192px");
    fireEvent.keyDown(handle("owner"), { key: "ArrowRight" });
    expect(th("owner").style.width).toBe("192px");
    fireEvent.keyDown(handle("owner"), { key: "End" });
    expect(th("owner").style.width).toBe("192px");
    expect(handle("owner")).toHaveAttribute("aria-valuemax", "192");
  });

  it("a view without layout and without max_width renders as before", () => {
    mount(
      describeWith(undefined, [
        { field: "name", width: 200 },
        { field: "description", width: 400 },
      ] as unknown as ColumnConfig[]),
    );
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(table().style.tableLayout).toBe("fixed");
    expect(table().style.width).toBe("600px");
    expect(cols()).toEqual(["200px", "400px", ""]);
    expect(th("name").querySelector<HTMLElement>("button, div")?.style.maxWidth).toBe("");
    expect((screen.getByTestId("cell-name").firstElementChild as HTMLElement).style.maxWidth).toBe(
      "",
    );
  });

  it("with the row window on, measures once and holds the widths until the data set changes", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      row(`r${i}`, 1, { name: `Row ${i}`, key: `K${i}`, description: "x", owner: "Ana" }),
    );
    const view = describeWith({ layout: "auto" });
    const base = { data: data(many), mode: "infinite" as const, virtualize: { threshold: 5 } };
    const r = render(tree(props(view, base)));
    // Held: fixed at the measured widths, nothing kept.
    expect(table()).toHaveAttribute("data-layout", "fixed");
    expect(cols()).toEqual(["212px", "60px", "132px", "192px", ""]);
    expect(loadColumnWidths("boards")).toEqual({});
    expect(th("name")).not.toHaveAttribute("data-resized");
    // Wider content later does not move them …
    drawn = { ...drawn, name: 300 };
    r.rerender(tree(props(view, { ...base, data: data([...many]) })));
    expect(cols()[0]).toBe("212px");
    // … a new data set measures again.
    act(() => r.rerender(tree(props(view, { ...base, resetKey: "other" }))));
    expect(cols()[0]).toBe("300px");
  });
});
