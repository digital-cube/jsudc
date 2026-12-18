// The chart renderer and the window control (spec 2026-11-30 §5.1, §5.4, §7.8, §8.4; React Native
// 15/19) over the fake server: the phone's chart.cy.ts. metrics as a line chart over a time window
// (the 24h default and its `between` on ts, two series on the left axis and one on the right, 7d
// and the legend, the host chip and the read-out of the last sample, Asia/Tokyo and a restart that
// keeps the zone and the preset, the table tab under the same window and the button that drops
// it, a custom range); repos as a pie with "Other"; quakes as bars over the 7d window; an area
// stack, a category axis, the states. The clock is frozen at metrics' last sample, as the web
// spec's `cy.clock`.
import type { FilterNode, Row } from "@jsudc/core";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { UdcDataView } from "../../src";
import { chartRenderer } from "../../src/chart";
import { windowStorageKey } from "../../src/data-view/chartWindow";
import { createRendererRegistry } from "../../src/renderers/types";
import { tableRenderer } from "../../src/table";
import { describeOf, fakeServer, renderServer } from "./backend";
import { lists, memoryStorage } from "./harness";

const RENDERERS = createRendererRegistry(chartRenderer, tableRenderer);
const BG = "Europe/Belgrade";
const TOKYO = "Asia/Tokyo";
const NOW = Date.parse("2026-10-27T11:00:00Z");
const MIN = 60_000;
const DAYS = 8;

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW);
});
afterEach(() => jest.restoreAllMocks());

/** The `between` on `field` inside a filter, if any. */
function betweenOf(node: FilterNode | undefined, field: string): unknown {
  if (!node) return undefined;
  if ("and" in node) {
    for (const n of node.and) {
      const found = betweenOf(n, field);
      if (found) return found;
    }
    return undefined;
  }
  if ("field" in node && node.field === field && node.op === "between") return node.value;
  return undefined;
}

type Server = ReturnType<typeof fakeServer>;

/** The window the last list of `collection` that carried one asked for. */
function lastWindow(server: Server, collection: string, field: string): unknown {
  return lists(server.calls)
    .filter((b) => b.collection === collection)
    .map((b) => betweenOf(b.filter as FilterNode | undefined, field))
    .filter(Boolean)
    .at(-1);
}

const summary = () => String(screen.getByTestId("chart-summary").props.accessibilityLabel);
const windowText = () =>
  String(screen.getByTestId("chart-window-summary").props.accessibilityLabel);
const checked = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked;
const ticks = () => {
  const s = summary();
  return (/x axis ([^;]*)/.exec(s)?.[1] ?? "").split(", ");
};

/** The tab's frame, as a layout reports it: a phone's 412 × 700 dp. */
async function layout(width = 412, height = 700) {
  const tab = await screen.findByTestId("chart-tab", {}, { timeout: 15_000 });
  await fireEvent(tab, "layout", { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

// --- metrics -----------------------------------------------------------------------------------

/** Three hosts, a sample every 15 minutes for DAYS days up to NOW. */
function metricRows(): Row[] {
  const rows: Row[] = [];
  const n = DAYS * 96;
  for (let i = 0; i <= n; i++) {
    const ts = NOW - (n - i) * 15 * MIN;
    ["web-1", "web-2", "db-1"].forEach((host, h) => {
      rows.push({
        __meta: { id: `${host}-${i}`, version: 1 },
        ts: new Date(ts).toISOString(),
        host,
        cpu: 20 + ((i * 7 + h * 13) % 60) + 0.25,
        mem: 40 + ((i * 3 + h * 5) % 30),
        load: 0.5 + ((i + h) % 10) / 7,
      });
    });
  }
  return rows;
}
const METRICS = metricRows();
const TOTAL = METRICS.length.toLocaleString("en");

const metricsView = (chart: Record<string, unknown> = {}) =>
  describeOf(
    "metrics",
    {
      ts: { type: "datetime" },
      host: { type: "string" },
      cpu: { type: "decimal" },
      mem: { type: "decimal" },
      load: { type: "decimal" },
    },
    {
      available_renderers: ["chart", "table"],
      default_renderer: "chart",
      chart_options: {
        type: "line",
        x_field: "ts",
        series: [
          { field: "cpu", axis: "left" },
          { field: "mem", axis: "left" },
          { field: "load", axis: "right", color: "var(--chart-7)" },
        ],
        window: { field: "ts", presets: ["1h", "6h", "24h", "7d"], default: "24h" },
        y_axis: { left: { baseline: "zero", format: "percent" }, right: { baseline: "data" } },
        empty_label: "No samples in this window",
        ...chart,
      },
      columns: [
        { field: "ts", transform: "date_format:DD.MM.YYYY HH:mm" },
        { field: "host" },
        { field: "cpu", render: "number_format", render_options: { decimals: 1 } },
        { field: "mem", render: "number_format", render_options: { decimals: 1 } },
        { field: "load", render: "number_format", render_options: { decimals: 2 } },
      ],
      filters: [{ field: "host", kind: "select", options: ["web-1", "web-2", "db-1"] }],
    },
  );

function metricsServer(rows = METRICS, chart: Record<string, unknown> = {}) {
  return fakeServer({ metrics: { rows, describe: metricsView(chart) } });
}

async function openMetrics(
  server = metricsServer(),
  {
    zone = BG,
    storage = memoryStorage({ "udc-tz": zone }),
    initialParams,
  }: {
    zone?: string;
    storage?: ReturnType<typeof memoryStorage>;
    initialParams?: Record<string, string>;
  } = {},
) {
  const r = await renderServer(
    <UdcDataView collection="metrics" initialParams={initialParams} />,
    server,
    { renderers: RENDERERS, storage },
  );
  await screen.findByTestId("chart-summary", {}, { timeout: 15_000 });
  await layout();
  return { ...r, server, storage };
}

describe("metrics: a line chart over a time window", () => {
  it("opens on 24h: two lines on the left axis, one on the right, a between on ts", async () => {
    const { server } = await openMetrics();
    expect(checked("tab-chart")).toBe(true);
    expect(checked("chart-win-24h")).toBe(true);
    expect(lastWindow(server, "metrics", "ts")).toEqual([
      "2026-10-26T12:00:00.000+01:00",
      "2026-10-27T12:00:00.000+01:00",
    ]);
    expect(windowText()).toBe(
      "24h; ts between 2026-10-26T12:00:00.000+01:00 and 2026-10-27T12:00:00.000+01:00; Europe/Belgrade",
    );
    await waitFor(() => expect(summary()).toMatch(/^line chart, 97 points; /));
    expect(summary()).toMatch(/cpu on the left axis: 97 points, last [\d.]+;/i);
    expect(summary()).toMatch(/mem on the left axis: 97 points/i);
    expect(summary()).toMatch(/load on the right axis: 97 points/i);
    expect(summary()).toMatch(/left axis 0% to \d+%/);
    expect(screen.getAllByTestId(/^chart-line-/)).toHaveLength(3);
    expect(screen.getByTestId("chart-legend-load").props.accessibilityState.checked).toBe(true);
    // The count says the window against the filter without it.
    expect(await screen.findByText(`291 points in window of ${TOTAL}`)).toBeTruthy();
    // 282 dp of plot: 6-hour steps on Belgrade's clock, midnight as the day.
    expect(ticks()).toEqual(["12:00", "18:00", "Oct 27", "06:00", "12:00"]);
  });

  it("7d changes the request and the axis, and down-samples to the plot; the legend hides a series", async () => {
    const { server } = await openMetrics();
    await waitFor(() => expect(summary()).toMatch(/97 points/));
    await fireEvent.press(screen.getByTestId("chart-win-7d"));
    await waitFor(() =>
      expect(lastWindow(server, "metrics", "ts")).toEqual([
        "2026-10-21T00:00:00.000+02:00",
        "2026-10-27T23:59:59.999+01:00",
      ]),
    );
    await waitFor(() => expect(ticks()).toEqual(["Oct 21", "Oct 23", "Oct 25", "Oct 27"]));
    // 7 days of samples every 15 minutes are 650 instants: bucketed to at most one per 2 dp.
    const points = Number(/line chart, (\d+) points/.exec(summary())?.[1]);
    expect(points).toBeGreaterThan(60);
    expect(points).toBeLessThanOrEqual(141);
    expect(checked("chart-win-7d")).toBe(true);
    await fireEvent.press(screen.getByTestId("chart-legend-mem"));
    expect(screen.getByTestId("chart-legend-mem").props.accessibilityState.checked).toBe(false);
    expect(summary()).toMatch(/mem on the left axis: hidden/i);
    expect(screen.getAllByTestId(/^chart-line-/)).toHaveLength(2);
    expect(screen.queryByTestId("chart-line-mem")).toBeNull();
    await fireEvent.press(screen.getByTestId("chart-legend-mem"));
    expect(screen.getAllByTestId(/^chart-line-/)).toHaveLength(3);
  });

  it("the host = db-1 chip leaves db-1's values: the read-out shows its last sample", async () => {
    const { server } = await openMetrics();
    await fireEvent.press(screen.getByTestId("filters-chip"));
    await fireEvent.press(screen.getByTestId("filter-toggle-host"));
    await fireEvent.press(screen.getByTestId("chip-option-db-1"));
    await waitFor(() =>
      expect(screen.getByTestId("chip-apply").props.accessibilityState?.disabled).toBeFalsy(),
    );
    await fireEvent.press(screen.getByTestId("chip-apply"));
    // The rows ask for the chip and the window; the "of M" count asks for the chip alone.
    await waitFor(() => {
      const withHost = server.calls
        .filter(
          (c) => c.action === "list" && (JSON.stringify(c.body.filter) ?? "").includes('"db-1"'),
        )
        .map((c) => betweenOf(c.body.filter as FilterNode, "ts"));
      expect(withHost).toContainEqual([
        "2026-10-26T12:00:00.000+01:00",
        "2026-10-27T12:00:00.000+01:00",
      ]);
      expect(withHost).toContain(undefined);
    });
    await waitFor(() => expect(summary()).toMatch(/^line chart, 97 points/));
    const last = METRICS.filter((r) => r.host === "db-1").at(-1) as Row;
    // A press at the plot's right edge reads the last point.
    await fireEvent(screen.getByTestId("chart-plot"), "responderGrant", {
      nativeEvent: { locationX: 412, locationY: 80 },
    });
    expect(screen.getByTestId("chart-readout-x").props.accessibilityLabel).toBe("27.10.2026 12:00");
    expect(String(screen.getByTestId("chart-readout-cpu").props.accessibilityLabel)).toMatch(
      new RegExp(`^cpu ${(last.cpu as number).toFixed(1)}$`, "i"),
    );
    expect(String(screen.getByTestId("chart-readout-load").props.accessibilityLabel)).toMatch(
      new RegExp(` ${(last.load as number).toFixed(2)}$`),
    );
    // One host: a point is one row, nothing merged.
    expect(screen.queryByText(/rows/)).toBeNull();
    // The summary's last values are the same sample.
    expect(summary()).toContain(`last ${(last.cpu as number).toFixed(1)}`);
    // A drag moves it; the × hides it.
    await fireEvent(screen.getByTestId("chart-plot"), "responderMove", {
      nativeEvent: { locationX: 60, locationY: 80 },
    });
    expect(screen.getByTestId("chart-readout-x").props.accessibilityLabel).not.toBe(
      "27.10.2026 12:00",
    );
    await fireEvent.press(screen.getByTestId("chart-readout-close"));
    expect(screen.queryByTestId("chart-readout")).toBeNull();
  });

  it("Asia/Tokyo moves the window and the ticks; a restart keeps the zone and the preset", async () => {
    const storage = memoryStorage({ "udc-tz": TOKYO });
    const first = await openMetrics(metricsServer(), { storage });
    await fireEvent.press(screen.getByTestId("chart-win-6h"));
    await waitFor(() =>
      expect(lastWindow(first.server, "metrics", "ts")).toEqual([
        "2026-10-27T14:00:00.000+09:00",
        "2026-10-27T20:00:00.000+09:00",
      ]),
    );
    await waitFor(() =>
      expect(ticks()).toEqual(["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"]),
    );
    // The 7d window: here the zone moves the instants, not only their offset.
    await fireEvent.press(screen.getByTestId("chart-win-7d"));
    await waitFor(() =>
      expect(lastWindow(first.server, "metrics", "ts")).toEqual([
        "2026-10-21T00:00:00.000+09:00",
        "2026-10-27T23:59:59.999+09:00",
      ]),
    );
    expect(storage.data.get(windowStorageKey("metrics"))).toBe("win=7d");
    await first.unmount();

    // A restart: a new screen with nothing in its parameters, the same storage.
    const again = await openMetrics(metricsServer(), { storage });
    expect(checked("chart-win-7d")).toBe(true);
    expect(windowText()).toBe(
      "7d; ts between 2026-10-21T00:00:00.000+09:00 and 2026-10-27T23:59:59.999+09:00; Asia/Tokyo",
    );
    expect(lastWindow(again.server, "metrics", "ts")).toEqual([
      "2026-10-21T00:00:00.000+09:00",
      "2026-10-27T23:59:59.999+09:00",
    ]);
  });

  it("the table tab shows the same window, and drops it", async () => {
    const { server } = await openMetrics(metricsServer(), { initialParams: { win: "6h" } });
    expect(lastWindow(server, "metrics", "ts")).toEqual([
      "2026-10-27T06:00:00.000+01:00",
      "2026-10-27T12:00:00.000+01:00",
    ]);
    expect(screen.queryByTestId("chart-win-clear")).toBeNull();
    await fireEvent.press(screen.getByTestId("tab-table"));
    // The window came along: its control stays, with a button to drop it.
    expect(await screen.findByText(/^Showing \d+ of 75$/, {}, { timeout: 15_000 })).toBeTruthy();
    expect(checked("chart-win-6h")).toBe(true);
    const table = lists(server.calls)
      .filter((b) => b.collection === "metrics")
      .at(-1);
    expect(betweenOf(table?.filter as FilterNode, "ts")).toEqual([
      "2026-10-27T06:00:00.000+01:00",
      "2026-10-27T12:00:00.000+01:00",
    ]);
    await fireEvent.press(screen.getByTestId("chart-win-clear"));
    expect(await screen.findByText(new RegExp(`of ${TOTAL}$`))).toBeTruthy();
    expect(screen.queryByTestId("chart-window")).toBeNull();
  });

  it("a remembered window applies on every tab until it is dropped", async () => {
    const storage = memoryStorage({ "udc-tz": BG, [windowStorageKey("metrics")]: "win=6h" });
    const r = await renderServer(
      <UdcDataView collection="metrics" initialParams={{ tab: "table" }} />,
      metricsServer(),
      { renderers: RENDERERS, storage },
    );
    expect(await screen.findByText(/^Showing \d+ of 75$/, {}, { timeout: 15_000 })).toBeTruthy();
    expect(checked("chart-win-6h")).toBe(true);
    await fireEvent.press(screen.getByTestId("chart-win-clear"));
    await waitFor(() => expect(storage.data.get(windowStorageKey("metrics"))).toBe(""));
    await r.unmount();
    await renderServer(
      <UdcDataView collection="metrics" initialParams={{ tab: "table" }} />,
      metricsServer(),
      { renderers: RENDERERS, storage },
    );
    expect(await screen.findByText(new RegExp(`of ${TOTAL}$`))).toBeTruthy();
    expect(screen.queryByTestId("chart-window")).toBeNull();
  });

  it("Custom keeps the window's instants as from / to wall times on the platform pickers", async () => {
    const { server } = await openMetrics();
    await fireEvent.press(screen.getByTestId("chart-win-custom"));
    expect(checked("chart-win-custom")).toBe(true);
    expect(screen.getByTestId("chart-custom").props.accessibilityLabel).toBe(
      "From 2026-10-26T12:00 to 2026-10-27T12:00",
    );
    expect(screen.getByTestId("chart-from")).toBeTruthy();
    expect(screen.getByTestId("chart-to")).toBeTruthy();
    // `to` takes the whole minute it names.
    await waitFor(() =>
      expect(lastWindow(server, "metrics", "ts")).toEqual([
        "2026-10-26T12:00:00.000+01:00",
        "2026-10-27T12:00:59.999+01:00",
      ]),
    );
    expect(windowText()).toMatch(/^custom; ts between /);
  });

  it("a window without rows is the empty state with the view's empty_label", async () => {
    const old = METRICS.filter((r) => Date.parse(String(r.ts)) < NOW - 3 * 86_400_000);
    await renderServer(<UdcDataView collection="metrics" />, metricsServer(old), {
      renderers: RENDERERS,
      storage: memoryStorage({ "udc-tz": BG }),
    });
    await layout();
    expect(await screen.findByText("No samples in this window")).toBeTruthy();
    expect(screen.getByTestId("chart-window")).toBeTruthy();
  });

  it("an area stack and a single series without a legend", async () => {
    await openMetrics(
      metricsServer(METRICS, {
        type: "area",
        series: [
          { field: "cpu", stack: "all" },
          { field: "mem", stack: "all" },
        ],
      }),
    );
    await waitFor(() => expect(screen.getAllByTestId(/^chart-area-/)).toHaveLength(2));
    expect(summary()).toMatch(/^area chart, 97 points/);
    expect(screen.getByTestId("chart-legend")).toBeTruthy();
  });

  it("one series: no legend (the tab and the axis name it)", async () => {
    await openMetrics(metricsServer(METRICS, { series: [{ field: "cpu" }], y_axis: {} }));
    await waitFor(() => expect(summary()).toMatch(/97 points/));
    expect(screen.queryByTestId("chart-legend")).toBeNull();
  });
});

// --- repos ------------------------------------------------------------------------------------

describe("repos: a pie of stars", () => {
  const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({
    __meta: { id: `r${i}`, version: 1 },
    name: i === 0 ? "opencon-backend" : `repo-${String(i).padStart(2, "0")}`,
    stargazers_count: 500 - i * 17,
    language: i % 2 ? "TypeScript" : "Python",
  }));
  const server = () =>
    fakeServer({
      repos: {
        rows,
        describe: describeOf(
          "repos",
          {
            name: { type: "string" },
            stargazers_count: { type: "integer" },
            language: { type: "string" },
          },
          {
            available_renderers: ["table", "chart"],
            default_renderer: "table",
            chart_options: {
              type: "pie",
              category_field: "name",
              value_field: "stargazers_count",
              max_slices: 10,
            },
            columns: [{ field: "name" }, { field: "stargazers_count", render: "number_format" }],
          },
        ),
      },
    });

  it("shows at most ten slices plus Other; a tap reads a slice", async () => {
    await renderServer(
      <UdcDataView collection="repos" initialParams={{ tab: "chart" }} />,
      server(),
      {
        renderers: RENDERERS,
      },
    );
    await layout();
    await waitFor(() => expect(summary()).toMatch(/^pie, 11 slices; opencon-backend 500; /));
    expect(summary()).toMatch(/; Other [\d,]+$/);
    expect(screen.getAllByTestId("chart-arc")).toHaveLength(11);
    expect(screen.getByTestId("chart-slice-0").props.accessibilityLabel).toMatch(
      /^opencon-backend /,
    );
    expect(screen.getByTestId("chart-slice-10").props.accessibilityLabel).toMatch(/^Other /);
    // No window: no control, the count is the rows'.
    expect(screen.queryByTestId("chart-window")).toBeNull();
    // A tap on the slice at 12 o'clock (the largest), then on Other's legend row.
    await fireEvent(screen.getByTestId("chart-plot"), "responderGrant", {
      nativeEvent: { locationX: 380 / 2 + 4, locationY: 20 },
    });
    expect(screen.getByTestId("chart-readout-x").props.children).toBe("opencon-backend");
    await fireEvent.press(screen.getByTestId("chart-slice-10"));
    expect(screen.getByTestId("chart-readout-x").props.children).toBe("Other");
    expect(screen.getByText("15 more, folded")).toBeTruthy();
  });
});

// --- quakes -----------------------------------------------------------------------------------

describe("quakes: bars over the week", () => {
  const rows: Row[] = Array.from({ length: 40 }, (_, i) => ({
    __meta: { id: `q${i}`, version: 1 },
    time: new Date(NOW - i * 5.3 * 3_600_000).toISOString(),
    mag: 4.5 + (i % 9) * 0.35,
    place: `place ${i}`,
  }));
  // Inside 2026-10-21T00:00+02:00 … 2026-10-27T23:59:59.999+01:00.
  const inWeek = rows.filter(
    (r) => Date.parse(String(r.time)) >= Date.parse("2026-10-21T00:00:00+02:00"),
  ).length;

  it("asks for the 7d window on time and draws one bar per quake in it, framed on the magnitudes", async () => {
    const server = fakeServer({
      quakes: {
        rows,
        describe: describeOf(
          "quakes",
          { time: { type: "datetime" }, mag: { type: "decimal" }, place: { type: "string" } },
          {
            available_renderers: ["table", "chart"],
            default_renderer: "table",
            chart_options: {
              type: "bar",
              x_field: "time",
              series: [{ field: "mag", agg: "max" }],
              y_axis: { left: { baseline: "data" } },
              window: { field: "time", presets: ["24h", "7d", "30d"], default: "7d" },
            },
            columns: [{ field: "mag", render: "number_format", render_options: { decimals: 1 } }],
          },
        ),
      },
    });
    await renderServer(
      <UdcDataView collection="quakes" initialParams={{ tab: "chart" }} />,
      server,
      {
        renderers: RENDERERS,
        storage: memoryStorage({ "udc-tz": BG }),
      },
    );
    await layout();
    await waitFor(() =>
      expect(lastWindow(server, "quakes", "time")).toEqual([
        "2026-10-21T00:00:00.000+02:00",
        "2026-10-27T23:59:59.999+01:00",
      ]),
    );
    expect(inWeek).toBeGreaterThan(10);
    await waitFor(() => expect(summary()).toMatch(new RegExp(`^bar chart, ${inWeek} points`)));
    expect(screen.getAllByTestId("chart-bar-mag")).toHaveLength(inWeek);
    expect(await screen.findByText(`${inWeek} points in window of 40`)).toBeTruthy();
    expect(ticks()).toEqual(["Oct 21", "Oct 23", "Oct 25", "Oct 27"]);
    // Framed on the magnitudes (M4.5+), not on zero.
    expect(summary()).toMatch(/left axis 4(\.\d+)? to /);
  });
});

// --- M15: the bar options the web draws ---------------------------------------------------------

describe("faults: M15's bar options", () => {
  it("accepts orientation, value_labels and table_toggle, draws vertical bars in sort order", async () => {
    const rows: Row[] = [
      ["Software", 3],
      ["Electrical", 15],
      ["Hydraulics", 7],
      ["Sensors", 5],
    ].map(([category, faults], i) => ({ __meta: { id: `f${i}`, version: 1 }, category, faults }));
    const server = fakeServer({
      faults: {
        rows,
        describe: describeOf(
          "faults",
          { category: { type: "string" }, faults: { type: "integer" } },
          {
            available_renderers: ["chart", "table"],
            default_renderer: "chart",
            chart_options: {
              type: "bar",
              x_field: "category",
              series: [{ field: "faults", agg: "sum" }],
              orientation: "horizontal",
              sort: "desc",
              value_labels: true,
              table_toggle: true,
            },
          },
        ),
      },
    });
    await renderServer(
      <UdcDataView
        collection="faults"
        initialParams={{ tab: "chart" }}
        chartView="table"
        onChartViewChange={() => {}}
      />,
      server,
      { renderers: RENDERERS },
    );
    await layout();
    await waitFor(() => expect(summary()).toMatch(/^bar chart, 4 points/));
    expect(screen.getAllByTestId("chart-bar-faults")).toHaveLength(4);
    // The sort is the shared model's; the bars stand up and carry no labels, no switch is drawn.
    expect(ticks()).toEqual(["Electrical", "Hydraulics", "Sensors", "Software"]);
    expect(screen.queryByTestId("chart-view")).toBeNull();
  });
});

describe("the states", () => {
  it("a view without chart_options says so", async () => {
    // A describe the schema would refuse (chart without chart_options), as a host renderer's
    // registry might still hand it over.
    const describe = describeOf("plain", { a: { type: "string" } }, {});
    Object.assign(describe.view, {
      available_renderers: ["chart", "table"],
      default_renderer: "chart",
    });
    const server = fakeServer({ plain: { rows: [], describe } });
    await renderServer(<UdcDataView collection="plain" />, server, { renderers: RENDERERS });
    expect(await screen.findByTestId("chart-missing")).toBeTruthy();
    expect(screen.getByText("This view has no chart_options.")).toBeTruthy();
  });
});
