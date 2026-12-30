// The scroll frame's controller (J8a): what keeps a planner's head and its panels on one
// sideways position. Framework-free and markup-free: it drives ONE scroll container, which the
// head and every panel live inside, so "one position" holds by construction; it adds where the
// strip opens (`initialColumn`), a reset (`resetKey`), panning with the mouse and the edge
// auto-scroll of a drag. Nothing here touches `window` or `document` at import time: the module
// is reachable from `@jsudc/react/headless`, which a host without a DOM imports too.

import { PROBE_ATTR } from "./frameNames.js";

/** A CSS length the frame resolves against its container: px as a number, or any CSS length. */
export type ScrollFrameLength = number | string;

/** Where the strip is: offsets in px and the first column at the left edge (after the row heads). */
export interface ScrollFramePosition {
  left: number;
  top: number;
  /** The column whose start is at or just left of the content's left edge; 0 before any. */
  column: number;
}

export interface ScrollFrameControllerOptions {
  /** How many columns of equal width. */
  columns: number;
  /** Each column's width: px, or a CSS length (`"3.5rem"`) measured in the container. */
  columnWidth: ScrollFrameLength;
  /** Where the strip opens: this column at the left edge, once per attach. */
  initialColumn?: number | undefined;
  /** Mouse panning on an empty part of the grid. Default `true`. */
  pan?: boolean | undefined;
  /** How far (px) the mouse moves before a press becomes a pan. Default 4. */
  panThreshold?: number | undefined;
}

/** What a press on these starts no pan on: controls, and anything marked `data-no-pan`. */
export const NO_PAN_SELECTOR =
  'button, a[href], input, select, textarea, label, summary, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"], [role="checkbox"], [role="menuitem"], [role="slider"], [role="tab"], [draggable="true"], [data-no-pan]';

/**
 * The CSS variable the controller keeps on its container: the visible width in px (the
 * container's `clientWidth`, so without a vertical scrollbar), for what must stay in view.
 */
export const VISIBLE_WIDTH_VAR = "--udc-frame-visible-width";

/**
 * What a touch on these does not scroll the row heads from (`ScrollFrameSide`). A swipe still does
 * from a `data-no-pan="mouse"`: what a mouse drags at once and a finger after a still press.
 */
const NO_SWIPE_SELECTOR =
  '[data-no-pan]:not([data-no-pan="mouse"]), [role="slider"], input[type="range"]';

/** The default press-to-pan threshold, in px. */
export const PAN_THRESHOLD = 4;

type Listener = (p: ScrollFramePosition) => void;

/**
 * What a frame tells whoever keeps it on one position with others (`<UdcPlannerLink>`): at once,
 * unlike `subscribe`, which is told at most once a frame and a frame later.
 */
export interface ScrollFrameSync {
  /** The container's scroll event: before the frame it belongs to is painted. */
  scrolled(): void;
  /** The user's own gesture here, or a command (`scrollToColumn`, `reset`). */
  intent(): void;
  /** The container or its content has another size (also: it is laid out now, or no more). */
  resized(): void;
}

/**
 * A part of the frame that scrolls sideways on its own (the row heads under `rowHeadScroll`): a
 * press that starts on it and is dragged moves it sideways, not the strip.
 */
export interface ScrollFrameSide {
  /** The press is on it, and it has where to scroll. */
  covers(target: Element): boolean;
  /** Its own position, px. */
  readonly left: number;
  moveTo(left: number): void;
}

const raf = (cb: () => void): number =>
  typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(cb)
    : (setTimeout(cb, 16) as unknown as number);
const caf = (id: number) =>
  typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id);

/** Whether a mutation only added or removed a measuring probe. */
function probeOnly(record: MutationRecord): boolean {
  const nodes = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
  return nodes.length > 0 && nodes.every((n) => (n as Element).hasAttribute?.(PROBE_ATTR) === true);
}

/**
 * A CSS length in px, measured in `container` (so `rem`, `em`, `%` and `var()` resolve as they
 * do there). A number is px already. 0 when the container is not laid out.
 */
export function resolveLength(container: HTMLElement | null, length: ScrollFrameLength): number {
  if (typeof length === "number") return length;
  const px = /^\s*(-?\d*\.?\d+)px\s*$/.exec(length);
  if (px) return Number(px[1]);
  if (!container) return 0;
  const probe = container.ownerDocument.createElement("div");
  // Marked, so the controller's MutationObserver does not take the probe for new content (and
  // measure again, appending another probe: an endless loop while the width reads 0).
  probe.setAttribute(PROBE_ATTR, "");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;height:0;width:${length}`;
  container.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  return w;
}

/**
 * The scroll controller. `attach` it to the scroll container (a ref callback does: listeners
 * follow the element's lifetime, not a mount effect), `detach` when it goes.
 */
export class ScrollFrameController {
  private el: HTMLElement | null = null;
  private opts: ScrollFrameControllerOptions;
  private listeners = new Set<Listener>();
  private layoutListeners = new Set<() => void>();
  private cleanup: (() => void)[] = [];
  /** `initialColumn` not yet reached (the content may not be wide enough yet). */
  private pending: number | null = null;
  /** The last `scrollLeft` this controller wrote: its own scroll events are not the user's. */
  private written: number | null = null;
  private colPx: number | null = null;
  private notifyFrame: number | null = null;
  /** The pan in progress, if any. */
  private press: {
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
    panning: boolean;
    /** Sideways the drag moves this part, not the strip. */
    side: ScrollFrameSide | null;
    touch: boolean;
  } | null = null;
  private side: ScrollFrameSide | null = null;
  private swallowClick = false;
  private sync: ScrollFrameSync | null = null;
  /** A smooth scroll was started here and may still run. */
  private smooth = false;

  constructor(options: ScrollFrameControllerOptions) {
    this.opts = { ...options };
  }

  /** The scroll container, when attached. */
  get element(): HTMLElement | null {
    return this.el;
  }

  /** New options; a change of `columns` or `columnWidth` re-measures, nothing scrolls. */
  setOptions(options: ScrollFrameControllerOptions) {
    if (options.columnWidth !== this.opts.columnWidth || options.columns !== this.opts.columns) {
      this.colPx = null;
    }
    this.opts = { ...options };
  }

  /** Tell `sync` of every scroll, gesture and resize (one at a time; `null`: nobody). */
  setSync(sync: ScrollFrameSync | null) {
    this.sync = sync;
  }

  /** The part of the frame that scrolls sideways on its own (`null`: none). */
  setSide(side: ScrollFrameSide | null) {
    this.side = side;
  }

  /**
   * Put the content at `left` px at once, as its owner's own write (no pending `initialColumn`
   * pulls it back). Returns where it is: the browser rounds, and stops at the content's end.
   */
  moveTo(left: number): number {
    const el = this.el;
    if (!el) return 0;
    this.pending = null;
    this.writeLeft(Math.round(left * 1000) / 1000);
    return el.scrollLeft;
  }

  /** Stop a smooth scroll of `scrollToColumn` where it is. */
  stop() {
    const el = this.el;
    if (!el || !this.smooth) return;
    this.smooth = false;
    el.scrollTo?.({ left: el.scrollLeft, top: el.scrollTop, behavior: "instant" });
  }

  /** The press on the frame is a drag's now (a finger's still press): it pans nothing. */
  dropPress() {
    this.press = null;
  }

  /** The column's width may have changed with nothing resized: measure it again. */
  remeasure() {
    this.colPx = null;
    this.applyPending();
  }

  /** A column's width in px (measured once per width and attach). */
  columnWidthPx(): number {
    if (this.colPx === null || this.colPx === 0) {
      this.colPx = resolveLength(this.el, this.opts.columnWidth);
    }
    return this.colPx;
  }

  /** Where the strip is now. */
  position(): ScrollFramePosition {
    const el = this.el;
    if (!el) return { left: 0, top: 0, column: 0 };
    const w = this.columnWidthPx();
    const column =
      w > 0
        ? Math.max(0, Math.min(this.opts.columns - 1, Math.floor((el.scrollLeft + 0.5) / w)))
        : 0;
    return { left: el.scrollLeft, top: el.scrollTop, column };
  }

  /** Be told when the position changes (at most once a frame). Returns the unsubscribe. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Be told, a frame later, that the container or its content has another size: more or fewer
   * columns fit, with no scroll (`subscribe` is not told). Returns the unsubscribe.
   */
  subscribeLayout(listener: () => void): () => void {
    this.layoutListeners.add(listener);
    return () => this.layoutListeners.delete(listener);
  }

  /** Put `column` at the left edge of the content (right after the sticky row heads). */
  scrollToColumn(column: number, options: { behavior?: ScrollBehavior } = {}) {
    const el = this.el;
    if (!el) return;
    this.sync?.intent();
    this.pending = null;
    this.writeLeft(this.leftOf(column), options.behavior);
  }

  /**
   * Open at `initialColumn` again (what a `resetKey` change does): applied now and, while the
   * content is too narrow to reach it, whenever the content grows, until the user scrolls.
   */
  reset(initialColumn = this.opts.initialColumn) {
    this.sync?.intent();
    this.pending = initialColumn ?? null;
    this.applyPending();
  }

  /** Attach to the scroll container (or `null`: detach). A ref callback calls this. */
  attach(el: HTMLElement | null) {
    if (el === this.el) return;
    this.detach();
    if (!el) return;
    this.el = el;
    this.colPx = null;
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };
    on("scroll", this.onScroll, { passive: true });
    // The user's own intent ends a pending `initialColumn`: it never pulls the strip back.
    for (const type of ["wheel", "touchstart", "keydown"] as const) {
      on(type, this.onIntent, { passive: true });
    }
    on("pointerdown", this.onPointerDown);
    on("pointermove", this.onPointerMove);
    on("pointerup", this.onPointerUp);
    on("pointercancel", this.onPointerUp);
    on("lostpointercapture", this.onPointerUp);
    on("click", this.onClick, { capture: true });
    // The visible width (without a vertical scrollbar) for layers that stay in view sideways:
    // set now, before the first paint, and on every resize; never on scroll.
    const visible = () => {
      const px = `${el.clientWidth}px`;
      if (el.style.getPropertyValue(VISIBLE_WIDTH_VAR) !== px) {
        el.style.setProperty(VISIBLE_WIDTH_VAR, px);
      }
    };
    visible();
    // On a resize, a frame later: content sized by the variable (the planner's Day column) is
    // observed too, and a write inside the observer's callback would resize it in the same
    // frame ("ResizeObserver loop completed with undelivered notifications").
    let visibleFrame: number | null = null;
    this.cleanup.push(() => {
      if (visibleFrame !== null) caf(visibleFrame);
      el.style.removeProperty(VISIBLE_WIDTH_VAR);
    });
    // Content that arrives (or widens) later: a pending `initialColumn` is applied then.
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => {
        this.colPx = null;
        if (visibleFrame === null) {
          visibleFrame = raf(() => {
            visibleFrame = null;
            visible();
            for (const l of this.layoutListeners) l();
          });
        }
        this.applyPending();
        this.sync?.resized();
      });
      ro.observe(el);
      for (const child of Array.from(el.children)) ro.observe(child);
      this.cleanup.push(() => ro.disconnect());
    }
    if (typeof MutationObserver === "function") {
      const mo = new MutationObserver((records) => {
        if (records.every(probeOnly)) return;
        this.applyPending();
      });
      mo.observe(el, { childList: true, subtree: true });
      this.cleanup.push(() => mo.disconnect());
    }
    this.pending = this.opts.initialColumn ?? null;
    this.applyPending();
  }

  /** Remove every listener and observer; stop a pan. */
  detach() {
    for (const fn of this.cleanup.splice(0)) fn();
    if (this.notifyFrame !== null) caf(this.notifyFrame);
    this.notifyFrame = null;
    this.press = null;
    this.el?.removeAttribute("data-panning");
    this.el = null;
  }

  /** Not clamped to the columns: a target the content cannot reach yet stays pending. */
  private leftOf(column: number) {
    return Math.max(0, column) * this.columnWidthPx();
  }

  private writeLeft(left: number, behavior?: ScrollBehavior) {
    const el = this.el;
    if (!el) return;
    if (behavior && behavior !== "instant" && typeof el.scrollTo === "function") {
      this.smooth = true;
      el.scrollTo({ left, behavior });
    } else {
      this.smooth = false;
      el.scrollLeft = left;
    }
    // Read back: the browser clamps to what the content allows, and that is what its scroll
    // event will report.
    this.written = el.scrollLeft;
  }

  /**
   * Apply a pending `initialColumn` if the content now allows it (a no-op when none is
   * pending). The observers call it when the content changes; `useScrollFrame` after a render.
   */
  settle() {
    this.applyPending();
  }

  private applyPending() {
    const el = this.el;
    if (!el || this.pending === null) return;
    const target = this.leftOf(this.pending);
    if (this.columnWidthPx() === 0) return; // not laid out yet: later
    if (Math.abs(el.scrollLeft - target) >= 1) this.writeLeft(target);
    // Reached it: done. Not reached (the content is still too narrow): kept for later.
    if (Math.abs(el.scrollLeft - target) < 1) this.pending = null;
  }

  private onIntent = () => {
    this.pending = null;
    this.sync?.intent();
  };

  private onScroll = () => {
    const el = this.el;
    if (!el) return;
    // A scroll this controller did not write (the scrollbar, a key, a wheel): the user's.
    if (this.written === null || Math.abs(el.scrollLeft - this.written) >= 1) this.pending = null;
    this.written = null;
    this.sync?.scrolled();
    if (this.notifyFrame === null && this.listeners.size > 0) {
      this.notifyFrame = raf(() => {
        this.notifyFrame = null;
        const p = this.position();
        for (const l of this.listeners) l(p);
      });
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    const el = this.el;
    if (!el) return;
    // Any press (the scrollbar's too) is the user's: a pending `initialColumn` ends.
    this.onIntent();
    const target = e.target as Element | null;
    const within = target && typeof target.closest === "function" ? target : null;
    const side = within && this.side?.covers(within) ? this.side : null;
    // Touch and pen scroll natively, except sideways over a part with a scroll of its own (its
    // `touch-action` leaves them up and down); only the main mouse button pans.
    const touch = e.pointerType !== "mouse";
    if (touch ? !side || !e.isPrimary : this.opts.pan === false) return;
    if (e.button !== 0 || within?.closest(touch ? NO_SWIPE_SELECTOR : NO_PAN_SELECTOR)) return;
    // On the container's own scrollbar: the browser's.
    if (target === el) {
      const r = el.getBoundingClientRect();
      if (e.clientX - r.left - el.clientLeft >= el.clientWidth) return;
      if (e.clientY - r.top - el.clientTop >= el.clientHeight) return;
    }
    this.press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: side ? side.left : el.scrollLeft,
      top: el.scrollTop,
      panning: false,
      side,
      touch,
    };
  };

  private onPointerMove = (e: PointerEvent) => {
    const el = this.el;
    const p = this.press;
    if (!el || !p || e.pointerId !== p.id) return;
    if (e.buttons === 0) {
      this.endPan();
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.panning) {
      if (Math.hypot(dx, dy) < (this.opts.panThreshold ?? PAN_THRESHOLD)) return;
      // A swipe up or down is the browser's scroll.
      if (p.touch && Math.abs(dy) > Math.abs(dx)) {
        this.press = null;
        return;
      }
      p.panning = true;
      el.setAttribute("data-panning", "");
      // A press on text may have started a selection: a pan is not one.
      el.ownerDocument.getSelection?.()?.removeAllRanges();
      try {
        el.setPointerCapture?.(p.id);
      } catch {
        // A pointer that is gone: the pan still follows the moves that reach the container.
      }
    }
    e.preventDefault();
    if (p.side) p.side.moveTo(p.left - dx);
    else el.scrollLeft = p.left - dx;
    if (!p.touch) el.scrollTop = p.top - dy;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.press || e.pointerId !== this.press.id) return;
    this.endPan();
  };

  private endPan() {
    const p = this.press;
    this.press = null;
    if (!p?.panning) return;
    // The click that ends a pan is not a click on what was under the pointer.
    this.swallowClick = true;
    setTimeout(() => {
      this.swallowClick = false;
    }, 0);
    const el = this.el;
    if (!el) return;
    el.removeAttribute("data-panning");
    try {
      if (el.hasPointerCapture?.(p.id)) el.releasePointerCapture(p.id);
    } catch {
      // Already released.
    }
  }

  private onClick = (e: MouseEvent) => {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  };
}

// ---------------------------------------------------------------------------------------------
// Edge auto-scroll

export interface EdgeAutoScrollOptions {
  /** How deep (px) the zone at each edge is. Default 48. */
  zone?: number | undefined;
  /** Px per frame at the very edge. Default 18. */
  maxSpeed?: number | undefined;
  /**
   * Where the content starts at the left, px from the container's left (the sticky row heads
   * cover the rest): the left zone begins there. Default 0.
   */
  insetLeft?: number | (() => number) | undefined;
  /** The same at the right. Default 0. */
  insetRight?: number | (() => number) | undefined;
  /**
   * `true`: a pointer over the left inset itself (on the sticky row heads) does not scroll
   * sideways, for a drag that may be dropped there. Default `false`: it is past the left edge,
   * full speed.
   */
  restOnInset?: boolean | undefined;
  /** Scroll up and down as well near the top and bottom edges. Default `false`. */
  vertical?: boolean | undefined;
  /** The frame scheduler (tests inject one). Default `requestAnimationFrame`. */
  requestFrame?: ((cb: () => void) => number) | undefined;
  cancelFrame?: ((id: number) => void) | undefined;
}

export interface EdgeAutoScroll {
  /** The drag's pointer is here now (viewport px). Starts or stops the scrolling as needed. */
  update(clientX: number, clientY?: number): void;
  /** The drag ended: stop. */
  stop(): void;
  /** Scrolling right now. */
  readonly active: boolean;
}

const value = (v: number | (() => number) | undefined) =>
  typeof v === "function" ? v() : (v ?? 0);

/**
 * Scroll `el` while a drag's pointer is near its left or right edge (and, with `vertical`, its
 * top or bottom): faster the closer it is, stopped when it leaves the zone or the box, or `stop()`
 * is called.
 * What a bar's drag in the planner uses; any pointer drives it.
 */
export function createEdgeAutoScroll(
  el: HTMLElement,
  options: EdgeAutoScrollOptions = {},
): EdgeAutoScroll {
  const zone = options.zone ?? 48;
  const max = options.maxSpeed ?? 18;
  const request = options.requestFrame ?? raf;
  const cancel = options.cancelFrame ?? caf;
  let x = 0;
  let y: number | undefined;
  let frame: number | null = null;

  const speed = (pos: number, start: number, end: number) => {
    if (pos < start + zone) return -max * Math.min(1, (start + zone - pos) / zone);
    if (pos > end - zone) return max * Math.min(1, (pos - (end - zone)) / zone);
    return 0;
  };

  const velocity = (): [number, number] => {
    const r = el.getBoundingClientRect();
    const left = r.left + el.clientLeft + value(options.insetLeft);
    const right = r.left + el.clientLeft + el.clientWidth - value(options.insetRight);
    // Outside the box on either axis nothing scrolls: a drag that starts in a list under it, or
    // passes beside it, is not at its edge.
    const inside =
      x >= r.left && x <= r.right && (y === undefined || (y >= r.top && y <= r.bottom));
    if (!inside) return [0, 0];
    let vx = options.restOnInset && x < left ? 0 : speed(x, left, right);
    if (vx < 0 && el.scrollLeft <= 0) vx = 0;
    if (vx > 0 && el.scrollLeft >= el.scrollWidth - el.clientWidth) vx = 0;
    let vy = 0;
    if (options.vertical && y !== undefined) {
      vy = speed(y, r.top + el.clientTop, r.top + el.clientTop + el.clientHeight);
      if (vy < 0 && el.scrollTop <= 0) vy = 0;
      if (vy > 0 && el.scrollTop >= el.scrollHeight - el.clientHeight) vy = 0;
    }
    return [vx, vy];
  };

  const tick = () => {
    frame = null;
    const [vx, vy] = velocity();
    if (vx === 0 && vy === 0) return;
    if (vx) el.scrollLeft += vx;
    if (vy) el.scrollTop += vy;
    frame = request(tick);
  };

  return {
    update(clientX, clientY) {
      x = clientX;
      y = clientY;
      if (frame === null) {
        const [vx, vy] = velocity();
        if (vx !== 0 || vy !== 0) frame = request(tick);
      }
    },
    stop() {
      if (frame !== null) cancel(frame);
      frame = null;
    },
    get active() {
      return frame !== null;
    },
  };
}
