// `useScrollFrame` (J8a): the scroll frame's controller in a React component. The styled
// `ScrollFrame` (`@jsudc/react/planner`) is built on it; a host that draws its own frame puts
// `ref` on its ONE scroll container (the head and every panel inside it) and gets the same
// contract: one sideways position, where it opens, a reset, panning, the edge auto-scroll.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  createEdgeAutoScroll,
  type EdgeAutoScroll,
  type EdgeAutoScrollOptions,
  ScrollFrameController,
  type ScrollFrameControllerOptions,
  type ScrollFramePosition,
} from "./scrollController.js";

// No layout effect where there is no DOM (a server render): the attach happens in the ref.
const useIsoLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export interface UseScrollFrameOptions extends ScrollFrameControllerOptions {
  /**
   * A change moves the strip back to `initialColumn` (a new period, another person's plan).
   * Nothing else does: re-renders, folding and content that comes or goes keep the position.
   */
  resetKey?: unknown;
}

export interface ScrollFrameApi {
  /** The ref callback for the scroll container: attaches the controller to it, for its lifetime. */
  ref: (el: HTMLElement | null) => void;
  /** The controller itself (`position`, `subscribe`, `scrollToColumn`, `columnWidthPx`). */
  controller: ScrollFrameController;
  /** Put `column` at the content's left edge (after the row heads). */
  scrollToColumn: (column: number, options?: { behavior?: ScrollBehavior }) => void;
  /** Where the strip is now (read, not state: no re-render on scroll). */
  position: () => ScrollFramePosition;
  /** An edge auto-scroll over the container, for a drag; `null` before it is attached. */
  edgeAutoScroll: (options?: EdgeAutoScrollOptions) => EdgeAutoScroll | null;
}

/**
 * The scroll controller for one frame. Options are read on every render; `initialColumn` is
 * applied once per attached container (also when the content arrives after the first render),
 * and again when `resetKey` changes.
 */
export function useScrollFrame(options: UseScrollFrameOptions): ScrollFrameApi {
  const { resetKey, ...controllerOptions } = options;
  const [controller] = useState(() => new ScrollFrameController(controllerOptions));
  controller.setOptions(controllerOptions);

  // A change of `resetKey` (not the first render): back to `initialColumn`.
  const lastReset = useRef(resetKey);
  useIsoLayoutEffect(() => {
    if (Object.is(lastReset.current, resetKey)) return;
    lastReset.current = resetKey;
    controller.reset(controllerOptions.initialColumn);
  });

  // After every render: a pending `initialColumn` the new content (more columns, the rows) can
  // now reach is applied. A no-op once it has been.
  useIsoLayoutEffect(() => {
    controller.settle();
  });

  // No unmount effect: the listeners go with the element (React calls the ref with `null`), so a
  // container that is replaced or comes back is attached again whatever the effects do.
  const ref = useCallback((el: HTMLElement | null) => controller.attach(el), [controller]);
  const scrollToColumn = useCallback(
    (column: number, opts?: { behavior?: ScrollBehavior }) =>
      controller.scrollToColumn(column, opts),
    [controller],
  );
  const position = useCallback(() => controller.position(), [controller]);
  const edgeAutoScroll = useCallback(
    (opts?: EdgeAutoScrollOptions) => {
      const el = controller.element;
      return el ? createEdgeAutoScroll(el, opts) : null;
    },
    [controller],
  );
  return useMemo(
    () => ({ ref, controller, scrollToColumn, position, edgeAutoScroll }),
    [ref, controller, scrollToColumn, position, edgeAutoScroll],
  );
}

/**
 * The first column at the strip's left edge, as state: re-renders only when it changes (a
 * "today" button that shows when today is out of view, a period label).
 */
export function useScrollFrameColumn(controller: ScrollFrameController): number {
  const [column, setColumn] = useState(() => controller.position().column);
  useEffect(() => controller.subscribe((p) => setColumn(p.column)), [controller]);
  return column;
}
