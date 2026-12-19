// The table renderer (spec 2026-11-30 §5.4, §8.2) inside UdcDataView over a fake backend: the
// view's columns as headers, the pinned groups, widths against the measured pane (a `fill`
// column, `hide_below`, the pinned share), `row_height`, the cells through CellValue with the
// row's tone, the header sort cycle and its indicator, both paging modes, the states.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { cardsRenderer } from "../../src/cards";
import { UdcDataView } from "../../src/data-view/UdcDataView";
import { createRendererRegistry } from "../../src/renderers/types";
import { TABLE_HEADER_HEIGHT, tableRenderer } from "../../src/table";
import { lightTheme } from "../../src/theme/themes.generated";
import { companies, describeCompanies, lists, renderWith } from "./harness";

const renderers = createRendererRegistry(cardsRenderer, tableRenderer);
const tableView = (view: Record<string, unknown> = {}) =>
  describeCompanies({ default_renderer: "table", ...view });
const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
const widthOf = (id: string) => style(id).width as number;
// FlashList's testID lands on its inner scroll view; the rows loaded are what the footer counts.
const count = () => screen.getByTestId("row-count").props.children as string;
/** A scroll of the list to its end, as a fling would leave it. */
function scrollToEnd() {
  fireEvent.scroll(screen.getByTestId("table-scroll"), {
    nativeEvent: {
      contentOffset: { x: 0, y: 100_000 },
      contentSize: { width: 400, height: 100_000 + 900 },
      layoutMeasurement: { width: 400, height: 900 },
    },
  });
}
const lastList = (calls: Parameters<typeof lists>[0]) => lists(calls).at(-1) ?? {};

// FlashList lays itself out in a deferred state update after each render, which lands outside
// RNTL's act scope under jest's fixed layout; that one warning is noise here. Every other
// console.error still prints.
const consoleError = console.error;
beforeAll(() => {
  jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("not configured to support act(")) return;
    consoleError(...args);
  });
});
afterAll(() => jest.restoreAllMocks());

async function open(view: Record<string, unknown> = {}, opts = {}) {
  const r = await renderWith(<UdcDataView collection="companies" />, {
    describe: tableView(view),
    renderers,
    ...opts,
  });
  await screen.findByText("Showing 50 of 120");
  return r;
}

function measure(width: number) {
  fireEvent(screen.getByTestId("table"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height: 700 } },
  });
}

describe("the table: columns and cells", () => {
  it("draws the view's columns as headers in order, the pinned ones in the left group", async () => {
    await open();
    expect(screen.getByTestId("tab-table").props.accessibilityState.checked).toBe(true);
    const header = within(screen.getByTestId("table-header"));
    const ths = header.getAllByTestId(/^th-/);
    expect(ths.map((n) => n.props.testID)).toEqual([
      "th-pib",
      "th-name",
      "th-city",
      "th-employees",
      "th-active",
    ]);
    const left = within(header.getByTestId("pinned-left"));
    expect(left.getByTestId("th-pib")).toBeTruthy();
    expect(left.queryByTestId("th-city")).toBeNull();
    expect(screen.getAllByText("Name").length).toBeGreaterThan(0);
    expect(count()).toBe("Showing 50 of 120");
    expect(screen.getAllByTestId("row").length).toBeGreaterThan(5);
    expect(style("table-header").height).toBe(TABLE_HEADER_HEIGHT);
  });

  it("cells through CellValue: the transform, number_format, check_x, the row's muted tone, a column's bg over the whole cell", async () => {
    await open({
      columns: [
        { field: "pib", pin: "left" },
        { field: "name", transform: "titlecase", color: "info", bg: "info" },
        { field: "employees", render: "number_format", align: "right" },
        { field: "active", render: "bool", render_options: { style: "check_x" } },
      ],
    });
    const first = within(screen.getAllByTestId("row")[0] as never);
    // Row 1 is inactive (every fourth): muted text.
    const pibText = within(first.getByTestId("cell-pib")).getByText("100000000");
    expect(StyleSheet.flatten(pibText.props.style).color).toBe(lightTheme.colors.semMuted);
    expect(screen.getAllByText("Company 001").length).toBe(1);
    const name = first.getByTestId("cell-name");
    expect(StyleSheet.flatten(name.props.style).backgroundColor).toBe(lightTheme.colors.semInfoBg);
    expect(screen.getAllByTestId("bool-false").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("bool-true").length).toBeGreaterThan(0);
  });

  it("cell_color tints one cell by its row's data, over the column's bg (N10)", async () => {
    await open({
      columns: [
        { field: "pib", pin: "left" },
        {
          field: "name",
          bg: "info",
          cell_color: {
            field: "active",
            rules: [{ value: false, bg: "warning", color: "warning" }],
          },
        },
        { field: "city" },
      ],
    });
    const rows = screen.getAllByTestId("row");
    // Row 1 is inactive (every fourth), row 2 active.
    const first = within(rows[0] as never);
    const second = within(rows[1] as never);
    const bg = (cell: ReturnType<typeof within>, id: string) =>
      StyleSheet.flatten(cell.getByTestId(id).props.style).backgroundColor;
    expect(bg(first, "cell-name")).toBe(lightTheme.colors.semWarningBg);
    expect(bg(second, "cell-name")).toBe(lightTheme.colors.semInfoBg);
    expect(bg(first, "cell-city")).toBeUndefined();
    const text = within(first.getByTestId("cell-name")).getByText(/company 001/i);
    expect(StyleSheet.flatten(text.props.style).color).toBe(lightTheme.colors.semWarning);
  });

  /** The companies' describe with `name` a required field. */
  const requiredName = (view: Record<string, unknown>) => {
    const d = tableView(view);
    const fields = d.schema.fields;
    return {
      ...d,
      schema: { ...d.schema, fields: { ...fields, name: { ...fields.name, required: true } } },
    } as typeof d;
  };
  const header = () => within(screen.getByTestId("table-header"));

  it("a required field's header label is followed by the `*` by default (M6)", async () => {
    await open({}, { describe: requiredName({}) });
    expect(header().getAllByTestId("required-marker")).toHaveLength(1);
    expect(within(header().getByTestId("th-name")).getByTestId("required-marker")).toBeTruthy();
  });

  it("required_markers: false on the view leaves the `*` out of the header (M6)", async () => {
    await open({}, { describe: requiredName({ required_markers: false }) });
    expect(header().getByTestId("th-name")).toBeTruthy();
    expect(header().queryByTestId("required-marker")).toBeNull();
  });

  it("row_height is the row's height in dp; the default is a touch target", async () => {
    await open({ row_height: 34 });
    expect(StyleSheet.flatten(screen.getAllByTestId("row")[0]?.props.style).height).toBe(34);
  });
});

describe("the table: widths against the pane", () => {
  const columns = [
    { field: "pib", pin: "left", width: 110 },
    { field: "name", pin: "left", width: 320 },
    { field: "city", width: "fill", min_width: 120 },
    { field: "employees", width: 100, hide_below: 600 },
  ];

  it("a phone (411 dp): hide_below drops employees, the pinned pair fits 60 %, fill takes the rest", async () => {
    await open({ columns });
    measure(411);
    await waitFor(() => expect(screen.queryByTestId("th-employees")).toBeNull());
    expect(widthOf("th-pib")).toBe(110);
    expect(widthOf("th-name")).toBe(136);
    expect(widthOf("th-city")).toBe(411 - 110 - 136);
  });

  it("a tablet (800 dp): every column, the pinned at their widths, fill takes the rest", async () => {
    await open({ columns });
    measure(800);
    await screen.findByTestId("th-employees");
    expect(widthOf("th-pib")).toBe(110);
    expect(widthOf("th-name")).toBe(320);
    expect(widthOf("th-city")).toBe(800 - 110 - 320 - 100);
    expect(widthOf("th-employees")).toBe(100);
  });

  it("a narrow pane: fill keeps its min_width and the table is wider than the pane", async () => {
    await open({
      columns: columns.map((c) => (c.field === "city" ? { ...c, min_width: 200 } : c)),
    });
    measure(320);
    // 192 dp for the pinned pair (60 %): name gives way to pib's width, then both to 96.
    await waitFor(() => expect(widthOf("th-name")).toBe(96));
    expect(widthOf("th-pib")).toBe(96);
    expect(widthOf("th-city")).toBe(200);
    const row = screen.getAllByTestId("row")[0];
    expect(StyleSheet.flatten(row?.props.style).width).toBeGreaterThan(320);
    // Something to scroll: the shadow edge of the pinned group is drawn.
    expect(screen.getByTestId("table-edge-left")).toBeTruthy();
  });
});

describe("the table: sort from the headers", () => {
  it("a tap cycles asc → desc → none; the indicator follows; desc shows the maximum first", async () => {
    const r = await open();
    expect(screen.queryByTestId("sort-asc-employees")).toBeNull();
    await fireEvent.press(screen.getByTestId("sort-employees"));
    await waitFor(() =>
      expect(lastList(r.backend.calls).sort).toEqual([{ field: "employees", dir: "asc" }]),
    );
    await screen.findByTestId("sort-asc-employees");
    await fireEvent.press(screen.getByTestId("sort-employees"));
    await waitFor(() =>
      expect(lastList(r.backend.calls).sort).toEqual([{ field: "employees", dir: "desc" }]),
    );
    await screen.findByTestId("sort-desc-employees");
    const max = Math.max(...companies().map((c) => c.employees as number));
    await waitFor(() => {
      const first = within(screen.getAllByTestId("row")[0] as never);
      expect(
        within(first.getByTestId("cell-employees")).getByText(max.toLocaleString("en-US")),
      ).toBeTruthy();
    });
    await fireEvent.press(screen.getByTestId("sort-employees"));
    await waitFor(() => expect(lastList(r.backend.calls).sort ?? []).toEqual([]));
    expect(screen.queryByTestId("sort-desc-employees")).toBeNull();
  });

  it("a header tap replaces a multi-sort; the keys show their order", async () => {
    await renderWith(
      <UdcDataView collection="companies" initialParams={{ sort: "city:asc,employees:desc" }} />,
      {
        describe: tableView(),
        renderers,
      },
    );
    await screen.findByText("Showing 50 of 120");
    expect(screen.getByTestId("sort-asc-city")).toBeTruthy();
    expect(screen.getByTestId("sort-desc-employees")).toBeTruthy();
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByTestId("sort-name"));
    await screen.findByTestId("sort-asc-name");
    expect(screen.queryByTestId("sort-asc-city")).toBeNull();
  });

  it("non-sortable headers are plain: sortable: false, a json field, a field the source does not sort", async () => {
    const describe = tableView({
      columns: [
        { field: "pib", pin: "left", sortable: false },
        { field: "name" },
        { field: "city" },
        { field: "history", render: "sparkline" },
      ],
    });
    (describe as { sortable?: unknown }).sortable = { fields: ["pib", "name", "history"] };
    await renderWith(<UdcDataView collection="companies" />, { describe, renderers });
    await screen.findByText("Showing 50 of 120");
    expect(screen.getByTestId("th-pib")).toBeTruthy();
    expect(screen.queryByTestId("sort-pib")).toBeNull();
    expect(screen.getByTestId("sort-name")).toBeTruthy();
    expect(screen.queryByTestId("sort-city")).toBeNull();
    expect(screen.queryByTestId("sort-history")).toBeNull();
  });
});

describe("the table: paging and states", () => {
  it("infinite: the end of the list loads the next page; all loaded is said", async () => {
    await open();
    expect(count()).toBe("Showing 50 of 120");
    // FlashList asks again as soon as the new rows leave the end in reach (jest's fixed layout).
    await act(async () => scrollToEnd());
    await waitFor(() => expect(count()).not.toBe("Showing 50 of 120"));
    await act(async () => scrollToEnd());
    await waitFor(() => expect(count()).toBe("Showing 120 of 120"));
    expect(screen.getByText("All 120 rows loaded")).toBeTruthy();
  });

  it("pages: the pager's page is the table's rows", async () => {
    const r = await renderWith(
      <UdcDataView collection="companies" initialParams={{ mode: "pages", p: "3" }} />,
      { describe: tableView(), renderers },
    );
    await screen.findByText("Page 3 of 3");
    await waitFor(() => expect(count()).toBe("Showing 20 of 120"));
    expect(lastList(r.backend.calls).page).toMatchObject({ offset: 100, limit: 50 });
  });

  it("pull to refresh refetches", async () => {
    const r = await open();
    const before = lists(r.backend.calls).length;
    await act(async () => {
      screen.getByTestId("table-scroll").props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(lists(r.backend.calls).length).toBeGreaterThan(before));
  });

  it("skeleton rows with the header while the first page loads", async () => {
    await renderWith(<UdcDataView collection="companies" />, {
      describe: tableView(),
      renderers,
      delayMs: 200,
    });
    await screen.findAllByTestId("skeleton-row");
    expect(screen.getByTestId("table-header")).toBeTruthy();
    await screen.findByText("Showing 50 of 120");
    expect(screen.queryByTestId("skeleton-row")).toBeNull();
  });

  it("empty and error: the shell's states", async () => {
    await renderWith(<UdcDataView collection="companies" />, {
      describe: tableView(),
      renderers,
      rows: [],
    });
    await screen.findByTestId("empty");
    await renderWith(<UdcDataView collection="companies" />, {
      describe: tableView(),
      renderers,
      fail: new Error("boom"),
    });
    await screen.findByTestId("load-error");
    expect(screen.getByTestId("retry")).toBeTruthy();
  });
});
