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
  clearColumnChoices,
  defaultHiddenColumnIds,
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
  remove: (k) => {
    store.delete(k);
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

describe("the default set (L9)", () => {
  it("defaultHiddenColumnIds: the hidden_by_default columns that may be hidden, table order", () => {
    expect(defaultHiddenColumnIds(COLS)).toEqual(["notes"]);
    expect(
      defaultHiddenColumnIds([
        { id: "x", config: { hideable: false, hidden_by_default: true } },
        { id: "y", config: { hidden_by_default: true } },
      ]),
    ).toEqual(["y"]);
  });

  it("clearColumnChoices removes the entry; a storage without remove gets an empty value", () => {
    saveColumnChoices("boards", { owner: true });
    clearColumnChoices("boards");
    expect(store.has(hiddenColumnsStorageKey("boards"))).toBe(false);
    expect(loadColumnChoices("boards")).toEqual({});

    setUdcStorage({ get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) });
    saveColumnChoices("boards", { owner: true });
    clearColumnChoices("boards");
    expect(store.get(hiddenColumnsStorageKey("boards"))).toBe("");
    expect(loadColumnChoices("boards")).toEqual({});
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

  it("reset, local: the stored entry removed, back to hidden_by_default; isDefault", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: on,
        onHiddenColumnsChange: onChange,
      }),
    );
    expect(result.current.isDefault).toBe(true);
    act(() => result.current.setHidden("owner", true));
    act(() => result.current.setHidden("notes", false));
    expect(result.current.hidden).toEqual(["owner"]);
    expect(result.current.isDefault).toBe(false);
    act(() => result.current.reset());
    expect(result.current.hidden).toEqual(["notes"]);
    expect(result.current.isDefault).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(["notes"]);
    // No all-default map written: the entry is gone.
    expect(store.has(hiddenColumnsStorageKey("boards"))).toBe(false);

    // A column the view later marks hidden by default follows it.
    const later = COLS.map((c) =>
      c.id === "owner" ? { ...c, config: { hidden_by_default: true } } : c,
    );
    expect(
      renderHook(() => useHiddenColumns({ collection: "boards", columns: later, options: on }))
        .result.current.hidden,
    ).toEqual(["notes", "owner"]);
  });

  it("reset after showAll; the hidden set equal to the default one is isDefault", () => {
    const { result } = renderHook(() =>
      useHiddenColumns({ collection: "boards", columns: COLS, options: on }),
    );
    act(() => result.current.showAll());
    expect(result.current.isDefault).toBe(false);
    act(() => result.current.setHidden("notes", true));
    // Choices stored, but the same set as the defaults.
    expect(result.current.isDefault).toBe(true);
    act(() => result.current.showAll());
    act(() => result.current.reset());
    expect(result.current.hidden).toEqual(["notes"]);
  });

  it("reset, none: state only, nothing stored", () => {
    const { result } = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: { enabled: true, persist: "none" },
      }),
    );
    act(() => result.current.setHidden("key", true));
    act(() => result.current.reset());
    expect(result.current.hidden).toEqual(["notes"]);
    expect(store.size).toBe(0);
  });

  it("reset, off and uncontrolled: does nothing", () => {
    saveColumnChoices("boards", { owner: true });
    const { result } = renderHook(() =>
      useHiddenColumns({
        collection: "boards",
        columns: COLS,
        options: { enabled: false, persist: "local" },
      }),
    );
    act(() => result.current.reset());
    expect(loadColumnChoices("boards")).toEqual({ owner: true });
  });

  it("reset, controlled: the handler gets the default set, nothing stored; isDefault from the prop", () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ ids }: { ids: string[] }) =>
        useHiddenColumns({
          collection: "boards",
          columns: COLS,
          options: on,
          hiddenColumns: ids,
          onHiddenColumnsChange: onChange,
        }),
      { initialProps: { ids: ["key"] } },
    );
    expect(result.current.isDefault).toBe(false);
    act(() => result.current.reset());
    expect(onChange).toHaveBeenLastCalledWith(["notes"]);
    expect(result.current.hidden).toEqual(["key"]);
    expect(store.size).toBe(0);
    rerender({ ids: ["notes"] });
    expect(result.current.isDefault).toBe(true);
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

  it("Reset to default: after Show every column, disabled on the first-visit set (L9)", async () => {
    mountWith(<UdcDataView collection="messages" />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    const panel = await openMenu();
    const reset = within(panel).getByTestId("columns-menu-reset");
    const footer = within(panel).getByTestId("columns-menu-show-all").parentElement as HTMLElement;
    expect([...footer.children].map((el) => el.getAttribute("data-testid"))).toEqual([
      "columns-menu-show-all",
      "columns-menu-reset",
    ]);
    expect(reset.textContent).toBe("Reset to default");
    expect(reset).toHaveProperty("disabled", true);

    fireEvent.click(box(panel, "from"));
    fireEvent.click(box(panel, "folder"));
    expect(headers()).toEqual(["th-subject", "th-folder", "th-read"]);
    expect(reset).toHaveProperty("disabled", false);
    fireEvent.click(reset);
    expect(headers()).toEqual(["th-subject", "th-from", "th-read"]);
    expect(store.has("udc:table:hidden:messages")).toBe(false);
    expect(reset).toHaveProperty("disabled", true);
    // Show every column is still there to press.
    expect(within(panel).getByTestId("columns-menu-show-all")).toHaveProperty("disabled", false);
  });

  it("controlled: Reset to default calls onHiddenColumnsChange with the default set", async () => {
    const onChange = vi.fn();
    mountWith(<ControlledHost onChange={onChange} />, { rows: ROWS, describe: ENABLED });
    await screen.findAllByTestId("row");
    const panel = await openMenu();
    fireEvent.click(within(panel).getByTestId("columns-menu-reset"));
    expect(onChange).toHaveBeenLastCalledWith(["folder"]);
    expect(store.size).toBe(0);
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

  it("onTableColumns: each item says whether it is hidden by default; isDefault and reset", async () => {
    let state: UdcTableColumns | null = null;
    mountWith(
      <UdcDataView
        collection="messages"
        onTableColumns={(c) => {
          state = c;
        }}
      />,
      { rows: ROWS, describe: ENABLED },
    );
    await screen.findAllByTestId("row");
    await waitFor(() => expect(state).not.toBeNull());
    const now = () => state as unknown as UdcTableColumns;
    expect(now().columns.map((c) => [c.id, c.hiddenByDefault])).toEqual([
      ["subject", false],
      ["from", false],
      ["folder", true],
      ["read", false],
    ]);
    expect(now().isDefault).toBe(true);
    act(() => now().setHidden("read", true));
    await waitFor(() => expect(now().isDefault).toBe(false));
    act(() => now().reset());
    await waitFor(() => expect(now().hidden).toEqual(["folder"]));
    expect(now().isDefault).toBe(true);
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
