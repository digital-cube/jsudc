// J4 (0.19.0, TCKUDJ6R9T): hiding the table's columns at run time. The settings read loosely,
// the choices kept per collection, the ids hidden now (hidden_by_default, hideable, controlled),
// the layout without the hidden columns, and the "Table columns" menu in the data view.
import { type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UdcDataView } from "../src/data-view/UdcDataView";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";
import { UdcColumnsMenu } from "../src/table/ColumnsMenu";
import { layoutColumnWidths, visibleColumns } from "../src/table/columnLayout";
import {
  hiddenColumnIds,
  hiddenColumnsStorageKey,
  loadColumnChoices,
  resolveTableColumnVisibility,
  saveColumnChoices,
  showEveryColumn,
  tableColumnOrder,
  type UdcTableColumns,
  useHiddenColumns,
  type VisibilityColumn,
} from "../src/table/columnVisibility";
import { at, describeMessages, mountWith } from "./embedFixture";
import { row } from "./fetchMock";

let store: Map<string, string>;
const memoryStorage = (): UdcStorage => ({
  get: (k) => store.get(k) ?? null,
  set: (k, v) => {
    store.set(k, v);
  },
});
afterEach(() => at("/"));
beforeEach(() => {
  store = new Map();
  setUdcStorage(memoryStorage());
  return () => setUdcStorage(null);
});

describe("resolveTableColumnVisibility", () => {
  it("absent: off, kept locally", () => {
    expect(resolveTableColumnVisibility(undefined)).toEqual({ enabled: false, persist: "local" });
  });

  it("the view's block or boolean, junk ignored; the host's prop wins", () => {
    expect(resolveTableColumnVisibility(true)).toEqual({ enabled: true, persist: "local" });
    expect(resolveTableColumnVisibility({ enabled: true, persist: "none" })).toEqual({
      enabled: true,
      persist: "none",
    });
    expect(resolveTableColumnVisibility({ enabled: "yes", persist: "server" })).toEqual({
      enabled: false,
      persist: "local",
    });
    expect(resolveTableColumnVisibility({ enabled: true }, false)).toEqual({
      enabled: false,
      persist: "local",
    });
    expect(resolveTableColumnVisibility(undefined, { enabled: true, persist: "none" })).toEqual({
      enabled: true,
      persist: "none",
    });
  });
});

const COLS: VisibilityColumn[] = [
  { id: "name", config: { hideable: false } },
  { id: "key", config: {} },
  { id: "notes", config: { hidden_by_default: true } },
  { id: "owner", config: {} },
];

describe("hiddenColumnIds", () => {
  it("nothing chosen: the hidden_by_default columns", () => {
    expect(hiddenColumnIds(COLS, {})).toEqual(["notes"]);
  });

  it("a choice wins over hidden_by_default, both ways; table order", () => {
    expect(hiddenColumnIds(COLS, { owner: true, notes: false })).toEqual(["owner"]);
    expect(hiddenColumnIds(COLS, { owner: true, key: true })).toEqual(["key", "notes", "owner"]);
  });

  it("a column that may not be hidden never is, by a choice or by the host", () => {
    expect(hiddenColumnIds(COLS, { name: true })).toEqual(["notes"]);
    expect(hiddenColumnIds(COLS, {}, ["name", "key"])).toEqual(["key"]);
    // hidden_by_default on a column that may not be hidden: not hidden.
    expect(
      hiddenColumnIds([{ id: "x", config: { hideable: false, hidden_by_default: true } }], {}),
    ).toEqual([]);
  });

  it("controlled: exactly the host's ids the table has, choices and defaults ignored", () => {
    expect(hiddenColumnIds(COLS, { owner: true }, [])).toEqual([]);
    expect(hiddenColumnIds(COLS, {}, ["owner", "gone"])).toEqual(["owner"]);
  });

  it("showEveryColumn: an explicit shown for each column that may be hidden", () => {
    expect(showEveryColumn(COLS)).toEqual({ key: false, notes: false, owner: false });
    expect(hiddenColumnIds(COLS, showEveryColumn(COLS))).toEqual([]);
  });
});

describe("tableColumnOrder", () => {
  it("pinned left, unpinned, pinned right; deleted fields left out", () => {
    const order = tableColumnOrder(
      [
        { field: "a" },
        { field: "b", pin: "right" },
        { field: "c", pin: "left" },
        { field: "d", id: "d2" },
        { field: "gone" },
      ],
      { a: {}, b: {}, c: {}, d: {}, gone: { deleted: true } },
    );
    expect(order.map((c) => c.id)).toEqual(["c", "a", "d2", "b"]);
  });
});

describe("the kept choices", () => {
  it("are saved and read back per collection; junk is ignored", () => {
    saveColumnChoices("boards", { notes: false, owner: true });
    expect(store.get(hiddenColumnsStorageKey("boards"))).toBe('{"notes":false,"owner":true}');
    expect(hiddenColumnsStorageKey("boards")).toBe("udc:table:hidden:boards");
    expect(loadColumnChoices("boards")).toEqual({ notes: false, owner: true });
    expect(loadColumnChoices("tickets")).toEqual({});
    store.set(hiddenColumnsStorageKey("x"), '{"a":"yes","b":true}');
    expect(loadColumnChoices("x")).toEqual({ b: true });
    store.set(hiddenColumnsStorageKey("y"), "not json");
    expect(loadColumnChoices("y")).toEqual({});
  });
});

describe("useHiddenColumns", () => {
  const on = { enabled: true, persist: "local" as const };

  it("off and uncontrolled: nothing hidden, the setters do nothing", () => {
    const { result } = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: { enabled: false, persist: "local" },
      }),
    );
    expect(result.current.on).toBe(false);
    expect(result.current.hidden).toEqual([]);
    act(() => result.current.setHidden("key", true));
    expect(result.current.hidden).toEqual([]);
    expect(store.size).toBe(0);
  });

  it("local: hidden_by_default first, a choice restored on mount and written on change", () => {
    const onChange = vi.fn();
    const first = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: on,
        onHiddenColumnsChange: onChange,
      }),
    );
    expect(first.result.current.hidden).toEqual(["notes"]);
    act(() => first.result.current.setHidden("owner", true));
    expect(first.result.current.hidden).toEqual(["notes", "owner"]);
    expect(onChange).toHaveBeenLastCalledWith(["notes", "owner"]);
    act(() => first.result.current.setHidden("notes", false));
    expect(first.result.current.hidden).toEqual(["owner"]);
    expect(loadColumnChoices("boards")).toEqual({ owner: true, notes: false });
    // A column that may not be hidden: ignored, nothing called.
    onChange.mockClear();
    act(() => first.result.current.setHidden("name", true));
    expect(first.result.current.hidden).toEqual(["owner"]);
    expect(onChange).not.toHaveBeenCalled();

    // A reload: the stored choice wins over hidden_by_default.
    const again = renderHook(() =>
      useHiddenColumns({ collection: "boards", columns: COLS, options: on }),
    );
    expect(again.result.current.hidden).toEqual(["owner"]);
    act(() => again.result.current.showAll());
    expect(again.result.current.hidden).toEqual([]);
    expect(
      renderHook(() => useHiddenColumns({ collection: "boards", columns: COLS, options: on }))
        .result.current.hidden,
    ).toEqual([]);
  });

  it("none: state only, nothing stored", () => {
    const { result } = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: { enabled: true, persist: "none" },
      }),
    );
    act(() => result.current.setHidden("key", true));
    expect(result.current.hidden).toEqual(["key", "notes"]);
    expect(store.size).toBe(0);
  });

  it("controlled: follows the prop, stores nothing, only calls onHiddenColumnsChange", () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ ids }: { ids: string[] }) =>
        useHiddenColumns({
          collection: "boards",
          columns: COLS,
          // Off in the view: a host that controls the ids has hiding all the same.
          options: { enabled: false, persist: "local" },
          hiddenColumns: ids,
          onHiddenColumnsChange: onChange,
        }),
      { initialProps: { ids: ["key"] } },
    );
    expect(result.current.on).toBe(true);
    expect(result.current.hidden).toEqual(["key"]);
    act(() => result.current.setHidden("owner", true));
    expect(onChange).toHaveBeenLastCalledWith(["key", "owner"]);
    // The prop did not change: neither did the table.
    expect(result.current.hidden).toEqual(["key"]);
    act(() => result.current.showAll());
    expect(onChange).toHaveBeenLastCalledWith([]);
    rerender({ ids: ["owner", "name"] });
    expect(result.current.hidden).toEqual(["owner"]);
    expect(store.size).toBe(0);
  });
});

describe("the layout without the hidden columns", () => {
  const cols = [
    { id: "a", config: { width: 100 } },
    { id: "b", config: { width: 200 } },
    { id: "c", config: { width: "fill" } },
    { id: "d", config: { width: "fill", hide_below: 900 } },
    { id: "k", config: { width: 50, hideable: false } },
  ];

  it("visibleColumns: hidden by a person or by hide_below; hideable: false never", () => {
    expect(visibleColumns(cols, 1000, ["b"])).toEqual({
      a: true,
      b: false,
      c: true,
      d: true,
      k: true,
    });
    expect(visibleColumns(cols, 800, ["b", "k"])).toEqual({
      a: true,
      b: false,
      c: true,
      d: false,
      k: true,
    });
    expect(visibleColumns(cols, null)).toEqual({ a: true, b: true, c: true, d: true, k: true });
  });

  it("a hidden column leaves the fixed sum; the fill columns share the freed width", () => {
    const shown = (hidden: string[]) => {
      const vis = visibleColumns(cols, 1000, hidden);
      return layoutColumnWidths(
        cols.filter((c) => vis[c.id]),
        { paneWidth: 1000, reserved: 0, defaultWidth: 160 },
      );
    };
    // 1000 - (100 + 200 + 50) = 650, two fills: 325 each.
    expect(shown([])).toEqual({ a: 100, b: 200, c: 325, d: 325, k: 50 });
    // b hidden: 1000 - 150 = 850, 425 each.
    expect(shown(["b"])).toEqual({ a: 100, c: 425, d: 425, k: 50 });
    // d hidden too: c takes it all.
    expect(shown(["b", "d"])).toEqual({ a: 100, c: 850, k: 50 });
  });
});

// The data view: the menu in the toolbar, the table following it.
const ROWS: Row[] = [
  row("m1", 1, { subject: "Hello", from: "ana", folder: "support", read: false }),
  row("m2", 1, { subject: "Invoice", from: "bob", folder: "sales", read: true }),
];

function describeWith(view: Record<string, unknown>): DescribeResponse {
  return {
    ...describeMessages,
    view: ViewConfigSchema.parse({
      ...describeMessages.view,
      columns: [
        { field: "subject", hideable: false },
        { field: "from" },
        { field: "folder", hidden_by_default: true },
        { field: "read", pin: "right" },
      ],
      ...view,
    }),
  } as DescribeResponse;
}

const ENABLED = describeWith({ column_visibility: { enabled: true } });

const headers = () =>
  screen
    .getAllByRole("columnheader")
    .map((th) => th.getAttribute("data-testid"))
    .filter((id): id is string => id?.startsWith("th-") === true);

async function openMenu() {
  fireEvent.click(await screen.findByTestId("columns-menu"));
  return screen.findByTestId("columns-menu-panel");
}

const item = (panel: HTMLElement, id: string) =>
  within(panel).getByTestId(`columns-menu-item-${id}`);
const box = (panel: HTMLElement, id: string) => within(item(panel, id)).getByRole("checkbox");

/** A host that controls the hidden ids, and a button of its own that shows them all. */
function ControlledHost({ onChange }: { onChange: (ids: string[]) => void }) {
  const [ids, setIds] = useState<string[]>(["read"]);
  return (
    <>
      <button type="button" data-testid="host-show" onClick={() => setIds([])}>
        show
      </button>
      <UdcDataView collection="messages" hiddenColumns={ids} onHiddenColumnsChange={onChange} />
    </>
  );
}

/** A host whose toolbar stands outside the view: the menu draws from `onTableColumns`. */
function OutsideHost() {
  const [cols, setCols] = useState<UdcTableColumns | null>(null);
  return (
    <>
      <div data-testid="host-bar">
        <UdcColumnsMenu columns={cols} />
      </div>
      <UdcDataView collection="messages" chrome={{ toolbar: false }} onTableColumns={setCols} />
    </>
  );
}

describe("the Table columns menu in the data view", () => {
  it("is not drawn while the view does not turn it on; the table is as before", async () => {
    mountWith(<UdcDataView collection="messages" />, { rows: ROWS, describe: describeWith({}) });
    await screen.findAllByTestId("row");
    expect(screen.queryByTestId("columns-menu")).toBeNull();
    expect(headers()).toEqual(["th-subject", "th-from", "th-folder", "th-read"]);
  });

  it("lists the columns in table order; unticking hides at once and the menu stays open", async () => {
    const onChange = vi.fn();
    mountWith(<UdcDataView collection="messages" onHiddenColumnsChange={onChange} />, {
      rows: ROWS,
      describe: ENABLED,
    });
    await screen.findAllByTestId("row");
    // hidden_by_default: absent on a first visit.
    expect(headers()).toEqual(["th-subject", "th-from", "th-read"]);
    const panel = await openMenu();
    expect(
      within(panel)
        .getAllByTestId(/^columns-menu-item-/)
        .map((el) => el.getAttribute("data-testid")),
    ).toEqual([
      "columns-menu-item-subject",
      "columns-menu-item-from",
      "columns-menu-item-folder",
      "columns-menu-item-read",
    ]);
    expect(item(panel, "subject").getAttribute("data-hideable")).toBe("false");
    expect(box(panel, "subject")).toHaveProperty("disabled", true);
    expect(box(panel, "folder").getAttribute("aria-checked")).toBe("false");

    fireEvent.click(box(panel, "from"));
    expect(headers()).toEqual(["th-subject", "th-read"]);
    expect(screen.queryAllByTestId("cell-from")).toHaveLength(0);
    expect(onChange).toHaveBeenLastCalledWith(["from", "folder"]);
    // Still open.
    expect(screen.getByTestId("columns-menu-panel")).toBeTruthy();
    expect(screen.getByTestId("columns-menu-count").textContent).toBe("2");

    // A hidden_by_default column ticked: present.
    fireEvent.click(box(panel, "folder"));
    expect(headers()).toEqual(["th-subject", "th-folder", "th-read"]);
    expect(JSON.parse(store.get("udc:table:hidden:messages") ?? "{}")).toEqual({
      from: true,
      folder: false,
    });
  });

  it("Show every column shows them all, the hidden_by_default ones included", async () => {
    store.set("udc:table:hidden:messages", '{"from":true}');
    mountWith(<UdcDataView collection="messages" />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    expect(headers()).toEqual(["th-subject", "th-read"]);
    const panel = await openMenu();
    fireEvent.click(within(panel).getByTestId("columns-menu-show-all"));
    expect(headers()).toEqual(["th-subject", "th-from", "th-folder", "th-read"]);
  });

  it("a non-hideable column cannot be hidden, by the menu or by the host", async () => {
    mountWith(<UdcDataView collection="messages" hiddenColumns={["subject", "from"]} />, {
      rows: ROWS,
      describe: ENABLED,
    });
    await screen.findAllByTestId("row");
    expect(headers()).toEqual(["th-subject", "th-folder", "th-read"]);
  });

  it("controlled: the table follows the prop and the menu only calls onHiddenColumnsChange", async () => {
    const onChange = vi.fn();
    mountWith(<ControlledHost onChange={onChange} />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    // The host's list, not hidden_by_default.
    expect(headers()).toEqual(["th-subject", "th-from", "th-folder"]);
    const panel = await openMenu();
    fireEvent.click(box(panel, "from"));
    expect(onChange).toHaveBeenLastCalledWith(["from", "read"]);
    expect(headers()).toEqual(["th-subject", "th-from", "th-folder"]);
    expect(store.size).toBe(0);
    fireEvent.click(screen.getByTestId("host-show"));
    await waitFor(() =>
      expect(headers()).toEqual(["th-subject", "th-from", "th-folder", "th-read"]),
    );
  });

  it("a host's slot draws the exported menu; chrome.columnsMenu: false drops the built-in one", async () => {
    mountWith(
      <UdcDataView
        collection="messages"
        chrome={{ columnsMenu: false }}
        toolbarStart={<UdcColumnsMenu />}
      />,
      { rows: ROWS, describe: ENABLED },
    );
    await screen.findAllByTestId("row");
    const menus = screen.getAllByTestId("columns-menu");
    expect(menus).toHaveLength(1);
    expect(screen.getByTestId("toolbar-start").contains(menus[0] as HTMLElement)).toBe(true);
  });

  it("onTableColumns hands a host outside the view the state; the menu draws from it", async () => {
    mountWith(<OutsideHost />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    const trigger = await within(screen.getByTestId("host-bar")).findByTestId("columns-menu");
    fireEvent.click(trigger);
    const panel = await screen.findByTestId("columns-menu-panel");
    expect(item(panel, "from").textContent).toContain("From");
    fireEvent.click(box(panel, "from"));
    expect(headers()).toEqual(["th-subject", "th-read"]);
  });

  it("the empty state's cell spans the visible columns only", async () => {
    store.set("udc:table:hidden:messages", '{"from":true}');
    mountWith(<UdcDataView collection="messages" />, { rows: [], total: 0, describe: ENABLED });
    const empty = await screen.findByTestId("table-empty-row");
    // subject, read, the filler cell.
    expect(empty.querySelector("td")?.getAttribute("colspan")).toBe("3");
  });

  it("sorting by a column that is then hidden keeps the sort", async () => {
    mountWith(<UdcDataView collection="messages" />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    fireEvent.click(screen.getByTestId("sort-from"));
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).get("sort")).toBe("from:asc"),
    );
    const panel = await openMenu();
    fireEvent.click(box(panel, "from"));
    expect(headers()).toEqual(["th-subject", "th-read"]);
    expect(new URLSearchParams(window.location.search).get("sort")).toBe("from:asc");
  });
});
