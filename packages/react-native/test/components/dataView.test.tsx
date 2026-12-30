// UdcDataView (spec 2026-11-30 §5.1, §7.5, §8.1) over a fake backend: the header and the "⋯"
// menu, the tabs, the debounced search, the quick-filter sheet (select, range, bool) and its
// chips, the sort sheet, both paging modes and the remembered choice, the count, the states, the
// memory URL state with `initialParams` and `defaultRenderer`, and the chrome flags.
import { UdcError, UNAUTHENTICATED_REASON } from "@jsudc/core";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Pressable, StyleSheet, Text } from "react-native";
import { cardColumns, cardsRenderer } from "../../src/cards";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { createRendererRegistry } from "../../src/renderers/types";
import { darkTheme, lightTheme } from "../../src/theme/themes.generated";
import { companies, describeCompanies, lists, memoryStorage, renderWith } from "./harness";

const count = () => screen.getByTestId("row-count").props.children as string;
// The cards are a FlashList: its testID lands on the inner scroll view, without `data`; under
// jest's layout it draws every card it was given.
const cardsShown = () => screen.queryAllByTestId("card").length;
const lastList = (calls: Parameters<typeof lists>[0]) => lists(calls).at(-1) ?? {};

async function ready() {
  await screen.findByText("Showing 50 of 120");
}

describe("UdcDataView: frame and tabs", () => {
  it("draws the title, the tabs (an unregistered renderer disabled, its reason on tap) and 50 cards", async () => {
    await renderWith(<UdcDataView collection="companies" />);
    await ready();
    expect(screen.getByTestId("data-view-title")).toBeTruthy();
    expect(screen.getByText(/^companies$/i)).toBeTruthy();
    expect(screen.getByTestId("tab-cards").props.accessibilityState).toMatchObject({
      checked: true,
    });
    const table = screen.getByTestId("tab-table");
    expect(table.props.accessibilityState).toMatchObject({ disabled: true, checked: false });
    await fireEvent.press(table);
    expect(await screen.findByText("The table view is not available yet")).toBeTruthy();
    expect(screen.getByTestId("tab-cards").props.accessibilityState.checked).toBe(true);
    expect(cardsShown()).toBe(50);
  });

  it("chrome: embedded draws no header and no tabs; toolbar: false drops search, chips and count", async () => {
    await renderWith(<UdcDataView collection="companies" chrome="embedded" />);
    await ready();
    expect(screen.queryByTestId("data-view-title")).toBeNull();
    expect(screen.queryByTestId("tab")).toBeNull();
    expect(screen.getByTestId("search-input")).toBeTruthy();
    await renderWith(<UdcDataView collection="companies" chrome={{ toolbar: false }} />);
    await screen.findByTestId("cards-scroll");
    expect(screen.queryByTestId("search-input")).toBeNull();
    expect(screen.queryByTestId("filters-chip")).toBeNull();
    expect(screen.queryByTestId("row-count")).toBeNull();
  });

  it("chrome: bare (N12) is embedded with no toolbar: no header, no tabs, no search, the rows", async () => {
    await renderWith(<UdcDataView collection="companies" chrome="bare" />);
    // The scroll box is there before the rows: wait for the rows (bare has no count to wait for).
    await waitFor(() => expect(cardsShown()).toBeGreaterThan(0));
    expect(screen.queryByTestId("data-view-title")).toBeNull();
    expect(screen.queryByTestId("tab")).toBeNull();
    expect(screen.queryByTestId("search-input")).toBeNull();
    expect(screen.queryByTestId("row-count")).toBeNull();
  });

  it('accepts and ignores height="fit" and chrome.footerPlacement (O2, web only)', async () => {
    await renderWith(
      <UdcDataView collection="companies" height="fit" chrome={{ footerPlacement: "pinned" }} />,
    );
    await ready();
    expect(screen.getByTestId("data-view-title")).toBeTruthy();
    expect(cardsShown()).toBe(50);
  });

  it('accepts and ignores chrome.footerPlacement "after-rows" and pager.afterRows (P1, web only)', async () => {
    await renderWith(
      <UdcDataView
        collection="companies"
        chrome={{ footerPlacement: "after-rows", pager: { afterRows: "center" } }}
      />,
    );
    await ready();
    expect(screen.getByTestId("data-view-title")).toBeTruthy();
    expect(cardsShown()).toBe(50);
  });

  it("defaultRenderer opens a view whose default is another tab on it; initialParams seed the state", async () => {
    const reg = createRendererRegistry(cardsRenderer, {
      ...cardsRenderer,
      name: "table",
      labelKey: "TAB_TABLE",
    });
    const describe = describeCompanies({ default_renderer: "table" });
    await renderWith(<UdcDataView collection="companies" defaultRenderer="cards" />, {
      describe,
      renderers: reg,
    });
    await ready();
    expect(screen.getByTestId("tab-cards").props.accessibilityState.checked).toBe(true);
    const r = await renderWith(
      <UdcDataView collection="companies" initialParams={{ tab: "table", q: "Beograd" }} />,
      { describe, renderers: reg },
    );
    await screen.findByText("Showing 40 of 40");
    expect(screen.getByTestId("tab-table").props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId("search-input").props.value).toBe("Beograd");
    expect(JSON.stringify(lastList(r.backend.calls).filter)).toContain("Beograd");
  });

  it("follows the theme: the dark background in the dark scheme", async () => {
    await renderWith(<UdcDataView collection="companies" />, { scheme: "dark" });
    await ready();
    const bg = StyleSheet.flatten(screen.getByTestId("data-view").props.style).backgroundColor;
    expect(bg).toBe(darkTheme.colors.background);
    expect(bg).not.toBe(lightTheme.colors.background);
  });

  it("speaks the locale: Serbian and German chrome", async () => {
    await renderWith(<UdcDataView collection="companies" />, { locale: "sr" });
    await screen.findByText("Prikazano 50 od 120");
    await renderWith(<UdcDataView collection="companies" />, { locale: "de" });
    await screen.findByText("50 von 120 angezeigt");
    expect(screen.getByTestId("filters-chip")).toBeTruthy();
    expect(screen.getByText("Filter")).toBeTruthy();
  });
});

describe("UdcDataView: search", () => {
  it("sends the text 300 ms after the last keystroke, and the count follows", async () => {
    const r = await renderWith(<UdcDataView collection="companies" />);
    await ready();
    const before = lists(r.backend.calls).length;
    await fireEvent.changeText(screen.getByTestId("search-input"), "Beo");
    await fireEvent.changeText(screen.getByTestId("search-input"), "Beograd");
    expect(lists(r.backend.calls)).toHaveLength(before);
    await screen.findByText("Showing 40 of 40");
    const searched = lists(r.backend.calls).slice(before);
    expect(searched).toHaveLength(1);
    expect(JSON.stringify(searched[0]?.filter)).toContain('"value":"Beograd"');
    expect(cardsShown()).toBe(40);
  });
});

describe("UdcDataView: J1 onCount, J3 search debounce and label (0.19.0)", () => {
  it("searchDebounceMs={0} sends every keystroke at once", async () => {
    const r = await renderWith(<UdcDataView collection="companies" searchDebounceMs={0} />);
    await ready();
    const before = lists(r.backend.calls).length;
    await fireEvent.changeText(screen.getByTestId("search-input"), "Beo");
    await waitFor(() => expect(lists(r.backend.calls).length).toBeGreaterThan(before));
    expect(JSON.stringify(lastList(r.backend.calls).filter)).toContain('"value":"Beo"');
    await screen.findByText("Showing 40 of 40");
  });

  it("reads the view's search.debounce_ms", async () => {
    const describe = describeCompanies({ search: { fields: ["city"], debounce_ms: 0 } });
    const r = await renderWith(<UdcDataView collection="companies" />, { describe });
    await ready();
    const before = lists(r.backend.calls).length;
    await fireEvent.changeText(screen.getByTestId("search-input"), "Niš");
    await waitFor(() => expect(lists(r.backend.calls).length).toBeGreaterThan(before));
    expect(JSON.stringify(lastList(r.backend.calls).filter)).toContain('"value":"Niš"');
  });

  it("names the field with the collection's SEARCH_LABEL, else APP.SEARCH", async () => {
    await renderWith(<UdcDataView collection="companies" />);
    await ready();
    expect(screen.getByTestId("search-input").props.accessibilityLabel).toBe("Search");
    await renderWith(<UdcDataView collection="companies" />, {
      messages: { TBL_COMPANIES: { SEARCH_LABEL: { en: "Search companies" } } },
    });
    await ready();
    expect(screen.getByTestId("search-input").props.accessibilityLabel).toBe("Search companies");
  });

  it("onCount: the host hears the count with toolbar: false, and again after a search", async () => {
    const onCount = jest.fn();
    await renderWith(
      <UdcDataView
        collection="companies"
        chrome={{ toolbar: false }}
        onCount={onCount}
        toolbarAfterSearch="web only, ignored"
        toolbarBeforePaging="web only, ignored"
        renderCount={() => "web only, ignored"}
      />,
    );
    await waitFor(() =>
      expect(onCount).toHaveBeenCalledWith({
        total: 120,
        loaded: 50,
        filtered: false,
        unfiltered_total: null,
        mode: "infinite",
      }),
    );
    expect(onCount).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("row-count")).toBeNull();

    const onSearchCount = jest.fn();
    await renderWith(
      <UdcDataView collection="companies" searchDebounceMs={0} onCount={onSearchCount} />,
    );
    await ready();
    await fireEvent.changeText(screen.getByTestId("search-input"), "Beograd");
    await waitFor(() =>
      expect(onSearchCount).toHaveBeenLastCalledWith({
        total: 40,
        loaded: 40,
        filtered: true,
        unfiltered_total: null,
        mode: "infinite",
      }),
    );
    expect(onSearchCount.mock.calls.map(([c]) => c)).toEqual([
      { total: 120, loaded: 50, filtered: false, unfiltered_total: null, mode: "infinite" },
      { total: 40, loaded: 40, filtered: true, unfiltered_total: null, mode: "infinite" },
    ]);
  });

  it("countUnfiltered (L7): the model's text and onCount carry the rows without the search", async () => {
    const onCount = jest.fn();
    await renderWith(
      <UdcDataView
        collection="companies"
        countUnfiltered
        searchDebounceMs={0}
        onCount={onCount}
        renderCount={() => "web only, ignored"}
      />,
    );
    await ready();
    await fireEvent.changeText(screen.getByTestId("search-input"), "Beograd");
    await screen.findByText("40 of 120 rows match");
    expect(screen.queryByText("web only, ignored")).toBeNull();
    expect(onCount).toHaveBeenLastCalledWith({
      total: 40,
      loaded: 40,
      filtered: true,
      unfiltered_total: 120,
      mode: "infinite",
    });
  });
});

describe("UdcDataView: the quick-filter sheet", () => {
  it("bool: Active = No filters, shows the chip, and its × clears it", async () => {
    const r = await renderWith(<UdcDataView collection="companies" />);
    await ready();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    expect(screen.getByTestId("filter-sheet")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("chip-bool-active-false"));
    // The apply button counts the draft.
    await screen.findByText("Show 30 results");
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await screen.findByText("Showing 30 of 30");
    expect(lastList(r.backend.calls).filter).toEqual({ field: "active", op: "eq", value: false });
    expect(screen.getByTestId("chip-active")).toBeTruthy();
    expect(screen.getByText("Active: No")).toBeTruthy();
    expect(screen.getByText("Filters · 1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("chip-active-remove"));
    await screen.findByText("Showing 50 of 120");
    expect(screen.queryByTestId("chip-active")).toBeNull();
  });

  it("select: a city from the checklist; range: employees between two bounds", async () => {
    const r = await renderWith(<UdcDataView collection="companies" />);
    await ready();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("filter-toggle-city"));
    await fireEvent.press(screen.getByTestId("chip-option-Beograd"));
    await fireEvent.changeText(screen.getByTestId("chip-min-employees"), "100");
    await fireEvent.changeText(screen.getByTestId("chip-max-employees"), "500");
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await waitFor(() => expect(screen.getByTestId("chip-employees")).toBeTruthy());
    const filter = JSON.stringify(lastList(r.backend.calls).filter);
    expect(filter).toContain('"field":"city","op":"in","value":["Beograd"]');
    expect(filter).toContain('"field":"employees"');
    expect(screen.getByText("City: Beograd")).toBeTruthy();
    expect(screen.getByText("Employees: 100–500")).toBeTruthy();
    // Clear in the sheet, then apply: no chips.
    await fireEvent.press(screen.getByTestId("chip-city"));
    await fireEvent.press(screen.getByTestId("chip-clear-all"));
    await fireEvent.press(screen.getByTestId("chip-apply"));
    await screen.findByText("Showing 50 of 120");
    expect(screen.queryByTestId("chip-city")).toBeNull();
  });

  it("a filter that leaves nothing: the filtered empty state, whose Clear filters brings the rows back", async () => {
    await renderWith(
      <UdcDataView collection="companies" initialParams={{ q: "nothing-matches" }} />,
    );
    await screen.findByTestId("empty-filtered");
    await fireEvent.press(screen.getByTestId("empty-clear-filters"));
    await ready();
    expect(screen.getByTestId("search-input").props.value).toBe("");
  });
});

describe("UdcDataView: the host's empty state (J9)", () => {
  const hostEmpty = (ctx: { filtered: boolean; clear: () => void }) => (
    <Pressable testID="host-empty" onPress={ctx.clear}>
      <Text testID="host-filtered">{String(ctx.filtered)}</Text>
    </Pressable>
  );

  it("emptyState draws native nodes in place of the built-in one; clear() empties the search", async () => {
    await renderWith(
      <UdcDataView
        collection="companies"
        initialParams={{ q: "nothing-matches" }}
        emptyState={hostEmpty}
      />,
    );
    await screen.findByTestId("host-empty");
    expect(screen.getByTestId("empty-host")).toBeTruthy();
    expect(screen.getByTestId("host-filtered").props.children).toBe("true");
    expect(screen.queryByTestId("empty-filtered")).toBeNull();
    await fireEvent.press(screen.getByTestId("host-empty"));
    await ready();
    expect(screen.getByTestId("search-input").props.value).toBe("");
  });

  it("filtered: ctx.filtered without a search", async () => {
    await renderWith(<UdcDataView collection="companies" filtered emptyState={hostEmpty} />, {
      rows: [],
    });
    await screen.findByTestId("host-empty");
    expect(screen.getByTestId("host-filtered").props.children).toBe("true");
  });

  it("filtered, built-in: the filtered words without Clear filters (the filter is the host's)", async () => {
    await renderWith(<UdcDataView collection="companies" filtered />, { rows: [] });
    await screen.findByTestId("empty-filtered");
    expect(screen.queryByTestId("empty-clear-filters")).toBeNull();
  });
});

describe("UdcDataView: sort", () => {
  it("a field sorts alone and cycles; + adds a second key; No sort clears", async () => {
    const r = await renderWith(<UdcDataView collection="companies" />);
    await ready();
    await fireEvent.press(screen.getByTestId("sort-chip"));
    await fireEvent.press(screen.getByTestId("sort-field-employees"));
    await waitFor(() =>
      expect(lastList(r.backend.calls).sort).toEqual([{ field: "employees", dir: "asc" }]),
    );
    await fireEvent.press(screen.getByTestId("sort-field-employees"));
    await waitFor(() =>
      expect(lastList(r.backend.calls).sort).toEqual([{ field: "employees", dir: "desc" }]),
    );
    expect(screen.getByTestId("sort-dir-employees-desc")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sort-then-city"));
    await waitFor(() =>
      expect(lastList(r.backend.calls).sort).toEqual([
        { field: "employees", dir: "desc" },
        { field: "city", dir: "asc" },
      ]),
    );
    expect(screen.getByText(/^employees ↓ \+1$/i)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sort-clear"));
    await waitFor(() => expect(lastList(r.backend.calls).sort ?? []).toEqual([]));
  });
});

describe("UdcDataView: paging", () => {
  it("pagesPageSize (N6): 10 rows a page in pages mode, page_size_default in infinite, each kept across a switch", async () => {
    const onCount = jest.fn();
    const r = await renderWith(
      <UdcDataView
        collection="companies"
        pagingMode="pages"
        pagesPageSize={10}
        onCount={onCount}
      />,
    );
    await screen.findByTestId("pager");
    await waitFor(() => expect(cardsShown()).toBe(10));
    expect(lastList(r.backend.calls).page).toEqual({ limit: 10, offset: 0 });
    expect(screen.getByTestId("pager-status").props.children).toBe("Page 1 of 12");
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ total: 120, loaded: 10, mode: "pages" }),
      ),
    );

    await fireEvent.press(screen.getByTestId("view-menu-button"));
    await fireEvent.press(screen.getByTestId("view-menu-infinite"));
    await waitFor(() => expect(cardsShown()).toBe(50));
    expect(screen.queryByTestId("pager")).toBeNull();
    expect(lastList(r.backend.calls).page).toEqual({ limit: 50 });
    await waitFor(() =>
      expect(onCount).toHaveBeenLastCalledWith(
        expect.objectContaining({ total: 120, loaded: 50, mode: "infinite" }),
      ),
    );

    await fireEvent.press(screen.getByTestId("view-menu-button"));
    await fireEvent.press(screen.getByTestId("view-menu-pages"));
    await screen.findByTestId("pager");
    await waitFor(() => expect(cardsShown()).toBe(10));
    expect(screen.getByTestId("pager-status").props.children).toBe("Page 1 of 12");
  });

  it("pages mode from the ⋯ menu: the pager, page 3, the choice remembered per collection", async () => {
    const storage = memoryStorage();
    const r = await renderWith(<UdcDataView collection="companies" />, { storage });
    await ready();
    expect(screen.queryByTestId("pager")).toBeNull();
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    await fireEvent.press(screen.getByTestId("view-menu-pages"));
    await screen.findByTestId("pager");
    expect(storage.data.get("udc:paging:companies")).toBe("pages");
    expect(screen.getByTestId("pager-status").props.children).toBe("Page 1 of 3");
    await fireEvent.press(screen.getByTestId("pager-page-3"));
    await waitFor(() =>
      expect(screen.getByTestId("pager-status").props.children).toBe("Page 3 of 3"),
    );
    await waitFor(() => expect(cardsShown()).toBe(20));
    expect(lastList(r.backend.calls).page).toMatchObject({ offset: 100, limit: 50 });
    expect(count()).toBe("Showing 20 of 120");

    // A new view of the collection opens in pages mode.
    await renderWith(<UdcDataView collection="companies" />, { storage });
    await screen.findByTestId("pager");
  });

  it("chrome.pager: window, ends and status are honoured", async () => {
    await renderWith(
      <UdcDataView
        collection="companies"
        pagingMode="pages"
        chrome={{ pager: { ends: false, status: false, window: { all: 3 } } }}
      />,
    );
    await screen.findByTestId("pager");
    // 120 rows, 50 a page: 3 pages, every one shown with `all: 3`.
    for (const p of [1, 2, 3]) expect(screen.getByTestId(`pager-page-${p}`)).toBeTruthy();
    expect(screen.queryByTestId("pager-first")).toBeNull();
    expect(screen.queryByTestId("pager-last")).toBeNull();
    expect(screen.queryByTestId("pager-status")).toBeNull();
    expect(screen.getByTestId("pager-prev")).toBeTruthy();
  });

  it("infinite mode loads the next page at the end of the list and says when all are in", async () => {
    await renderWith(<UdcDataView collection="companies" />);
    await ready();
    const list = screen.getByTestId("cards-scroll");
    await act(async () => {
      list.props.onEndReached();
    });
    await waitFor(() => expect(cardsShown()).toBe(100));
    expect(count()).toBe("Showing 100 of 120");
    await act(async () => {
      screen.getByTestId("cards-scroll").props.onEndReached();
    });
    // The rows loaded, as the count says: FlashList draws the first 100 of them (its draw distance
    // under jest's fixed layout), not all 120.
    await waitFor(() => expect(count()).toBe("Showing 120 of 120"));
    expect(screen.getByText("All 120 rows loaded")).toBeTruthy();
  });

  it("pull to refresh refetches the list", async () => {
    const r = await renderWith(<UdcDataView collection="companies" />);
    await ready();
    const before = lists(r.backend.calls).length;
    await act(async () => {
      screen.getByTestId("cards-scroll").props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(lists(r.backend.calls).length).toBeGreaterThan(before));
  });

  it("a cursor-only source stays infinite: no paging mode in the menu", async () => {
    const describe = describeCompanies({ pagination: "pages" });
    (describe.capabilities as { paging?: string[] }).paging = ["cursor"];
    await renderWith(<UdcDataView collection="companies" />, { describe });
    await ready();
    await fireEvent.press(screen.getByTestId("view-menu-button"));
    expect(screen.queryByTestId("view-menu-pages")).toBeNull();
    expect(screen.getByTestId("view-menu-clear-filters")).toBeTruthy();
    expect(screen.queryByTestId("pager")).toBeNull();
  });
});

describe("UdcDataView: states", () => {
  it("skeleton cards while the first page loads", async () => {
    await renderWith(<UdcDataView collection="companies" />, { delayMs: 200 });
    await screen.findAllByTestId("skeleton-card");
    await ready();
    expect(screen.queryByTestId("skeleton-card")).toBeNull();
  });

  it("an empty collection: the plain empty state", async () => {
    await renderWith(<UdcDataView collection="companies" />, { rows: [] });
    await screen.findByTestId("empty");
    expect(screen.queryByTestId("empty-clear-filters")).toBeNull();
  });

  it("a failed list: the message and Retry", async () => {
    await renderWith(<UdcDataView collection="companies" />, { fail: new Error("boom") });
    await screen.findByTestId("load-error");
    expect(screen.getByText("boom")).toBeTruthy();
    expect(screen.getByTestId("retry")).toBeTruthy();
  });

  it("signed out: the session state, no Retry", async () => {
    await renderWith(<UdcDataView collection="companies" />, {
      fail: new UdcError("forbidden", "sign in", { reason: UNAUTHENTICATED_REASON }),
    });
    await screen.findByTestId("signed-out");
    expect(screen.queryByTestId("retry")).toBeNull();
  });

  it("no renderer registered for the tab", async () => {
    await renderWith(<UdcDataView collection="companies" />, {
      renderers: createRendererRegistry(),
    });
    await screen.findByTestId("no-renderer");
  });
});

describe("the cards", () => {
  it("one column under 600 dp, then as many as the size's minimum width allows", () => {
    expect(cardColumns(375, "medium")).toBe(1);
    expect(cardColumns(599, "small")).toBe(1);
    expect(cardColumns(800, "medium")).toBe(2);
    expect(cardColumns(800, "small")).toBe(3);
    expect(cardColumns(1200, "large")).toBe(3);
    expect(cardColumns(620, "large")).toBe(1);
  });

  it("title through the column's transform, the subtitle, the initials, the meta fields, the sparkline and the row_color edge", async () => {
    await renderWith(<UdcDataView collection="companies" />, { rows: companies(3) });
    await screen.findByText("Showing 3 of 3");
    const titles = screen.getAllByTestId("card-title").map((t) => t.props.children);
    expect(titles).toEqual(["Company 001", "Company 002", "Company 003"]);
    expect(screen.getAllByTestId("card-subtitle")[0]?.props.children).toContain("100000000");
    expect(screen.getAllByText("C0").length).toBe(3);
    expect(screen.getAllByTestId("card-meta-city")).toHaveLength(3);
    expect(screen.getAllByTestId("card-meta-employees")).toHaveLength(3);
    expect(screen.getAllByTestId("card-meta-active")).toHaveLength(3);
    expect(screen.getAllByTestId("card-sparkline")).toHaveLength(3);
    // c1 is inactive: the muted edge; the others have none.
    expect(screen.getAllByTestId("card-accent-muted")).toHaveLength(1);
    expect(screen.getAllByTestId("bool-false")).toHaveLength(1);
    expect(screen.getAllByTestId("bool-true")).toHaveLength(2);
  });
});
