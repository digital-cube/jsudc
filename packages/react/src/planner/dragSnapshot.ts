// The planner's drag in progress, as anything on the page sees it. One for the document, linked
// planners or not: there is one pointer, and a host's element that shows the drag
// (`usePlannerDropTarget`, `usePlannerDrag`) may stand outside every provider.
import { useSyncExternalStore } from "react";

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
  /**
   * The collection of the dragged row. Of a `payload`: that of the planner it is over, `""` while
   * it is over none.
   */
  collection: string;
  /** The dragged row's id; `""` for a `payload`. */
  id: string;
  over: PlannerDragOver;
  /** A drop here would change something. */
  moved: boolean;
  /** A drop here would be written (it changes something and `canDrop` does not refuse it). */
  allowed: boolean;
  /** What is dragged is no row of the planner it is over, but a payload for `onOutsideDrop` (R6). */
  payload?: true;
  /** A `payload`'s: the collections of the planners on the page that may take it. */
  to?: readonly string[];
}

/** The attribute a drop target of the planner's drag carries (its value: the target's id). */
export const PLANNER_DROP_ATTR = "data-planner-drop";
/** The collection a drop target is for. */
export const PLANNER_DROP_COLLECTION_ATTR = "data-planner-collection";

let snapshot: PlannerDragSnapshot | null = null;
const listeners = new Set<() => void>();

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
      snapshot.payload === next.payload &&
      JSON.stringify(snapshot.over) === JSON.stringify(next.over) &&
      JSON.stringify(snapshot.to) === JSON.stringify(next.to));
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
