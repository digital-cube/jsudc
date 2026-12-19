// J1 + J2 + J3 (0.19.0, TCKYRKU2E3): the data view's toolbar for a host. `onCount` tells the
// host how many rows match (also with the toolbar or the count turned off); `toolbarAfterSearch`
// is a slot between the search and the chips; the toolbar's groups carry stable `data-part`s;
// the search box's debounce comes from `searchDebounceMs` / `search.debounce_ms`, and its
// accessible name from the collection's `SEARCH_LABEL`.
import {
  type DescribeResponse,
  evaluateFilter,
  type FilterNode,
  type Row,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { type DataViewHostCount, UdcDataView } from "../src/data-view/UdcDataView";
import { type Messages, UdcI18nProvider } from "../src/i18n/i18n";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { Toaster, TooltipProvider } from "../src/ui-kit/ui";
import { at, describeMessages } from "./embedFixture";
import { mockUdcFetch, row } from "./fetchMock";

afterEach(() => at("/"));

/** Eight messages, three in "support" and four in "sales"; pages of 2 (the fixture's `page_size_default`). */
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
const SUPPORT: FilterNode = { field: "folder", op: "eq", value: "support" };
const SALES: FilterNode = { field: "folder", op: "eq", value: "sales" };

function withView(view: Record<string, unknown>, extra: Partial<DescribeResponse> = {}) {
  return {
    ...describeMessages,
    ...extra,
    view: ViewConfigSchema.parse({ ...describeMessages.view, ...view }),
  } as DescribeResponse;
}

interface MountOpts {
  describe?: DescribeResponse;
  messages?: Messages;
  /** The list answers `total: null` (a source that does not count). */
  uncounted?: boolean;
}

/** A source that really filters (the list's `filter`, by `evaluateFilter`) and answers late. */
function mount(
  ui: ReactNode,
  { describe = describeMessages, messages, uncounted }: MountOpts = {},
) {
  const mock = mockUdcFetch({
    describe: () => ({ ok: describe }),
    list: async (body) => {
      await new Promise((r) => setTimeout(r, 15));
      const filter = body.filter as FilterNode | undefined;
      const page = body.page as { limit: number; offset?: number };
      const matching = ROWS.filter((r) => evaluateFilter(filter, r));
      const start = page.offset ?? 0;
      return {
        ok: {
          rows: matching.slice(start, start + page.limit),
          total: uncounted ? null : matching.length,
          next_cursor: null,
        },
      };
    },
  });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const qc = createUdcQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <UdcI18nProvider messages={messages}>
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

const lastQ = () => new URLSearchParams(window.location.search).get("q");

/** A host page: its own title with the count, and buttons that change its `filter`. */
function SupportPage({ onCount }: { onCount: (c: DataViewHostCount) => void }) {
  const [folder, setFolder] = useState<FilterNode>(SUPPORT);
  const [count, setCount] = useState<DataViewHostCount | null>(null);
  return (
    <>
      <h2 data-testid="host-title">
        {folder === SUPPORT ? "Support" : "Sales"} ({count?.total ?? "…"})
      </h2>
      <button type="button" onClick={() => setFolder(SALES)}>
        sales
      </button>
      <UdcDataView
        collection="messages"
        filter={folder}
        chrome={{ toolbar: false }}
        onCount={(c) => {
          onCount(c);
          setCount(c);
        }}
      />
    </>
  );
}

describe("J1: onCount", () => {
  it("feeds a host title with chrome.toolbar: false, and follows the host's filter", async () => {
    const onCount = vi.fn();
    mount(<SupportPage onCount={onCount} />);
    expect(screen.queryByTestId("toolbar")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("host-title")).toHaveTextContent("Support (3)"));
    expect(onCount).toHaveBeenLastCalledWith({
      total: 3,
      loaded: 2,
      filtered: false,
      unfiltered_total: null,
      mode: "pages",
    });

    fireEvent.click(screen.getByText("sales"));
    await waitFor(() => expect(screen.getByTestId("host-title")).toHaveTextContent("Sales (4)"));
    // Never the stale count under the new filter: one call per settled count.
    expect(onCount.mock.calls.map(([c]) => c)).toEqual([
      { total: 3, loaded: 2, filtered: false, unfiltered_total: null, mode: "pages" },
      { total: 4, loaded: 2, filtered: false, unfiltered_total: null, mode: "pages" },
    ]);
  });

  it("follows a search, with chrome.count: false, and calls once per settled count", async () => {
    const onCount = vi.fn();
    mount(
      <UdcDataView
        collection="messages"
        chrome={{ count: false }}
        searchDebounceMs={0}
        onCount={onCount}
      />,
    );
    await waitFor(() =>
      expect(onCount).toHaveBeenCalledWith({
        total: 8,
        loaded: 2,
        filtered: false,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    expect(screen.queryByTestId("row-count")).toBeNull();

    fireEvent.change(screen.getByTestId("search-input"), { target: { value: "Invoice" } });
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: 3,
        loaded: 2,
        filtered: true,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    fireEvent.change(screen.getByTestId("search-input"), { target: { value: "Lunch" } });
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith({
        total: 1,
        loaded: 1,
        filtered: true,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    expect(onCount.mock.calls.map(([c]) => c)).toEqual([
      { total: 8, loaded: 2, filtered: false, unfiltered_total: null, mode: "pages" },
      { total: 3, loaded: 2, filtered: true, unfiltered_total: null, mode: "pages" },
      { total: 1, loaded: 1, filtered: true, unfiltered_total: null, mode: "pages" },
    ]);
  });

  it("reports the same count the toolbar draws", async () => {
    const onCount = vi.fn();
    mount(<UdcDataView collection="messages" onCount={onCount} />);
    await waitFor(() => expect(onCount).toHaveBeenCalled());
    const drawn = screen.getByTestId("row-count");
    expect(drawn).toHaveAttribute("data-total", "8");
    expect(drawn).toHaveAttribute("data-shown", "2");
    expect(onCount).toHaveBeenCalledWith({
      total: 8,
      loaded: 2,
      filtered: false,
      unfiltered_total: null,
      mode: "pages",
    });
  });

  it("says total: null for a source that does not count, with what is loaded", async () => {
    const onCount = vi.fn();
    mount(<UdcDataView collection="messages" onCount={onCount} />, {
      describe: withView(
        {},
        { capabilities: { ...describeMessages.capabilities, total_count: false } },
      ),
      uncounted: true,
    });
    await waitFor(() =>
      expect(onCount).toHaveBeenCalledWith({
        total: null,
        loaded: 2,
        filtered: false,
        unfiltered_total: null,
        mode: "pages",
      }),
    );
    expect(onCount).toHaveBeenCalledTimes(1);
  });

  it("is not called before the first page answers", async () => {
    const onCount = vi.fn();
    mount(<UdcDataView collection="messages" onCount={onCount} />);
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveAttribute("data-loading"));
    expect(onCount).not.toHaveBeenCalled();
    await waitFor(() => expect(onCount).toHaveBeenCalledTimes(1));
  });
});

describe("J2: toolbarAfterSearch and the toolbar's data-parts", () => {
  const part = (name: string) => document.querySelector(`[data-part="${name}"]`);

  it("draws the slot between the search box and the chips", async () => {
    mount(
      <UdcDataView
        collection="messages"
        toolbarStart={<span>start</span>}
        toolbarAfterSearch={<button type="button">Mine only</button>}
        toolbarEnd={<span>end</span>}
      />,
    );
    const slot = await screen.findByTestId("toolbar-after-search");
    expect(slot).toHaveAttribute("data-part", "toolbar-after-search");
    expect(slot).toHaveTextContent("Mine only");
    await screen.findByTestId("search-input");
    const search = part("toolbar-search");
    expect(search).toContainElement(screen.getByTestId("search-input"));
    expect(search?.nextElementSibling).toBe(slot);
    expect(slot.nextElementSibling).toBe(part("toolbar-filters"));
    expect(part("toolbar-filters")).toContainElement(screen.getByTestId("chip-read"));
  });

  it("names every group of the toolbar, in order", async () => {
    mount(
      <UdcDataView
        collection="messages"
        toolbarStart={<span>start</span>}
        toolbarAfterSearch={<span>after</span>}
        toolbarEnd={<span>end</span>}
      />,
    );
    await screen.findByTestId("search-input");
    const toolbar = screen.getByTestId("toolbar");
    expect(toolbar).toHaveAttribute("data-part", "toolbar");
    expect(Array.from(toolbar.children, (c) => c.getAttribute("data-part"))).toEqual([
      "toolbar-start",
      "toolbar-search",
      "toolbar-after-search",
      "toolbar-filters",
      "toolbar-info",
      "toolbar-end",
    ]);
    expect(part("toolbar-info")).toContainElement(screen.getByTestId("row-count"));
    expect(part("toolbar-start")).toBe(screen.getByTestId("toolbar-start"));
    expect(part("toolbar-end")).toBe(screen.getByTestId("toolbar-end"));
  });

  it("without the prop draws no slot: the 0.18.0 toolbar plus the data-parts", async () => {
    mount(<UdcDataView collection="messages" />);
    await screen.findByTestId("search-input");
    expect(screen.queryByTestId("toolbar-after-search")).toBeNull();
    expect(part("toolbar-after-search")).toBeNull();
    const toolbar = screen.getByTestId("toolbar");
    expect(Array.from(toolbar.children, (c) => c.getAttribute("data-part"))).toEqual([
      "toolbar-search",
      "toolbar-filters",
      "toolbar-info",
    ]);
  });

  it("is not drawn with chrome.toolbar: false", async () => {
    const onCount = vi.fn();
    mount(
      <UdcDataView
        collection="messages"
        chrome={{ toolbar: false }}
        toolbarAfterSearch={<span>after</span>}
        onCount={onCount}
      />,
    );
    await waitFor(() => expect(onCount).toHaveBeenCalled());
    expect(screen.queryByTestId("toolbar-after-search")).toBeNull();
    expect(screen.queryByText("after")).toBeNull();
  });
});

// O1 (TCK35NTT3Q): the groups after the search share one wrapping row. A host's slot is as wide
// as its content and never wider than the row; a filter group with nothing in it is not drawn,
// so it costs the row no gap; the info group keeps its place at the row's end.
describe("O1: the toolbar's groups at narrow widths", () => {
  const part = (name: string) => document.querySelector(`[data-part="${name}"]`);
  const parts = () =>
    Array.from(screen.getByTestId("toolbar").children, (c) => c.getAttribute("data-part"));

  it("draws no toolbar-filters without the chips and the filter builder", async () => {
    mount(
      <UdcDataView
        collection="messages"
        chrome={{ chips: false, filterBuilder: false }}
        toolbarAfterSearch={<button type="button">Filter</button>}
      />,
    );
    await screen.findByTestId("row-count");
    expect(part("toolbar-filters")).toBeNull();
    expect(parts()).toEqual(["toolbar-search", "toolbar-after-search", "toolbar-info"]);
  });

  it("draws the group with the Filter button alone when the chips are off", async () => {
    mount(<UdcDataView collection="messages" chrome={{ chips: false }} />);
    await screen.findByTestId("fb-open");
    expect(screen.queryByTestId("chip-read")).toBeNull();
    expect(part("toolbar-filters")).toContainElement(screen.getByTestId("fb-open"));
  });

  it("draws the group with the chips alone when the filter builder is off", async () => {
    mount(<UdcDataView collection="messages" chrome={{ filterBuilder: false }} />);
    await screen.findByTestId("chip-read");
    expect(screen.queryByTestId("fb-open")).toBeNull();
    expect(part("toolbar-filters")).toContainElement(screen.getByTestId("chip-read"));
  });

  it("gives every host slot flex: 0 1 auto, no min-width and at most the row's width", async () => {
    mount(
      <UdcDataView
        collection="messages"
        toolbarStart={<span>start</span>}
        toolbarAfterSearch={<span>after</span>}
        toolbarBeforePaging={<span>before</span>}
        toolbarEnd={<span>end</span>}
      />,
    );
    await screen.findByTestId("search-input");
    for (const name of [
      "toolbar-start",
      "toolbar-after-search",
      "toolbar-before-paging",
      "toolbar-end",
    ]) {
      const slot = part(name);
      expect(slot, name).not.toBeNull();
      expect(slot, name).toHaveClass("udc:flex-initial", "udc:min-w-0", "udc:max-w-full");
      expect(slot, name).not.toHaveClass("udc:flex-1", "udc:grow", "udc:w-full");
    }
    // The info group stays at the end of whichever row it stands on.
    expect(part("toolbar-info")).toHaveClass("udc:ml-auto");
  });
});

describe("J3: the search box's debounce and accessible name", () => {
  const type = (value: string) =>
    fireEvent.change(screen.getByTestId("search-input"), { target: { value } });

  it("waits 300 ms by default", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount(<UdcDataView collection="messages" />);
      await screen.findByTestId("search-input");
      type("Inv");
      act(() => void vi.advanceTimersByTime(299));
      expect(lastQ()).toBeNull();
      act(() => void vi.advanceTimersByTime(1));
      expect(lastQ()).toBe("Inv");
    } finally {
      vi.useRealTimers();
    }
  });

  it("searchDebounceMs={0} sends every keystroke at once", async () => {
    mount(<UdcDataView collection="messages" searchDebounceMs={0} />);
    await screen.findByTestId("search-input");
    type("I");
    expect(lastQ()).toBe("I");
    type("In");
    expect(lastQ()).toBe("In");
    await waitFor(() => expect(screen.getByTestId("row-count")).toHaveAttribute("data-total", "3"));
  });

  it("reads the view's search.debounce_ms; the host's prop wins over it", async () => {
    const view0 = withView({ search: { fields: ["subject"], debounce_ms: 0 } });
    const first = mount(<UdcDataView collection="messages" />, { describe: view0 });
    await screen.findByTestId("search-input");
    type("Lu");
    expect(lastQ()).toBe("Lu");
    first.unmount();
    at("/");

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mount(<UdcDataView collection="messages" searchDebounceMs={1000} />, { describe: view0 });
      await screen.findByTestId("search-input");
      type("Of");
      act(() => void vi.advanceTimersByTime(999));
      expect(lastQ()).toBeNull();
      act(() => void vi.advanceTimersByTime(1));
      expect(lastQ()).toBe("Of");
    } finally {
      vi.useRealTimers();
    }
  });

  it("names the input APP.SEARCH, or the collection's SEARCH_LABEL when it has one", async () => {
    const first = mount(<UdcDataView collection="messages" />);
    expect(await screen.findByRole("searchbox", { name: "Search" })).toBeInTheDocument();
    first.unmount();

    mount(<UdcDataView collection="messages" />, {
      messages: {
        TBL_MESSAGES: {
          SEARCH_LABEL: { en: "Search the mailbox" },
          SEARCH_PLACEHOLDER: { en: "Subject…" },
        },
      },
    });
    const input = await screen.findByRole("searchbox", { name: "Search the mailbox" });
    expect(input).toHaveAttribute("placeholder", "Subject…");
  });
});
