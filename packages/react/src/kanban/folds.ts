import { useCallback, useMemo, useState } from "react";
import { storage } from "../lib/storage.js";
import type { KanbanColumnsProp, KanbanLanesProp } from "./host.js";

/*
 * What is folded on a kanban board: its columns (bucket ids) on the plain board and the lanes
 * board alike (K1), and on the lanes board its lanes per lane field (lane keys, the no-value
 * lane as ""), so switching the lane field keeps each field's folds (TCK672TUCJ). One state per
 * board, kept through `UdcStorage` unless the host controls it: a column folded on the plain
 * board is folded when lanes are switched on, and the other way round. The lane a phone-width
 * board shows is kept beside it.
 */

export interface FoldState {
  /** Folded columns: bucket ids. */
  columns: string[];
  /** Folded lanes, per lane field: lane keys (`""` for the no-value lane). */
  lanes: Record<string, string[]>;
  /** The lane a phone-width board shows, per lane field. */
  phoneLane: Record<string, string>;
}

export const NO_FOLDS: FoldState = { columns: [], lanes: {}, phoneLane: {} };

/** The key of a board's folds; the lanes board's since 0.15, now both boards'. */
export const foldStorageKey = (collection: string, boardId: string) =>
  `udc:kanban:lanes:${collection}:${boardId}`;

const strings = (x: unknown): string[] =>
  Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === "string"))] : [];

const record = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};

/** The board's stored folds: nothing folded when none are stored or they do not parse. */
export function loadFolds(collection: string, boardId: string): FoldState {
  const raw = storage.get(foldStorageKey(collection, boardId));
  if (!raw) return NO_FOLDS;
  try {
    const v = record(JSON.parse(raw));
    const lanes: Record<string, string[]> = {};
    for (const [field, keys] of Object.entries(record(v.lanes))) lanes[field] = strings(keys);
    const phoneLane: Record<string, string> = {};
    for (const [field, key] of Object.entries(record(v.phoneLane))) {
      if (typeof key === "string") phoneLane[field] = key;
    }
    return { columns: strings(v.columns), lanes, phoneLane };
  } catch {
    return NO_FOLDS;
  }
}

export function saveFolds(collection: string, boardId: string, state: FoldState): void {
  storage.set(foldStorageKey(collection, boardId), JSON.stringify(state));
}

/** `ids` with `id` in it or out of it. */
export function toggledIds(ids: readonly string[], id: string, on: boolean): string[] {
  const rest = ids.filter((x) => x !== id);
  return on ? [...rest, id] : rest;
}

/** The same ids, in any order. */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((x) => set.has(x));
}

/**
 * The folded columns of those drawn now: an id the board no longer has (a deleted column) is
 * ignored, not an error.
 */
export function foldedColumnsNow(
  columns: readonly string[],
  bucketIds: readonly string[],
): ReadonlySet<string> {
  const set = new Set(columns);
  return new Set(bucketIds.filter((b) => set.has(b)));
}

/**
 * The folded columns of a state and the host's props, first given first:
 * `kanbanColumns.folded`, `kanbanLanes.folded.columns` (when `kanbanLanes.folded` is given),
 * the board's own.
 */
export function effectiveColumns(
  own: readonly string[],
  columnsProp: KanbanColumnsProp | undefined,
  lanesProp: KanbanLanesProp | undefined,
): string[] {
  if (columnsProp?.folded !== undefined) return [...columnsProp.folded];
  if (lanesProp?.folded !== undefined) return [...(lanesProp.folded.columns ?? [])];
  return [...own];
}

/** A change of the folds: the columns, and on the lanes board one field's lanes. */
export interface FoldChange {
  columns: readonly string[];
  lanes?: { field: string; keys: readonly string[] } | undefined;
}

/**
 * A board's folds, one state for the plain board and the lanes board (the renderer holds it, so
 * a switch between them keeps it). The columns: the host's (`kanbanColumns.folded`, else
 * `kanbanLanes.folded.columns`) or the board's own. Stored through `UdcStorage` unless the host
 * controls `kanbanLanes.folded` (then nothing is stored, as in 0.15); the stored columns are
 * written only while the host controls no columns. `kanbanColumns.onFoldedChange` hears every
 * column change, controlled or not.
 */
export function useBoardFolds(args: {
  collection: string;
  boardId: string;
  columnsProp: KanbanColumnsProp | undefined;
  lanesProp: KanbanLanesProp | undefined;
}) {
  const { collection, boardId, columnsProp, lanesProp } = args;
  const lanesControlled = lanesProp?.folded !== undefined;
  const hostColumns = columnsProp?.folded;
  const key = `${collection}\u001f${boardId}`;
  const [own, setOwn] = useState<{ key: string; state: FoldState }>(() => ({
    key,
    state: lanesControlled ? NO_FOLDS : loadFolds(collection, boardId),
  }));
  // Another board: its own folds.
  const state =
    own.key === key ? own.state : lanesControlled ? NO_FOLDS : loadFolds(collection, boardId);
  if (own.key !== key) setOwn({ key, state });

  const lanesFolded = lanesProp?.folded;
  const columns = useMemo(
    () => effectiveColumns(state.columns, { folded: hostColumns }, { folded: lanesFolded }),
    [state.columns, hostColumns, lanesFolded],
  );

  const write = useCallback(
    (next: FoldState) => {
      setOwn({ key, state: next });
      if (!lanesControlled) saveFolds(collection, boardId, next);
    },
    [key, lanesControlled, collection, boardId],
  );

  const onColumnsChange = columnsProp?.onFoldedChange;
  const change = useCallback(
    (next: FoldChange) => {
      const ownColumns = hostColumns === undefined;
      if (!lanesControlled && (ownColumns || next.lanes)) {
        write({
          ...state,
          columns: ownColumns ? [...next.columns] : state.columns,
          lanes: next.lanes
            ? { ...state.lanes, [next.lanes.field]: [...next.lanes.keys] }
            : state.lanes,
        });
      }
      if (!sameIds(next.columns, columns)) onColumnsChange?.([...next.columns]);
    },
    [hostColumns, lanesControlled, write, state, columns, onColumnsChange],
  );

  const onLanesChange = lanesProp?.onFoldedChange;
  /**
   * Fold or unfold a column of the plain board. `kanbanLanes.onFoldedChange` hears it only when
   * `kanbanLanes.folded` holds the columns (its host has to draw the change); its lanes as given.
   */
  const setColumn = useCallback(
    (bucket: string, on: boolean) => {
      const next = toggledIds(columns, bucket, on);
      change({ columns: next });
      if (lanesFolded !== undefined && hostColumns === undefined) {
        onLanesChange?.({ columns: next, lanes: [...(lanesFolded.lanes ?? [])] });
      }
    },
    [columns, change, lanesFolded, hostColumns, onLanesChange],
  );

  return useMemo(
    () => ({ state, columns, write, change, setColumn }),
    [state, columns, write, change, setColumn],
  );
}

export type BoardFolds = ReturnType<typeof useBoardFolds>;
