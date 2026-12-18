// M15: horizontal bars, value labels, the sort, and the chart's data as a table.
import {
  type ChartOptionsInput,
  ChartOptionsSchema,
  type DescribeResponse,
  type Row,
  SchemaDocSchema,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { RENDERERS } from "../src/all";
import { ChartRenderer, ChartTable, ChartView } from "../src/chart/ChartRenderer";
import {
  cartesianData,
  cartesianTable,
  horizontalHeight,
  INK_DARK,
  INK_LIGHT,
  insideInk,
  isHorizontal,
  parseCssLength,
  pieTable,
  sortPoints,
  textWidth,
  truncateLabel,
  valueLabelPlacement,
} from "../src/chart/model";
import { TooltipProvider } from "../src/components/ui/tooltip";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcReactRouterUrlState } from "../src/react-router";
import type { RendererProps } from "../src/renderers/types";
import type { UdcCollectionResult } from "../src/udc/hooks";
import { createUdcQueryClient, UdcProvider } from "../src/udc/provider";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const schema = SchemaDocSchema.parse({
  version: "v1",
  fields: {
    week: { type: "date" },
    category: { type: "string" },
    faults: { type: "integer" },
    downtime_h: { type: "decimal" },
  },
});

/** Two weeks of faults per category: summed, Electrical 15, Hydraulics 7, Sensors 7, Software 3. */
const faultRows: Row[] = [
  ["Software", 1, 2],
  ["Electrical", 5, 7],
  ["Hydraulics", 4, 3],
  ["Sensors", 3, 4],
  ["Electrical", 10, 6.5],
  ["Software", 2, 1],
  ["Hydraulics", 3, 2],
  ["Sensors", 4, 0.5],
].map(([category, faults, downtime_h], i) =>
  row(`f${i}`, 1, {
    week: i < 4 ? "2026-12-07" : "2026-12-14",
    category,
    faults,
    downtime_h,
  }),
);

const bars: ChartOptionsInput = {
  type: "bar",
  x_field: "category",
  series: [{ field: "faults", agg: "sum" }],
  orientation: "horizontal",
  sort: "desc",
  value_labels: true,
  table_toggle: true,
};

function describeOf(chart: ChartOptionsInput): DescribeResponse {
  return {
    collection: "faults",
    capabilities: {
      mutate: false,
      subscribe: false,
      total_count: true,
      schema_edit: false,
      config_edit: false,
      reindex: false,
      tree_reparent: false,
      source_yaml: false,
      supported_filter_ops: [],
    },
    schema,
    view: ViewConfigSchema.parse({ available_renderers: ["chart", "table"], chart_options: chart }),
    filterable: { fields: [] },
    source_kind: "postgres_jsonb",
  };
}

const optsOf = (chart: ChartOptionsInput) => ChartOptionsSchema.parse(chart);

describe("the model", () => {
  it("sorts the categories by their total, ties in the order they first appear", () => {
    const order = (sort: "none" | "desc" | "asc") =>
      cartesianData(faultRows, optsOf({ ...bars, sort }), "category", 600).points.map((p) => p.__x);
    expect(order("none")).toEqual(["Software", "Electrical", "Hydraulics", "Sensors"]);
    expect(order("desc")).toEqual(["Electrical", "Hydraulics", "Sensors", "Software"]);
    expect(order("asc")).toEqual(["Software", "Hydraulics", "Sensors", "Electrical"]);
  });

  it("sorts by the total over every series; a missing value counts 0", () => {
    const opts = optsOf({
      ...bars,
      orientation: "vertical",
      series: [{ field: "a" }, { field: "b" }],
    });
    const pts = [
      { __x: "x", a: 1, b: 9 },
      { __x: "y", a: 5, b: null },
      { __x: "z", a: 4, b: 4 },
    ];
    expect(sortPoints(pts, opts).map((p) => p.__x)).toEqual(["x", "z", "y"]);
    expect(sortPoints(pts, { ...opts, sort: "none" })).toBe(pts);
  });

  it("lays bars sideways only for a bar chart over categories", () => {
    expect(isHorizontal(optsOf(bars), "category")).toBe(true);
    expect(isHorizontal(optsOf(bars), "time")).toBe(false);
    expect(isHorizontal(optsOf({ ...bars, orientation: "vertical" }), "category")).toBe(false);
    // A horizontal chart grows so every category gets 28 px.
    expect(horizontalHeight(360, 4, 46)).toBe(360);
    expect(horizontalHeight(360, 20, 46)).toBe(20 * 28 + 46);
  });

  it("puts a label after the bar's end, inside it when that leaves the plot, else nowhere", () => {
    // 40 px of label: 44 px past the end are enough.
    expect(valueLabelPlacement(100, 44, 40)).toBe("outside");
    expect(valueLabelPlacement(100, 43, 40)).toBe("inside");
    // Inside needs the label and a gap on both sides.
    expect(valueLabelPlacement(48, 10, 40)).toBe("inside");
    expect(valueLabelPlacement(47, 10, 40)).toBe("none");
  });

  it("cuts a long category with an ellipsis, and measures text the same in a test", () => {
    expect(textWidth("1,234", 11)).toBe(33);
    expect(truncateLabel("Sensors", 100)).toBe("Sensors");
    const cut = truncateLabel("Hydraulics and pneumatics of the press line", 100);
    expect(cut.endsWith("…")).toBe(true);
    expect(textWidth(cut)).toBeLessThanOrEqual(100);
  });

  it("reads the category width token in px or rem", () => {
    expect(parseCssLength("140px")).toBe(140);
    expect(parseCssLength(" 7.5rem ", 16)).toBe(120);
    expect(parseCssLength("10")).toBe(10);
    expect(parseCssLength("")).toBeNull();
    expect(parseCssLength("calc(2rem + 4px)")).toBeNull();
  });

  it("writes a label inside a bar in white or near-black by the bar's colour", () => {
    expect(insideInk("var(--chart-4)")).toBe("var(--chart-4-ink, #ffffff)");
    expect(insideInk("#eda100")).toBe(INK_DARK);
    expect(insideInk("#6250d6")).toBe(INK_LIGHT);
    expect(insideInk("rebeccapurple")).toBe(INK_LIGHT);
  });

  it("a cartesian table: the x, then each series in its axis format and the locale", () => {
    const opts = optsOf({
      ...bars,
      orientation: "vertical",
      series: [{ field: "faults", agg: "sum" }, { field: "share" }],
      y_axis: { left: { format: "percent" } },
    });
    const t = cartesianTable(
      [
        { __x: "Electrical", __count: 2, faults: 1200, share: null },
        { __x: "", __count: 1, faults: 3.5, share: 2 },
      ],
      opts,
      { x: "Category", series: (s) => s.field },
      (x) => String(x),
      "de-DE",
    );
    expect(t.columns).toEqual([
      { key: "__x", label: "Category", numeric: false },
      { key: "faults", label: "faults", numeric: true },
      { key: "share", label: "share", numeric: true },
    ]);
    expect(t.rows.map((r) => r.cells.map((c) => c.text.replace(/\s/g, " ")))).toEqual([
      ["Electrical", "1.200 %", "—"],
      ["—", "3,5 %", "2 %"],
    ]);
    expect(t.rows[0]?.cells[1]?.value).toBe(1200);
  });

  it("a pie's table: each slice, its value and its share, Other last", () => {
    const t = pieTable(
      [
        { category: "a", value: 3, count: 1 },
        { category: "", value: 1, count: 4, other: true },
      ],
      { category: "Repo", value: "Stars", share: "Share", other: "Other" },
      "en-US",
    );
    expect(t.rows.map((r) => r.cells.map((c) => c.text))).toEqual([
      ["a", "3", "75%"],
      ["Other", "1", "25%"],
    ]);
  });
});

function renderView(chart: ChartOptionsInput, rows: Row[] = faultRows) {
  const d = describeOf(chart);
  const opts = d.view.chart_options;
  if (!opts) throw new Error("chart_options");
  return render(
    <UdcI18nProvider>
      <ChartView collection="faults" describe={d} rows={rows} opts={opts} />
    </UdcI18nProvider>,
  );
}

describe("<ChartView> with horizontal bars", () => {
  it("draws the categories down the left, largest first, each value at its bar's end", () => {
    renderView(bars);
    const chart = screen.getByTestId("chart");
    expect(chart).toHaveAttribute("data-orientation", "horizontal");
    expect(chart).toHaveAttribute("data-sort", "desc");
    expect(chart).toHaveAttribute("data-categories", "Electrical|Hydraulics|Sensors|Software");
    expect(chart).toHaveAttribute("data-left-domain", "0,15");
    expect(screen.getAllByTestId("chart-category-tick").map((t) => t.textContent)).toEqual([
      "Electrical",
      "Hydraulics",
      "Sensors",
      "Software",
    ]);
    const labels = screen.getAllByTestId("chart-value-label");
    expect(labels.map((l) => l.textContent)).toEqual(["15", "7", "7", "3"]);
    // 15 ends on the axis' last tick: no room after it, so it stands inside its bar.
    expect(labels[0]).toHaveAttribute("data-placement", "inside");
    expect(labels[0]).toHaveAttribute("fill", "var(--chart-1-ink, #ffffff)");
    expect(labels[0]).toHaveAttribute("text-anchor", "end");
    expect(labels[3]).toHaveAttribute("data-placement", "outside");
    expect(labels[3]).toHaveAttribute("fill", "var(--foreground)");
    expect(labels[3]).toHaveAttribute("text-anchor", "start");
  });

  it("cuts a long category name and keeps the whole one as its title", () => {
    const long = "Hydraulics and pneumatics of the press line";
    renderView(bars, [
      row("a", 1, { category: long, faults: 4 }),
      row("b", 1, { category: "Sensors", faults: 2 }),
    ]);
    const tick = screen.getAllByTestId("chart-category-tick")[0] as unknown as SVGTextElement;
    expect(tick).toHaveAttribute("data-cut", "true");
    expect(tick.querySelector("title")?.textContent).toBe(long);
    expect(tick.textContent).toMatch(/…$/);
  });

  it("writes vertical bars' values above them when value_labels is on, none without", () => {
    renderView({ ...bars, orientation: "vertical" });
    expect(screen.getByTestId("chart")).toHaveAttribute("data-orientation", "vertical");
    const labels = screen.getAllByTestId("chart-value-label");
    expect(labels.map((l) => l.textContent)).toEqual(["15", "7", "7", "3"]);
    expect(labels[3]).toHaveAttribute("data-placement", "outside");
    expect(labels[3]).toHaveAttribute("text-anchor", "middle");
  });

  it("draws no value labels without value_labels", () => {
    renderView({ ...bars, value_labels: false });
    expect(screen.queryByTestId("chart-value-label")).toBeNull();
  });
});

describe("<ChartTable>", () => {
  it("is a semantic table of the same values the bars draw, in the same order and format", () => {
    const d = describeOf({ ...bars, y_axis: { left: { format: "number_format" } } });
    const opts = d.view.chart_options;
    if (!opts) throw new Error("chart_options");
    render(
      <UdcI18nProvider>
        <ChartTable collection="faults" describe={d} rows={faultRows} opts={opts} />
      </UdcI18nProvider>,
    );
    const table = screen.getByRole("table", { name: "Faults by Category" });
    const headers = within(table).getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent)).toEqual(["Category", "Faults"]);
    expect(headers[1]).toHaveAttribute("scope", "col");
    const rows = within(table).getAllByTestId("chart-table-row");
    expect(rows.map((r) => r.dataset.key)).toEqual([
      "Electrical",
      "Hydraulics",
      "Sensors",
      "Software",
    ]);
    expect(within(rows[0] as HTMLElement).getByRole("rowheader")).toHaveTextContent("Electrical");
    expect(screen.getAllByTestId("chart-table-cell").map((c) => c.textContent)).toEqual([
      "15",
      "7",
      "7",
      "3",
    ]);
  });

  it("lists a pie's slices with their share", () => {
    const d = describeOf({ type: "pie", category_field: "category", value_field: "faults" });
    const opts = d.view.chart_options;
    if (!opts) throw new Error("chart_options");
    render(
      <UdcI18nProvider>
        <ChartTable collection="faults" describe={d} rows={faultRows} opts={opts} />
      </UdcI18nProvider>,
    );
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Category",
      "Faults",
      "Share",
    ]);
    expect(screen.getAllByTestId("chart-table-row")[0]?.textContent).toBe("Electrical1546.9%");
  });
});

/** The chart tab as the data view draws it, over a mocked `list`. */
function renderTab(chart: ChartOptionsInput, extra: Partial<RendererProps> = {}) {
  const mock = mockUdcFetch({ list: () => ({ ok: listOf(faultRows) }) });
  const client = new UdcClient({ httpUrl: "http://api", fetch: mock.fetch });
  const props: RendererProps = {
    collection: "faults",
    describe: describeOf(chart),
    data: {} as UdcCollectionResult,
    filter: undefined,
    baseFilter: undefined,
    search: "",
    sort: [],
    onSort: () => {},
    mode: "infinite",
    page: 1,
    limit: 50,
    onPage: () => {},
    filtered: false,
    onClearFilters: () => {},
    resetKey: "",
    onCount: () => {},
    ...extra,
  };
  const tree = (p: RendererProps) => (
    <UdcI18nProvider>
      <UdcProvider client={client} renderers={RENDERERS}>
        <QueryClientProvider client={createUdcQueryClient()}>
          <TooltipProvider>
            <MemoryRouter initialEntries={["/udc/faults?tab=chart"]}>
              <UdcReactRouterUrlState>
                <ChartRenderer {...p} />
              </UdcReactRouterUrlState>
            </MemoryRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </UdcProvider>
    </UdcI18nProvider>
  );
  const r = render(tree(props));
  return {
    ...r,
    rerenderWith: (more: Partial<RendererProps>) => r.rerender(tree({ ...props, ...more })),
  };
}

describe("the Chart · Table switch", () => {
  it("shows with table_toggle and flips between the bars and the table", async () => {
    const onChartViewChange = vi.fn();
    renderTab(bars, { onChartViewChange });
    await screen.findByTestId("chart");
    const tab = screen.getByTestId("chart-tab");
    expect(tab).toHaveAttribute("data-view", "chart");
    const group = screen.getByRole("radiogroup", { name: "Show as chart or table" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["Chart", "Table"]);
    const labels = screen.getAllByTestId("chart-value-label").map((l) => l.textContent);
    fireEvent.click(screen.getByTestId("chart-view-table"));
    expect(onChartViewChange).toHaveBeenCalledWith("table");
    expect(tab).toHaveAttribute("data-view", "table");
    expect(screen.queryByTestId("chart")).toBeNull();
    // The table's numbers are the labels' numbers.
    expect(screen.getAllByTestId("chart-table-cell").map((c) => c.textContent)).toEqual(labels);
    fireEvent.click(screen.getByTestId("chart-view-chart"));
    expect(await screen.findByTestId("chart")).toBeInTheDocument();
  });

  it("has no switch without table_toggle", async () => {
    renderTab({ ...bars, table_toggle: false });
    await screen.findByTestId("chart");
    expect(screen.queryByTestId("chart-view")).toBeNull();
  });

  it("follows the host's chartView: a flip only reports, the host decides", async () => {
    const onChartViewChange = vi.fn();
    const r = renderTab(bars, { chartView: "table", onChartViewChange });
    await screen.findByTestId("chart-table");
    fireEvent.click(screen.getByTestId("chart-view-chart"));
    expect(onChartViewChange).toHaveBeenCalledWith("chart");
    expect(screen.getByTestId("chart-tab")).toHaveAttribute("data-view", "table");
    r.rerenderWith({ chartView: "chart", onChartViewChange });
    expect(await screen.findByTestId("chart")).toBeInTheDocument();
  });

  it("shows the host's table without the switch when table_toggle is off", async () => {
    renderTab({ ...bars, table_toggle: false }, { chartView: "table" });
    await screen.findByTestId("chart-table");
    expect(screen.queryByTestId("chart-view")).toBeNull();
  });
});
