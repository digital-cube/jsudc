// The row heads' own sideways scroll (`ScrollFrame rowHeadScroll`, R9): content wider than the
// row heads' width moves under it, in the head's corner and in every row head together, while the
// days stay; and the days' scroll does not move it.
//
// ONE position, kept here, moves every head's content by a transform. Not a scroll container per
// head: kept together by their `scroll` events, the one under the pointer runs ahead of the rest
// (the browser scrolls it before a script hears of it), each head is a layer of its own, and a
// head that comes later starts at 0. Not a CSS variable on the frame either: a change of an
// inherited one restyles every bar. What a native scroller would do by itself is done here: the
// wheel, a control that gets the focus outside the visible part; the press and drag (mouse and
// touch) is the controller's (`ScrollFrameSide`).
//
// Framework-free; nothing touches `window` or `document` at import time.
import type { ScrollFrameSide } from "./scrollController.js";

/** What Arrow Left / Right on the scrollbar scroll, px (a browser's own step). */
export const ROW_HEAD_SCROLL_STEP = 40;
/** A wheel's line (`deltaMode` 1) in px. */
const WHEEL_LINE = 40;
/** The room left beside a control scrolled into view (its focus ring), px. */
const REVEAL_PAD = 4;

export interface RowHeadScrollState {
  /** How far the content is scrolled, px. */
  left: number;
  /** How far it goes: the widest head's content less what is visible of it. 0: all fits. */
  max: number;
  /** The row heads' width, px. */
  width: number;
}

const focusVisible = (el: Element) => {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
};

export class RowHeadScroll implements ScrollFrameSide {
  private state: RowHeadScrollState = { left: 0, max: 0, width: 0 };
  /** Each head's cell (it clips) and its content (it moves). */
  private parts = new Map<HTMLElement, HTMLElement>();
  private listeners = new Set<() => void>();
  private sizes: ResizeObserver | null = null;
  private children: MutationObserver | null = null;
  private asked = false;

  /** `frame`: the scroll container, for the part of a wheel that is up and down. */
  constructor(private frame: () => HTMLElement | null) {}

  // --- the position -------------------------------------------------------------------------
  /** A new object at each change (`useSyncExternalStore`). */
  get = (): RowHeadScrollState => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get left(): number {
    return this.state.left;
  }

  covers(target: Element): boolean {
    if (this.state.max === 0) return false;
    for (const cell of this.parts.keys()) if (cell.contains(target)) return true;
    return false;
  }

  moveTo(left: number) {
    this.set({ ...this.state, left });
  }

  private set(next: RowHeadScrollState) {
    const left = Math.min(next.max, Math.max(0, next.left));
    const was = this.state;
    if (left === was.left && next.max === was.max && next.width === was.width) return;
    this.state = { ...next, left };
    if (left !== was.left) for (const content of this.parts.values()) this.paint(content);
    if (next.max > 0 !== was.max > 0) for (const cell of this.parts.keys()) this.touch(cell);
    for (const l of [...this.listeners]) l();
  }

  private paint(content: HTMLElement) {
    const px = Math.round(this.state.left);
    content.style.transform = px === 0 ? "" : `translateX(${-px}px)`;
  }

  /** Up and down a touch stays the browser's; sideways it is ours, when there is where to go. */
  private touch(cell: HTMLElement) {
    cell.style.touchAction = this.state.max > 0 ? "pan-y pinch-zoom" : "";
  }

  // --- the heads ----------------------------------------------------------------------------
  /** A head is there: its cell and, in it, its content. Returns what to do when it goes. */
  attach(cell: HTMLElement, content: HTMLElement): () => void {
    this.observe();
    this.parts.set(cell, content);
    this.sizes?.observe(content);
    // The content's own box is as wide as the cell; what makes it scroll is what is in it.
    for (const child of Array.from(content.children)) this.sizes?.observe(child);
    this.children?.observe(content, { childList: true });
    const onWheel = (e: WheelEvent) => this.wheel(e);
    const onScroll = () => this.absorb(cell);
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Element;
      // Not a press on it: what is under the pointer must not move before the click.
      if (content.contains(target) && focusVisible(target)) this.reveal(cell, target);
    };
    cell.addEventListener("wheel", onWheel, { passive: false });
    cell.addEventListener("scroll", onScroll, { passive: true });
    cell.addEventListener("focusin", onFocus);
    this.paint(content);
    this.touch(cell);
    this.remeasure();
    return () => {
      cell.removeEventListener("wheel", onWheel);
      cell.removeEventListener("scroll", onScroll);
      cell.removeEventListener("focusin", onFocus);
      cell.style.touchAction = "";
      content.style.transform = "";
      this.sizes?.unobserve(content);
      for (const child of Array.from(content.children)) this.sizes?.unobserve(child);
      this.parts.delete(cell);
      if (this.parts.size === 0) {
        this.sizes?.disconnect();
        this.children?.disconnect();
        this.sizes = null;
        this.children = null;
      }
      this.remeasure();
    };
  }

  private observe() {
    if (!this.sizes && typeof ResizeObserver === "function") {
      this.sizes = new ResizeObserver(() => this.measure());
    }
    if (!this.children && typeof MutationObserver === "function") {
      this.children = new MutationObserver((records) => {
        for (const r of records) {
          for (const n of Array.from(r.removedNodes)) {
            if (n.nodeType === 1) this.sizes?.unobserve(n as Element);
          }
          for (const n of Array.from(r.addedNodes)) {
            if (n.nodeType === 1) this.sizes?.observe(n as Element);
          }
        }
        this.measure();
      });
    }
  }

  /** Once for all the heads that come or go in one render, before it is painted. */
  private remeasure() {
    if (this.asked) return;
    this.asked = true;
    queueMicrotask(() => {
      this.asked = false;
      this.measure();
    });
  }

  measure() {
    let width = 0;
    let max = 0;
    for (const [cell, content] of this.parts) {
      width = Math.max(width, cell.offsetWidth);
      max = Math.max(max, content.scrollWidth - content.clientWidth);
    }
    // Not laid out (a hidden tab): as it was.
    if (this.parts.size > 0 && width === 0) return;
    // A px is the rounding of the two widths.
    this.set({ left: this.state.left, max: max > 1 ? max : 0, width });
  }

  // --- what a scroll container would do -----------------------------------------------------
  /**
   * A wheel over a head: its sideways part scrolls the heads, and never the days; up and down is
   * the browser's. `all`: over the scrollbar, which is not in the frame: up and down too.
   */
  wheel(e: WheelEvent, all = false) {
    if (e.ctrlKey || e.defaultPrevented || !e.cancelable || this.state.max === 0) return;
    const frame = this.frame();
    const unit = e.deltaMode === 1 ? WHEEL_LINE : e.deltaMode === 2 ? this.state.width : 1;
    // Shift turns a mouse's wheel sideways; not every browser says so in `deltaX`.
    const turned = e.shiftKey && e.deltaX === 0;
    const dx = turned ? e.deltaY : e.deltaX;
    const dy = turned ? 0 : e.deltaY;
    if (dx === 0 && !all) return;
    const top = frame?.scrollTop;
    if (frame && dy !== 0) frame.scrollTop += dy * unit;
    if (dx !== 0) this.moveTo(this.state.left + dx * unit);
    if (dx !== 0 || frame?.scrollTop !== top) e.preventDefault();
  }

  /** The browser scrolled one head itself (a focus, a find in the page): all of them go there. */
  private absorb(cell: HTMLElement) {
    const by = cell.scrollLeft;
    if (by === 0) return;
    cell.scrollLeft = 0;
    this.moveTo(this.state.left + by);
  }

  private reveal(cell: HTMLElement, target: Element) {
    this.absorb(cell);
    const box = cell.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const before = r.left - box.left - REVEAL_PAD;
    const after = r.right - box.right + REVEAL_PAD;
    if (before < 0) this.moveTo(this.state.left + before);
    else if (after > 0) this.moveTo(this.state.left + Math.min(after, before));
  }
}
