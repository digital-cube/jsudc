// L6 + L7 (TCKWW9RCHX): `toolbarBeforePaging`, a slot in the toolbar's info group after the count
// and before the columns menu and the paging toggle; the count with `filtered` and, with
// `countUnfiltered`, the rows there are without the user's filters ("7 of 23 rows match"), which
// `renderCount` may draw in place of the built-in text, in the toolbar and in the footer.
import { evaluateFilter, type FilterNode, type Row } from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { type DataViewHostCount, UdcDataView } from "../src/data-view/UdcDataView";
import { encodeChipParam } from "../src/data-view/urlState";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { LOCALES, TRANSLATIONS } from "../src/i18n/translations";
import { useUdcMutate } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { type Call, mockUdcFetch, row } from "./fetchMock";

afterEach(() => at("/"));

const ROWS: Row[] = [
  row("m1", 1, { subject: "Hello", folder: "support", read: false }),
  row("m2", 1, { subject: "Invoice 1", folder: "support", read: true }),
  row("m3", 1, { subject: "Invoice 2", folder: "support", read: false }),
  row("m4", 1, { subject: "Invoice 3", folder: "sales", read: false }),
  row("m5", 1, { subject: "Lunch", folder: "sales", read: true }),
  row("m6", 1, { subject: "Offer", folder: "sales", read: false }),
  row("m7", 1, { subject: "Report", folder: "other", read: true }),
  row("m8", 1, { subject: "Visit", folder: "sales", read: true }),
];
const SALES: FilterNode = { field: "folder", op: "eq", value: "sales" };

/** A source that really filters, answers late, and counts unless `uncounted`. */
function mount(ui: ReactNode, { uncounted = false, rows = ROWS } = {}) {
  const data = [...rows];
  const mock = mockUdcFetch({
    describe: () => ({
      ok: uncounted
        ? {
            ...describeMessages,
            capabilities: { ...describeMessages.capabilities, total_count: false },
          }
        : describeMessages,
    }),
    list: async (body) => {
      await new Promise((r) => setTimeout(r, 10));
      const filter = body.filter as FilterNode | undefined;
      const page = body.page as { limit: number; offset?: number };
      const matching = data.filter((r) => evaluateFilter(filter, r));
      const start = page.offset ?? 0;
      return {
        ok: {
          rows: matching.slice(start, start + page.limit),
          total: uncounted ? null : matching.length,
          next_cursor: null,
        },
      };
    },
    mutate: (body) => {
      const r = row(`m${data.length + 1}`, 1, body.row as Record<string, unknown>);
      data.push(r);
      return { ok: { row: r } };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <Toaster>{children}</Toaster>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
  return { ...render(ui, { wrapper }), calls: mock.calls };
}

const part = (name: string) => document.querySelector(`[data-part="${name}"]`);
const infoOrder = () =>
  Array.from(part("toolbar-info")?.children ?? [], (c) =>
    c.getAttribute("data-part") === "columns-menu"
      ? "columns-menu"
      : (c.getAttribute("data-testid") ?? c.tagName),
  ).filter((id) =>
    ["row-count", "toolbar-before-paging", "columns-menu", "paging-toggle"].includes(id),
  );
const search = (value: string) =>
  fireEvent.change(screen.getByTestId("search-input"), { target: { value } });
/** The count-only lists (`page.limit: 1`) the view sent. */
const countCalls = (calls: Call[]) =>
  calls.filter(
    (c) => c.action === "list" && (c.body.page as { limit: number } | undefined)?.limit === 1,
  );

describe("L6: toolbarBeforePaging", () => {
  const overview = (
    <button type="button" data-testid="overview">
      Overview
    </button>
  );

  it.each([
    [true, "toolbar", ["row-count", "toolbar-before-paging", "columns-menu", "paging-toggle"]],
    [false, "toolbar", ["row-count", "toolbar-before-paging", "paging-toggle"]],
    [true, "above", ["row-count", "toolbar-before-paging", "columns-menu"]],
    [false, "above", ["row-count", "toolbar-before-paging"]],
  ] as const)(
    "columns menu %s, toggle in %s: after the count, before the menu and the toggle",
    async (columnsMenu, placement, order) => {
      mount(
        <UdcDataView
          collection="messages"
          columnVisibility={columnsMenu}
          chrome={{ pagingTogglePlacement: placement }}
          toolbarBeforePaging={overview}
        />,
      );
      await screen.findByTestId("overview");
      await waitFor(() => expect(screen.getByTestId("row-count")).toHaveAttribute("data-total"));
      const slot = screen.getByTestId("toolbar-before-paging");
      expect(slot).toHaveAttribute("data-part", "toolbar-before-paging");
      expect(slot).toContainElement(screen.getByTestId("overview"));
      expect(part("toolbar-info")).toContainElement(slot);
      expect(infoOrder()).toEqual(order);
      if (placement === "above") {
        // The toggle stands above, outside the toolbar.
        expect(screen.getByTestId("toolbar")).not.toContainElement(
          screen.getByTestId("paging-toggle"),
        );
      }
    },
  );

  it("is not drawn with chrome.toolbar: false, nor without the prop", async () => {
    const onCount = vi.fn();
    const first = mount(
      <UdcDataView
        collection="messages"
        chrome={{ toolbar: false }}
        toolbarBeforePaging={overview}
        onCount={onCount}
      />,
    );
    await waitFor(() => expect(onCount).toHaveBeenCalled());
    expect(screen.queryByTestId("overview")).toBeNull();
    first.unmount();

    mount(<UdcDataView collection="messages" />);
    await screen.findByTestId("search-input");
    expect(screen.queryByTestId("toolbar-before-paging")).toBeNull();
    expect(part("toolbar-before-paging")).toBeNull();
  });

  it("stands in the toolbar while describe loads, before toolbarEnd", async () => {
    mount(
      <UdcDataView
        collection="messages"
        toolbarBeforePaging={overview}
        toolbarEnd={<span>end</span>}
      />,
    );
    const slot = await screen.findByTestId("toolbar-before-paging");
    expect(slot.nextElementSibling).toBe(screen.getByTestId("toolbar-end"));
  });
});

/** A button that inserts a row through the collection's mutation hook. */
function AddRow() {
  const mutate = useUdcMutate("messages");
  return (
    <button
      type="button"
      onClick={() => mutate.mutate({ op: "insert", row: { subject: "Zed", folder: "x" } })}
    >
      add
    </button>
  );
}

describe("L7: the count with the unfiltered total", () => {
  it("says filtered and asks nothing more without countUnfiltered", async () => {
    const onCount = vi.fn();
    const { calls } = mount(
      <UdcDataView collection="messages" searchDebounceMs={0} onCount={onCount} />,
    );
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: 8,
        loaded: 2,
        filtered: false,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    search("Invoice");
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: 3,
        loaded: 2,
        filtered: true,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    expect(screen.getByTestId("row-count")).toHaveTextContent("Showing 2 of 3");
    expect(countCalls(calls)).toEqual([]);
  });

  it("with countUnfiltered and a search: one count-only list, the host's filter and not the user's", async () => {
    const onCount = vi.fn();
    const { calls } = mount(
      <UdcDataView
        collection="messages"
        filter={SALES}
        countUnfiltered
        searchDebounceMs={0}
        onCount={onCount}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("Showing 2 of 4"),
    );
    // Not filtered yet: nothing more is asked.
    expect(countCalls(calls)).toEqual([]);
    expect(onCount).toHaveBeenLastCalledWith({
      total: 4,
      loaded: 2,
      filtered: false,
      unfiltered_total: null,
      mode: "pages",
    });

    search("Invoice");
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("1 of 4 rows match"),
    );
    const sent = countCalls(calls);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body.filter).toEqual(SALES);
    expect(JSON.stringify(sent[0]?.body)).not.toContain("Invoice");
    // One call with both numbers, not one before the unfiltered total and one after.
    expect(onCount.mock.calls.map(([c]) => c)).toEqual([
      { total: 4, loaded: 2, filtered: false, unfiltered_total: null, mode: "pages" },
      { total: 1, loaded: 1, filtered: true, unfiltered_total: 4, mode: "pages" },
    ]);

    // Another search: the unfiltered total comes from the cache.
    search("Lunch");
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("1 of 4 rows match"),
    );
    search("");
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("Showing 2 of 4"),
    );
    expect(countCalls(calls)).toHaveLength(1);
  });

  it("asks without any filter when the host has none, and for a chip as for a search", async () => {
    at(`/?cf=${encodeChipParam({ read: { kind: "bool", value: true } })}`);
    const { calls } = mount(<UdcDataView collection="messages" countUnfiltered />);
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("4 of 8 rows match"),
    );
    const sent = countCalls(calls);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body.filter).toBeUndefined();
  });

  it("with only the host's filtered flag, the unfiltered total is the list's own: nothing more asked", async () => {
    const onCount = vi.fn();
    const { calls } = mount(
      <UdcDataView
        collection="messages"
        filter={SALES}
        filtered
        countUnfiltered
        onCount={onCount}
      />,
    );
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: 4,
        loaded: 2,
        filtered: true,
        unfiltered_total: 4,
        mode: "pages",
      }),
    );
    expect(countCalls(calls)).toEqual([]);
  });

  it("is null for a source that does not count, and nothing more is asked", async () => {
    const onCount = vi.fn();
    const { calls } = mount(
      <UdcDataView collection="messages" countUnfiltered searchDebounceMs={0} onCount={onCount} />,
      { uncounted: true },
    );
    await waitFor(() => expect(onCount).toHaveBeenCalled());
    search("Invoice");
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: null,
        loaded: 2,
        filtered: true,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    expect(countCalls(calls)).toEqual([]);
  });

  it("goes stale with the collection's lists: a mutation refreshes it", async () => {
    const { calls } = mount(
      <>
        <AddRow />
        <UdcDataView collection="messages" countUnfiltered searchDebounceMs={0} />
      </>,
    );
    await screen.findByTestId("search-input");
    search("Invoice");
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("3 of 8 rows match"),
    );
    fireEvent.click(screen.getByText("add"));
    await waitFor(() =>
      expect(screen.getByTestId("row-count")).toHaveTextContent("3 of 9 rows match"),
    );
    expect(countCalls(calls)).toHaveLength(2);
  });

  it("renderCount replaces the toolbar's text and the pager's range", async () => {
    const seen: DataViewHostCount[] = [];
    mount(
      <UdcDataView
        collection="messages"
        countUnfiltered
        searchDebounceMs={0}
        renderCount={(c) => {
          seen.push(c);
          return (
            <span data-testid="host-count">
              {c.filtered ? `${c.total}/${c.unfiltered_total ?? "?"}` : `${c.total} clients`}
            </span>
          );
        }}
      />,
    );
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent(/^8 clients$/));
    // The pager draws the host's count in place of "1–2 of 8".
    const pager = screen.getByTestId("pager");
    expect(pager).toHaveTextContent("8 clients");
    expect(pager).not.toHaveTextContent("1–2 of 8");

    search("Invoice");
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveTextContent(/^3\/8$/));
    expect(screen.getByTestId("pager")).toHaveTextContent("3/8");
    expect(seen.at(-1)).toEqual({
      total: 3,
      loaded: 2,
      filtered: true,
      unfiltered_total: 8,
      mode: "pages",
    });
  });

  it("without renderCount the pager says what it said", async () => {
    mount(<UdcDataView collection="messages" />);
    await waitFor(() => expect(screen.getByTestId("pager")).toHaveTextContent("1–2 of 8"));
  });
});

describe("L7: APP.SHOWING_MATCH", () => {
  it.each(LOCALES)("%s has it, with {shown} and {total}", (locale) => {
    const text = TRANSLATIONS.APP?.SHOWING_MATCH?.[locale];
    expect(typeof text).toBe("string");
    expect(text).toContain("{shown}");
    expect(text).toContain("{total}");
  });
});
