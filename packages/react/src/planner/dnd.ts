// The planner's drag, opened to a host's own elements (J8c): a host whose list of unplaced work
// is not a collection view makes its elements a SOURCE (`usePlannerDraggable`: a press starts
// the planner's own drag of that row) and a TARGET (`usePlannerDropTarget`: a drop takes every
// row value off, as on the built-in unplaced column) of the same drag. The planner registers
// itself per collection; the drag itself, its checks (`canDrag`, `canDrop`, `beforeChange`) and
// its writes stay the planner's. The built-in column uses these very hooks. A source may also
// carry a payload that is no row of the planner it lands on (R6, `payloadDrag.ts`).
import type { Row } from "@jsudc/core";
import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useId,
  useRef,
  useState,
} from "react";
import { PLANNER_DROP_ATTR, PLANNER_DROP_COLLECTION_ATTR, usePlannerDrag } from "./dragSnapshot.js";
import { usePlannerLink } from "./link.js";
import { startPayloadDrag } from "./payloadDrag.js";

export { type PlannerDragOver, type PlannerDragSnapshot, usePlannerDrag } from "./dragSnapshot.js";

/** The pointer that starts a drag. */
export interface PlannerDragPointer {
  pointerId: number;
  clientX: number;
  clientY: number;
  button: number;
  /** `touch`: the drag starts after a press held still (M10), a swipe scrolls. */
  pointerType?: string | undefined;
}

/**
 * A planner's way in: start its drag of `row` from an element outside its grid, with the card
 * the drag carries (`preview`), when the source draws one.
 */
export type PlannerDragStarter = (
  pointer: PlannerDragPointer,
  row: Row,
  preview?: (() => ReactNode) | undefined,
) => void;

const starters = new Map<string, PlannerDragStarter[]>();

/** A planner of `collection` takes drags started outside it (the last one mounted wins). */
export function registerPlannerDragStarter(
  collection: string,
  start: PlannerDragStarter,
): () => void {
  const list = starters.get(collection) ?? [];
  list.push(start);
  starters.set(collection, list);
  return () => {
    const now = starters.get(collection) ?? [];
    const rest = now.filter((s) => s !== start);
    if (rest.length) starters.set(collection, rest);
    else starters.delete(collection);
  };
}

export interface PlannerDraggableArgs {
  /** The collection of the planner that takes the drag. */
  collection: string;
  /** The row to drag: a row of that collection as `list` returns it (its id and version). */
  row: Row;
  /** Not draggable now (the planner's `canDrag` is asked as well). */
  disabled?: boolean | undefined;
  /**
   * The card the drag carries (R3): drawn in a box that follows the pointer over the whole page
   * (`data-testid="planner-drag-card"`, on `<body>`, over everything, the pointer passing through
   * it), from the start of the drag — after the threshold; for a finger, after the still press —
   * until the drop or its cancel. The planner draws it, so what it returns reads the planner's
   * React context, not the source's; it may hold a component that calls `usePlannerDrag()`.
   * Without it, or when it returns nothing, no box: only the grid's own drop preview shows. The
   * box's look: `--udc-planner-drag-card-max-width`, `-shadow`, `-radius`.
   */
  preview?: (() => ReactNode) | undefined;
  payload?: undefined;
}

/** A source of something that is not a row of the planner it is dropped on (R6). */
export interface PlannerPayloadDraggableArgs {
  /**
   * Anything: the planner under the pointer hands it to its host (`canDropOutside`,
   * `onOutsideDrop`) and writes nothing itself. `undefined`: nothing to drag.
   */
  payload: unknown;
  /**
   * The collection (or several) whose planner may take it. Left out: any planner on the page with
   * `onOutsideDrop`.
   */
  to?: string | readonly string[] | undefined;
  /** Not draggable now. */
  disabled?: boolean | undefined;
  /**
   * The card the drag carries, as `PlannerDraggableArgs.preview`; drawn by a planner that may take
   * the payload. Give one: the grid shows only which cell is under the pointer, not what is dragged.
   */
  preview?: (() => ReactNode) | undefined;
  collection?: undefined;
  row?: undefined;
}

/**
 * A host's own element as a SOURCE of the planner's drag: spread `props` on it. A press and a
 * move start the planner's drag of `row`, which lands on a row and a day of the grid (or on a
 * drop target) as a card of the built-in unplaced column does. `dragging`: this row is being
 * dragged now; the element then carries `data-drag-source` too (the fade is the host's to draw).
 * `preview`: the card that follows the pointer. The hook needs no planner above it: `collection`
 * names it, and the element may be anywhere on the page. Nothing happens while no planner of
 * `collection` is mounted.
 *
 * With `payload` in place of `collection` and `row` it drags something that is no row of the
 * planner: what a drop does is `onOutsideDrop` of the planner it lands on, and nothing happens
 * while no planner that takes it (`to`) is mounted.
 */
export function usePlannerDraggable(args: PlannerDraggableArgs | PlannerPayloadDraggableArgs) {
  const drag = usePlannerDrag();
  const link = usePlannerLink();
  const [carried, setCarried] = useState(false);
  const dragging = args.row
    ? !drag?.payload && drag?.collection === args.collection && drag.id === args.row.__meta.id
    : carried;
  // The latest `preview` is drawn, and it outlives the source (a row a virtual list unmounts).
  const latest = useRef(args);
  latest.current = args;
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const now = latest.current;
      if (now.disabled || e.button !== 0) return;
      const pointer: PlannerDragPointer = {
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        button: e.button,
        pointerType: e.pointerType,
      };
      const card = now.preview ? () => latest.current.preview?.() : undefined;
      if (now.row) {
        const list = starters.get(now.collection);
        list?.[list.length - 1]?.(pointer, now.row, card);
      } else if (now.payload !== undefined) {
        startPayloadDrag(e.currentTarget.ownerDocument, pointer, {
          payload: now.payload,
          to: typeof now.to === "string" ? [now.to] : now.to,
          from: null,
          link,
          card,
          onStart: () => setCarried(true),
          onEnd: () => setCarried(false),
        });
      }
    },
    [link],
  );
  return {
    props: {
      onPointerDown,
      "data-planner-source": "",
      "data-drag-source": dragging ? "" : undefined,
      style: { touchAction: "none" as const },
    },
    dragging,
  };
}

export interface PlannerDropTargetArgs {
  /** The collection of the planner whose drag it takes. */
  collection: string;
  /** No target now: `props` holds no attribute and `over` stays `false`. */
  disabled?: boolean | undefined;
}

/**
 * A host's own element as a TARGET of the planner's drag: spread `props` on it. A bar or a card
 * dropped on it takes every row value off (the row field emptied; `canDrop` is asked with
 * `{rowValue: null, unplaced: true}`, `beforeChange` with `toRow: null`), as on the built-in
 * unplaced column. `dragging`: a drag of the planner is on; `over`: it is over this element;
 * `allowed`: a drop here would be written; `refused`: `canDrop` refuses it. It works with the
 * built-in column off (`planner.unplaced: false`) and anywhere on the page. A payload (R6) dropped
 * on it goes to `onOutsideDrop` of that collection's planner, with `unplaced: true`.
 */
export function usePlannerDropTarget({ collection, disabled }: PlannerDropTargetArgs) {
  const id = useId();
  const drag = usePlannerDrag();
  // A payload may land here when a planner of the collection takes it.
  const mine =
    (drag?.payload ? drag.to?.includes(collection) : drag?.collection === collection) && drag
      ? drag
      : null;
  const over = !disabled && mine?.over?.type === "unplaced" && mine.over.id === id;
  const props: Record<string, string> = disabled
    ? {}
    : { [PLANNER_DROP_ATTR]: id, [PLANNER_DROP_COLLECTION_ATTR]: collection };
  return {
    props,
    dragging: mine !== null,
    over,
    allowed: over && mine?.allowed === true,
    /** Over it, the drop would change something, and `canDrop` refuses it. */
    refused: over && mine?.moved === true && !mine.allowed,
  };
}
