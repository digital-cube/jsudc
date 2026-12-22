// Q1 + Q2 + Q3 (0.25.0, TCKXH2XP9E): a person's own order of the table's columns. The settings
// read loosely, the rule for unknown and unnamed ids, the order kept per collection or
// controlled by the host, and move / setOrder / reset on the columns state of the data view.
import { type DescribeResponse, type Row, ViewConfigSchema } from "@jsudc/core";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UdcDataView, type UdcDataViewProps } from "../src/data-view/UdcDataView";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";
import { UdcColumnsMenu } from "../src/table/ColumnsMenu";
import {
  arrangeColumnIds,
  clearColumnOrder,
  columnOrderStorageKey,
  loadColumnOrder,
  resolveTableColumnOrdering,
  saveColumnOrder,
  type UseColumnOrderArgs,
  useColumnOrder,
} from "../src/table/columnOrder";
import { tableColumnOrder, type UdcTableColumns } from "../src/table/columnVisibility";
import { at, describeMessages, mountWith } from "./embedFixture";
import { row } from "./fetchMock";

let store: Map<string, string>;
let reads: string[];
const memoryStorage = (): UdcStorage => ({
  get: (k) => {
    reads.push(k);
    return store.get(k) ?? null;
  },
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
  reads = [];
  setUdcStorage(memoryStorage());
  return () => setUdcStorage(null);
});

describe("resolveTableColumnOrdering", () => {
  it("absent: off, kept locally", () => {
    expect(resolveTableColumnOrdering(undefined)).toEqual({ enabled: false, persist: "local" });
  });

  it("the view's block or boolean, junk ignored; the host's prop wins", () => {
    expect(resolveTableColumnOrdering(true)).toEqual({ enabled: true, persist: "local" });
    expect(resolveTableColumnOrdering({ enabled: "yes", persist: "server" })).toEqual({
      enabled: false,
      persist: "local",
    });
    expect(resolveTableColumnOrdering(["a"])).toEqual({ enabled: false, persist: "local" });
    expect(resolveTableColumnOrdering({ enabled: true, persist: "none" }, false)).toEqual({
      enabled: false,
      persist: "none",
    });
    expect(resolveTableColumnOrdering({ enabled: true }, { persist: "none" })).toEqual({
      enabled: true,
      persist: "none",
    });
  });
});

describe("arrangeColumnIds", () => {
  const VIEW = ["B", "C", "D"];

  it("draws the listed ids in the list's order", () => {
    expect(arrangeColumnIds(VIEW, ["D", "B", "C"])).toEqual(["D", "B", "C"]);
  });

  it("ignores an unknown id and a repeated one", () => {
    expect(arrangeColumnIds(VIEW, ["D", "X", "B", "D", "C"])).toEqual(["D", "B", "C"]);
  });

  it("places an unnamed column right after the nearest named one before it in the view", () => {
    expect(arrangeColumnIds(VIEW, ["D", "X", "B"])).toEqual(["D", "B", "C"]);
    expect(arrangeColumnIds(["B", "C", "E", "D"], ["B", "D"])).toEqual(["B", "C", "E", "D"]);
    expect(arrangeColumnIds(["B", "C", "E", "D"], ["D", "B"])).toEqual(["D", "B", "C", "E"]);
  });

  it("places an unnamed column with no named one before it at the start", () => {
    expect(arrangeColumnIds(VIEW, ["D", "C"])).toEqual(["B", "D", "C"]);
    expect(arrangeColumnIds(VIEW, [])).toEqual(["B", "C", "D"]);
  });
});

/** A (pinned left), B, C, D and Z (pinned right), in the view's order Z first. */
const VIEW_COLUMNS = [
  { field: "Z", pin: "right" as const },
  { field: "B" },
  { field: "A", pin: "left" as const },
  { field: "C" },
  { field: "D" },
];
const FIELDS = { A: {}, B: {}, C: {}, D: {}, Z: {} };
const COLS = tableColumnOrder(VIEW_COLUMNS, FIELDS);

describe("tableColumnOrder with a person's order", () => {
  const ids = (order?: string[]) => tableColumnOrder(VIEW_COLUMNS, FIELDS, order).map((c) => c.id);

  it("orders the unpinned columns only", () => {
    expect(ids()).toEqual(["A", "B", "C", "D", "Z"]);
    expect(ids(["D", "B", "C"])).toEqual(["A", "D", "B", "C", "Z"]);
  });

  it("never moves a pinned column, listed or not", () => {
    expect(ids(["Z", "D", "A", "C", "B"])).toEqual(["A", "D", "C", "B", "Z"]);
  });
});

describe("the kept order", () => {
  it("is saved, read back and cleared per collection; junk is nothing stored", () => {
    expect(columnOrderStorageKey("boards")).toBe("udc:table:order:boards");
    expect(loadColumnOrder("boards")).toBeNull();
    saveColumnOrder("boards", ["D", "B"]);
    expect(store.get("udc:table:order:boards")).toBe('["D","B"]');
    expect(loadColumnOrder("boards")).toEqual(["D", "B"]);
    expect(loadColumnOrder("tickets")).toBeNull();
    clearColumnOrder("boards");
    expect(store.has("udc:table:order:boards")).toBe(false);
    store.set("udc:table:order:x", "not json");
    expect(loadColumnOrder("x")).toBeNull();
    store.set("udc:table:order:x", '{"a":1}');
    expect(loadColumnOrder("x")).toBeNull();
    store.set("udc:table:order:x", '["a",1,null,"b"]');
    expect(loadColumnOrder("x")).toEqual(["a", "b"]);
  });
});

describe("useColumnOrder", () => {
  const LOCAL = { enabled: true, persist: "local" as const };
  const mount = (args: Partial<UseColumnOrderArgs> = {}) =>
    renderHook((props: Partial<UseColumnOrderArgs>) =>
      useColumnOrder({ collection: "boards", columns: COLS, options: LOCAL, ...args, ...props }),
    );

  it("off: the view's order, nothing read or written, the setters do nothing", () => {
    store.set("udc:table:order:boards", '["D","B","C"]');
    const onColumnOrderChange = vi.fn();
    const { result } = mount({
      options: { enabled: false, persist: "local" },
      onColumnOrderChange,
    });
    expect(result.current.on).toBe(false);
    expect(result.current.order).toEqual(["B", "C", "D"]);
    act(() => result.current.move("D", 0));
    act(() => result.current.setOrder(["C"]));
    act(() => result.current.reset());
    expect(result.current.order).toEqual(["B", "C", "D"]);
    expect(result.current.isDefault).toBe(true);
    expect(onColumnOrderChange).not.toHaveBeenCalled();
    expect(reads).toEqual([]);
    expect(store.get("udc:table:order:boards")).toBe('["D","B","C"]');
  });

  it("local: a move is stored as the full list, heard once, and restored on mount", () => {
    const onColumnOrderChange = vi.fn();
    const first = mount({ onColumnOrderChange });
    act(() => first.result.current.move("D", 0));
    expect(first.result.current.order).toEqual(["D", "B", "C"]);
    expect(first.result.current.isDefault).toBe(false);
    expect(store.get("udc:table:order:boards")).toBe('["D","B","C"]');
    expect(onColumnOrderChange.mock.calls).toEqual([[["D", "B", "C"]]]);
    expect(mount().result.current.order).toEqual(["D", "B", "C"]);
    expect(mount({ collection: "tickets" }).result.current.order).toEqual(["B", "C", "D"]);
  });

  it("move: a pinned or unknown id, an index out of range or the same place does nothing", () => {
    const onColumnOrderChange = vi.fn();
    const { result } = mount({ onColumnOrderChange });
    act(() => result.current.move("A", 2));
    act(() => result.current.move("Z", 0));
    act(() => result.current.move("X", 0));
    act(() => result.current.move("B", 3));
    act(() => result.current.move("B", -1));
    act(() => result.current.move("B", 0.5));
    act(() => result.current.move("B", Number.NaN));
    act(() => result.current.move("C", 1));
    expect(result.current.order).toEqual(["B", "C", "D"]);
    expect(onColumnOrderChange).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
    act(() => result.current.move("B", 2));
    expect(result.current.order).toEqual(["C", "D", "B"]);
  });

  it("setOrder: pinned and unknown ids dropped, unnamed columns placed by the rule", () => {
    const onColumnOrderChange = vi.fn();
    const { result } = mount({ onColumnOrderChange });
    act(() => result.current.setOrder(["A", "D", "X", "B"]));
    expect(result.current.order).toEqual(["D", "B", "C"]);
    expect(onColumnOrderChange.mock.calls).toEqual([[["D", "B", "C"]]]);
  });

  it("a move while the describe is loading (no columns) stores nothing", () => {
    const { result } = mount({ columns: [] });
    act(() => result.current.setOrder(["D", "B"]));
    expect(store.size).toBe(0);
  });

  it("reset removes the stored order, so the view's later order is followed", () => {
    const onColumnOrderChange = vi.fn();
    const { result, rerender } = mount({ onColumnOrderChange });
    act(() => result.current.move("D", 0));
    act(() => result.current.reset());
    expect(result.current.order).toEqual(["B", "C", "D"]);
    expect(result.current.isDefault).toBe(true);
    expect(store.has("udc:table:order:boards")).toBe(false);
    expect(onColumnOrderChange).toHaveBeenLastCalledWith(["B", "C", "D"]);
    rerender({ columns: tableColumnOrder([...VIEW_COLUMNS].reverse(), FIELDS) });
    expect(result.current.order).toEqual(["D", "C", "B"]);
    expect(result.current.isDefault).toBe(true);
  });

  it("none: component state only, a stored order not read", () => {
    store.set("udc:table:order:boards", '["C","B","D"]');
    const { result } = mount({ options: { enabled: true, persist: "none" } });
    expect(result.current.order).toEqual(["B", "C", "D"]);
    act(() => result.current.move("D", 0));
    expect(result.current.order).toEqual(["D", "B", "C"]);
    expect(store.get("udc:table:order:boards")).toBe('["C","B","D"]');
    expect(reads).toEqual([]);
  });

  it("reads the store once the settings arrive (the describe loads after the mount)", () => {
    store.set("udc:table:order:boards", '["D","B","C"]');
    const { result, rerender } = mount({ options: { enabled: false, persist: "local" } });
    expect(reads).toEqual([]);
    rerender({ options: LOCAL });
    expect(result.current.order).toEqual(["D", "B", "C"]);
  });

  it("another collection gets its own order", () => {
    store.set("udc:table:order:tickets", '["C","B","D"]');
    const { result, rerender } = mount();
    act(() => result.current.move("D", 0));
    rerender({ collection: "tickets" });
    expect(result.current.order).toEqual(["C", "B", "D"]);
    rerender({ collection: "boards" });
    expect(result.current.order).toEqual(["D", "B", "C"]);
  });

  it("controlled: turned on by the list, the store untouched, only the callback called", () => {
    store.set("udc:table:order:boards", '["C","B","D"]');
    const onColumnOrderChange = vi.fn();
    const { result, rerender } = mount({
      options: { enabled: false, persist: "local" },
      columnOrder: ["D", "B", "C"],
      onColumnOrderChange,
    });
    expect(result.current.on).toBe(true);
    expect(result.current.order).toEqual(["D", "B", "C"]);
    act(() => result.current.move("C", 0));
    expect(onColumnOrderChange.mock.calls).toEqual([[["C", "D", "B"]]]);
    expect(result.current.order).toEqual(["D", "B", "C"]);
    act(() => result.current.reset());
    expect(onColumnOrderChange).toHaveBeenLastCalledWith(["B", "C", "D"]);
    expect(result.current.isDefault).toBe(false);
    rerender({ columnOrder: ["B", "C", "D"] });
    expect(result.current.isDefault).toBe(true);
    onColumnOrderChange.mockClear();
    act(() => result.current.reset());
    expect(onColumnOrderChange).not.toHaveBeenCalled();
    expect(reads).toEqual([]);
    expect(store.get("udc:table:order:boards")).toBe('["C","B","D"]');
  });

  it("an inline list or handler of the same value keeps the state's identity", () => {
    const { result, rerender } = mount({ columnOrder: ["D", "B", "C"] });
    const before = result.current;
    rerender({ columnOrder: ["D", "B", "C"], onColumnOrderChange: () => {} });
    expect(result.current).toBe(before);
  });
});

// The data view: A = subject (pinned left), B = from, C = folder, D = read.
const ROWS: Row[] = [
  row("m1", 1, { subject: "Hello", from: "ana", folder: "support", read: false }),
  row("m2", 1, { subject: "Invoice", from: "bob", folder: "sales", read: true }),
];

function describeWith(view: Record<string, unknown>, mutate = false): DescribeResponse {
  return {
    ...describeMessages,
    capabilities: { ...describeMessages.capabilities, mutate },
    view: ViewConfigSchema.parse({
      ...describeMessages.view,
      columns: [
        { field: "subject", pin: "left", editable: true },
        { field: "from", editable: true },
        { field: "folder", editable: true },
        { field: "read" },
      ],
      ...view,
    }),
  } as DescribeResponse;
}
const ORDERED = describeWith({ column_order: { enabled: true } });
const BOTH = describeWith({ column_order: true, column_visibility: true });

const headers = () =>
  screen
    .getAllByRole("columnheader")
    .map((th) => th.getAttribute("data-testid"))
    .filter((id): id is string => id?.startsWith("th-") === true)
    .map((id) => id.slice(3));
const cells = () =>
  [...(screen.getAllByTestId("row")[0] as HTMLElement).querySelectorAll("[data-testid^='cell-']")]
    .map((td) => td.getAttribute("data-testid")?.slice(5))
    .filter((id) => id !== undefined);

/** The view with its columns state in reach. */
async function mountView(props: Partial<UdcDataViewProps>, describe: DescribeResponse) {
  const seen: { state: UdcTableColumns | null } = { state: null };
  const utils = mountWith(
    <UdcDataView
      collection="messages"
      {...props}
      onTableColumns={(c) => {
        seen.state = c;
      }}
    />,
    { rows: ROWS, describe },
  );
  await screen.findAllByTestId("row");
  return { ...utils, seen, now: () => seen.state as UdcTableColumns };
}

let renders = 0;
/** A host that controls the order with a new list and handler on every render. */
function InlineHost() {
  const [cols, setCols] = useState<UdcTableColumns | null>(null);
  const [ids, setIds] = useState(["read", "from", "folder"]);
  renders += 1;
  return (
    <>
      <button type="button" data-testid="host-move" onClick={() => cols?.move("folder", 0)}>
        move
      </button>
      <UdcDataView
        collection="messages"
        columnOrder={[...ids]}
        onColumnOrderChange={(next) => setIds(next)}
        onTableColumns={setCols}
      />
    </>
  );
}

describe("the person's order in the data view", () => {
  it("off: the view's order, no state offered, a stored order not applied", async () => {
    store.set("udc:table:order:messages", '["read","from","folder"]');
    const { seen } = await mountView({}, describeWith({}));
    expect(headers()).toEqual(["subject", "from", "folder", "read"]);
    expect(seen.state).toBeNull();
  });

  it("order only: the state is there, columns movable but not hideable, no built-in menu", async () => {
    const { now } = await mountView({ toolbarStart: <UdcColumnsMenu /> }, ORDERED);
    expect(now()).toMatchObject({
      enabled: false,
      hidingEnabled: false,
      orderEnabled: true,
      hidden: [],
      isDefault: true,
    });
    expect(now().columns.map((c) => [c.id, c.pin, c.movable, c.hideable])).toEqual([
      ["subject", "left", false, false],
      ["from", null, true, false],
      ["folder", null, true, false],
      ["read", null, true, false],
    ]);
    // Nothing to tick: neither the toolbar's menu nor one the host placed is drawn.
    expect(screen.queryByTestId("columns-menu")).toBeNull();
  });

  it("Q5: a column with pin_above is not movable and reports the view's pin, pinned now or not", async () => {
    const wide = [
      { field: "subject", pin: "left", pin_above: 640 },
      { field: "from" },
      { field: "read", pin_above: 640 },
    ];
    // jsdom lays nothing out: the pane is unmeasured, so the table does not pin `subject` now.
    const { now } = await mountView({}, describeWith({ column_order: true, columns: wide }));
    expect(screen.getByTestId("th-subject")).not.toHaveClass("udc:sticky");
    expect(now().columns.map((c) => [c.id, c.pin, c.movable])).toEqual([
      ["subject", "left", false],
      ["from", null, true],
      ["read", null, true],
    ]);
  });

  it("hiding only: as before, no column movable", async () => {
    const { now } = await mountView({}, describeWith({ column_visibility: true }));
    expect(now()).toMatchObject({ enabled: true, hidingEnabled: true, orderEnabled: false });
    expect(now().columns.map((c) => [c.movable, c.hideable])).toEqual(
      Array.from({ length: 4 }, () => [false, true]),
    );
    act(() => now().move("read", 0));
    expect(headers()).toEqual(["subject", "from", "folder", "read"]);
    expect(store.size).toBe(0);
    expect(screen.getByTestId("columns-menu")).toBeTruthy();
  });

  it("a stored order draws the header and the cells; unknown and unnamed ids by the rule", async () => {
    store.set("udc:table:order:messages", '["read","X","from"]');
    const { now } = await mountView({}, ORDERED);
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    expect(cells()).toEqual(["subject", "read", "from", "folder"]);
    expect(now().columns.map((c) => c.id)).toEqual(["subject", "read", "from", "folder"]);
  });

  it("move, then reset: the table, the state and the store follow", async () => {
    const { now } = await mountView({}, ORDERED);
    act(() => now().move("read", 0));
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    expect(now().columns.map((c) => c.id)).toEqual(["subject", "read", "from", "folder"]);
    expect(now().isDefault).toBe(false);
    act(() => now().move("subject", 2));
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    act(() => now().reset());
    expect(headers()).toEqual(["subject", "from", "folder", "read"]);
    expect(now().isDefault).toBe(true);
    expect(store.size).toBe(0);
  });

  it("a hidden column keeps its place in the order", async () => {
    const onColumnOrderChange = vi.fn();
    const { now } = await mountView({ onColumnOrderChange }, BOTH);
    act(() => now().setOrder(["read", "from", "folder"]));
    act(() => now().setHidden("from", true));
    expect(headers()).toEqual(["subject", "read", "folder"]);
    // The index counts the hidden column, and the callback names it.
    act(() => now().move("folder", 1));
    expect(onColumnOrderChange).toHaveBeenLastCalledWith(["read", "folder", "from"]);
    act(() => now().setHidden("from", false));
    expect(headers()).toEqual(["subject", "read", "folder", "from"]);
  });

  it("isDefault and reset cover the hidden set and the order", async () => {
    const { now } = await mountView({}, BOTH);
    act(() => now().setHidden("from", true));
    expect(now().isDefault).toBe(false);
    act(() => now().move("read", 0));
    act(() => now().setHidden("from", false));
    expect(now().isDefault).toBe(false);
    act(() => now().setHidden("from", true));
    act(() => now().reset());
    expect(headers()).toEqual(["subject", "from", "folder", "read"]);
    expect(now().isDefault).toBe(true);
    expect(store.size).toBe(0);
  });

  it("the built-in menu lists the person's order and its reset puts the view's back", async () => {
    store.set("udc:table:order:messages", '["read","from","folder"]');
    await mountView({}, BOTH);
    fireEvent.click(screen.getByTestId("columns-menu"));
    await screen.findByTestId("columns-menu-panel");
    expect(
      screen.getAllByTestId(/^columns-menu-item-/).map((el) => el.getAttribute("data-testid")),
    ).toEqual(["subject", "read", "from", "folder"].map((id) => `columns-menu-item-${id}`));
    const reset = screen.getByTestId("columns-menu-reset");
    expect(reset).toHaveProperty("disabled", false);
    fireEvent.click(reset);
    expect(headers()).toEqual(["subject", "from", "folder", "read"]);
    expect(reset).toHaveProperty("disabled", true);
  });

  it("columnOrdering: the host's word over the view's block", async () => {
    const off = await mountView({ columnOrdering: false }, ORDERED);
    expect(off.seen.state).toBeNull();
    off.unmount();
    const { now } = await mountView(
      { columnOrdering: { enabled: true, persist: "none" } },
      ORDERED,
    );
    act(() => now().move("read", 0));
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    expect(store.size).toBe(0);
  });

  it("controlled, no column_order in the view: follows the prop, stores nothing", async () => {
    const onColumnOrderChange = vi.fn();
    const { now } = await mountView(
      { columnOrder: ["read", "from", "folder"], onColumnOrderChange },
      describeWith({}),
    );
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    expect(now().orderEnabled).toBe(true);
    act(() => now().move("folder", 0));
    expect(onColumnOrderChange.mock.calls).toEqual([[["folder", "read", "from"]]]);
    expect(headers()).toEqual(["subject", "read", "from", "folder"]);
    expect([...store.keys()].filter((k) => k.startsWith("udc:table:"))).toEqual([]);
    expect(reads.filter((k) => k.startsWith("udc:table:order"))).toEqual([]);
  });

  it("a host with inline props that keeps the state from onTableColumns settles", async () => {
    renders = 0;
    mountWith(
      <StrictMode>
        <InlineHost />
      </StrictMode>,
      { rows: ROWS, describe: ORDERED },
    );
    await screen.findAllByTestId("row");
    fireEvent.click(screen.getByTestId("host-move"));
    await waitFor(() => expect(headers()).toEqual(["subject", "folder", "read", "from"]));
    const settled = renders;
    await new Promise((r) => setTimeout(r, 50));
    expect(renders).toBe(settled);
  });

  it("Tab in the inline editor follows the person's order", async () => {
    await mountView({ columnOrder: ["folder", "read", "from"] }, describeWith({}, true));
    fireEvent.doubleClick(screen.getAllByTestId("cell-folder")[0] as HTMLElement);
    const input = await screen.findByDisplayValue("support");
    fireEvent.keyDown(input, { key: "Tab" });
    expect(await screen.findByDisplayValue("ana")).toBeTruthy();
  });
});
