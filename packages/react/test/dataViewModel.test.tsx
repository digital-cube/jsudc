// React Native 2/19: `useDataViewModel` from the headless entry, as a host without the web's
// components would use it: a registry of its own (no lucide, no component markup), its own
// words, `confirm` and `notify` injected, the URL state in memory.
import { type DescribeResponse, type FilterNode, ViewConfigSchema } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  createMemoryUrlStateAdapter,
  type DataViewModelProps,
  type RendererEntryBase,
  UdcUrlStateProvider,
  useDataViewModel,
} from "../src/headless";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { describeMessages, INBOX, messages } from "./embedFixture";
import { type Call, listOf, mockUdcFetch } from "./fetchMock";

type Entry = RendererEntryBase<unknown, string>;

/** A native-like registry: the table and the cards, not the map the view lists. */
const REGISTRY: Readonly<Record<string, Entry>> = {
  table: {
    component: () => null,
    icon: "grid",
    labelKey: "TAB_TABLE",
    paging: true,
    editMode: true,
  },
  cards: {
    component: () => null,
    icon: "cards",
    labelKey: "TAB_CARDS",
    paging: true,
    editMode: false,
  },
};

const t = (section: string, term: string, vars?: Record<string, string | number>) =>
  `${section}.${term}${
    vars
      ? `(${Object.entries(vars)
          .map(([k, v]) => `${k}=${v}`)
          .join(",")})`
      : ""
  }`;
const tMaybe = (section: string, term: string) =>
  section === "TBL_MESSAGES" && term === "__DESCRIPTION" ? "Every message" : null;

function setup(describe: DescribeResponse = describeMessages, total = 7) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describe }),
    list: () => ({ ok: listOf(messages, total) }),
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const adapter = createMemoryUrlStateAdapter();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcProvider client={client}>
      <QueryClientProvider client={qc}>
        <UdcUrlStateProvider adapter={adapter}>{children}</UdcUrlStateProvider>
      </QueryClientProvider>
    </UdcProvider>
  );
  const confirm = vi.fn(async () => true);
  const notify = vi.fn();
  const platform = {
    t,
    tMaybe,
    locale: "en",
    intlLocale: "en-US",
    hasIcon: () => false,
    confirm,
    notify,
  };
  const render = (props: Partial<DataViewModelProps<Entry>> = {}) =>
    renderHook(
      (p: Partial<DataViewModelProps<Entry>>) =>
        useDataViewModel<Entry>({
          collection: "messages",
          renderers: REGISTRY,
          ...platform,
          ...props,
          ...p,
        }),
      { wrapper, initialProps: {} },
    );
  return { render, calls: mock.calls as Call[], confirm, notify };
}

const lists = (calls: Call[]) => calls.filter((c) => c.action === "list").map((c) => c.body);

describe("useDataViewModel", () => {
  it("describe, the words, the tabs (which are registered) and the resolved chrome", async () => {
    const { render } = setup();
    const { result } = render();
    await waitFor(() => expect(result.current.live).toBeDefined());
    const m = result.current;
    expect(m.section).toBe("TBL_MESSAGES");
    expect(m.title).toBe("COLLECTIONS.messages");
    expect(m.description).toBe("Every message");
    expect(m.docText).toContain("# Messages");
    expect(m.chrome).toMatchObject({ header: true, tabs: true, toolbar: true, count: true });
    expect(m.tabs.map((x) => [x.name, x.doc, x.disabled, x.label])).toEqual([
      ["doc", true, false, "APP.TAB_DOC"],
      ["table", false, false, "APP.TAB_TABLE"],
      ["cards", false, false, "APP.TAB_CARDS"],
      ["map", false, true, "Map"],
      ["source", true, false, "APP.TAB_SOURCE"],
    ]);
    expect(m.tabs.find((x) => x.name === "map")?.tooltip).toBe("APP.TAB_UNAVAILABLE(name=map)");
    expect(m.tabs.find((x) => x.name === "table")?.entry).toBe(REGISTRY.table);
    expect(m.showTabs).toBe(true);
    expect(m.state.tab).toBe("table");
    expect(m.entry).toBe(REGISTRY.table);
    expect(m.paging).toBe(true);
    expect(m.limit).toBe(2);
    expect(m.schemaEditable).toBe(false);
  });

  it("the embedded preset draws no tabs; a Doc page has no entry and does not page", async () => {
    const { render } = setup();
    const { result } = render({ chrome: "embedded" });
    await waitFor(() => expect(result.current.live).toBeDefined());
    expect(result.current.chrome).toMatchObject({ tabs: false, header: false, docTab: false });
    expect(result.current.tabs.map((x) => x.name)).toEqual(["table"]);
    expect(result.current.showTabs).toBe(false);

    const full = setup().render();
    await waitFor(() => expect(full.result.current.live).toBeDefined());
    act(() => full.result.current.state.setTab("doc"));
    expect(full.result.current.onDoc).toBe(true);
    expect(full.result.current.onPage).toBe(true);
    expect(full.result.current.entry).toBeUndefined();
    expect(full.result.current.paging).toBe(false);
  });

  it("composes the host's filter under the search; filtered, clearFilters, resetKey", async () => {
    const { render, calls } = setup();
    const { result } = render({ filter: INBOX });
    await waitFor(() => expect(result.current.data.rows).toHaveLength(2));
    expect(result.current.filter).toEqual(INBOX);
    expect(result.current.unwindowedFilter).toEqual(INBOX);
    expect(result.current.baseFilter).toEqual(INBOX);
    expect(result.current.filtered).toBe(false);
    const before = result.current.resetKey;

    act(() => result.current.onSearch("inv"));
    const searched: FilterNode = {
      and: [INBOX, { field: "subject", op: "contains", value: "inv", case_insensitive: true }],
    };
    await waitFor(() => expect(result.current.filter).toEqual(searched));
    // The search is in `filter`, not in the base filter (what a renderer's own counts use).
    expect(result.current.baseFilter).toEqual(INBOX);
    expect(result.current.filtered).toBe(true);
    expect(result.current.resetKey).not.toBe(before);
    await waitFor(() => expect(lists(calls).at(-1)?.filter).toEqual(searched));

    act(() => result.current.clearFilters());
    await waitFor(() => expect(result.current.filtered).toBe(false));
    expect(result.current.filter).toEqual(INBOX);
  });

  it("J9: filtered is the user's or the host's; userFiltered only the user's; emptyContext", async () => {
    const { render } = setup();
    const emptyState = () => null;
    const { result, rerender } = render({ filter: INBOX });
    await waitFor(() => expect(result.current.data.rows).toHaveLength(2));
    // The host's filter alone is a scope, not a filter (as before J9).
    expect(result.current.filtered).toBe(false);
    expect(result.current.userFiltered).toBe(false);
    expect(result.current.emptyContext).toMatchObject({ hostFiltered: false });
    expect(result.current.emptyContext.render).toBeUndefined();

    // The host says its filter narrows the list: filtered, but nothing for "Clear filters".
    rerender({ filtered: true, emptyState });
    expect(result.current.filtered).toBe(true);
    expect(result.current.userFiltered).toBe(false);
    expect(result.current.emptyContext.hostFiltered).toBe(true);
    expect(result.current.emptyContext.render).toBe(emptyState);

    // A search: the user's too; the context's clear() is clearFilters.
    rerender({ filtered: false, emptyState });
    act(() => result.current.onSearch("inv"));
    await waitFor(() => expect(result.current.userFiltered).toBe(true));
    expect(result.current.filtered).toBe(true);
    act(() => result.current.emptyContext.clear());
    await waitFor(() => expect(result.current.filtered).toBe(false));
    expect(result.current.state.search).toBe("");
  });

  it("the count model: what the row count says once the list answers", async () => {
    const { render } = setup();
    const { result } = render();
    await waitFor(() => expect(result.current.count.total).toBe(7));
    expect(result.current.count).toEqual({
      shown: 2,
      total: 7,
      pending: false,
      text: "APP.SHOWING(shown=2,total=7)",
    });
    expect(result.current.moreThanLoaded).toBe(true);
  });

  it("countMatches only when the host asks: the draft and the base, each with limit 1", async () => {
    const off = setup().render();
    await waitFor(() => expect(off.result.current.live).toBeDefined());
    expect(off.result.current.countMatches).toBeUndefined();

    const { render, calls } = setup();
    const { result } = render({ filter: INBOX, filterMatchCount: true });
    await waitFor(() => expect(result.current.live).toBeDefined());
    const draft: FilterNode = { field: "subject", op: "contains", value: "x" };
    const answer = await result.current.countMatches?.(draft, new AbortController().signal);
    expect(answer).toEqual({ count: 7, total: 7 });
    const counted = lists(calls).filter((b) => (b.page as { limit: number }).limit === 1);
    expect(counted.map((b) => b.filter)).toEqual([{ and: [INBOX, draft] }, INBOX]);
  });

  it("selection and row actions follow the view; row activation keeps its own active row", async () => {
    const view = ViewConfigSchema.parse({
      ...describeMessages.view,
      bulk_actions: [{ kind: "archive" }],
      row_actions: ["delete"],
    });
    const { render } = setup({ ...describeMessages, view });
    const onRowActivate = vi.fn();
    const { result } = render({ onRowActivate });
    await waitFor(() => expect(result.current.data.rows).toHaveLength(2));
    expect(result.current.selecting).toBe(true);
    expect(result.current.bulkDefs.map((d) => d.kind)).toEqual(["archive"]);
    expect(result.current.rowActions?.defs.map((d) => d.kind)).toEqual(["delete"]);
    expect(result.current.rowActions?.split(messages[0] as never).bar.map((d) => d.kind)).toEqual([
      "delete",
    ]);
    expect(result.current.activation.activeRowId).toBeNull();
    act(() => result.current.activation.onActiveRowChange?.(messages[1] ?? null));
    expect(result.current.activation.activeRowId).toBe("m2");

    const plain = setup().render();
    await waitFor(() => expect(plain.result.current.live).toBeDefined());
    expect(plain.result.current.selecting).toBe(false);
    expect(plain.result.current.rowActions).toBeUndefined();
    expect(plain.result.current.activation).toEqual({});
  });

  it("a folder listing: the open folder leaves the user's tree and is navigated by folderNav", async () => {
    const view = ViewConfigSchema.parse({
      ...describeMessages.view,
      folder_options: { path_field: "folder" },
    });
    const { render } = setup({ ...describeMessages, view });
    const { result } = render();
    await waitFor(() => expect(result.current.folderNav).toBeDefined());
    expect(result.current.folder).toBeNull();
    act(() => result.current.folderNav?.open("inbox"));
    await waitFor(() => expect(result.current.folder).toBe("inbox"));
    expect(result.current.userTree).toBeNull();
    expect(result.current.filter).toBeDefined();
  });
});
