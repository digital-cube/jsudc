// The tree renderer (spec 2026-11-30 §5.4, §8.4; React Native 13/19) over the fake server, the
// phone's tree.cy.ts and the tree part of menu.cy.ts: `comments` opens fully expanded as N nodes;
// search highlights, opens only the matches' branches and clearing restores; a reply under a
// comment has `parent_id` and `depth`; `org` opens one level deep and reads a department's teams
// when it opens (the lazy loading, its loading line); a rename survives a remount, as does the
// expansion; "Move to…" moves a team under another department and the server keeps depth, ancestors
// and counts; a department cannot go into its own team, and nothing is sent; the gesture-to-plan
// wiring (a long-press lifts a node, the tree takes the touch, a drop onto a node, into the gap
// above one, a refused drop, a long-press let go opens the menu); the person chip plus a search
// narrows to people, orphans, and the table tab shows the same rows; `label_i18n` labels; expand
// all / collapse all; the line's avatar, icon, count and `row_color`.
import type { Row } from "@jsudc/core";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { FlatList } from "react-native";
import { UdcDataView } from "../../src";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { treeRenderer } from "../../src/tree";
import { describeOf, fakeServer, renderServer } from "./backend";
import { memoryStorage } from "./harness";

const RENDERERS = createRendererRegistry(treeRenderer, tableRenderer);

// --- comments: a loaded tree ---------------------------------------------------------------------

const comment = (
  id: string,
  parent: string | null,
  body: string,
  depth: number,
  minute: number,
  extra: Record<string, unknown> = {},
): Row => ({
  __meta: { id, version: 1 },
  parent_id: parent,
  body,
  author: "Ana Petrović",
  author_initials: "AP",
  depth,
  order: 100,
  score: 5,
  created_at: `2026-11-01T10:${String(minute).padStart(2, "0")}:00Z`,
  ...extra,
});

const COMMENTS = (): Row[] => [
  comment("c1", null, "Prvi komentar o Beogradu", 0, 0, { score: 25 }),
  comment("c2", "c1", "Slažem se", 1, 5),
  comment("c3", "c2", "I ja, Beograd je lep", 2, 10),
  comment("c4", null, "Drugi komentar", 0, 20),
  comment("c5", "c4", "Odgovor na drugi", 1, 25),
  comment("c6", null, "Treći, Niš", 0, 30),
  comment("c7", "c6", "Beograd ili Niš", 1, 35),
];

function commentsServer(rows = COMMENTS()) {
  return fakeServer({
    comments: {
      rows,
      describe: describeOf(
        "comments",
        {
          parent_id: { type: "string" },
          body: { type: "text" },
          author: { type: "string" },
          author_initials: { type: "string" },
          depth: { type: "integer" },
          order: { type: "integer" },
          score: { type: "integer" },
          created_at: { type: "datetime" },
        },
        {
          available_renderers: ["tree", "table"],
          default_renderer: "tree",
          columns: [{ field: "author" }, { field: "body" }],
          search: { fields: ["body", "author"], case_insensitive: true },
          row_color: {
            field: "score",
            rules: [
              { max: -1, color: "danger" },
              { min: 20, color: "success" },
            ],
          },
          tree_options: {
            parent_field: "parent_id",
            order_field: "order",
            label_field: "body",
            avatar_field: "author_initials",
            depth_field: "depth",
            sibling_sort: [{ field: "created_at", dir: "asc" }],
            expand: { persist: "localstorage", key: "comments", default_depth: 99 },
            interactive: { reply: true },
            on_search: { mode: "highlight_and_expand", collapse_others: true },
          },
        },
        { mutate: true },
      ),
    },
  });
}

// --- org: a lazy tree ------------------------------------------------------------------------------

const node = (
  id: string,
  parent: string | null,
  name: string,
  kind: string,
  depth: number,
  childrenCount: number,
  order: number,
  ancestors: string[],
  title = "",
): Row => ({
  __meta: { id, version: 1 },
  parent_id: parent,
  name,
  kind,
  title,
  icon: kind === "person" ? "lucide:user" : "lucide:building",
  depth,
  children_count: childrenCount,
  order,
  ancestor_ids: ancestors,
});

const ORG = (): Row[] => [
  node("co", null, "DigitalCube", "company", 0, 2, 100, []),
  node("d1", "co", "Inženjering", "department", 1, 2, 100, ["co"]),
  node("d2", "co", "Prodaja", "department", 1, 1, 200, ["co"]),
  node("t1", "d1", "Platforma", "team", 2, 2, 100, ["co", "d1"]),
  node("t2", "d1", "Podaci", "team", 2, 0, 200, ["co", "d1"]),
  node("t3", "d2", "Prodaja Beograd", "team", 2, 1, 100, ["co", "d2"]),
  node("p1", "t1", "Ana Babić", "person", 3, 0, 100, ["co", "d1", "t1"], "Vođa tima"),
  node("p2", "t1", "Ivan Ilić", "person", 3, 0, 200, ["co", "d1", "t1"], "Inženjer"),
  node("p3", "t3", "Marko Marković", "person", 3, 0, 100, ["co", "d2", "t3"], "Računovođa"),
];

function orgServer(rows = ORG()) {
  return fakeServer({
    org: {
      rows,
      describe: describeOf(
        "org",
        {
          parent_id: { type: "string" },
          name: { type: "string" },
          kind: { type: "enum", values: ["company", "department", "team", "person"] },
          title: { type: "string" },
          icon: { type: "string" },
          depth: { type: "integer" },
          children_count: { type: "integer" },
          order: { type: "integer" },
          ancestor_ids: { type: "string_array" },
        },
        {
          available_renderers: ["tree", "table"],
          default_renderer: "tree",
          columns: [{ field: "name", editable: true }, { field: "kind" }, { field: "title" }],
          search: { fields: ["name", "title"], case_insensitive: true },
          filters: [
            {
              field: "kind",
              kind: "select",
              label: "Kind",
              options: ["company", "department", "team", "person"],
            },
          ],
          row_color: {
            field: "kind",
            rules: [{ value: "department", color: "info" }],
          },
          tree_options: {
            parent_field: "parent_id",
            order_field: "order",
            label_field: "name",
            icon_field: "icon",
            depth_field: "depth",
            children_count_field: "children_count",
            ancestor_ids_field: "ancestor_ids",
            lazy: true,
            sibling_sort: [
              { field: "kind", dir: "asc" },
              { field: "order", dir: "asc" },
            ],
            expand: { persist: "localstorage", key: "org", default_depth: 1 },
            interactive: { rename: true, reparent: true },
          },
        },
        { mutate: true, treeReparent: true },
      ),
    },
  });
}

type Server = ReturnType<typeof fakeServer>;

const ids = () =>
  screen
    .queryAllByTestId(/^tree-node:/)
    .map((n) => String(n.props.testID).slice("tree-node:".length));
const line = (id: string) => screen.getByTestId(`tree-node:${id}`);
const labelOf = (id: string) => within(line(id)).getByTestId("tree-label");
const summary = () => screen.getByTestId("tree-summary").props.accessibilityLabel as string;
const reparents = (s: Server) => s.calls.filter((c) => c.action === "tree.reparent");

async function open(
  s: Server,
  collection: string,
  extra: {
    initialParams?: Record<string, string>;
    storage?: ReturnType<typeof memoryStorage>;
  } = {},
) {
  const utils = await renderServer(
    <UdcDataView collection={collection} initialParams={extra.initialParams ?? {}} />,
    s,
    { renderers: RENDERERS, ...(extra.storage ? { storage: extra.storage } : {}) },
  );
  await waitFor(() => expect(screen.getByTestId("tree-root")).toBeTruthy());
  return utils;
}

async function toggle(id: string) {
  await act(async () => {
    fireEvent.press(within(line(id)).getByTestId("tree-toggle"));
  });
}

async function menu(id: string, item: string) {
  await act(async () => {
    fireEvent.press(within(line(id)).getByTestId("tree-menu"));
  });
  await act(async () => {
    fireEvent.press(screen.getByTestId(`tree-node-menu-${item}`));
  });
}

describe("comments: a loaded tree", () => {
  it("opens fully expanded with the seeded roots, as N nodes", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toEqual(["c1", "c2", "c3", "c4", "c5", "c6", "c7"]));
    // The roots by created_at, each reply one level in.
    expect(line("c3").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ paddingLeft: 8 + 2 * 20 })]),
    );
    expect(screen.getByTestId("row-count").props.children).toContain("7");
    expect(summary()).toBe("7 nodes shown, 4 open, 0 matches");
    // The avatar, and the row colour of a comment with a high score.
    expect(within(line("c1")).getByTestId("tree-avatar")).toBeTruthy();
    expect(within(line("c1")).getByTestId("tree-row-color")).toBeTruthy();
    expect(within(line("c2")).queryByTestId("tree-row-color")).toBeNull();
    // A comment with replies counts them.
    expect(within(line("c1")).getByTestId("tree-count")).toHaveTextContent("1");
    expect(screen.queryByTestId("pager")).toBeNull();
  });

  it("search highlights the matches, opens only their branches, and clearing restores", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toHaveLength(7));
    const lists = s.calls.filter((c) => c.action === "list").length;
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("search-input"), "Beograd");
    });
    await waitFor(() => expect(screen.getAllByTestId("tree-highlight")).toHaveLength(3));
    expect(screen.getAllByTestId("tree-highlight")[0]).toHaveTextContent("Beograd");
    // c4's branch is closed (collapse_others); c1, c2 and c6 open the way to the matches.
    expect(ids()).toEqual(["c1", "c2", "c3", "c4", "c6", "c7"]);
    expect(summary()).toBe("6 nodes shown, 3 open, 3 matches");
    // The thread stays loaded: the search did not go to the server.
    expect(s.calls.filter((c) => c.action === "list")).toHaveLength(lists);
    expect(screen.getByTestId("row-count").props.children).toContain("7");

    await act(async () => {
      fireEvent.changeText(screen.getByTestId("search-input"), "");
    });
    await waitFor(() => expect(screen.queryByTestId("tree-highlight")).toBeNull());
    expect(ids()).toHaveLength(7);
    expect(summary()).toBe("7 nodes shown, 4 open, 0 matches");
  });

  it("collapse all and expand all, kept under udc:tree:<key>", async () => {
    const s = commentsServer();
    const storage = memoryStorage();
    const first = await open(s, "comments", { storage });
    await waitFor(() => expect(ids()).toHaveLength(7));
    await act(async () => {
      fireEvent.press(screen.getByTestId("tree-collapse-all"));
    });
    expect(ids()).toEqual(["c1", "c4", "c6"]);
    expect(JSON.parse(storage.data.get("udc:tree:comments") ?? "{}")).toEqual({
      defaults: false,
      open: [],
      closed: [],
    });
    await first.unmount();
    await open(s, "comments", { storage });
    await waitFor(() => expect(ids()).toEqual(["c1", "c4", "c6"]));
    await act(async () => {
      fireEvent.press(screen.getByTestId("tree-expand-all"));
    });
    expect(ids()).toHaveLength(7);
  });

  it("a tap on a line with children opens and closes it, the chevron too", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toHaveLength(7));
    await act(async () => {
      fireEvent.press(within(line("c4")).getByTestId("tree-row"));
    });
    expect(ids()).not.toContain("c5");
    await toggle("c4");
    expect(ids()).toContain("c5");
  });

  it("replies under a comment: the new row has parent_id and depth", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toHaveLength(7));
    const scrolled = jest.spyOn(FlatList.prototype, "scrollToIndex").mockImplementation(() => {});
    await menu("c2", "reply");
    // The composer opens under the comment, before its replies, and is scrolled into sight (the
    // keyboard covers the lower half of the list).
    expect(screen.getByTestId("tree-reply")).toBeTruthy();
    await waitFor(() =>
      expect(scrolled).toHaveBeenCalledWith(
        expect.objectContaining({ index: 2, viewPosition: 0.2 }),
      ),
    );
    scrolled.mockRestore();
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("tree-reply-input"), "Odgovor sa telefona");
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId("tree-reply-send"));
    });
    const insert = s.calls.find((c) => c.action === "mutate" && c.body.op === "insert");
    expect(insert?.body.row).toMatchObject({
      parent_id: "c2",
      body: "Odgovor sa telefona",
      depth: 2,
      author_initials: "YO",
      order: 200,
    });
    await waitFor(() => expect(screen.queryByTestId("tree-reply")).toBeNull());
    await waitFor(() => expect(ids()).toContain("new-1"));
    expect(ids().indexOf("new-1")).toBe(ids().indexOf("c3") + 1);
  });

  it("Details opens the record sheet; a comment's menu has no rename or move", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toHaveLength(7));
    await act(async () => {
      fireEvent.press(within(line("c3")).getByTestId("tree-menu"));
    });
    expect(screen.queryByTestId("tree-node-menu-rename")).toBeNull();
    expect(screen.queryByTestId("tree-node-menu-move")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId("tree-node-menu-details"));
    });
    await waitFor(() => expect(screen.getByTestId("record-sheet")).toBeTruthy());
  });

  it("a long-press opens the node menu when the tree does not move nodes", async () => {
    const s = commentsServer();
    await open(s, "comments");
    await waitFor(() => expect(ids()).toHaveLength(7));
    await act(async () => {
      fireEvent(within(line("c4")).getByTestId("tree-row"), "longPress", at(100, 100));
    });
    expect(screen.getByTestId("tree-node-menu")).toBeTruthy();
  });
});

describe("org: a lazy tree", () => {
  it("opens one level deep and reads a department's teams when it opens", async () => {
    const s = orgServer();
    // The teams of d1 wait until released: the loading line is drawn meanwhile.
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const fetch = s.fetch;
    const held: Record<string, unknown>[] = [];
    const gated = {
      ...s,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(init?.body ?? "").includes('"value":"d1"')) {
          held.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
          await gate;
        }
        return fetch(input, init);
      }) as typeof globalThis.fetch,
    };
    await open(gated, "org");
    await waitFor(() => expect(ids()).toEqual(["co", "d1", "d2"]));
    expect(screen.getByTestId("row-count").props.children).toMatch(/1 of 9/);
    expect(screen.queryByTestId("tree-expand-all")).toBeNull();
    // The roots query: root_filter, sibling_sort, lazy_page_size.
    expect(s.calls.find((c) => c.action === "list")?.body).toMatchObject({
      filter: { field: "parent_id", op: "is_null" },
    });
    expect(within(line("d1")).getByTestId("tree-count")).toHaveTextContent("2");
    expect(within(line("co")).getByTestId("tree-icon")).toBeTruthy();
    expect(within(line("d1")).getByTestId("tree-row-color")).toBeTruthy();

    await toggle("d1");
    expect(screen.getByTestId("tree-branch-loading")).toBeTruthy();
    // The level is asked for at once: the node's own children under the data view's filter.
    await waitFor(() => expect(held).toHaveLength(1));
    expect(held[0]?.filter).toEqual({ field: "parent_id", op: "eq", value: "d1" });
    await act(async () => {
      release();
    });
    await waitFor(() => expect(ids()).toEqual(["co", "d1", "t1", "t2", "d2"]));
    expect(screen.queryByTestId("tree-branch-loading")).toBeNull();
    // A team without children has no chevron; one with people has.
    expect(within(line("t2")).queryByTestId("tree-toggle")).toBeNull();
    expect(within(line("t1")).getByTestId("tree-toggle")).toBeTruthy();
  });

  it("renames a team inline; it is still renamed, and still open, after a remount", async () => {
    const s = orgServer();
    const storage = memoryStorage();
    const first = await open(s, "org", { storage });
    await waitFor(() => expect(ids()).toContain("d1"));
    await toggle("d1");
    await waitFor(() => expect(ids()).toContain("t2"));
    await menu("t2", "rename");
    const input = screen.getByTestId("tree-rename-input");
    expect(input.props.value).toBe("Podaci");
    // A field VoiceOver reaches: named, and not inside the row's button (iOS leaves a field inside
    // an accessible element out of the accessibility tree).
    expect(input.props.accessibilityLabel).toBe("Rename");
    for (let p = input.parent; p; p = p.parent) {
      expect(p.props.accessible === true && p.props.accessibilityRole === "button").toBe(false);
    }
    await act(async () => {
      fireEvent.changeText(input, "Podaci i analitika");
    });
    await act(async () => {
      fireEvent(screen.getByTestId("tree-rename-input"), "submitEditing");
    });
    const update = s.calls.find((c) => c.action === "mutate" && c.body.op === "update");
    expect(update?.body).toMatchObject({
      id: "t2",
      row: { name: "Podaci i analitika" },
      expected_version: 1,
    });
    await waitFor(() => expect(labelOf("t2")).toHaveTextContent("Podaci i analitika"));
    await first.unmount();
    await open(s, "org", { storage });
    await waitFor(() => expect(ids()).toContain("t2"));
    expect(labelOf("t2")).toHaveTextContent("Podaci i analitika");
  });

  it('"Move to…" moves a team under another department; the server keeps the structure', async () => {
    const s = orgServer();
    await open(s, "org");
    await waitFor(() => expect(ids()).toContain("d1"));
    await toggle("d1");
    await waitFor(() => expect(ids()).toContain("t1"));
    await menu("t1", "move");
    const sheet = screen.getByTestId("tree-move-sheet");
    // Its own parent reads "Here now"; itself cannot be chosen.
    expect(within(sheet).getByTestId("tree-move-to:d1").props.accessibilityState).toMatchObject({
      disabled: true,
      selected: true,
    });
    expect(within(sheet).getByTestId("tree-move-to:t1").props.accessibilityState.disabled).toBe(
      true,
    );
    await act(async () => {
      fireEvent.press(within(sheet).getByTestId("tree-move-to:d2"));
    });
    await waitFor(() => expect(reparents(s)).toHaveLength(1));
    expect(reparents(s)[0]?.body).toMatchObject({
      collection: "org",
      id: "t1",
      parent: "d2",
      expected_version: 1,
      fields: {
        parent_field: "parent_id",
        order_field: "order",
        depth_field: "depth",
        ancestor_ids_field: "ancestor_ids",
        children_count_field: "children_count",
      },
    });
    // Last under d2, after its team at 100: the siblings were read first (siblingsQuery).
    expect(Number(reparents(s)[0]?.body.order)).toBeGreaterThan(100);
    // d2 opened, the team last under it; the server's counts after the lists were read again.
    await waitFor(() => expect(ids()).toEqual(["co", "d1", "t2", "d2", "t3", "t1"]));
    await waitFor(() =>
      expect(within(line("d2")).getByTestId("tree-count")).toHaveTextContent("2"),
    );
    expect(within(line("d1")).getByTestId("tree-count")).toHaveTextContent("1");
  });

  it("a department cannot be moved into its own team, and no request is sent", async () => {
    const s = orgServer();
    await open(s, "org");
    await waitFor(() => expect(ids()).toContain("d1"));
    await toggle("d1");
    await waitFor(() => expect(ids()).toContain("t1"));
    await menu("d1", "move");
    const sheet = screen.getByTestId("tree-move-sheet");
    const team = within(sheet).getByTestId("tree-move-to:t1");
    expect(team.props.accessibilityState.disabled).toBe(true);
    expect(within(team).getByTestId("tree-move-refused")).toBeTruthy();
    expect(within(sheet).getByTestId("tree-move-to:d2").props.accessibilityState.disabled).toBe(
      false,
    );
    await act(async () => {
      fireEvent.press(team);
    });
    expect(screen.getByTestId("tree-move-sheet")).toBeTruthy();
    expect(reparents(s)).toHaveLength(0);
  });

  it("the person chip plus a search narrows to matching people; the table shows the same rows", async () => {
    const s = orgServer();
    const cf = Buffer.from(
      JSON.stringify({ kind: { kind: "select", values: ["person"] } }),
    ).toString("base64url");
    await open(s, "org", { initialParams: { cf } });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId("search-input"), "Vođa");
    });
    // "Vođa tima" and "Računovođa": listed flat, each an orphan (its team is not listed).
    await waitFor(() => expect(ids()).toEqual(["p1", "p3"]));
    expect(screen.getAllByTestId("tree-orphan")).toHaveLength(2);
    expect(screen.queryByTestId("tree-highlight")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("row-count").props.children).toMatch(/2/));

    await act(async () => {
      fireEvent.press(screen.getByTestId("tab-table"));
    });
    await waitFor(() => expect(screen.getAllByTestId("row")).toHaveLength(2));
  });
});

// --- the gesture-to-plan wiring ------------------------------------------------------------------

const ROW = 48;
const at = (x: number, y: number) => ({
  nativeEvent: { pageX: x, pageY: y, locationX: 20, locationY: 20 },
});

/** Every drawn line `ROW` dp tall, one under the other: what the list would report. */
async function layLines() {
  await act(async () => {
    ids().forEach((id, i) => {
      fireEvent(screen.getByTestId(`tree-cell:n:${id}`), "layout", {
        nativeEvent: { layout: { x: 0, y: i * ROW, width: 400, height: ROW } },
      });
    });
  });
}

const middleOf = (id: string) => ids().indexOf(id) * ROW + ROW / 2;
const gapAbove = (id: string) => ids().indexOf(id) * ROW + 3;

/** Long-press a node's line, move the finger through `ys` and (unless told not to) let go. */
async function drag(id: string, ys: number[], release = true) {
  const tree = screen.getByTestId("tree");
  const press = within(line(id)).getByTestId("tree-row");
  await act(async () => {
    fireEvent(press, "longPress", at(100, middleOf(id)));
  });
  // The first move: the tree asks for the touch in the capture phase and takes it.
  expect(tree.props.onMoveShouldSetResponderCapture()).toBe(true);
  await act(async () => {
    fireEvent(tree, "responderGrant", at(100, middleOf(id)));
    fireEvent(press, "pressOut", at(100, middleOf(id)));
  });
  for (const y of ys) {
    await act(async () => {
      fireEvent(tree, "responderMove", at(100, y));
    });
  }
  if (release) {
    await act(async () => {
      fireEvent(tree, "responderRelease", at(0, 0));
    });
  }
}

describe("org: drag to reparent", () => {
  async function openEngineering() {
    const s = orgServer();
    await open(s, "org");
    await waitFor(() => expect(ids()).toContain("d1"));
    await toggle("d1");
    await waitFor(() => expect(ids()).toEqual(["co", "d1", "t1", "t2", "d2"]));
    await layLines();
    return s;
  }

  it("a long-press lifts a node; dropped onto another department it becomes its child", async () => {
    const s = await openEngineering();
    await drag("t1", [middleOf("t1") + 20, middleOf("d2")], false);
    expect(screen.getByTestId("tree-lifted")).toHaveTextContent("Platforma");
    expect(within(line("d2")).getByTestId("tree-drop-into")).toBeTruthy();
    await act(async () => {
      fireEvent(screen.getByTestId("tree"), "responderRelease", at(0, 0));
    });
    expect(screen.queryByTestId("tree-lifted")).toBeNull();
    await waitFor(() => expect(reparents(s)).toHaveLength(1));
    expect(reparents(s)[0]?.body).toMatchObject({ id: "t1", parent: "d2", expected_version: 1 });
    await waitFor(() => expect(ids()).toEqual(["co", "d1", "t2", "d2", "t3", "t1"]));
  });

  it("dropped into the gap above a node it becomes that node's sibling, just above it", async () => {
    const s = await openEngineering();
    await drag("t2", [gapAbove("t1")], false);
    expect(within(line("t1")).getByTestId("tree-drop-gap")).toBeTruthy();
    expect(within(line("t1")).getByTestId("tree-drop-before")).toBeTruthy();
    await act(async () => {
      fireEvent(screen.getByTestId("tree"), "responderRelease", at(0, 0));
    });
    await waitFor(() => expect(reparents(s)).toHaveLength(1));
    const body = reparents(s)[0]?.body ?? {};
    expect(body).toMatchObject({ id: "t2", parent: "d1" });
    expect(Number(body.order)).toBeLessThan(100);
  });

  it("a department held over its own team is refused there; letting go sends nothing", async () => {
    const s = await openEngineering();
    await drag("d1", [middleOf("t1")], false);
    expect(within(line("t1")).getByTestId("tree-drop-refused")).toBeTruthy();
    // Another department is still a target.
    await act(async () => {
      fireEvent(screen.getByTestId("tree"), "responderMove", at(100, middleOf("d2")));
    });
    expect(within(line("d2")).getByTestId("tree-drop-into")).toBeTruthy();
    await act(async () => {
      fireEvent(screen.getByTestId("tree"), "responderMove", at(100, middleOf("t2")));
    });
    expect(within(line("t2")).getByTestId("tree-drop-refused")).toBeTruthy();
    await act(async () => {
      fireEvent(screen.getByTestId("tree"), "responderRelease", at(0, 0));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(reparents(s)).toHaveLength(0);
  });

  it("a long-press let go without moving opens the node menu, and moves nothing", async () => {
    const s = await openEngineering();
    const press = within(line("t1")).getByTestId("tree-row");
    await act(async () => {
      fireEvent(press, "longPress", at(100, middleOf("t1")));
    });
    await act(async () => {
      fireEvent(press, "pressOut", at(100, middleOf("t1")));
    });
    expect(screen.queryByTestId("tree-lifted")).toBeNull();
    expect(screen.getByTestId("tree-node-menu-move")).toBeTruthy();
    expect(reparents(s)).toHaveLength(0);
  });

  it("a release over nothing, or over the node itself, sends nothing", async () => {
    const s = await openEngineering();
    await drag("t1", [middleOf("t1"), 2000]);
    expect(reparents(s)).toHaveLength(0);
  });
});

describe("menu: label_i18n", () => {
  it("draws the menu's keys as their translations", async () => {
    const row = (id: string, parent: string | null, key: string, order: number): Row => ({
      __meta: { id, version: 1 },
      parent_id: parent,
      translation_key: key,
      icon: "lucide:house",
      order,
      depth: parent ? 1 : 0,
    });
    const s = fakeServer({
      menu: {
        rows: [
          row("home", null, "MENU_HOME", 100),
          row("collections", null, "MENU_COLLECTIONS", 200),
          row("database", "collections", "MENU_DATABASE", 100),
          row("raw", null, "plain label", 300),
        ],
        describe: describeOf(
          "menu",
          {
            parent_id: { type: "string" },
            translation_key: { type: "string" },
            icon: { type: "string" },
            order: { type: "integer" },
            depth: { type: "integer" },
          },
          {
            available_renderers: ["tree", "table"],
            default_renderer: "tree",
            columns: [{ field: "translation_key" }],
            tree_options: {
              parent_field: "parent_id",
              label_field: "translation_key",
              label_i18n: true,
              icon_field: "icon",
              expand: { persist: "localstorage", key: "menu", default_depth: 2 },
            },
          },
        ),
      },
    });
    await renderServer(<UdcDataView collection="menu" />, s, {
      renderers: RENDERERS,
      i18n: {
        messages: {
          MENU: {
            HOME: { en: "Home", sr: "Početna" },
            COLLECTIONS: { en: "Collections", sr: "Kolekcije" },
            DATABASE: { en: "Database", sr: "Baza" },
          },
        },
      },
    });
    await waitFor(() => expect(ids()).toEqual(["home", "collections", "database", "raw"]));
    expect(screen.getByTestId("tab-tree").props.accessibilityState.checked).toBe(true);
    expect(labelOf("home")).toHaveTextContent("Home");
    expect(labelOf("database")).toHaveTextContent("Database");
    expect(labelOf("raw")).toHaveTextContent("plain label");
    expect(within(line("home")).getByTestId("tree-icon")).toBeTruthy();
  });
});
