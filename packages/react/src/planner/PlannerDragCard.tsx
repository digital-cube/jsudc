// The card a drag carries (R3): what a host's source draws (`usePlannerDraggable`'s `preview`),
// in a box that follows the pointer over the whole page. Outside the grid nothing else says what
// is being dragged; inside it the drop preview stays, under this. The pointer passes through it
// (the drop's hit test sees what is below), and assistive technology does not read it: the
// source is still on the page.
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { UDC_SCOPE_CLASS } from "../lib/scope.js";

/** The pointer, in the window's px. */
export interface PlannerDragPoint {
  x: number;
  y: number;
}

/** The box's corner from the pointer (px): beside it, so what is under it shows. */
const OFFSET = 12;
/** The least the box keeps from the window's edges (px). */
const EDGE = 4;

/** Beside the pointer, below and after it; kept inside the window at its end and its bottom. */
export function placePlannerDragCard(el: HTMLElement, at: PlannerDragPoint): void {
  const view = el.ownerDocument.documentElement;
  const within = (want: number, size: number, room: number) =>
    room > 0 ? Math.max(EDGE, Math.min(want, room - size - EDGE)) : want;
  const x = within(at.x + OFFSET, el.offsetWidth, view.clientWidth);
  const y = within(at.y + OFFSET, el.offsetHeight, view.clientHeight);
  el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

/**
 * `at` is where the pointer is when the box is drawn; from then on the planner moves it through
 * `move` (no render per move of the pointer).
 */
export function PlannerDragCard({
  at,
  move,
  children,
}: {
  at: RefObject<PlannerDragPoint>;
  move: RefObject<(() => void) | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Every render: the host's content may have changed its size.
  useLayoutEffect(() => {
    const place = () => {
      if (ref.current) placePlannerDragCard(ref.current, at.current);
    };
    place();
    move.current = place;
    return () => {
      move.current = null;
    };
  });
  return createPortal(
    <div
      ref={ref}
      aria-hidden="true"
      className={`${UDC_SCOPE_CLASS} udc-planner-drag-card`}
      data-testid="planner-drag-card"
    >
      {children}
    </div>,
    document.body,
  );
}
