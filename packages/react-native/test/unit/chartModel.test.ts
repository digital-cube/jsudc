// The native chart's geometry (React Native 15/19): the curves, stacks, bars, arcs and ticks the
// renderer hands react-native-svg, placed from headless' series model (`cartesianData`,
// `axisFrames`) for each chart type; and the window's parts of the package root.
import {
  type ChartOptions,
  type ChartOptionsInput,
  ChartOptionsSchema,
  foldSlices,
  type Row,
} from "@jsudc/core";
import {
  axisFrames,
  type ChartPoint,
  cartesianData,
  createMemoryUrlStateAdapter,
  setUdcStorage,
  type UdcStorage,
  windowCondition,
  windowRange,
  X_KEY,
} from "@jsudc/react/headless";
import { afterEach, describe, expect, it } from "vitest";
import {
  AXIS_WIDTH,
  arcAt,
  areaPath,
  cartesianGeometry,
  cartesianSummary,
  linePath,
  monotonePath,
  nearestIndex,
  PLOT_PAD,
  pieArcs,
  pieSummary,
  plotRect,
  runs,
  stackSpans,
} from "../../src/chart/model";
import {
  instantToPickerDate,
  pickerDateToWall,
  rememberWindow,
  wallToPickerDate,
  windowParams,
  windowStorageKey,
  windowSummary,
} from "../../src/data-view/chartWindow";

const opts = (o: ChartOptionsInput): ChartOptions => ChartOptionsSchema.parse(o);
const NONE: ReadonlySet<string> = new Set();
const BG = "Europe/Belgrade";
const TOKYO = "Asia/Tokyo";
/** metrics' seed: the last sample at noon of 2026-10-27 in Belgrade. */
const NOW = Date.parse("2026-10-27T11:00:00Z");
const MIN = 60_000;

/** Every number of an SVG path. */
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

/** metrics: three hosts, a sample every 15 minutes, cpu and mem (percent) and load. */
function metricRows(hours = 48): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i <= hours * 4; i++) {
    const ts = NOW - (hours * 4 - i) * 15 * MIN;
    ["web-1", "web-2", "db-1"].forEach((host, h) => {
      rows.push({
        __meta: { id: `${host}-${i}`, version: 1 },
        ts: new Date(ts).toISOString(),
        host,
        cpu: 20 + ((i * 7 + h * 13) % 60),
        mem: 40 + ((i * 3 + h * 5) % 30),
        load: 0.5 + ((i + h) % 10) / 5,
      });
    });
  }
  return rows;
}

const METRICS = opts({
  type: "line",
  x_field: "ts",
  series: [
    { field: "cpu", axis: "left" },
    { field: "mem", axis: "left" },
    { field: "load", axis: "right", color: "var(--chart-7)" },
  ],
  y_axis: { left: { baseline: "zero", format: "percent" }, right: { baseline: "data" } },
});

/** The 24h window ending at NOW, as the chart computes it. */
const range24h = windowRange({ kind: "preset", preset: "24h" }, NOW, BG);

function metricsGeometry(width = 440, o = METRICS, hidden = NONE, zone = BG, range = range24h) {
  const inWindow = metricRows().filter((r) => {
    const t = Date.parse(String(r.ts));
    return t >= (range[0] ?? 0) && t <= (range[1] ?? Number.POSITIVE_INFINITY);
  });
  const { points } = cartesianData(inWindow, o, "time", 600);
  const frames = axisFrames(points, o, hidden);
  const g = cartesianGeometry({
    points,
    opts: o,
    xKind: "time",
    hidden,
    frames,
    width,
    height: 300,
    range,
    timeZone: zone,
    intlLocale: "en",
  });
  return { g, points, frames };
}

describe("curves", () => {
  it("draws two points as a straight line and three as a monotone cubic", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([{ x: 0, y: 0 }])).toBe("M0,0");
    expect(
      monotonePath([
        { x: 0, y: 10 },
        { x: 10, y: 20 },
      ]),
    ).toBe("M0,10L10,20");
    const d = monotonePath([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 100 },
    ]);
    expect(d.startsWith("M0,0C")).toBe(true);
    expect(d.match(/C/g)).toHaveLength(2);
    // Monotone: no control point leaves the band of its two samples.
    const [, , ...rest] = numbers(d);
    const ys = rest.filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
  });

  it("keeps a flat run flat and continues an area's way back with L", () => {
    const flat = monotonePath([
      { x: 0, y: 5 },
      { x: 10, y: 5 },
      { x: 20, y: 5 },
    ]);
    expect(numbers(flat).filter((_, i) => i % 2 === 1)).toEqual([5, 5, 5, 5, 5, 5, 5]);
    expect(monotonePath([{ x: 3, y: 4 }], true)).toBe("L3,4");
  });

  it("breaks a line where a value is missing", () => {
    expect(runs([1, 2, null, 3, null, null, 4])).toEqual([[1, 2], [3], [4]]);
    const d = linePath([{ x: 0, y: 0 }, { x: 1, y: 1 }, null, { x: 3, y: 3 }, { x: 4, y: 4 }]);
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it("closes an area along its base, one shape per run", () => {
    const top = [{ x: 0, y: 1 }, { x: 10, y: 2 }, null, { x: 30, y: 3 }, { x: 40, y: 4 }];
    const base = top.map((p) => (p ? { x: p.x, y: 100 } : null));
    const d = areaPath(top, base);
    expect(d.match(/Z/g)).toHaveLength(2);
    expect(d).toContain("L10,100L0,100Z");
  });
});

describe("stacks", () => {
  const rows = [
    { x: "a", p: 2, q: 3, r: -1, s: 5 },
    { x: "b", p: 1, q: null, r: -2, s: 6 },
  ];
  const points = rows.map((r) => ({ [X_KEY]: r.x, ...r })) as unknown as ChartPoint[];
  const base = {
    x_field: "x",
    series: [
      { field: "p", stack: "s1" },
      { field: "q", stack: "s1" },
      { field: "r", stack: "s1" },
      { field: "s" },
    ],
  };

  it("stacks positive parts up and negative parts down; an unstacked series spans [0, v]", () => {
    const spans = stackSpans(points, opts({ ...base, type: "bar" }), NONE);
    expect(spans.get("p")).toEqual([
      [0, 2],
      [0, 1],
    ]);
    expect(spans.get("q")).toEqual([[2, 5], null]);
    expect(spans.get("r")).toEqual([
      [0, -1],
      [0, -2],
    ]);
    expect(spans.get("s")).toEqual([
      [0, 5],
      [0, 6],
    ]);
  });

  it("a line does not stack, and a hidden series takes no room", () => {
    expect(stackSpans(points, opts({ ...base, type: "line" }), NONE).get("q")).toEqual([
      [0, 3],
      null,
    ]);
    const spans = stackSpans(points, opts({ ...base, type: "area" }), new Set(["p"]));
    expect(spans.get("p")).toEqual([null, null]);
    expect(spans.get("q")).toEqual([[0, 3], null]);
  });
});

describe("line: metrics over a 24h window", () => {
  it("places the plot between the two axes and every series on its own", () => {
    const { g, points } = metricsGeometry();
    expect(points).toHaveLength(97);
    expect(g.plot).toEqual(plotRect(440, 300, ["left", "right"]));
    expect(g.plot.x).toBe(AXIS_WIDTH);
    expect(g.plot.width).toBe(440 - 2 * AXIS_WIDTH);
    expect(g.plot.height).toBe(300 - PLOT_PAD.top - PLOT_PAD.bottom);
    expect(Object.keys(g.y)).toEqual(["left", "right"]);
    expect(g.y.left?.domain[0]).toBe(0);
    // `data` frames load on its values, not on zero.
    expect(g.y.right?.domain[0]).toBeGreaterThan(0);
    expect(g.series.map((s) => [s.field, s.side, s.line.startsWith("M")])).toEqual([
      ["cpu", "left", true],
      ["mem", "left", true],
      ["load", "right", true],
    ]);
    // The window spans the plot: its first instant at the left edge, its last at the right.
    expect(g.x.xs[0]).toBeCloseTo(g.plot.x, 5);
    expect(g.x.xs.at(-1)).toBeCloseTo(g.plot.x + g.plot.width, 5);
    // A dot per point, on the series' value.
    const cpu = g.series[0];
    const last = points.at(-1) as ChartPoint;
    expect(cpu?.dots.at(-1)?.y).toBeCloseTo(g.y.left?.scale(last.cpu as number) as number, 5);
  });

  it("labels the y axes in their formats", () => {
    const { g } = metricsGeometry();
    expect(g.y.left?.ticks.map((t) => t.label)).toContain("0%");
    expect(g.y.left?.ticks.at(-1)?.label).toMatch(/^\d+%$/);
    expect(g.y.left?.ticks[0]?.at).toBeCloseTo(g.plot.y + g.plot.height, 5);
  });

  it("ticks the time axis on the zone's round wall times, as many as fit", () => {
    // 352 dp of plot: up to 7 labels, so 6-hour steps across 24 hours, midnight as the day.
    expect(metricsGeometry().g.x.ticks.map((t) => t.label)).toEqual([
      "12:00",
      "18:00",
      "Oct 27",
      "06:00",
      "12:00",
    ]);
    // A wide phone (tablet) fits the web's 3-hour steps.
    expect(metricsGeometry(600).g.x.ticks.map((t) => t.label)).toEqual([
      "12:00",
      "15:00",
      "18:00",
      "21:00",
      "Oct 27",
      "03:00",
      "06:00",
      "09:00",
      "12:00",
    ]);
    const week = windowRange({ kind: "preset", preset: "7d" }, NOW, BG);
    // Seven days and the hour the clocks went back (Oct 25): more than seven fit, so every
    // second midnight.
    expect(metricsGeometry(440, METRICS, NONE, BG, week).g.x.ticks.map((t) => t.label)).toEqual([
      "Oct 21",
      "Oct 23",
      "Oct 25",
      "Oct 27",
    ]);
    expect(metricsGeometry(600, METRICS, NONE, BG, week).g.x.ticks.map((t) => t.label)).toEqual([
      "Oct 21",
      "Oct 22",
      "Oct 23",
      "Oct 24",
      "Oct 25",
      "Oct 26",
      "Oct 27",
    ]);
    // Tokyo's 6h: the same instants, written on Tokyo's clock.
    const six = windowRange({ kind: "preset", preset: "6h" }, NOW, TOKYO);
    expect(metricsGeometry(440, METRICS, NONE, TOKYO, six).g.x.ticks.map((t) => t.label)).toEqual([
      "14:00",
      "15:00",
      "16:00",
      "17:00",
      "18:00",
      "19:00",
      "20:00",
    ]);
  });

  it("a hidden series draws nothing and leaves its axis framed on the rest", () => {
    const hidden = new Set(["mem", "load"]);
    const { g } = metricsGeometry(440, METRICS, hidden);
    expect(g.series.map((s) => s.line !== "")).toEqual([true, false, false]);
    expect(g.series[1]?.hidden).toBe(true);
    // Nothing left on the right: no right axis.
    expect(g.y.right).toBeUndefined();
  });

  it("summarises per series its name, its points and its last value, the ticks and the axes", () => {
    const { g, points } = metricsGeometry();
    const s = cartesianSummary(
      g,
      points,
      METRICS,
      new Set(["mem"]),
      (f) => f.toUpperCase(),
      (_f, v) => v.toFixed(1),
    );
    expect(s.type).toBe("line");
    expect(s.points).toBe(97);
    expect(s.series.map((x) => [x.label, x.side, x.hidden, x.points])).toEqual([
      ["CPU", "left", false, 97],
      ["MEM", "left", true, 97],
      ["LOAD", "right", false, 97],
    ]);
    const last = points.at(-1) as ChartPoint;
    expect(s.series[0]?.last).toBe((last.cpu as number).toFixed(1));
    expect(s.xTicks[0]).toBe("12:00");
    expect(s.axes.map((a) => [a.side, a.from])).toEqual([
      ["left", "0%"],
      ["right", s.axes[1]?.from],
    ]);
  });

  it("finds the point under a finger", () => {
    expect(nearestIndex([], 3)).toBe(-1);
    expect(nearestIndex([0, 10, 20, 30], 14)).toBe(1);
    expect(nearestIndex([0, 10, 20, 30], 400)).toBe(3);
    const { g } = metricsGeometry();
    expect(nearestIndex(g.x.xs, g.plot.x + g.plot.width - 1)).toBe(96);
  });
});

describe("area", () => {
  it("fills down to zero, a stack down to the series under it", () => {
    const o = opts({
      type: "area",
      x_field: "ts",
      series: [
        { field: "cpu", stack: "all" },
        { field: "mem", stack: "all" },
      ],
    });
    const { g } = metricsGeometry(440, o);
    const zero = g.y.left?.scale(0) as number;
    const [cpu, mem] = g.series;
    expect(cpu?.area.endsWith("Z")).toBe(true);
    expect(cpu?.area).toContain(`,${Math.round(zero * 100) / 100}`);
    // mem's base is cpu's top: the first point of mem's way back is cpu's last dot.
    const cpuLast = cpu?.dots.at(-1);
    expect(mem?.area).toContain(
      `L${Math.round((cpuLast?.x ?? 0) * 100) / 100},${Math.round((cpuLast?.y ?? 0) * 100) / 100}`,
    );
    // The stack is framed on its sum.
    expect(g.y.left?.domain[1]).toBeGreaterThanOrEqual(100);
  });
});

describe("bar", () => {
  const cat = (rows: Record<string, unknown>[]) => rows as Row[];

  it("a category axis: one band per category, a slot per series, a stack in one slot", () => {
    const o = opts({
      type: "bar",
      x_field: "lang",
      series: [{ field: "stars" }, { field: "forks" }, { field: "issues", stack: "s" }],
    });
    const rows = cat([
      { lang: "TS", stars: 10, forks: 4, issues: 2 },
      { lang: "Go", stars: 6, forks: 2, issues: 1 },
    ]);
    const { points } = cartesianData(rows, o, "category", 600);
    const g = cartesianGeometry({
      points,
      opts: o,
      xKind: "category",
      hidden: NONE,
      frames: axisFrames(points, o, NONE),
      width: 300,
      height: 200,
      timeZone: BG,
      intlLocale: "en",
    });
    expect(g.x.band).toBeCloseTo(g.plot.width / 2, 5);
    expect(g.x.ticks.map((t) => t.label)).toEqual(["TS", "Go"]);
    const [stars, forks, issues] = g.series;
    expect(stars?.bars).toHaveLength(2);
    // Three slots in a band, left to right; each bar inside its band.
    const b0 = stars?.bars[0];
    const f0 = forks?.bars[0];
    const i0 = issues?.bars[0];
    expect((b0?.x ?? 0) < (f0?.x ?? 0) && (f0?.x ?? 0) < (i0?.x ?? 0)).toBe(true);
    expect(b0?.x ?? 0).toBeGreaterThanOrEqual(g.plot.x);
    expect((i0?.x ?? 0) + (i0?.width ?? 0)).toBeLessThanOrEqual(g.plot.x + g.x.band);
    // From the zero line up to the value.
    const zero = g.y.left?.scale(0) as number;
    expect((b0?.y ?? 0) + (b0?.height ?? 0)).toBeCloseTo(zero, 1);
    expect(b0?.y).toBeCloseTo(g.y.left?.scale(10) as number, 1);
  });

  it("labels every k-th category when they do not fit", () => {
    const o = opts({ type: "bar", x_field: "k", series: [{ field: "v" }] });
    const rows = cat(Array.from({ length: 20 }, (_, i) => ({ k: `c${i}`, v: i + 1 })));
    const { points } = cartesianData(rows, o, "category", 600);
    const g = cartesianGeometry({
      points,
      opts: o,
      xKind: "category",
      hidden: NONE,
      frames: axisFrames(points, o, NONE),
      width: 320,
      height: 200,
      timeZone: BG,
      intlLocale: "en",
    });
    // 266 dp of plot beside the left axis: four labels, every fifth category.
    expect(g.x.ticks.map((t) => t.label)).toEqual(["c0", "c5", "c10", "c15"]);
  });

  it("a time axis: one fixed-width bar per instant, centred on it, framed on the data", () => {
    const o = opts({
      type: "bar",
      x_field: "time",
      series: [{ field: "mag", agg: "max" }],
      y_axis: { left: { baseline: "data" } },
    });
    const rows = cat(
      Array.from({ length: 30 }, (_, i) => ({
        time: new Date(NOW - i * 5 * 3_600_000).toISOString(),
        mag: 4.5 + (i % 7) * 0.3,
      })),
    );
    const week = windowRange({ kind: "preset", preset: "7d" }, NOW, BG);
    const { points } = cartesianData(rows, o, "time", 600);
    const frames = axisFrames(points, o, NONE);
    const g = cartesianGeometry({
      points,
      opts: o,
      xKind: "time",
      hidden: NONE,
      frames,
      width: 400,
      height: 240,
      range: week,
      timeZone: BG,
      intlLocale: "en",
    });
    const bars = g.series[0]?.bars ?? [];
    expect(bars).toHaveLength(30);
    expect(g.barWidth).toBeGreaterThanOrEqual(2);
    expect(g.barWidth).toBeLessThanOrEqual(8);
    bars.forEach((b) => {
      expect(b.x + b.width / 2).toBeCloseTo(g.x.xs[b.point] as number, 1);
    });
    expect(frames.left?.domain[0]).toBeGreaterThan(4);
  });
});

describe("pie", () => {
  const C = { x: 100, y: 100 };

  it("arcs clockwise from 12 o'clock, largest first, summing to the circle", () => {
    const arcs = pieArcs([3, 1], C, 80, 44);
    expect(arcs[0]?.start).toBe(0);
    expect(arcs[0]?.end).toBeCloseTo((3 / 4) * 2 * Math.PI, 9);
    expect(arcs[1]?.end).toBeCloseTo(2 * Math.PI, 9);
    // The first slice starts at the top (x = cx, y = cy − r), less its half of the pad.
    const [x0, y0] = numbers(arcs[0]?.path ?? "");
    expect(x0).toBeCloseTo(100 + 80 * Math.sin(0.01), 1);
    expect(y0).toBeLessThan(100 - 79);
    // Larger than a half: the large-arc flag.
    expect(arcs[0]?.path).toContain(" 0 1 1 ");
    expect(arcs[1]?.path).toContain(" 0 0 1 ");
  });

  it("draws one slice as a whole ring, of two halves", () => {
    const [ring] = pieArcs([5], C, 80, 44);
    expect(ring?.path.match(/M/g)).toHaveLength(2);
  });

  it("finds the slice under a finger; the hole and the outside are none", () => {
    const arcs = pieArcs([3, 1], C, 80, 44);
    expect(arcAt(arcs, C, 80, 44, { x: 160, y: 100 })).toBe(0); // 3 o'clock
    expect(arcAt(arcs, C, 80, 44, { x: 40, y: 110 })).toBe(0); // just before 9 o'clock
    expect(arcAt(arcs, C, 80, 44, { x: 60, y: 40 })).toBe(1); // between 9 and 12
    expect(arcAt(arcs, C, 80, 44, { x: 100, y: 100 })).toBe(-1);
    expect(arcAt(arcs, C, 80, 44, { x: 199, y: 199 })).toBe(-1);
  });

  it("repos: ten slices and Other, summarised by label and value", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      name: `repo-${String(i).padStart(2, "0")}`,
      stars: 100 - i * 3,
    }));
    const slices = foldSlices(rows, "name", "stars", 10);
    const arcs = pieArcs(
      slices.map((s) => s.value),
      C,
      80,
      44,
    );
    expect(arcs).toHaveLength(11);
    expect(arcs.at(-1)?.end).toBeCloseTo(2 * Math.PI, 9);
    const s = pieSummary(
      slices,
      (x) => (x.other ? "Other" : x.category),
      (v) => String(v),
    );
    expect(s.slices[0]).toEqual({ label: "repo-00", value: "100", other: false });
    expect(s.slices.at(-1)).toMatchObject({ label: "Other", other: true });
  });
});

describe("the window (package root)", () => {
  let store = new Map<string, string>();
  const memory: UdcStorage = { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) };
  afterEach(() => setUdcStorage(null));

  it("remembers a picked window per collection and reads it back on a fresh screen", () => {
    store = new Map();
    setUdcStorage(memory);
    const key = windowStorageKey("metrics");
    const first = rememberWindow(createMemoryUrlStateAdapter({ tab: "chart" }), key);
    expect(windowParams(first.get())).toBe("");
    first.set(new URLSearchParams("tab=chart&win=7d"));
    expect(store.get(key)).toBe("win=7d");
    // A restart: a new screen, nothing in its parameters.
    const again = rememberWindow(createMemoryUrlStateAdapter({ tab: "chart" }), key);
    expect(again.get().get("win")).toBe("7d");
    // Another write keeps it (the search, a tab), a custom range replaces it.
    again.set(new URLSearchParams(`${again.get().toString()}&q=db`));
    expect(store.get(key)).toBe("win=7d");
    again.set(new URLSearchParams("tab=table&from=2026-10-26T08:00&to=2026-10-27T08:00"));
    expect(store.get(key)).toBe("from=2026-10-26T08%3A00&to=2026-10-27T08%3A00");
    // The clear button: the window dropped is forgotten.
    again.set(new URLSearchParams("tab=table"));
    expect(store.get(key)).toBe("");
    expect(windowParams(rememberWindow(createMemoryUrlStateAdapter({}), key).get())).toBe("");
    // Another collection is not touched.
    expect(store.has(windowStorageKey("quakes"))).toBe(false);
  });

  it("a window in the parameters wins over the remembered one", () => {
    store = new Map([[windowStorageKey("metrics"), "win=7d"]]);
    setUdcStorage(memory);
    const a = rememberWindow(
      createMemoryUrlStateAdapter({ win: "6h" }),
      windowStorageKey("metrics"),
    );
    expect(a.get().get("win")).toBe("6h");
  });

  it("states the condition the lists carry", () => {
    const sel = { kind: "preset" as const, preset: "24h" };
    const cfg = { field: "ts", presets: ["24h"], default: "24h", allow_custom: true };
    const text = windowSummary({
      cfg,
      sel,
      explicit: false,
      range: windowRange(sel, NOW, BG),
      cond: windowCondition("ts", sel, NOW, BG),
      timeZone: BG,
      setSel: () => {},
      clear: () => {},
    });
    expect(text).toBe(
      "24h; ts between 2026-10-26T12:00:00.000+01:00 and 2026-10-27T12:00:00.000+01:00; Europe/Belgrade",
    );
    const open = { kind: "custom" as const, from: "2026-10-26T08:00", to: null };
    expect(
      windowSummary({
        cfg,
        sel: open,
        explicit: true,
        range: windowRange(open, NOW, BG),
        cond: windowCondition("ts", open, NOW, BG),
        timeZone: BG,
        setSel: () => {},
        clear: () => {},
      }),
    ).toBe("custom; ts gte 2026-10-26T08:00:00.000+01:00; Europe/Belgrade");
  });

  it("hands a picker the zone's wall time and reads its answer back as one", () => {
    const d = wallToPickerDate("2026-10-26T08:05");
    expect(d && [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual(
      [2026, 9, 26, 8, 5],
    );
    expect(wallToPickerDate("nope")).toBeNull();
    expect(pickerDateToWall(new Date(2026, 9, 27, 9, 0))).toBe("2026-10-27T09:00");
    const tokyo = instantToPickerDate(NOW, TOKYO);
    expect(pickerDateToWall(tokyo)).toBe("2026-10-27T20:00");
  });
});
