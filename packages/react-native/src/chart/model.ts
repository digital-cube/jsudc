// The chart's geometry on React Native (React Native 15/19, spec 2026-11-30 §5.4, §7.7, §8.4): what
// the web gets from recharts, as plain data the renderer hands react-native-svg. The series model,
// the y frames, the time ticks, the palette and the window are headless' (`cartesianData`,
// `axisFrames`, `timeTicks`, `formatTimeTick`, `formatAxisValue`, `barSize`, `seriesColor`) and
// core's (`foldSlices`); this file places them on a plot: the scales, the monotone curves of a
// line and an area (d3's `curveMonotoneX`, which recharts draws with), the stacks (positive and
// negative parts apart, as `axisValues` frames them), the bars in their bands, the donut's arcs,
// the point under a finger, and the summary a screen reader and a flow read (spec §7.8).
import type { AxisFrame, ChartOptions, PieSlice } from "@jsudc/core";
import {
  barSize,
  type ChartPoint,
  formatAxisValue,
  formatTimeTick,
  timeTicks,
  X_KEY,
} from "@jsudc/react/headless";

export type Side = "left" | "right";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Pt {
  x: number;
  y: number;
}

/** The width of a y axis' labels, in dp. */
export const AXIS_WIDTH = 44;
/** Room around the plot: the x labels under it, a little air on a side without an axis. */
export const PLOT_PAD = { top: 10, right: 10, bottom: 22, left: 10 } as const;
/** About one x label per this many dp. */
export const X_TICK_SPACING = 46;
/** About one category label per this many dp. */
export const CATEGORY_TICK_SPACING = 60;

/** The plot inside a chart of `width` × `height`: an axis' room on each side that has one. */
export function plotRect(width: number, height: number, sides: readonly Side[]): Rect {
  const left = sides.includes("left") ? AXIS_WIDTH : PLOT_PAD.left;
  const right = sides.includes("right") ? AXIS_WIDTH : PLOT_PAD.right;
  return {
    x: left,
    y: PLOT_PAD.top,
    width: Math.max(1, width - left - right),
    height: Math.max(1, height - PLOT_PAD.top - PLOT_PAD.bottom),
  };
}

/** The sides that have a series, left first. */
export function sidesOf(opts: ChartOptions): Side[] {
  return (["left", "right"] as const).filter((side) => opts.series.some((s) => s.axis === side));
}

/** A linear scale; a domain of one value maps everything to the start of the range. */
export function linear(
  domain: readonly [number, number],
  range: readonly [number, number],
): (v: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v) => r0 + (v - d0) * k;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

// --- curves ------------------------------------------------------------------------------------

const sign = (x: number) => (x < 0 ? -1 : 1);

/** d3's `slope3`: the tangent at `b` that keeps the curve monotone between `a` and `c`. */
function slope3(a: Pt, b: Pt, c: Pt): number {
  const h0 = b.x - a.x;
  const h1 = c.x - b.x;
  const s0 = (b.y - a.y) / (h0 || (h1 < 0 ? -0 : 0));
  const s1 = (c.y - b.y) / (h1 || (h0 < 0 ? -0 : 0));
  const p = (s0 * h1 + s1 * h0) / (h0 + h1);
  return (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
}

/** d3's `slope2`: an end's tangent from its neighbour's. */
function slope2(a: Pt, b: Pt, t: number): number {
  const h = b.x - a.x;
  return h ? ((3 * (b.y - a.y)) / h - t) / 2 : t;
}

/**
 * The SVG commands of a monotone cubic through `pts` (d3's `curveMonotoneX`, which recharts'
 * `type="monotone"` is): it never overshoots a sample. Starts with `M` unless `continued`, which
 * continues a path with `L` to the first point (an area's way back along its base).
 */
export function monotonePath(pts: readonly Pt[], continued = false): string {
  const n = pts.length;
  if (n === 0) return "";
  const first = pts[0] as Pt;
  const head = `${continued ? "L" : "M"}${r2(first.x)},${r2(first.y)}`;
  if (n === 1) return head;
  if (n === 2) {
    const b = pts[1] as Pt;
    return `${head}L${r2(b.x)},${r2(b.y)}`;
  }
  const m: number[] = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    m[i] = slope3(pts[i - 1] as Pt, pts[i] as Pt, pts[i + 1] as Pt);
  }
  m[0] = slope2(pts[0] as Pt, pts[1] as Pt, m[1] as number);
  m[n - 1] = slope2(pts[n - 2] as Pt, pts[n - 1] as Pt, m[n - 2] as number);
  let d = head;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i] as Pt;
    const b = pts[i + 1] as Pt;
    const dx = (b.x - a.x) / 3;
    d +=
      `C${r2(a.x + dx)},${r2(a.y + dx * (m[i] as number))},` +
      `${r2(b.x - dx)},${r2(b.y - dx * (m[i + 1] as number))},${r2(b.x)},${r2(b.y)}`;
  }
  return d;
}

/** The runs of consecutive points: a missing value breaks a line (recharts' `connectNulls: false`). */
export function runs<T>(pts: readonly (T | null)[]): T[][] {
  const out: T[][] = [];
  let run: T[] = [];
  for (const p of pts) {
    if (p === null) {
      if (run.length) out.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) out.push(run);
  return out;
}

/** A line through the points, broken where one is missing. */
export function linePath(pts: readonly (Pt | null)[]): string {
  return runs(pts)
    .map((run) => monotonePath(run))
    .join("");
}

/** An area between `top` and `base` (point by point), broken where either is missing. */
export function areaPath(top: readonly (Pt | null)[], base: readonly (Pt | null)[]): string {
  const pairs = top.map((t, i) => {
    const b = base[i];
    return t && b ? { t, b } : null;
  });
  return runs(pairs)
    .map((run) => {
      const up = monotonePath(run.map((p) => p.t));
      const back = monotonePath(run.map((p) => p.b).reverse(), true);
      return `${up}${back}Z`;
    })
    .join("");
}

// --- stacks ------------------------------------------------------------------------------------

/**
 * Per series field, per point: the `[from, to]` its mark spans. A series of a `stack` (area, bar)
 * starts where the stack's previous series of the same sign ended (positive parts up from 0,
 * negative parts down: what `axisValues` frames); any other series spans `[0, value]`. A missing
 * value is `null`. Hidden series take no room.
 */
export function stackSpans(
  points: readonly ChartPoint[],
  opts: ChartOptions,
  hidden: ReadonlySet<string>,
): Map<string, ([number, number] | null)[]> {
  const out = new Map<string, ([number, number] | null)[]>();
  const stacks = opts.type !== "line";
  for (const s of opts.series) out.set(s.field, []);
  for (const p of points) {
    const acc = new Map<string, { up: number; down: number }>();
    for (const s of opts.series) {
      const spans = out.get(s.field) as ([number, number] | null)[];
      const v = p[s.field];
      if (hidden.has(s.field) || typeof v !== "number" || !Number.isFinite(v)) {
        spans.push(null);
        continue;
      }
      if (!stacks || !s.stack) {
        spans.push([0, v]);
        continue;
      }
      const key = `${s.axis}|${s.stack}`;
      const a = acc.get(key) ?? { up: 0, down: 0 };
      if (v >= 0) {
        spans.push([a.up, a.up + v]);
        a.up += v;
      } else {
        spans.push([a.down, a.down + v]);
        a.down += v;
      }
      acc.set(key, a);
    }
  }
  return out;
}

// --- axes --------------------------------------------------------------------------------------

export interface Tick {
  /** Where on its axis, in dp. */
  at: number;
  label: string;
}

export interface XLayout {
  kind: "time" | "category";
  /** The x of each point, in dp. */
  xs: number[];
  /** The width of a category's band (0 on a time axis). */
  band: number;
  /** The span of a time axis (the window, else the rows'). */
  domain: [number, number] | null;
  ticks: Tick[];
}

/** `count` evenly spaced values across `domain`, both ends included. */
export function evenTicks(domain: readonly [number, number], count = 5): number[] {
  const [a, b] = domain;
  if (a === b) return [a];
  return Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));
}

/**
 * The x axis: on a time axis the points at their instants over the window (else over the rows),
 * ticks on the zone's round wall times, as many as fit about one per `X_TICK_SPACING` dp; on a
 * category axis a band per category in the order they came, every k-th labelled.
 */
export function xLayout(
  points: readonly ChartPoint[],
  kind: "time" | "category",
  plot: Rect,
  range: readonly [number | null, number | null] | undefined,
  timeZone: string,
  intlLocale: string,
): XLayout {
  if (kind === "time") {
    const instants = points.map((p) => p[X_KEY]).filter((x): x is number => typeof x === "number");
    let from = range?.[0] ?? (instants.length ? Math.min(...instants) : 0);
    let to = range?.[1] ?? (instants.length ? Math.max(...instants) : 0);
    if (!(to > from)) {
      // One instant (or none): an hour either side, so it is drawn in the middle.
      from -= 3_600_000;
      to += 3_600_000;
    }
    const x = linear([from, to], [plot.x, plot.x + plot.width]);
    const max = Math.max(3, Math.floor(plot.width / X_TICK_SPACING));
    const instantsOfTicks = timeTicks(from, to, timeZone, max);
    return {
      kind,
      xs: points.map((p) => x(Number(p[X_KEY]))),
      band: 0,
      domain: [from, to],
      ticks: instantsOfTicks.map((t) => ({
        at: x(t),
        label: formatTimeTick(t, instantsOfTicks, intlLocale, timeZone),
      })),
    };
  }
  const n = points.length;
  const band = n > 0 ? plot.width / n : plot.width;
  const xs = points.map((_, i) => plot.x + band * (i + 0.5));
  const every = Math.max(
    1,
    Math.ceil(n / Math.max(1, Math.floor(plot.width / CATEGORY_TICK_SPACING))),
  );
  const ticks: Tick[] = [];
  points.forEach((p, i) => {
    if (i % every === 0) ticks.push({ at: xs[i] as number, label: String(p[X_KEY] ?? "") });
  });
  return { kind, xs, band, domain: null, ticks };
}

export interface YLayout {
  side: Side;
  domain: [number, number];
  scale: (v: number) => number;
  ticks: Tick[];
}

/** A y axis on its frame: the scale onto the plot and its labelled ticks in the axis' format. */
export function yLayout(
  side: Side,
  frame: AxisFrame,
  plot: Rect,
  opts: ChartOptions,
  intlLocale: string,
): YLayout {
  const scale = linear(frame.domain, [plot.y + plot.height, plot.y]);
  const values = frame.ticks ?? evenTicks(frame.domain);
  return {
    side,
    domain: frame.domain,
    scale,
    ticks: values.map((v) => ({
      at: scale(v),
      label: formatAxisValue(v, opts.y_axis[side].format, intlLocale),
    })),
  };
}

// --- marks -------------------------------------------------------------------------------------

export interface SeriesMarks {
  field: string;
  side: Side;
  /** The configured order (the palette slot). */
  index: number;
  hidden: boolean;
  /** Each point's position on the series' top (`null`: no value there). */
  dots: (Pt | null)[];
  /** `line` and `area`: the curve. */
  line: string;
  /** `area`: the filled band down to the baseline or the series under it. */
  area: string;
  /** `bar`: one rectangle per point with a value. */
  bars: (Rect & { point: number })[];
}

/** The y a span starts from when it is not stacked: 0, kept inside the domain. */
function baseOf(domain: readonly [number, number]): number {
  return Math.min(Math.max(0, Math.min(domain[0], domain[1])), Math.max(domain[0], domain[1]));
}

/**
 * The bars' slots in a band: one per visible series without a stack, one per stack (its series
 * on top of each other), in the order they first appear.
 */
export function barSlots(opts: ChartOptions, hidden: ReadonlySet<string>): Map<string, number> {
  const slots = new Map<string, number>();
  for (const s of opts.series) {
    if (hidden.has(s.field)) continue;
    const key = s.stack ? `${s.axis}|${s.stack}` : `=${s.field}`;
    if (!slots.has(key)) slots.set(key, slots.size);
  }
  return slots;
}

/** What one cartesian chart draws, from the points `cartesianData` made. */
export interface CartesianGeometry {
  plot: Rect;
  x: XLayout;
  y: Partial<Record<Side, YLayout>>;
  series: SeriesMarks[];
  /** The width of one bar (bar charts). */
  barWidth: number;
}

export function cartesianGeometry(args: {
  points: readonly ChartPoint[];
  opts: ChartOptions;
  xKind: "time" | "category";
  hidden: ReadonlySet<string>;
  frames: Partial<Record<Side, AxisFrame | null>>;
  width: number;
  height: number;
  range?: readonly [number | null, number | null] | undefined;
  timeZone: string;
  intlLocale: string;
}): CartesianGeometry {
  const { points, opts, xKind, hidden, frames, width, height, range, timeZone, intlLocale } = args;
  const plot = plotRect(width, height, sidesOf(opts));
  const x = xLayout(points, xKind, plot, range, timeZone, intlLocale);
  const y: Partial<Record<Side, YLayout>> = {};
  for (const side of sidesOf(opts)) {
    const frame = frames[side];
    if (frame) y[side] = yLayout(side, frame, plot, opts, intlLocale);
  }
  const spans = stackSpans(points, opts, hidden);
  const slots = barSlots(opts, hidden);
  const groups = Math.max(1, slots.size);
  const barWidth =
    xKind === "time"
      ? barSize(plot.width, points.length)
      : Math.max(1, ((x.band * 0.8) / groups) * 0.9);
  const slotWidth = xKind === "time" ? barWidth : (x.band * 0.8) / groups;

  const series = opts.series.map((s, index): SeriesMarks => {
    const off = hidden.has(s.field);
    const axis = y[s.axis];
    const marks: SeriesMarks = {
      field: s.field,
      side: s.axis,
      index,
      hidden: off,
      dots: points.map(() => null),
      line: "",
      area: "",
      bars: [],
    };
    if (off || !axis) return marks;
    const own = spans.get(s.field) ?? [];
    const stacked = opts.type !== "line" && s.stack !== undefined;
    const base = axis.scale(baseOf(axis.domain));
    const top: (Pt | null)[] = own.map((span, i) =>
      span ? { x: x.xs[i] as number, y: axis.scale(span[1]) } : null,
    );
    marks.dots = top;
    if (opts.type === "bar") {
      const slot = slots.get(s.stack ? `${s.axis}|${s.stack}` : `=${s.field}`) ?? 0;
      const groupStart = xKind === "time" ? -(groups * barWidth) / 2 : -x.band * 0.4;
      own.forEach((span, i) => {
        if (!span) return;
        const y0 = stacked ? axis.scale(span[0]) : base;
        const y1 = axis.scale(span[1]);
        const left =
          (x.xs[i] as number) + groupStart + slot * slotWidth + (slotWidth - barWidth) / 2;
        marks.bars.push({
          point: i,
          x: r2(left),
          y: r2(Math.min(y0, y1)),
          width: r2(barWidth),
          height: r2(Math.max(0.5, Math.abs(y1 - y0))),
        });
      });
      return marks;
    }
    marks.line = linePath(top);
    if (opts.type === "area") {
      const bottom: (Pt | null)[] = own.map((span, i) =>
        span ? { x: x.xs[i] as number, y: stacked ? axis.scale(span[0]) : base } : null,
      );
      marks.area = areaPath(top, bottom);
    }
    return marks;
  });
  return { plot, x, y, series, barWidth };
}

/** The point whose x is nearest to `at` (a finger on the plot); `-1` without points. */
export function nearestIndex(xs: readonly number[], at: number): number {
  let best = -1;
  let dist = Number.POSITIVE_INFINITY;
  xs.forEach((x, i) => {
    const d = Math.abs(x - at);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

// --- pie ---------------------------------------------------------------------------------------

export interface Arc {
  /** Radians clockwise from 12 o'clock. */
  start: number;
  end: number;
  path: string;
  /** Where its label points: the middle of the arc, just outside it. */
  label: Pt;
}

const TAU = Math.PI * 2;

/** The point at `angle` (clockwise from 12 o'clock) on a circle of `r` around `c`. */
function polar(c: Pt, r: number, angle: number): Pt {
  return { x: c.x + r * Math.sin(angle), y: c.y - r * Math.cos(angle) };
}

/** One ring segment between `a0` and `a1`; a whole ring is two halves (an arc cannot close). */
export function arcPath(c: Pt, r: number, r0: number, a0: number, a1: number): string {
  if (a1 - a0 >= TAU - 1e-9) {
    const half = a0 + Math.PI;
    return arcPath(c, r, r0, a0, half) + arcPath(c, r, r0, half, a0 + TAU);
  }
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const o0 = polar(c, r, a0);
  const o1 = polar(c, r, a1);
  const i1 = polar(c, r0, a1);
  const i0 = polar(c, r0, a0);
  return (
    `M${r2(o0.x)},${r2(o0.y)}A${r2(r)},${r2(r)} 0 ${large} 1 ${r2(o1.x)},${r2(o1.y)}` +
    `L${r2(i1.x)},${r2(i1.y)}A${r2(r0)},${r2(r0)} 0 ${large} 0 ${r2(i0.x)},${r2(i0.y)}Z`
  );
}

/**
 * The donut's arcs, largest first as `foldSlices` ordered them, clockwise from 12 o'clock, with
 * `padAngle` (radians) of air between two slices.
 */
export function pieArcs(
  values: readonly number[],
  c: Pt,
  r: number,
  r0: number,
  padAngle = 0.02,
): Arc[] {
  const sum = values.reduce((a, b) => a + Math.max(b, 0), 0);
  let at = 0;
  return values.map((v) => {
    const sweep = sum > 0 && v > 0 ? (v / sum) * TAU : 0;
    const start = at;
    const end = at + sweep;
    at = end;
    const pad = values.length > 1 && sweep > padAngle * 2 ? padAngle / 2 : 0;
    return {
      start,
      end,
      path: sweep > 0 ? arcPath(c, r, r0, start + pad, end - pad) : "",
      label: polar(c, r + 12, (start + end) / 2),
    };
  });
}

/** The arc under a finger at `p`, `-1` when it is outside the ring. */
export function arcAt(arcs: readonly Arc[], c: Pt, r: number, r0: number, p: Pt): number {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const d = Math.hypot(dx, dy);
  if (d > r + 8 || d < r0 * 0.5) return -1;
  // atan2 from 12 o'clock, clockwise: x is the sine, −y the cosine.
  let angle = Math.atan2(dx, -dy);
  if (angle < 0) angle += TAU;
  return arcs.findIndex((a) => angle >= a.start && angle < a.end);
}

// --- the summary a flow reads (spec §7.8) -----------------------------------------------------

export interface SeriesSummary {
  field: string;
  label: string;
  side: Side;
  hidden: boolean;
  /** Points with a value. */
  points: number;
  /** The last point's value with one, formatted as its column, `null` when none has. */
  last: string | null;
}

export interface CartesianSummary {
  type: ChartOptions["type"];
  points: number;
  series: SeriesSummary[];
  xTicks: string[];
  axes: { side: Side; from: string; to: string }[];
}

export function cartesianSummary(
  geometry: CartesianGeometry,
  points: readonly ChartPoint[],
  opts: ChartOptions,
  hidden: ReadonlySet<string>,
  labelOf: (field: string) => string,
  format: (field: string, value: number) => string,
): CartesianSummary {
  return {
    type: opts.type,
    points: points.length,
    series: opts.series.map((s) => {
      const values = points
        .map((p) => p[s.field])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const last = values.at(-1);
      return {
        field: s.field,
        label: labelOf(s.field),
        side: s.axis,
        hidden: hidden.has(s.field),
        points: values.length,
        last: last === undefined ? null : format(s.field, last),
      };
    }),
    xTicks: geometry.x.ticks.map((t) => t.label),
    axes: (["left", "right"] as const).flatMap((side) => {
      const y = geometry.y[side];
      if (!y) return [];
      const labels = y.ticks.map((t) => t.label);
      return [{ side, from: labels[0] ?? "", to: labels.at(-1) ?? "" }];
    }),
  };
}

export interface PieSummary {
  slices: { label: string; value: string; other: boolean }[];
}

export function pieSummary(
  slices: readonly PieSlice[],
  nameOf: (s: PieSlice) => string,
  format: (value: number) => string,
): PieSummary {
  return {
    slices: slices.map((s) => ({ label: nameOf(s), value: format(s.value), other: !!s.other })),
  };
}
