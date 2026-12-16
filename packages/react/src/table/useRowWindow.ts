// Long lists (0.5.0): the table's infinite mode mounts only the rows near the viewport. Rows
// have one height (the view's `row_height`), so the window is arithmetic: no measuring of
// each row, no dependency. The rows outside it are two (or more) spacer rows whose height is
// that of the rows they stand for, so the scrollbar and the scroll position are those of the
// whole list. That one height may change at run time (J7: a column with a `row_height` shown or
// hidden); the row at the top of the viewport then stays at the top. No JSX.
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PagingMode } from "../udc/keys.js";

/**
 * When and how the table's infinite mode windows its rows (`UdcDataView virtualize`,
 * `TableRenderer virtualize`). Every field is optional.
 */
export interface TableVirtualization {
  /**
   * `"auto"` (default): windowed once more than `threshold` rows are loaded.
   * `true`: always windowed in infinite mode. `false`: never.
   * Pages mode is never windowed.
   */
  enabled?: boolean | "auto" | undefined;
  /** The loaded-row count above which `"auto"` windows. Default 200. */
  threshold?: number | undefined;
  /** Rows mounted beyond each edge of the viewport. Default 10. */
  overscan?: number | undefined;
}

/** `virtualize` as a prop: `true` / `false` are shorthand for `{ enabled }`. */
export type TableVirtualizeProp = boolean | TableVirtualization;

export const DEFAULT_VIRTUAL_THRESHOLD = 200;
export const DEFAULT_VIRTUAL_OVERSCAN = 10;

/** Every field of `virtualize` resolved against the defaults. */
export function resolveVirtualization(v: TableVirtualizeProp | undefined): {
  enabled: boolean | "auto";
  threshold: number;
  overscan: number;
} {
  const o: TableVirtualization = typeof v === "boolean" ? { enabled: v } : (v ?? {});
  const num = (n: number | undefined, d: number) =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : d;
  return {
    enabled: o.enabled ?? "auto",
    threshold: num(o.threshold, DEFAULT_VIRTUAL_THRESHOLD),
    overscan: num(o.overscan, DEFAULT_VIRTUAL_OVERSCAN),
  };
}

/** Does a table in `mode` with `count` loaded rows window them? */
export function virtualizationApplies(
  v: TableVirtualizeProp | undefined,
  mode: PagingMode,
  count: number,
): boolean {
  if (mode !== "infinite") return false;
  const { enabled, threshold } = resolveVirtualization(v);
  if (enabled === "auto") return count > threshold;
  return enabled;
}

/** The mounted rows `[start, end)` of a list. */
export interface RowRange {
  start: number;
  end: number;
}

/**
 * The rows that show in a viewport of `viewport` px scrolled to `scrollTop`, the body's rows
 * starting under a sticky header of `headerHeight` px: `[start, end)`, clamped to `count`.
 */
export function visibleRange(
  scrollTop: number,
  viewport: number,
  headerHeight: number,
  rowHeight: number,
  count: number,
): RowRange {
  const h = Math.max(1, rowHeight);
  const start = Math.max(0, Math.min(count, Math.floor(Math.max(0, scrollTop) / h)));
  const end = Math.max(
    start,
    Math.min(count, Math.ceil((Math.max(0, scrollTop) + viewport - headerHeight) / h)),
  );
  return { start, end };
}

/** `visible` widened by `overscan` rows on each side, clamped to `count`. */
export function withOverscan(visible: RowRange, overscan: number, count: number): RowRange {
  return {
    start: Math.max(0, visible.start - overscan),
    end: Math.min(count, visible.end + overscan),
  };
}

/**
 * Keep `current` while the visible rows stay at least half the overscan inside it (or it
 * reaches the list's edge there): a scroll of a row or two re-renders nothing.
 */
export function keepRange(
  current: RowRange,
  visible: RowRange,
  overscan: number,
  count: number,
): boolean {
  if (current.end > count) return false;
  const margin = Math.ceil(overscan / 2);
  const topOk = current.start === 0 ? visible.start >= 0 : visible.start - current.start >= margin;
  const bottomOk =
    current.end === count ? visible.end <= count : current.end - visible.end >= margin;
  return topOk && bottomOk && visible.start >= current.start && visible.end <= current.end;
}

/** One piece of a windowed body: a run of mounted rows, or a spacer standing for `rows` rows. */
export type BodySlice =
  | { kind: "rows"; from: number; to: number }
  | { kind: "gap"; from: number; rows: number };

/**
 * The body of `count` rows with `range` mounted, plus the `pinned` indexes (a row with an
 * open editor, the focused row, …) mounted where they belong, and spacers between.
 */
export function bodySlices(count: number, range: RowRange, pinned: readonly number[]): BodySlice[] {
  const keep = new Set<number>();
  for (const i of pinned)
    if (i >= 0 && i < count && (i < range.start || i >= range.end)) keep.add(i);
  const runs: { from: number; to: number }[] = [...keep].map((i) => ({ from: i, to: i + 1 }));
  if (range.end > range.start) runs.push({ from: range.start, to: Math.min(count, range.end) });
  runs.sort((a, b) => a.from - b.from);
  const out: BodySlice[] = [];
  let at = 0;
  for (const r of runs) {
    if (r.from > at) out.push({ kind: "gap", from: at, rows: r.from - at });
    const last = out[out.length - 1];
    if (last?.kind === "rows" && last.to === r.from) last.to = r.to;
    else out.push({ kind: "rows", from: r.from, to: r.to });
    at = r.to;
  }
  if (at < count) out.push({ kind: "gap", from: at, rows: count - at });
  return out;
}

/** Where the scrolled element stands, read from the DOM. */
interface Metrics {
  scrollTop: number;
  viewport: number;
  headerHeight: number;
}

/** A viewport not laid out (a test DOM, a hidden tab) still mounts a screenful. */
const FALLBACK_VIEWPORT = 800;

function readMetrics(el: HTMLElement | null, header: HTMLElement | null): Metrics {
  if (!el) return { scrollTop: 0, viewport: FALLBACK_VIEWPORT, headerHeight: 0 };
  const viewport =
    el.clientHeight > 0
      ? el.clientHeight
      : typeof window !== "undefined" && window.innerHeight > 0
        ? window.innerHeight
        : FALLBACK_VIEWPORT;
  return { scrollTop: el.scrollTop, viewport, headerHeight: header?.offsetHeight ?? 0 };
}

export interface UseRowWindowOptions {
  /** Windowed at all; off, the range is every row. */
  on: boolean;
  count: number;
  /** The height the window computes with: the rows' height, or what a drawn row measures. */
  rowHeight: number;
  /**
   * The row height the rows are given (J7, 0.19.0), when it differs from `rowHeight` (which
   * may be a measure). When it changes, the scroll position follows it, so the row at the top of
   * the viewport stays at the top. Default: `rowHeight`.
   */
  nominalHeight?: number | undefined;
  /**
   * The height a drawn row really takes, in px, `0` when none is drawn or none is laid out
   * (J7): the scroll position follows a change of `nominalHeight` by the rows' real heights,
   * borders included. Left out, `nominalHeight` is taken as the real height.
   */
  measureRow?: (() => number) | undefined;
  overscan: number;
  /** The scrolled element (`overflow: auto`). */
  scrollRef: RefObject<HTMLElement | null>;
  /** The sticky header over the rows, whose height hides the rows under it. */
  headerRef: RefObject<HTMLElement | null>;
}

export interface RowWindow {
  /** The mounted rows; `{ 0, count }` when off. */
  range: RowRange;
  /** Call from the scrolled element's `onScroll`. */
  onScroll: () => void;
  /** Scroll so row `index` shows (the nearest edge, as `scrollIntoView({ block: "nearest" })`) and mount it. */
  scrollToIndex: (index: number) => void;
}

export function useRowWindow(options: UseRowWindowOptions): RowWindow {
  const { on, count, rowHeight, overscan, scrollRef, headerRef } = options;
  const nominal = options.nominalHeight ?? rowHeight;
  const [range, setRange] = useState<RowRange>(() =>
    withOverscan(visibleRange(0, FALLBACK_VIEWPORT, 0, rowHeight, count), overscan, count),
  );
  const latest = useRef({ count, rowHeight, overscan, range });
  latest.current = { count, rowHeight, overscan, range };
  // The scroll position last seen, the row height the rows had then and what a row measured at
  // it (0: not measured): when the height changes, the position is scaled by it.
  const seenTop = useRef(0);
  const seen = useRef({ nominal, real: 0 });
  const measureRef = useRef(options.measureRow);
  measureRef.current = options.measureRow;

  const update = useCallback(
    (force: boolean) => {
      const now = latest.current;
      const m = readMetrics(scrollRef.current, headerRef.current);
      seenTop.current = m.scrollTop;
      const visible = visibleRange(
        m.scrollTop,
        m.viewport,
        m.headerHeight,
        now.rowHeight,
        now.count,
      );
      if (!force && keepRange(now.range, visible, now.overscan, now.count)) return;
      const next = withOverscan(visible, now.overscan, now.count);
      if (next.start === now.range.start && next.end === now.range.end) return;
      latest.current.range = next;
      setRange(next);
    },
    [scrollRef, headerRef],
  );

  // A new row height (J7): every row above the viewport grew or shrank by the same factor, so
  // the same factor on the scroll position keeps the top row where it was (and the part of it
  // already scrolled past). Before the paint, and before the window below is placed again, so
  // no band of spacer shows in between. The position is the one seen before the change: the
  // browser's own clamping or scroll anchoring has had no say in it yet. Pages mode too.
  // A row is measured once per row height, the first time one is drawn at it; a measured
  // height in the window (`rowHeight`) changing alone (windowing turning on, a measure
  // replacing the guess) moves nothing: the scroll position is real pixels already.
  useLayoutEffect(() => {
    const s = seen.current;
    const changed = s.nominal !== nominal;
    if (!changed && s.real > 0) return;
    const real = measureRef.current?.() ?? 0;
    if (changed) {
      const before = s.real > 0 ? s.real : s.nominal;
      const after = real > 0 ? real : nominal;
      const el = scrollRef.current;
      if (el && before > 0 && after > 0) {
        el.scrollTop = Math.round(seenTop.current * (after / before));
        seenTop.current = el.scrollTop;
      }
      s.nominal = nominal;
      s.real = 0;
    }
    if (real > 0) s.real = real;
  });

  // A new count, row height or overscan, or windowing just turned on: place the window again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these are the triggers
  useLayoutEffect(() => {
    if (on) update(true);
  }, [on, count, rowHeight, overscan, update]);

  // The viewport resized (the window, a split pane): more or fewer rows show.
  useEffect(() => {
    const el = scrollRef.current;
    if (!on || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => update(false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [on, scrollRef, update]);

  const onScroll = useCallback(() => {
    seenTop.current = scrollRef.current?.scrollTop ?? 0;
    if (on) update(false);
  }, [on, scrollRef, update]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const { rowHeight: h } = latest.current;
      const m = readMetrics(el, headerRef.current);
      const top = index * h;
      const bottom = m.headerHeight + (index + 1) * h;
      if (top < el.scrollTop) el.scrollTop = top;
      else if (bottom > el.scrollTop + m.viewport) el.scrollTop = bottom - m.viewport;
      seenTop.current = el.scrollTop;
      if (on) update(false);
    },
    [on, scrollRef, headerRef, update],
  );

  return {
    range: on ? range : { start: 0, end: count },
    onScroll,
    scrollToIndex,
  };
}
