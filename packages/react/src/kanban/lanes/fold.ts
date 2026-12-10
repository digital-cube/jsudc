import { useCallback, useMemo, useState } from "react";
import { storage } from "../../lib/storage.js";
import type { KanbanFolded, KanbanLanesProp } from "../host.js";

/*
 * What is folded on a lanes board (TCK672TUCJ): its columns (bucket ids), and its lanes per
 * lane field (lane keys, the no-value lane as ""), so switching the lane field keeps each
 * field's folds. Kept per board through `UdcStorage` unless the host controls it
 * (`kanbanLanes.folded`). The lane a phone-width board shows is kept beside it.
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

/**
 * What is folded of what is drawn now: an id the board no longer has (a deleted column, a lane
 * no card holds any more) is ignored, not an error.
 */
export function foldedNow(
  folded: KanbanFolded,
  bucketIds: readonly string[],
  laneKeys: readonly string[],
): { columns: ReadonlySet<string>; lanes: ReadonlySet<string> } {
  const cols = new Set(folded.columns ?? []);
  const lanes = new Set(folded.lanes ?? []);
  return {
    columns: new Set(bucketIds.filter((b) => cols.has(b))),
    lanes: new Set(laneKeys.filter((l) => lanes.has(l))),
  };
}

/** The field's view of the state: the shape `kanbanLanes.folded` has. */
export const foldsOf = (state: FoldState, field: string): Required<KanbanFolded> => ({
  columns: state.columns,
  lanes: state.lanes[field] ?? [],
});

/** `ids` with `id` in it or out of it. */
export function toggledIds(ids: readonly string[], id: string, on: boolean): string[] {
  const rest = ids.filter((x) => x !== id);
  return on ? [...rest, id] : rest;
}

/** The folds after a change of the field's view (`next`): the other fields' lanes stay. */
export const withFolds = (
  state: FoldState,
  field: string,
  next: Required<KanbanFolded>,
): FoldState => ({
  ...state,
  columns: [...next.columns],
  lanes: { ...state.lanes, [field]: [...next.lanes] },
});

/**
 * The lanes board's folds for its board and lane field: the host's (`kanbanLanes.folded`, then
 * nothing is stored) or the board's own, kept through `UdcStorage`. `onFoldedChange` hears every
 * change either way.
 */
export function useLaneFolds(args: {
  collection: string;
  boardId: string;
  field: string;
  lanesProp: KanbanLanesProp | undefined;
}) {
  const { collection, boardId, field, lanesProp } = args;
  const controlled = lanesProp?.folded !== undefined;
  const key = `${collection}\u001f${boardId}`;
  const [own, setOwn] = useState<{ key: string; state: FoldState }>(() => ({
    key,
    state: controlled ? NO_FOLDS : loadFolds(collection, boardId),
  }));
  // Another board: its own folds.
  const state =
    own.key === key ? own.state : controlled ? NO_FOLDS : loadFolds(collection, boardId);
  if (own.key !== key) setOwn({ key, state });

  const hostFolded = lanesProp?.folded;
  const folded: Required<KanbanFolded> = useMemo(
    () =>
      hostFolded !== undefined
        ? { columns: hostFolded.columns ?? [], lanes: hostFolded.lanes ?? [] }
        : foldsOf(state, field),
    [hostFolded, state, field],
  );
  const onFoldedChange = lanesProp?.onFoldedChange;

  const write = useCallback(
    (next: FoldState) => {
      setOwn({ key, state: next });
      if (!controlled) saveFolds(collection, boardId, next);
    },
    [key, controlled, collection, boardId],
  );

  const change = useCallback(
    (next: Required<KanbanFolded>) => {
      if (!controlled) write(withFolds(state, field, next));
      onFoldedChange?.({ columns: [...next.columns], lanes: [...next.lanes] });
    },
    [controlled, write, state, field, onFoldedChange],
  );

  const setPhoneLane = useCallback(
    (lane: string) => write({ ...state, phoneLane: { ...state.phoneLane, [field]: lane } }),
    [write, state, field],
  );

  return useMemo(
    () => ({
      folded,
      phoneLane: state.phoneLane[field] as string | undefined,
      setLane: (lane: string, on: boolean) =>
        change({ ...folded, lanes: toggledIds(folded.lanes, lane, on) }),
      setColumn: (bucket: string, on: boolean) =>
        change({ ...folded, columns: toggledIds(folded.columns, bucket, on) }),
      /** Fold every lane of `keys`, or (`false`) unfold them. */
      setLanes: (keys: readonly string[], on: boolean) =>
        change({
          ...folded,
          lanes: on
            ? [...new Set([...folded.lanes, ...keys])]
            : folded.lanes.filter((k) => !keys.includes(k)),
        }),
      /** Unfold a lane and a column at once (a card moved there). */
      open: (lane: string, bucket: string) => {
        if (!folded.lanes.includes(lane) && !folded.columns.includes(bucket)) return;
        change({
          columns: folded.columns.filter((c) => c !== bucket),
          lanes: folded.lanes.filter((l) => l !== lane),
        });
      },
      setPhoneLane,
    }),
    [folded, state.phoneLane, field, change, setPhoneLane],
  );
}

export type LaneFolds = ReturnType<typeof useLaneFolds>;
