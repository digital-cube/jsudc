// Folders, the file preview, the Doc and Source tabs (React Native 16/19, spec 2026-11-30 §5.5,
// §5.2 rule 2): the phone's `files` and Doc titles of sources.cy.ts and the Source title of
// menu.cy.ts, over a fake server that lists a folder as the filesystem source does (the open folder
// is the filter's `path eq` condition, a `..` row first in a subfolder, folders before files) and
// answers `GET /udc/files/blob` and `source.read`.
import type { DescribeResponse, FilterNode, Row } from "@jsudc/core";
import { evaluateFilter } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { splitFolder, type UdcStorage } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { UdcProvider } from "../../src/provider/UdcProvider";
import { BOTH, describeOf } from "./backend";
import { memoryStorage } from "./harness";

interface Entry {
  path: string;
  size: number | null;
}

/** The sample tree: a folder is a path without a size. */
const TREE: Entry[] = [
  { path: "data", size: null },
  { path: "docs", size: null },
  { path: "images", size: null },
  { path: "budget.csv", size: 167 },
  { path: "CHANGELOG.txt", size: 900 },
  { path: "logo.png", size: 1200 },
  { path: "notes.md", size: 640 },
  { path: "big.log", size: 400_000 },
  { path: "data/cities.csv", size: 300 },
  { path: "data/people.json", size: 500 },
  { path: "data/sales-2026.csv", size: 700 },
  { path: "docs/archive", size: null },
  { path: "docs/filters.md", size: 800 },
  { path: "docs/archive/2025-notes.md", size: 100 },
  { path: "images/checker.png", size: 2000 },
  { path: "images/gradient.png", size: 30_310 },
];

const nameOf = (path: string) => path.split("/").pop() ?? path;
const parentOf = (path: string) => path.split("/").slice(0, -1).join("/");
const extOf = (path: string) => (nameOf(path).includes(".") ? nameOf(path).split(".").pop() : null);

function entryRow(e: Entry): Row {
  const dir = e.size === null;
  return {
    __meta: { id: e.path, version: 1 },
    path: e.path,
    name: nameOf(e.path),
    kind: dir ? "dir" : "file",
    ext: dir ? null : (extOf(e.path) ?? null),
    size: e.size,
    mtime: "2026-10-20T10:00:00Z",
  };
}

/** One folder's listing, as the filesystem source answers it. */
function listFolder(filter: FilterNode | undefined): Row[] {
  const { folder, rest } = splitFolder(filter ?? null, "path");
  const at = folder ?? "";
  const entries = TREE.filter((e) => parentOf(e.path) === at)
    .map(entryRow)
    .filter((r) => evaluateFilter(rest ?? undefined, r))
    .sort((a, b) =>
      a.kind === b.kind
        ? String(a.name).localeCompare(String(b.name), "en", { sensitivity: "base" })
        : a.kind === "dir"
          ? -1
          : 1,
    );
  if (!at) return entries;
  const up: Row = {
    __meta: { id: "..", version: 1 },
    path: parentOf(at),
    name: "..",
    kind: "dir",
    ext: null,
    size: null,
    mtime: null,
  };
  return [up, ...entries];
}

const FILES_README = "# Files\n\nThe rows are **files on disk**.\n";
const QUAKES_EN = [
  "# Earthquakes",
  "",
  "Every earthquake of magnitude **4.5 and up**.",
  "",
  "- **The map** sizes each event.",
  "- **Chips and search move the markers.**",
  "- **Live, but cached.**",
  "",
  "The position is `geometry.coordinates` as `[longitude, latitude, depth]`.",
].join("\n");
const QUAKES_SR = "# Zemljotresi\n\nSvi zemljotresi jačine **4,5 i više**.\n";
const MENU_YAML = [
  "# The sidebar, as data.",
  "- code: HOME",
  "  url: /",
  "- code: COLLECTIONS",
  '  children: "udc:collections?group=database"',
  "",
].join("\n");

function filesDescribe(): DescribeResponse {
  const d = describeOf(
    "files",
    {
      path: { type: "string" },
      name: { type: "string" },
      kind: { type: "string" },
      ext: { type: "string" },
      size: { type: "integer" },
      mtime: { type: "datetime" },
    },
    {
      default_renderer: "table",
      available_renderers: ["table", "cards"],
      row_height: 36,
      folder_options: {
        path_field: "path",
        kind_field: "kind",
        dir_value: "dir",
        label_field: "name",
        preview: true,
      },
      search: { fields: ["name"] },
      filters: [
        {
          field: "ext",
          kind: "select",
          label: "Ext",
          options: ["md", "json", "csv", "png", "txt"],
        },
      ],
      columns: [
        { field: "name", pin: "left", width: 200 },
        { field: "kind", width: 80 },
        { field: "size", width: 90, align: "right", render: "bytes" },
      ],
      card_options: { title_field: "name", subtitle_field: "ext", meta_fields: ["kind", "size"] },
    },
  );
  return { ...d, docs: { en: FILES_README } } as DescribeResponse;
}

function quakesDescribe(): DescribeResponse {
  const d = describeOf(
    "quakes",
    { id: { type: "string" }, place: { type: "string" } },
    { columns: [{ field: "place" }] },
  );
  return { ...d, docs: { en: QUAKES_EN, sr: QUAKES_SR } } as DescribeResponse;
}

function menuDescribe(error?: string): DescribeResponse {
  const d = describeOf(
    "menu",
    { id: { type: "string" }, code: { type: "string" } },
    { columns: [{ field: "code" }] },
  );
  return {
    ...d,
    capabilities: { ...d.capabilities, source_yaml: true },
    ...(error === undefined ? {} : {}),
  } as DescribeResponse;
}

interface Seen {
  lists: FilterNode[];
  blobs: { url: string; headers: Record<string, string> }[];
}

/** The fake server: describe, list, source.read and the blob route. */
function server(opts: { sourceError?: string; blobFails?: boolean } = {}) {
  const seen: Seen = { lists: [], blobs: [] };
  const describes: Record<string, DescribeResponse> = {
    files: filesDescribe(),
    quakes: quakesDescribe(),
    menu: menuDescribe(),
  };
  const json = (action: string, payload: unknown) =>
    new Response(JSON.stringify({ kind: `udc.${action}.ok`, id: "", payload }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/udc/files/blob")) {
      seen.blobs.push({ url, headers: { ...(init?.headers as Record<string, string>) } });
      if (opts.blobFails) throw new TypeError("Network request failed");
      const path = new URL(url).searchParams.get("path") ?? "";
      const entry = TREE.find((e) => e.path === path);
      if (!entry || entry.size === null) return new Response("{}", { status: 404 });
      if (entry.size > 256 * 1024) return new Response("{}", { status: 413 });
      if (path.endsWith(".csv")) return new Response("{}", { status: 415 });
      if (path.endsWith(".png")) {
        return new Response(new Uint8Array([137, 80, 78, 71]), {
          headers: { "content-type": "image/png" },
        });
      }
      return new Response(`The filesystem source lists one folder (${path}).`, {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    const action = (url.split("/udc/")[1] ?? "").split("?")[0] ?? "";
    if (action === "changes") return new Response(null, { status: 200 });
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    const collection = String(body.collection);
    if (action === "describe") return json(action, describes[collection]);
    if (action === "source.read") {
      return json(action, {
        path: "menu/data/menu.yaml",
        text: MENU_YAML,
        mtime: "2026-10-20T10:00:00Z",
        ...(opts.sourceError ? { error: opts.sourceError } : {}),
      });
    }
    if (action === "list") {
      const filter = body.filter as FilterNode | undefined;
      if (collection === "files") {
        seen.lists.push(filter ?? { and: [] });
        const rows = listFolder(filter);
        return json(action, { rows, next_cursor: null, total: rows.length });
      }
      return json(action, { rows: [], next_cursor: null, total: 0 });
    }
    throw new Error(`no fake for ${action}`);
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, seen };
}

/** The language, switched as Settings switches it. */
function LocaleButtons() {
  const { setLocale } = useI18n();
  return (
    <>
      <Pressable testID="locale-sr" onPress={() => setLocale("sr")}>
        <Text>sr</Text>
      </Pressable>
      <Pressable testID="locale-en" onPress={() => setLocale("en")}>
        <Text>en</Text>
      </Pressable>
    </>
  );
}

async function show(
  collection: string,
  {
    s = server(),
    storage = memoryStorage(),
    initialParams,
    locale,
  }: {
    s?: ReturnType<typeof server>;
    storage?: UdcStorage;
    initialParams?: Record<string, string>;
    locale?: "en" | "sr" | "de";
  } = {},
) {
  const client = new UdcClient({
    httpUrl: "http://udc.test",
    fetch: s.fetch,
    headers: async () => ({ "x-demo-user": "ana" }),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  });
  const utils = await render(
    <UdcProvider
      client={client}
      queryClient={queryClient}
      renderers={BOTH}
      scheme="light"
      storage={storage}
      i18n={locale ? { locale } : {}}
    >
      <LocaleButtons />
      <UdcDataView collection={collection} initialParams={initialParams} />
    </UdcProvider>,
  );
  return { ...utils, s, storage };
}

/** The ids of the rows (table) or cards shown, top to bottom. */
const shownIds = (testID: "row" | "card") =>
  screen.queryAllByTestId(testID).map((el) => {
    const link = within(el).queryAllByTestId(/^(folder|file)-link-/)[0];
    return link?.props.testID.replace(/^(folder|file)-link-/, "") as string;
  });

const lastList = (s: ReturnType<typeof server>) => s.seen.lists[s.seen.lists.length - 1];
const summary = () => screen.getByTestId("folder-summary").props.accessibilityLabel as string;

describe("files: a folder on disk", () => {
  it("lists the sample root, folders first, sizes in bytes, read-only", async () => {
    await show("files");
    await waitFor(() => expect(screen.getAllByTestId("row")).toHaveLength(8));
    expect(shownIds("row")).toEqual([
      "data",
      "docs",
      "images",
      "big.log",
      "budget.csv",
      "CHANGELOG.txt",
      "logo.png",
      "notes.md",
    ]);
    expect(summary()).toBe("Folder: Root");
    expect(screen.getByTestId("crumb-root").props.accessibilityState).toMatchObject({
      selected: true,
    });
    // Sizes in bytes; a folder has none.
    const budget = screen.getAllByTestId("row")[4];
    expect(within(budget as never).getByTestId("cell-size")).toHaveTextContent("167 B");
    expect(screen.getAllByTestId("folder-link-data")).toHaveLength(1);
    // Read-only: no cell opens the record sheet's editor.
    expect(screen.queryAllByTestId(/^editable-/)).toHaveLength(0);
  });

  it("opens a subfolder on a tap, keeps it over a restart, and .. returns", async () => {
    const storage = memoryStorage();
    const first = await show("files", { storage });
    await screen.findByTestId("folder-link-images");
    await fireEvent.press(screen.getByTestId("folder-link-images"));
    await waitFor(() =>
      expect(shownIds("row")).toEqual(["..", "images/checker.png", "images/gradient.png"]),
    );
    expect(lastList(first.s)).toEqual({ field: "path", op: "eq", value: "images" });
    expect(summary()).toBe("Folder: images");
    expect(screen.getByTestId("crumb-images")).toBeTruthy();
    // A folder is a condition of the filter, not a pill.
    expect(screen.queryByTestId("filter-pills")).toBeNull();
    expect(storage.get("udc-folder:files")).toBe("images");

    // A restart: a new screen over the same storage opens the same folder.
    await first.unmount();
    const second = await show("files", { storage });
    await waitFor(() => expect(shownIds("row")[0]).toBe(".."));
    expect(second.s.seen.lists[0]).toEqual({ field: "path", op: "eq", value: "images" });
    expect(summary()).toBe("Folder: images");

    // .. goes back to the root, which is then what a restart opens.
    await fireEvent.press(screen.getByTestId("folder-link-.."));
    await waitFor(() => expect(shownIds("row")[0]).toBe("data"));
    expect(summary()).toBe("Folder: Root");
    expect(storage.get("udc-folder:files")).toBe("");
  });

  it("goes two levels down and back up by the breadcrumb", async () => {
    await show("files");
    await fireEvent.press(await screen.findByTestId("folder-link-docs"));
    await fireEvent.press(await screen.findByTestId("folder-link-docs/archive"));
    await waitFor(() => expect(shownIds("row")).toEqual(["..", "docs/archive/2025-notes.md"]));
    expect(screen.getByTestId("crumb-docs/archive").props.accessibilityState).toMatchObject({
      selected: true,
    });
    await fireEvent.press(screen.getByTestId("crumb-docs"));
    await waitFor(() => expect(shownIds("row")).toEqual(["..", "docs/archive", "docs/filters.md"]));
    await fireEvent.press(screen.getByTestId("crumb-root"));
    await waitFor(() => expect(screen.getAllByTestId("row")).toHaveLength(8));
  });

  it("applies search and the ext chip inside the open folder", async () => {
    const { s } = await show("files");
    await fireEvent.press(await screen.findByTestId("folder-link-data"));
    await waitFor(() => expect(screen.getAllByTestId("row")).toHaveLength(4));
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(await screen.findByTestId("filter-toggle-ext"));
    await fireEvent.press(await screen.findByTestId("chip-option-csv"));
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await waitFor(() =>
      expect(shownIds("row")).toEqual(["..", "data/cities.csv", "data/sales-2026.csv"]),
    );
    expect(screen.getByTestId("chip-ext")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("search-input"), "sales");
    await waitFor(() => expect(shownIds("row")).toEqual(["..", "data/sales-2026.csv"]), {
      timeout: 3000,
    });
    const sent = JSON.stringify(lastList(s));
    expect(sent).toContain('{"field":"path","op":"eq","value":"data"}');
    expect(sent).toContain('"field":"ext"');
    expect(sent).toContain('"field":"name"');
    expect(summary()).toBe("Folder: data");
  });

  it("shows the folders as cards too; a folder card opens it", async () => {
    await show("files", { initialParams: { tab: "cards" } });
    await waitFor(() => expect(screen.getAllByTestId("card")).toHaveLength(8));
    expect(shownIds("card").slice(0, 3)).toEqual(["data", "docs", "images"]);
    // The icon stands for the row: no initials avatar.
    expect(screen.queryAllByTestId("card-avatar")).toHaveLength(0);
    await fireEvent.press(screen.getByTestId("folder-link-docs"));
    await waitFor(() => expect(shownIds("card")[0]).toBe(".."));
    expect(summary()).toBe("Folder: docs");
  });
});

describe("files: the preview", () => {
  it("previews a text file, read with the client's headers", async () => {
    const { s } = await show("files");
    await fireEvent.press(await screen.findByTestId("file-link-notes.md"));
    expect(await screen.findByTestId("preview-text")).toHaveTextContent(
      "The filesystem source lists one folder (notes.md).",
    );
    expect(screen.getByText("The filesystem source lists one folder (notes.md).")).toBeTruthy();
    expect(s.seen.blobs[0]?.url).toBe(
      "http://udc.test/udc/files/blob?collection=files&path=notes.md",
    );
    expect(s.seen.blobs[0]?.headers["x-demo-user"]).toBe("ana");
  });

  it("draws an image in place from its bytes", async () => {
    await show("files");
    await fireEvent.press(await screen.findByTestId("file-link-logo.png"));
    const img = await screen.findByTestId("preview-image");
    expect(img.props.source).toEqual({ uri: "data:image/png;base64,iVBORw==" });
    expect(img.props.accessibilityLabel).toBe("logo.png");
  });

  it("tells a file too large from one with no preview", async () => {
    await show("files");
    await fireEvent.press(await screen.findByTestId("file-link-big.log"));
    expect(await screen.findByTestId("preview-too-large")).toHaveTextContent(
      "This file is too large to preview (over 256 KB).",
    );
    await fireEvent.press(screen.getAllByLabelText("Close")[0] as never);
    await waitFor(() => expect(screen.queryByTestId("preview-too-large")).toBeNull());
    await fireEvent.press(screen.getByTestId("file-link-budget.csv"));
    expect(await screen.findByTestId("preview-unavailable")).toHaveTextContent(
      "No preview for this file.",
    );
  });

  it("a failed read is unavailable", async () => {
    await show("files", { s: server({ blobFails: true }) });
    await fireEvent.press(await screen.findByTestId("file-link-notes.md"));
    expect(await screen.findByTestId("preview-unavailable")).toBeTruthy();
  });
});

describe("the Doc tab", () => {
  it("renders the README in the chosen language, without the toolbar", async () => {
    await show("quakes");
    await fireEvent.press(await screen.findByTestId("tab-doc"));
    const doc = await screen.findByTestId("doc-tab");
    expect(within(doc).getByTestId("md-h1")).toHaveTextContent("Earthquakes");
    expect(within(doc).getAllByTestId("md-li")).toHaveLength(3);
    expect(within(doc).getAllByTestId("md-p")[1]).toHaveTextContent(
      /geometry\.coordinates as \[longitude, latitude, depth\]/,
    );
    expect(screen.queryByTestId("toolbar")).toBeNull();
    expect(screen.queryByTestId("row-count")).toBeNull();
    await fireEvent.press(screen.getByTestId("locale-sr"));
    await waitFor(() => expect(screen.getByTestId("md-h1")).toHaveTextContent("Zemljotresi"));
    await fireEvent.press(screen.getByTestId("locale-en"));
    await waitFor(() => expect(screen.getByTestId("md-h1")).toHaveTextContent("Earthquakes"));
  });

  it("falls back to the English README", async () => {
    await show("quakes", { locale: "de", initialParams: { tab: "doc" } });
    expect(await screen.findByTestId("md-h1")).toHaveTextContent("Earthquakes");
  });

  it("is in the ⋯ menu, which goes back to a renderer too", async () => {
    await show("quakes");
    await fireEvent.press(await screen.findByTestId("view-menu-button"));
    await fireEvent.press(await screen.findByTestId("view-menu-doc"));
    expect(await screen.findByTestId("doc-tab")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tab-table"));
    await screen.findByTestId("table");
    expect(screen.queryByTestId("doc-tab")).toBeNull();
  });

  it("is not offered under chrome docTab: false", async () => {
    const s = server();
    const client = new UdcClient({ httpUrl: "http://udc.test", fetch: s.fetch });
    await render(
      <UdcProvider
        client={client}
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        renderers={BOTH}
        scheme="light"
        storage={memoryStorage()}
      >
        <UdcDataView collection="quakes" chrome={{ docTab: false }} />
      </UdcProvider>,
    );
    await screen.findByTestId("tab-table");
    expect(screen.queryByTestId("tab-doc")).toBeNull();
  });
});

describe("the Source tab", () => {
  it("shows the YAML as written: path, modified time, line count, numbered lines", async () => {
    await show("menu");
    await fireEvent.press(await screen.findByTestId("tab-source"));
    expect(await screen.findByTestId("source-path")).toHaveTextContent("menu/data/menu.yaml");
    expect(screen.getByTestId("source-mtime")).toHaveTextContent(/^Modified /);
    expect(screen.getByTestId("source-lines")).toHaveTextContent("5 lines");
    expect(screen.getByTestId("source-line-1")).toHaveTextContent("# The sidebar, as data.");
    expect(screen.getByTestId("source-line-5")).toHaveTextContent(
      '  children: "udc:collections?group=database"',
    );
    expect(screen.queryByTestId("source-line-6")).toBeNull();
    expect(screen.queryByTestId("source-error")).toBeNull();
    expect(screen.queryByTestId("toolbar")).toBeNull();
  });

  it("says why the file does not parse, over the last good read", async () => {
    await show("menu", {
      s: server({ sourceError: "bad indentation at line 3" }),
      initialParams: { tab: "source" },
    });
    expect(await screen.findByTestId("source-error")).toHaveTextContent(
      /bad indentation at line 3/,
    );
    expect(screen.getByTestId("source-text")).toBeTruthy();
  });

  it("is in the ⋯ menu", async () => {
    await show("menu");
    await fireEvent.press(await screen.findByTestId("view-menu-button"));
    await fireEvent.press(await screen.findByTestId("view-menu-source"));
    expect(await screen.findByTestId("source-tab")).toBeTruthy();
  });
});
