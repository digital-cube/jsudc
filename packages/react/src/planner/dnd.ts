// The planner's drag, opened to a host's own elements (J8c): a host whose list of unplaced work
// is not a collection view makes its elements a SOURCE (`usePlannerDraggable`: a press starts
// the planner's own drag of that row) and a TARGET (`usePlannerDropTarget`: a drop takes every
// row value off, as on the built-in unplaced column) of the same drag. The planner registers
// itself per collection; the drag itself, its checks (`canDrag`, `canDrop`, `beforeChange`) and
// its writes stay the planner's. The built-in column uses these very hooks.
import type { Row } from "@jsudc/core";
import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useId,
  useRef,
  useSyncExternalStore,
} from "react";

/**
 * Where a drag of the planner is now: over a row (`row`; `head`: over its head, with
 * `planner.rowHeadDrop`), a drop target (`unplaced`), nothing.
 */
export type PlannerDragOver =
  | { type: "row"; key: string; head?: true }
  | { type: "unplaced"; id: string }
  | null;

/** The planner's drag in progress, as the hooks see it. */
export interface PlannerDragSnapshot {
  collection: string;
  /** The dragged row's id. */
  id: string;
  over: PlannerDragOver;
  /** A drop here would change something. */
  moved: boolean;
  /** A drop here would be written (it changes something and `canDrop` does not refuse it). */
  allowed: boolean;
}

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
let snapshot: PlannerDragSnapshot | null = null;
const listeners = new Set<() => void>();

/** The attribute a drop target of the planner's drag carries (its value: the target's id). */
export const PLANNER_DROP_ATTR = "data-planner-drop";
/** The collection a drop target is for. */
export const PLANNER_DROP_COLLECTION_ATTR = "data-planner-collection";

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

/** The planner's drag as it is now (the planner sets it; `null` when there is none). */
export function setPlannerDragSnapshot(next: PlannerDragSnapshot | null): void {
  const same =
    snapshot === next ||
    (snapshot !== null &&
      next !== null &&
      snapshot.collection === next.collection &&
      snapshot.id === next.id &&
      snapshot.allowed === next.allowed &&
      snapshot.moved === next.moved &&
      JSON.stringify(snapshot.over) === JSON.stringify(next.over));
  if (same) return;
  snapshot = next;
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const read = () => snapshot;

/** The planner's drag in progress (any collection), `null` when there is none. */
export function usePlannerDrag(): PlannerDragSnapshot | null {
  return useSyncExternalStore(subscribe, read, read);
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
}

/**
 * A host's own element as a SOURCE of the planner's drag: spread `props` on it. A press and a
 * move start the planner's drag of `row`, which lands on a row and a day of the grid (or on a
 * drop target) as a card of the built-in unplaced column does. `dragging`: this row is being
 * dragged now; the element then carries `data-drag-source` too (the fade is the host's to draw).
 * `preview`: the card that follows the pointer. The hook needs no planner above it: `collection`
 * names it, and the element may be anywhere on the page. Nothing happens while no planner of
 * `collection` is mounted.
 */
export function usePlannerDraggable({ collection, row, disabled, preview }: PlannerDraggableArgs) {
  const drag = usePlannerDrag();
  const dragging = drag?.collection === collection && drag.id === row.__meta.id;
  // The latest one is drawn, and it outlives the source (a row a virtual list unmounts).
  const latestPreview = useRef(preview);
  latestPreview.current = preview;
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (disabled || e.button !== 0) return;
      const list = starters.get(collection);
      const start = list?.[list.length - 1];
      if (!start) return;
      start(
        {
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          button: e.button,
          pointerType: e.pointerType,
        },
        row,
        latestPreview.current ? () => latestPreview.current?.() : undefined,
      );
    },
    [collection, row, disabled],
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
 * built-in column off (`planner.unplaced: false`) and anywhere on the page.
 */
export function usePlannerDropTarget({ collection, disabled }: PlannerDropTargetArgs) {
  const id = useId();
  const drag = usePlannerDrag();
  const mine = drag?.collection === collection ? drag : null;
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
