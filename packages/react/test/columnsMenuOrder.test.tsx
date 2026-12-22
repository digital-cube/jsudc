// Q4 (0.25.0, TCKHM9RY6K): the "Table columns" menu reorders the columns. The sortable list is a
// piece of its own (`@jsudc/react/columns-menu-dnd`) that the host's registry carries on its table
// renderer, so the main entry reaches no dnd-kit; without it the menu only ticks.
import { type DescribeResponse, ViewConfigSchema } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UdcI18nProvider } from "../src";
import { RENDERERS } from "../src/all";
import { UdcDataView, type UdcDataViewProps } from "../src/data-view/UdcDataView";
import { LOCALES, TRANSLATIONS } from "../src/i18n/translations";
import { createRendererRegistry } from "../src/renderers/web";
import { tableRenderer } from "../src/table";
import { ColumnsMenuDndList } from "../src/table/ColumnsMenuDndList";
import { at, describeMessages, mountWith } from "./embedFixture";
import { row } from "./fetchMock";

const ROWS = [row("m1", 1, { subject: "Hello", from: "ana", folder: "inbox", read: true })];
const COLUMNS = [
  { field: "subject", pin: "left" },
  { field: "from" },
  { field: "folder" },
  { field: "read" },
  { field: "lat", pin: "right" },
];
const describeWith = (view: Record<string, unknown>): DescribeResponse => ({
  ...describeMessages,
  view: ViewConfigSchema.parse({ ...describeMessages.view, columns: COLUMNS, ...view }),
});
const BOTH = describeWith({ column_order: true, column_visibility: true });

/** The menu, open, over the view's table. */
async function openMenu(props: Partial<UdcDataViewProps> = {}, describe = BOTH) {
  const utils = mountWith(<UdcDataView collection="messages" {...props} />, {
    rows: ROWS,
    describe,
  });
  await screen.findAllByTestId("row");
  fireEvent.click(screen.getByTestId("columns-menu"));
  return { ...utils, panel: await screen.findByTestId("columns-menu-panel") };
}

const ids = (testid: string) =>
  screen
    .queryAllByTestId(new RegExp(`^${testid}-`))
    .map((el) => el.getAttribute("data-testid")?.slice(testid.length + 1));
const items = () => ids("columns-menu-item");
const handles = () => ids("columns-menu-handle");
const headers = () => ids("th");
const handle = (id: string) => screen.getByTestId(`columns-menu-handle-${id}`);
const live = () => screen.getByTestId("columns-menu-live");

afterEach(() => at("/"));

describe("the columns menu's handles", () => {
  it("each movable row has one, right of its label; a pinned row has none", async () => {
    await openMenu();
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
    expect(handles()).toEqual(["from", "folder", "read"]);
    const line = screen.getByTestId("columns-menu-row-from");
    expect([...line.children].map((el) => el.getAttribute("data-testid"))).toEqual([
      "columns-menu-item-from",
      "columns-menu-handle-from",
    ]);
    expect(handle("from")).toHaveAccessibleName("Move column From");
    // A drag on a phone must not scroll the list.
    expect(handle("from")).toHaveClass("udc:touch-none");
  });

  it("order off: the list as before, no handle and no live line", async () => {
    const { panel } = await openMenu({}, describeWith({ column_visibility: true }));
    expect(items()).toHaveLength(5);
    expect(handles()).toEqual([]);
    expect(ids("columns-menu-row")).toEqual([]);
    expect(screen.queryByTestId("columns-menu-live")).toBeNull();
    const list = panel.querySelector("ul") as HTMLElement;
    expect(list).toHaveClass("udc:max-h-72");
    expect([...list.children].every((li) => li.attributes.length === 0)).toBe(true);
  });

  it("order on, no sortable list registered (no dnd-kit): the menu ticks, no handle", async () => {
    await openMenu({ renderers: createRendererRegistry(tableRenderer) });
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
    expect(handles()).toEqual([]);
    fireEvent.click(within(screen.getByTestId("columns-menu-item-from")).getByRole("checkbox"));
    expect(headers()).toEqual(["subject", "folder", "read", "lat"]);
  });

  it("the view's own `renderers` bring the list, the provider's not asked", async () => {
    const own = createRendererRegistry({ ...tableRenderer, columnsMenuList: ColumnsMenuDndList });
    await openMenu({ renderers: own });
    expect(handles()).toEqual(["from", "folder", "read"]);
  });

  it("RENDERERS of @jsudc/react/all carries it on its table", () => {
    expect(RENDERERS.table?.columnsMenuList).toBe(ColumnsMenuDndList);
    expect(tableRenderer).not.toHaveProperty("columnsMenuList");
  });

  it("the row's click still ticks; the handle's does not", async () => {
    await openMenu();
    fireEvent.click(handle("from"));
    expect(headers()).toEqual(["subject", "from", "folder", "read", "lat"]);
    fireEvent.click(within(screen.getByTestId("columns-menu-item-from")).getByRole("checkbox"));
    expect(headers()).toEqual(["subject", "folder", "read", "lat"]);
    // A hidden column can still be moved.
    expect(handles()).toEqual(["from", "folder", "read"]);
  });

  it("its words are in every shipped locale", () => {
    for (const key of ["COLUMNS_MENU_MOVE", "COLUMNS_MENU_MOVE_HINT", "COLUMNS_MENU_MOVED"]) {
      const words = TRANSLATIONS.APP?.[key] ?? {};
      expect(Object.keys(words)).toEqual([...LOCALES]);
    }
  });
});

describe("the handle's keys", () => {
  it("Arrow Down / Up move the row one place, the table follows, the live line says where", async () => {
    await openMenu();
    expect(live()).toHaveAttribute("aria-live", "polite");
    expect(live()).toHaveTextContent("");
    handle("from").focus();
    fireEvent.keyDown(handle("from"), { key: "ArrowDown" });
    expect(items()).toEqual(["subject", "folder", "from", "read", "lat"]);
    expect(headers()).toEqual(["subject", "folder", "from", "read", "lat"]);
    expect(live()).toHaveTextContent("From: position 3 of 5");
    fireEvent.keyDown(handle("from"), { key: "ArrowDown" });
    expect(items()).toEqual(["subject", "folder", "read", "from", "lat"]);
    expect(live()).toHaveTextContent("From: position 4 of 5");
    expect(handle("from")).toHaveFocus();
    fireEvent.keyDown(handle("from"), { key: "ArrowUp" });
    expect(items()).toEqual(["subject", "folder", "from", "read", "lat"]);
    expect(live()).toHaveTextContent("From: position 3 of 5");
    expect(handle("from")).toHaveFocus();
  });

  it("stops at the pinned rows, both ends", async () => {
    await openMenu();
    fireEvent.keyDown(handle("from"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("read"), { key: "ArrowDown" });
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
    expect(live()).toHaveTextContent("");
  });

  it("the key does not scroll the list; another key is left alone", async () => {
    await openMenu();
    expect(fireEvent.keyDown(handle("from"), { key: "ArrowDown" })).toBe(false);
    expect(fireEvent.keyDown(handle("from"), { key: "Tab" })).toBe(true);
  });

  it("Reset to default is enabled by the order alone, puts it back and clears the line", async () => {
    await openMenu();
    const reset = screen.getByTestId("columns-menu-reset");
    expect(reset).toBeDisabled();
    fireEvent.keyDown(handle("from"), { key: "ArrowDown" });
    expect(reset).toBeEnabled();
    fireEvent.click(reset);
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
    expect(live()).toHaveTextContent("");
  });

  it("controlled: announced once the host's order arrives, not before", async () => {
    const onColumnOrderChange = vi.fn();
    const view = (order: string[]) => (
      <UdcDataView
        collection="messages"
        columnOrder={order}
        onColumnOrderChange={onColumnOrderChange}
      />
    );
    const { rerender } = mountWith(view(["from", "folder", "read"]), {
      rows: ROWS,
      describe: BOTH,
    });
    await screen.findAllByTestId("row");
    fireEvent.click(screen.getByTestId("columns-menu"));
    await screen.findByTestId("columns-menu-panel");
    fireEvent.keyDown(handle("from"), { key: "ArrowDown" });
    expect(onColumnOrderChange.mock.calls).toEqual([[["folder", "from", "read"]]]);
    expect(live()).toHaveTextContent("");
    rerender(view(["folder", "from", "read"]));
    expect(live()).toHaveTextContent("From: position 3 of 5");
  });

  it("speaks the person's language", async () => {
    mountWith(
      <UdcI18nProvider locale="sr">
        <UdcDataView collection="messages" />
      </UdcI18nProvider>,
      { rows: ROWS, describe: BOTH },
    );
    await screen.findAllByTestId("row");
    fireEvent.click(screen.getByTestId("columns-menu"));
    await screen.findByTestId("columns-menu-panel");
    fireEvent.keyDown(handle("from"), { key: "ArrowDown" });
    expect(live().textContent).toMatch(/: mesto 3 od 5$/);
  });
});

/** Rows of 28 px, one under the other: jsdom lays nothing out, and dnd-kit reads the boxes. */
function layOut() {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
    this: Element,
  ) {
    const line = this.closest('[data-testid^="columns-menu-row-"]');
    const i = line?.parentElement ? [...line.parentElement.children].indexOf(line) : 0;
    return new DOMRect(0, i * 28, 240, line ? 28 : 140);
  });
}

/** Press `id`'s handle and hold it over the middle of row `to` (its index in the whole list). */
async function hold(id: string, to: number) {
  const from = items().indexOf(id);
  const y = (i: number) => i * 28 + 14;
  const at = (clientY: number) => ({
    clientX: 230,
    clientY,
    button: 0,
    isPrimary: true,
    pointerId: 1,
  });
  fireEvent.pointerDown(handle(id), at(y(from)));
  fireEvent.pointerMove(document, at(y(from) + 6));
  await waitFor(() =>
    expect(screen.getByTestId(`columns-menu-row-${id}`)).toHaveAttribute("data-dragging"),
  );
  fireEvent.pointerMove(document, at(y(to)));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return () => fireEvent.pointerUp(document, at(y(to)));
}

describe("dragging a handle", () => {
  let rects: ReturnType<typeof layOut>;
  beforeEach(() => {
    rects = layOut();
  });
  afterEach(() => rects.mockRestore());

  it("the drop moves the column at once, says where, and leaves the menu open", async () => {
    await openMenu();
    const drop = await hold("read", 1);
    // Nothing moves in the table before the drop.
    expect(headers()).toEqual(["subject", "from", "folder", "read", "lat"]);
    drop();
    expect(headers()).toEqual(["subject", "read", "from", "folder", "lat"]);
    expect(items()).toEqual(["subject", "read", "from", "folder", "lat"]);
    expect(live()).toHaveTextContent("Read: position 2 of 5");
    expect(screen.getByTestId("columns-menu-panel")).toBeInTheDocument();
  });

  it("over a pinned row it lands beside it, never ahead of or among the pinned", async () => {
    await openMenu();
    (await hold("read", 0))();
    expect(items()).toEqual(["subject", "read", "from", "folder", "lat"]);
    (await hold("read", 4))();
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
  });

  it("Escape puts the row back and does not close the menu; the next Escape closes it", async () => {
    await openMenu();
    const drop = await hold("read", 1);
    fireEvent.keyDown(handle("read"), { key: "Escape", code: "Escape" });
    await waitFor(() =>
      expect(screen.getByTestId("columns-menu-row-read")).not.toHaveAttribute("data-dragging"),
    );
    expect(screen.getByTestId("columns-menu-panel")).toBeInTheDocument();
    drop();
    expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]);
    fireEvent.keyDown(handle("read"), { key: "Escape", code: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("columns-menu-panel")).toBeNull());
  });

  it("controlled: one call; the row waits where it was dropped for the host's order", async () => {
    const onColumnOrderChange = vi.fn();
    const view = (order: string[]) => (
      <UdcDataView
        collection="messages"
        columnOrder={order}
        onColumnOrderChange={onColumnOrderChange}
      />
    );
    const { rerender } = mountWith(view(["from", "folder", "read"]), {
      rows: ROWS,
      describe: BOTH,
    });
    await screen.findAllByTestId("row");
    fireEvent.click(screen.getByTestId("columns-menu"));
    await screen.findByTestId("columns-menu-panel");
    (await hold("read", 1))();
    expect(onColumnOrderChange.mock.calls).toEqual([[["read", "from", "folder"]]]);
    // The table waits for the host; the menu's row does not jump back meanwhile.
    expect(headers()).toEqual(["subject", "from", "folder", "read", "lat"]);
    expect(items()).toEqual(["subject", "read", "from", "folder", "lat"]);
    // The host's word is final, also when it is another order than the dropped one.
    rerender(view(["folder", "read", "from"]));
    expect(items()).toEqual(["subject", "folder", "read", "from", "lat"]);
  });

  it("controlled, no answer: the row goes back to the host's order after a moment", async () => {
    await openMenu({ columnOrder: ["from", "folder", "read"] });
    (await hold("read", 1))();
    expect(items()).toEqual(["subject", "read", "from", "folder", "lat"]);
    await waitFor(() => expect(items()).toEqual(["subject", "from", "folder", "read", "lat"]), {
      timeout: 3000,
    });
    expect(live()).toHaveTextContent("");
  });
});
