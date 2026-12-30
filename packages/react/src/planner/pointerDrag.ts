// The pointer of a planner's drag, from the press to its end: when a press becomes a drag (a few
// px for a mouse, a still press for a finger, M10), every move and every scroll under it, Escape,
// and the browser's own selection, native drag and long-press menu held back meanwhile. What is
// dragged and where it lands is the caller's: an item in its planner, or a payload (R6).
import type { PlannerDragPointer } from "./dnd.js";
import type { PlannerDragPoint } from "./PlannerDragCard.js";

/** How far (px) the pointer moves before a press on a bar becomes a drag. */
const DRAG_THRESHOLD = 4;
/**
 * Touch (M10): how long (ms) a finger rests on a bar or a card before it is picked up, and how
 * far (px) it may move meanwhile — further is a swipe, which scrolls as it always did.
 */
const TOUCH_HOLD_MS = 300;
const TOUCH_SLOP = 8;

export interface PlannerPointerHandlers {
  /** The press became a drag, the pointer at `at`; a `move` follows. */
  start(at: PlannerDragPoint): void;
  /** What is under `at` may have changed: the pointer moved, or (`moved: false`) a scroll did it. */
  move(at: PlannerDragPoint, moved: boolean): void;
  /** Over: dropped (`commit`) or cancelled. `started`: it had become a drag. */
  end(e: { commit: boolean; started: boolean; touch: boolean }): void;
  /** A finger holds the source, or no longer: the page must not scroll under it. */
  hold?: ((held: boolean) => void) | undefined;
}

export function trackPlannerPointer(
  doc: Document,
  pointer: Omit<PlannerDragPointer, "button">,
  on: PlannerPointerHandlers,
): void {
  const { pointerId } = pointer;
  // A finger: picked up after a still press (the page scrolls under a swipe); a mouse or a pen
  // at once.
  const touch = pointer.pointerType === "touch";
  const from: PlannerDragPoint = { x: pointer.clientX, y: pointer.clientY };
  let armed = !touch;
  let started = false;
  let last = from;

  const start = () => {
    started = true;
    doc.getSelection?.()?.removeAllRanges();
    on.start(last);
  };
  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    last = { x: ev.clientX, y: ev.clientY };
    const away = Math.hypot(last.x - from.x, last.y - from.y);
    if (!armed) {
      // Moved before the hold: a swipe, the browser's to scroll.
      if (away > TOUCH_SLOP) finish(false);
      return;
    }
    if (!started) {
      if (away < DRAG_THRESHOLD) return;
      start();
    }
    ev.preventDefault();
    on.move(last, true);
  };
  const onScroll = () => {
    if (started) on.move(last, false);
  };
  const finish = (commit: boolean) => {
    window.clearTimeout(hold);
    if (touch) on.hold?.(false);
    doc.removeEventListener("contextmenu", onNative, true);
    doc.removeEventListener("pointermove", onMove);
    doc.removeEventListener("pointerup", onUp);
    doc.removeEventListener("pointercancel", onCancel);
    doc.removeEventListener("keydown", onKey, true);
    doc.removeEventListener("selectstart", onNative, true);
    doc.removeEventListener("dragstart", onNative, true);
    doc.removeEventListener("scroll", onScroll, true);
    on.end({ commit, started, touch });
  };
  const onUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    last = { x: ev.clientX, y: ev.clientY };
    if (started) on.move(last, false);
    finish(true);
  };
  const onCancel = (ev: PointerEvent) => {
    if (ev.pointerId === pointerId) finish(false);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape" || !started) return;
    ev.preventDefault();
    ev.stopPropagation();
    finish(false);
  };
  // A host's source may be text or a link: the press selects none of it, and the browser's own
  // drag (which would cancel the pointer) does not start. The long press's menu (Android) and
  // callout are not shown while a finger holds an item.
  const onNative = (ev: Event) => ev.preventDefault();
  // The hold: the item is picked up where the finger rests (its drop preview shows at once);
  // from now on the page is kept from scrolling under the finger.
  const hold = touch
    ? window.setTimeout(() => {
        armed = true;
        on.hold?.(true);
        start();
        on.move(last, false);
      }, TOUCH_HOLD_MS)
    : 0;
  if (touch) doc.addEventListener("contextmenu", onNative, true);
  doc.addEventListener("pointermove", onMove);
  doc.addEventListener("pointerup", onUp);
  doc.addEventListener("pointercancel", onCancel);
  doc.addEventListener("keydown", onKey, true);
  doc.addEventListener("selectstart", onNative, true);
  doc.addEventListener("dragstart", onNative, true);
  // Captured: whichever planner's frame scrolls under the pointer (scroll events do not bubble).
  doc.addEventListener("scroll", onScroll, { passive: true, capture: true });
}
