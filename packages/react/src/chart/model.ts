import {
  type AxisFormat,
  type AxisFrame,
  bucketByTime,
  type ChartOptions,
  type ChartSeries,
  type PieSlice,
  pickBucket,
  toChartInstant,
  toChartNumber,
  yAxisFrame,
} from "@jsudc/core";
import { formatBytes } from "../table/format.js";
import {
  addDays,
  DAY,
  dayOf,
  HOUR,
  MINUTE,
  startOfDay,
  zonedFormat,
  zonedToInstant,
} from "../time/zoned.js";

/** The x value of a point: an instant (ms) on a time axis, the category's text otherwise. */
export const X_KEY = "__x";
/** How many rows a point stands for (> 1 when bucketed or merged). */
export const COUNT_KEY = "__count";

export type ChartPoint = Record<string, number | string | null>;

export interface CartesianData {
  points: ChartPoint[];
  /** The time bucket in ms (`1`: one point per instant); `0` on a category axis. */
  bucket: number;
}

/** At most one point per two pixels of plot, and never more than 600. */
export function maxPointsFor(width: number): number {
  return Math.min(600, Math.max(60, Math.floor(width / 2)));
}

/**
 * The points of a line / area / bar chart. On a time axis the rows are
 * bucketed by `bucketByTime` (one point per instant while they fit
 * `maxPoints`, else a readable bucket, each series by its `agg`); on a
 * category axis the rows of one category merge the same way, in the order the
 * categories first appear.
 */
export function cartesianData(
  rows: readonly Record<string, unknown>[],
  opts: ChartOptions,
  xKind: "time" | "category",
  maxPoints: number,
): CartesianData {
  const x = opts.x_field ?? "";
  const series = opts.series;
  if (xKind === "time") {
    const instants = rows.map((r) => toChartInstant(r[x])).filter((t): t is number => t !== null);
    const distinct = new Set(instants).size;
    const span = instants.length
      ? instants.reduce((a, b) => Math.max(a, b)) - instants.reduce((a, b) => Math.min(a, b))
      : 0;
    const bucket = pickBucket(span, distinct, maxPoints);
    const points = bucketByTime(rows, x, bucket, series).map((p) => ({
      [X_KEY]: p.t,
      [COUNT_KEY]: p.count,
      ...p.values,
    }));
    return { points, bucket };
  }
  const byCategory = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const raw = row[x];
    const key = raw === null || raw === undefined ? "" : String(raw);
    const list = byCategory.get(key);
    if (list) list.push(row);
    else byCategory.set(key, [row]);
  }
  const points = [...byCategory.entries()].map(([key, group]) => {
    const point: ChartPoint = { [X_KEY]: key, [COUNT_KEY]: group.length };
    for (const s of series) {
      const values = group.map((r) => toChartNumber(r[s.field])).filter((v) => v !== null);
      point[s.field] = values.length === 0 ? null : aggregate(values, s.agg);
    }
    return point;
  });
  return { points: sortPoints(points, opts), bucket: 0 };
}

/** M15: a category's total over the series (one series: its value); missing values count 0. */
export function pointTotal(point: ChartPoint, series: readonly Pick<ChartSeries, "field">[]) {
  let total = 0;
  for (const s of series) {
    const v = point[s.field];
    if (typeof v === "number" && Number.isFinite(v)) total += v;
  }
  return total;
}

/**
 * M15: the categories in `opts.sort` order by their total (`desc` largest first, `asc` smallest
 * first); ties, and `none`, keep the order they first appear in. Category points only.
 */
export function sortPoints(points: ChartPoint[], opts: Pick<ChartOptions, "sort" | "series">) {
  const sort = opts.sort ?? "none";
  if (sort === "none") return points;
  const sign = sort === "desc" ? -1 : 1;
  return points
    .map((p, i) => ({ p, i, t: pointTotal(p, opts.series) }))
    .sort((a, b) => sign * (a.t - b.t) || a.i - b.i)
    .map((x) => x.p);
}

function aggregate(values: number[], agg: ChartSeries["agg"]): number {
  if (agg === "max") return values.reduce((a, b) => Math.max(a, b));
  const sum = values.reduce((a, b) => a + b, 0);
  return agg === "sum" ? sum : sum / values.length;
}

/**
 * The values one y axis draws: every visible series on that side; series of
 * one `stack` (area, bar) count by their per-point sum, which is what the eye
 * sees, positive and negative parts apart.
 */
export function axisValues(
  points: readonly ChartPoint[],
  opts: ChartOptions,
  side: "left" | "right",
  hidden: ReadonlySet<string>,
): number[] {
  const mine = opts.series.filter((s) => s.axis === side && !hidden.has(s.field));
  const stacks = opts.type === "line" ? false : mine.some((s) => s.stack);
  const out: number[] = [];
  for (const p of points) {
    const sums = new Map<string, { up: number; down: number }>();
    for (const s of mine) {
      const v = p[s.field];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      if (!stacks || !s.stack) {
        out.push(v);
        continue;
      }
      const acc = sums.get(s.stack) ?? { up: 0, down: 0 };
      if (v >= 0) acc.up += v;
      else acc.down += v;
      sums.set(s.stack, acc);
    }
    for (const { up, down } of sums.values()) out.push(up, down);
  }
  return out;
}

/** The sides that have a series; the axis of each, framed on what it draws now. */
export function axisFrames(
  points: readonly ChartPoint[],
  opts: ChartOptions,
  hidden: ReadonlySet<string>,
): Partial<Record<"left" | "right", AxisFrame | null>> {
  const out: Partial<Record<"left" | "right", AxisFrame | null>> = {};
  for (const side of ["left", "right"] as const) {
    if (!opts.series.some((s) => s.axis === side)) continue;
    out[side] = yAxisFrame(axisValues(points, opts, side, hidden), opts.y_axis[side].baseline);
  }
  return out;
}

/** The palette slot of the series at `index` (the configured order, so a colour follows its series). */
export function seriesColor(s: Pick<ChartSeries, "color">, index: number): string {
  return s.color ?? `var(--chart-${(index % CHART_SLOTS) + 1})`;
}

/** `--chart-1` … `--chart-8` in index.css, light and dark. */
export const CHART_SLOTS = 8;

/** A y tick label: `67 %`, `1.2 MB`, or the number in the UI's locale. */
export function formatAxisValue(v: number, format: AxisFormat | undefined, intlLocale: string) {
  if (format === "percent") {
    return new Intl.NumberFormat(intlLocale, { style: "percent", maximumFractionDigits: 1 }).format(
      v / 100,
    );
  }
  if (format === "bytes") return formatBytes(v, intlLocale);
  return new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 2 }).format(v);
}

// --- M15: horizontal bars, value labels, the table -------------------------------------

/** Bars lie along the x axis: `orientation: horizontal` on a bar chart over categories. */
export function isHorizontal(opts: ChartOptions, xKind: "time" | "category"): boolean {
  return opts.type === "bar" && opts.orientation === "horizontal" && xKind === "category";
}

/** The least room a category gets in a horizontal chart (px): the bars stay readable. */
export const CATEGORY_ROW_PX = 28;

/** A horizontal chart's height: `height_px`, or taller so every category gets `CATEGORY_ROW_PX`. */
export function horizontalHeight(heightPx: number, categories: number, chrome: number): number {
  return Math.max(heightPx, categories * CATEGORY_ROW_PX + chrome);
}

/**
 * The width of `text` at `fontSize` px, estimated (jsdom has no canvas, and the chart must lay out
 * the same in a test): digits and most letters of the UI's sans run about 0.6 em.
 */
export function textWidth(text: string, fontSize = 11): number {
  return Math.ceil(text.length * fontSize * 0.6);
}

/** `text` cut to fit `maxWidth` px with an ellipsis; the whole of it when it fits. */
export function truncateLabel(text: string, maxWidth: number, fontSize = 11): string {
  if (textWidth(text, fontSize) <= maxWidth) return text;
  const chars = Math.max(1, Math.floor(maxWidth / (fontSize * 0.6)) - 1);
  return `${text.slice(0, chars).trimEnd()}…`;
}

/** A CSS length in px: `120px`, `7.5rem` (× `rootPx`) or a bare number; `null` otherwise. */
export function parseCssLength(raw: string, rootPx = 16): number | null {
  const m = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(px|rem)?\s*$/.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "rem" ? n * rootPx : n;
}

/** A label's gap to its bar's end, and its padding inside one. */
export const LABEL_GAP = 4;

/**
 * Where a value label stands (M15): `outside`, after the bar's end, while the label fits between
 * the end and the plot's edge; else `inside`, against the end within the bar, when it fits the
 * bar; else `none` (the tooltip and the table still carry the value). Lengths are along the value
 * axis: `end` and `plotEdge` measured away from the baseline, so a negative bar reads the same.
 */
export function valueLabelPlacement(
  barLength: number,
  roomPastEnd: number,
  labelWidth: number,
): "outside" | "inside" | "none" {
  if (labelWidth + LABEL_GAP <= roomPastEnd) return "outside";
  if (labelWidth + 2 * LABEL_GAP <= barLength) return "inside";
  return "none";
}

/** The ink of a label set inside a fill: white or near-black, whichever contrasts more. */
export const INK_LIGHT = "#ffffff";
export const INK_DARK = "#111111";

function relLuminance(hex: string): number | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h =
    (m[1] as string).length === 3
      ? [...(m[1] as string)].map((c) => c + c).join("")
      : (m[1] as string);
  const n = Number.parseInt(h, 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/**
 * The ink of a label inside a bar of `color`: a palette slot's `--chart-N-ink` token (set for both
 * themes in tokens.css), the better of white and near-black for a hex colour, white otherwise.
 */
export function insideInk(color: string): string {
  const slot = /^var\(--chart-(\d+)\)$/.exec(color);
  if (slot) return `var(--chart-${slot[1]}-ink, ${INK_LIGHT})`;
  const l = relLuminance(color);
  if (l === null) return INK_LIGHT;
  const dark = relLuminance(INK_DARK) as number;
  return 1.05 / (l + 0.05) >= (l + 0.05) / (dark + 0.05) ? INK_LIGHT : INK_DARK;
}

/** One column of the chart's table (M15). */
export interface ChartTableColumn {
  /** `__x` for the categories / buckets, the series' field, or `value` / `share` on a pie. */
  key: string;
  label: string;
  /** Numbers: right-aligned, tabular. */
  numeric: boolean;
}

/** One cell: the raw value and the text drawn (formatted as the value labels and the axis). */
export interface ChartTableCell {
  value: number | string | null;
  text: string;
}

export interface ChartTableRow {
  key: string;
  cells: ChartTableCell[];
}

/** The chart's data as a table: the same aggregated values the bars / lines / slices draw. */
export interface ChartTableData {
  columns: ChartTableColumn[];
  rows: ChartTableRow[];
}

const DASH = "—";

/**
 * A cartesian chart's table: one row per point (category or time bucket, in the chart's order),
 * the x first, then every series (hidden ones too) in the side's axis `format` and the locale.
 */
export function cartesianTable(
  points: readonly ChartPoint[],
  opts: ChartOptions,
  labels: { x: string; series: (s: ChartSeries) => string },
  formatX: (x: number | string) => string,
  intlLocale: string,
): ChartTableData {
  const columns: ChartTableColumn[] = [
    { key: X_KEY, label: labels.x, numeric: false },
    ...opts.series.map((s) => ({ key: s.field, label: labels.series(s), numeric: true })),
  ];
  const rows = points.map((p) => {
    const x = p[X_KEY] ?? "";
    return {
      key: String(x),
      cells: [
        { value: x, text: x === "" ? DASH : formatX(x) },
        ...opts.series.map((s) => {
          const v = p[s.field];
          return typeof v === "number"
            ? { value: v, text: formatAxisValue(v, opts.y_axis[s.axis].format, intlLocale) }
            : { value: null, text: DASH };
        }),
      ],
    };
  });
  return { columns, rows };
}

/** A pie's table: one row per slice (Other last), its value and its share of the whole. */
export function pieTable(
  slices: readonly PieSlice[],
  labels: { category: string; value: string; share: string; other: string },
  intlLocale: string,
): ChartTableData {
  const sum = slices.reduce((s, x) => s + x.value, 0);
  const pct = new Intl.NumberFormat(intlLocale, { style: "percent", maximumFractionDigits: 1 });
  return {
    columns: [
      { key: "category", label: labels.category, numeric: false },
      { key: "value", label: labels.value, numeric: true },
      { key: "share", label: labels.share, numeric: true },
    ],
    rows: slices.map((s) => {
      const share = sum > 0 ? s.value / sum : 0;
      return {
        key: s.other ? "__other" : s.category,
        cells: [
          { value: s.category, text: s.other ? labels.other : s.category || DASH },
          { value: s.value, text: formatAxisValue(s.value, undefined, intlLocale) },
          { value: share, text: pct.format(share) },
        ],
      };
    }),
  };
}

// --- the time axis ----------------------------------------------------------------------

/** Tick spacings, smallest first: sub-day ones fall on round wall-clock times of the zone. */
const TICK_STEPS = [
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
] as const;

/**
 * Tick instants for `[from, to]` in `timeZone`, at most about `max` of them:
 * the smallest step that fits, on the zone's round wall times (every 3 hours
 * is 00:00, 03:00, … *there*, not in UTC), local midnights for whole days.
 */
export function timeTicks(from: number, to: number, timeZone: string, max = 8): number[] {
  if (!(to > from)) return [from];
  const step = TICK_STEPS.find((s) => (to - from) / s <= max) ?? 7 * DAY;
  const out: number[] = [];
  let day = dayOf(from, timeZone);
  const last = dayOf(to, timeZone);
  for (let n = 0; n < 400; n++, day = addDays(day, 1)) {
    if (step >= DAY) {
      const k = Math.round(step / DAY);
      const t = startOfDay(day, timeZone);
      if (n % k === 0 && t >= from && t <= to) out.push(t);
    } else {
      const minutes = step / MINUTE;
      for (let m = 0; m < 24 * 60; m += minutes) {
        const t = zonedToInstant({ ...day, hh: Math.floor(m / 60), mm: m % 60 }, timeZone);
        if (t >= from && t <= to && out.at(-1) !== t) out.push(t);
      }
    }
    if (day.y === last.y && day.m === last.m && day.d === last.d) break;
  }
  return out;
}

/** A tick label: the wall time (`09:00`), or the day (`27 Oct`) at midnight and for day steps. */
export function formatTimeTick(
  t: number,
  ticks: readonly number[],
  intlLocale: string,
  timeZone: string,
): string {
  const step = ticks.length > 1 ? (ticks[1] as number) - (ticks[0] as number) : DAY;
  const midnight = startOfDay(dayOf(t, timeZone), timeZone) === t;
  if (step >= DAY - HOUR || midnight) {
    return zonedFormat(intlLocale, timeZone, { day: "numeric", month: "short" }).format(t);
  }
  return zonedFormat(intlLocale, timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(t);
}

/** Bars on a time axis have no band: as wide as the plot allows, 2–8 px. */
export function barSize(plotWidth: number, points: number): number {
  if (points === 0) return 8;
  return Math.max(2, Math.min(8, Math.floor((plotWidth / points) * 0.6)));
}
