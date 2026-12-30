// What the planner shows, told to the host (`onViewChange`, `handle.getView`): the preset and the
// Day's days, and (R11) the days in sight and whether the strip stands on today. The last two
// follow the scroll, so they are read from the frame and never state: a scroll renders nothing.
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { dayKey } from "../time/zoned.js";
import type { PlannerView } from "./host.js";
import { dayAt, isoWeek, openingColumn, type PlannerWindow } from "./model.js";
import { resolveLength, type ScrollFrameController } from "./scrollController.js";

/** Off by this many px, a day still counts as whole and the strip as standing on today. */
const TOLERANCE = 1;

/** The first and the last column wholly in sight, `room` px wide from `left`; `null`: none. */
export function columnsInSight(
  left: number,
  room: number,
  columnPx: number,
  columns: number,
): { first: number; last: number } | null {
  if (columnPx <= 0) return null;
  const first = Math.max(0, Math.ceil((left - TOLERANCE) / columnPx));
  const last = Math.min(columns, Math.floor((left + room + TOLERANCE) / columnPx)) - 1;
  return last >= first ? { first, last } : null;
}

export interface PlannerViewInput {
  /** What does not depend on the scroll. */
  shown: Omit<PlannerView, "visible" | "atToday">;
  /** The days drawn: the strip's, or the Day's. */
  win: PlannerWindow;
  /** The strip's `today_offset_days`: where its "Today" puts it. */
  todayOffsetDays: number;
  /** The row heads' width, a CSS length. */
  rowHead: string;
  controller: () => ScrollFrameController | null;
  /** The host may be told (linked: once the planner has joined). */
  ready: boolean;
  tell: (view: PlannerView) => void;
}

/** Tells the host each change of the view, at most once a frame while it scrolls; returns `getView`. */
export function usePlannerView(input: PlannerViewInput): () => PlannerView {
  const now = useRef(input);
  useLayoutEffect(() => {
    now.current = input;
  });
  /** The row heads' width in px, measured once per layout and not on a scroll. */
  const rowHeadPx = useRef<number | null>(null);

  const read = useCallback((): PlannerView => {
    const { shown, win, todayOffsetDays, rowHead, controller } = now.current;
    const span = (first: number, last: number) => {
      const from = dayAt(win, first);
      return { from: dayKey(from), to: dayKey(dayAt(win, last)), ...isoWeek(from) };
    };
    if (shown.preset === "day") {
      const atToday = win.days === 1 && win.todayIndex === 0;
      return { ...shown, visible: span(0, win.days - 1), atToday };
    }
    const c = controller();
    const el = c?.element;
    const columnPx = c?.columnWidthPx() ?? 0;
    if (!el || el.clientWidth === 0 || columnPx <= 0) {
      return { ...shown, visible: null, atToday: false };
    }
    rowHeadPx.current ??= resolveLength(el, rowHead);
    const left = el.scrollLeft;
    const days = columnsInSight(left, el.clientWidth - rowHeadPx.current, columnPx, win.days);
    const today = Math.min(
      openingColumn(win, todayOffsetDays) * columnPx,
      el.scrollWidth - el.clientWidth,
    );
    return {
      ...shown,
      visible: days && span(days.first, days.last),
      atToday: Math.abs(left - today) <= TOLERANCE,
    };
  }, []);

  const told = useRef("");
  const look = useCallback(() => {
    if (!now.current.ready) return;
    const view = read();
    const key = JSON.stringify(view);
    if (key === told.current) return;
    told.current = key;
    now.current.tell(view);
  }, [read]);

  useEffect(() => {
    const c = now.current.controller();
    if (!c) return;
    const scrolled = c.subscribe(look);
    const laidOut = c.subscribeLayout(() => {
      rowHeadPx.current = null;
      look();
    });
    return () => {
      scrolled();
      laidOut();
    };
  }, [look]);

  const { shown, win, todayOffsetDays, rowHead, ready } = input;
  const key = JSON.stringify([shown, win, todayOffsetDays, rowHead, ready]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when what is drawn changes
  useEffect(() => {
    rowHeadPx.current = null;
    look();
  }, [key, look]);

  return read;
}
