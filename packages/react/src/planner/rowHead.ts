// The row heads' width (`planner.rowHeadWidth`, `rowHeadResize`, R8): its limits, what a key asks
// for, whose width it is — the host's, or the planner's own, kept per collection through
// `UdcStorage` — and how it reaches the frame.
//
// A width is written on the frame as a CSS variable beside the token (`ROW_HEAD_SET_VAR`), not
// rendered: a drag then moves the heads, the head's corner and the Day's columns, which are all
// `calc()`s of it, without drawing the planner's rows again. The token stays readable under it.
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { storage } from "../lib/storage.js";
import { PROBE_ATTR, ROW_HEAD, ROW_HEAD_SET_VAR } from "./frameNames.js";
import type { PlannerHostOptions, PlannerRowHeadResize } from "./host.js";
import type { PlannerLinkMember, PlannerLinkStore } from "./link.js";
import type { ScrollFrameController } from "./scrollController.js";

/** What Arrow Left / Right take or add, px. */
export const PLANNER_ROW_HEAD_STEP = 16;

/** A width given in px; `null` for none (or no number). */
const given = (v: number | undefined | null): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
const atLeast0 = (v: number | undefined) => given(v) ?? 0;

export interface RowHeadLimits {
  min: number;
  max: number;
}

/**
 * The limits in a grid `visible` px wide (0: not laid out): `max` is what `minDays` leaves. Where
 * the two do not fit, the heads stand at `min`.
 */
export function rowHeadLimits(
  resize: Pick<PlannerRowHeadResize, "min" | "max" | "minDays">,
  visible: number,
): RowHeadLimits {
  const min = atLeast0(resize.min);
  const max = Math.max(min, atLeast0(resize.max));
  if (!(visible > 0)) return { min, max };
  return { min, max: Math.max(min, Math.min(max, Math.floor(visible - atLeast0(resize.minDays)))) };
}

export const clampRowHead = (px: number, l: RowHeadLimits): number =>
  Math.min(l.max, Math.max(l.min, px));

/** The width a key on the handle asks for; `null`: not a key of the handle. */
export function rowHeadKeyWidth(key: string, now: number, l: RowHeadLimits): number | null {
  if (key === "Home") return l.min;
  if (key === "End") return l.max;
  if (key === "ArrowLeft") return clampRowHead(now - PLANNER_ROW_HEAD_STEP, l);
  if (key === "ArrowRight") return clampRowHead(now + PLANNER_ROW_HEAD_STEP, l);
  return null;
}

export const plannerRowHeadStorageKey = (collection: string) =>
  `udc:planner:row-head-width:${collection}`;

/** The collection's stored width, `null` when none is stored or it is no width. */
export function loadPlannerRowHead(collection: string): number | null {
  const raw = storage.get(plannerRowHeadStorageKey(collection));
  return raw ? given(Number(raw)) : null;
}

// --- the frame --------------------------------------------------------------------------------

/** Set the row heads' width on a frame (`null`: the token's). */
export function writeRowHead(controller: ScrollFrameController | null, px: number | null) {
  const el = controller?.element;
  if (!controller || !el) return;
  const next = px === null ? "" : `${px}px`;
  if (el.style.getPropertyValue(ROW_HEAD_SET_VAR) === next) return;
  if (next) el.style.setProperty(ROW_HEAD_SET_VAR, next);
  else el.style.removeProperty(ROW_HEAD_SET_VAR);
  // The Day's columns are what the row heads leave, and nothing the controller observes may have
  // changed its size.
  controller.remeasure();
}

/**
 * The width the token gives in the frame `el` (its stylesheet, the narrow layout and the host set
 * it there), measured on an element of its own beside what is set over it. `changed` is called
 * when it resizes, inside the observer's callback.
 */
export function watchRowHeadToken(el: HTMLElement, changed: () => void) {
  const probe = el.ownerDocument.createElement("div");
  probe.setAttribute(PROBE_ATTR, "");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;top:0;left:0;height:0;visibility:hidden;pointer-events:none;width:${ROW_HEAD}`;
  el.appendChild(probe);
  const watch = typeof ResizeObserver === "function" ? new ResizeObserver(changed) : null;
  watch?.observe(probe);
  return {
    /** Its px now; 0 when the frame is not laid out. */
    width: () => probe.getBoundingClientRect().width,
    stop: () => {
      watch?.disconnect();
      probe.remove();
    },
  };
}

// --- the planner ------------------------------------------------------------------------------

interface RowHeadBox extends RowHeadLimits {
  /** The planner is at least `above` wide. */
  wide: boolean;
  /** The token's px, `null` before the first layout. */
  token: number | null;
}

/** What the planner's handle needs (`PlannerRowHeadHandle`). */
export interface RowHeadHandle {
  controller: () => ScrollFrameController | null;
  frame: HTMLElement;
  limits: RowHeadLimits;
  /** The width drawn, but for a drag's (linked: but for the shared one). */
  width: number;
  link: PlannerLinkStore | null;
  /** A drag moves the line: drawn, told to nobody. */
  draw: (px: number) => void;
  /** The drag is over; `null`: nothing is asked for. */
  end: (px: number | null) => void;
  /** Ask for a width (a key). */
  ask: (px: number) => void;
  /** The token's width again (a double click). */
  reset: () => void;
}

/**
 * The planner's row heads: whether a width is set over the token (`on`: the frame reads it) and
 * the handle, `null` while none is drawn. The width itself is written on the frame here, or
 * (linked) told to the link, which writes one for all.
 */
export function usePlannerRowHead(args: {
  collection: string;
  planner: PlannerHostOptions | undefined;
  host: () => PlannerHostOptions | undefined;
  narrow: boolean;
  rootRef: RefObject<HTMLElement | null>;
  controller: () => ScrollFrameController | null;
  link: PlannerLinkStore | null;
  member: PlannerLinkMember | null;
}): { on: boolean; handle: RowHeadHandle | null; adopt: (px: number | null) => void } {
  const { collection, planner, host, narrow, rootRef, controller, link, member } = args;
  const resize = planner?.rowHeadResize;
  const asked = given(planner?.rowHeadWidth);
  const controlled = asked !== null;
  const on = controlled || resize !== undefined;

  // The planner's own width, per collection.
  const load = (c: string) => ({ collection: c, px: loadPlannerRowHead(c) });
  const [stored, setOwn] = useState(() => load(collection));
  const own = stored.collection === collection ? stored : load(collection);
  if (own !== stored) setOwn(own);

  // The frame's element: another one when the unplaced column comes or goes.
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setFrame(on ? (controller()?.element ?? null) : null));

  // The boxes the limits rest on. Its state changes only when what comes of them does, so a
  // resize that changes no limit draws nothing again.
  const has = resize !== undefined;
  const { min = 0, max = 0, minDays = 0, above = 0 } = resize ?? {};
  const [box, setBox] = useState<RowHeadBox | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!has || !root || !frame) return;
    const measure = () => {
      const planner = root.getBoundingClientRect().width;
      // Not laid out (a hidden tab): what it was.
      if (!(planner > 0)) return;
      const next: RowHeadBox = {
        ...rowHeadLimits({ min, max, minDays }, frame.clientWidth),
        wide: planner >= above,
        token: token.width() || null,
      };
      setBox((b) =>
        b &&
        b.min === next.min &&
        b.max === next.max &&
        b.wide === next.wide &&
        b.token === next.token
          ? b
          : next,
      );
    };
    const token = watchRowHeadToken(frame, measure);
    measure();
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    watch?.observe(root);
    watch?.observe(frame);
    return () => {
      watch?.disconnect();
      token.stop();
    };
  }, [has, min, max, minDays, above, frame, rootRef]);
  const limits = useMemo<RowHeadLimits | null>(() => {
    if (!has) return null;
    return box
      ? { min: box.min, max: box.max }
      : rowHeadLimits({ min, max, minDays }, /* not laid out */ 0);
  }, [has, box, min, max, minDays]);

  // The width set over the token now, `null` for the token's.
  const active = on && !narrow && (!has || (box?.wide ?? true));
  const wanted = asked ?? (has ? own.px : null);
  const token = box?.token ?? null;
  let set: number | null = null;
  if (active) {
    if (wanted !== null) set = limits ? clampRowHead(wanted, limits) : wanted;
    else if (limits && token !== null) {
      const within = clampRowHead(token, limits);
      if (Math.abs(within - token) >= 0.01) set = within;
    }
  }

  /** A drag draws the width meanwhile. */
  const dragging = useRef(false);
  const [, settle] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (dragging.current) return;
    if (!link) writeRowHead(controller(), set);
    else if (member) {
      link.setRowHead(member, set === null ? null : { px: set, controlled });
    }
  });

  const adopt = useCallback(
    (px: number | null) => {
      if (!has || controlled) return;
      setOwn({ collection, px });
      if (px === null) storage.remove?.(plannerRowHeadStorageKey(collection));
      else storage.set(plannerRowHeadStorageKey(collection), String(px));
    },
    [has, controlled, collection],
  );

  const change = (px: number, stored: number | null) => {
    adopt(stored);
    if (link && member) link.adoptRowHead(member, stored);
    host()?.onRowHeadWidthChange?.(px);
  };
  const width = set ?? token ?? clampRowHead(0, limits ?? { min: 0, max: 0 });
  /** What the heads are drawn at outside a drag. */
  const shown = () => link?.getRowHead() ?? width;
  const handle: RowHeadHandle | null =
    has && active && limits && frame
      ? {
          controller,
          frame,
          limits,
          width,
          link,
          draw: (px) => {
            dragging.current = true;
            if (!link) writeRowHead(controller(), px);
            else if (member) link.dragRowHead(member, px);
          },
          end: (px) => {
            dragging.current = false;
            // Written by the next commit, not here: the old width for a moment would clamp a
            // strip scrolled to its end.
            link?.endRowHeadDrag();
            if (px !== null) change(px, px);
            settle();
          },
          ask: (px) => {
            const next = Math.round(px);
            if (next !== Math.round(shown())) change(next, next);
          },
          reset: () => {
            const first = Math.round(clampRowHead(link?.rowHeadToken() ?? token ?? width, limits));
            if (first === Math.round(shown()) && (controlled || own.px === null)) return;
            change(first, null);
          },
        }
      : null;
  return { on, handle, adopt };
}
