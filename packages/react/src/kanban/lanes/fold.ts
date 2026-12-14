import { useCallback, useMemo } from "react";
import { type BoardFolds, type FoldState, toggledIds } from "../folds.js";
import type { KanbanFolded, KanbanLanesProp } from "../host.js";

/*
 * What is folded on a lanes board (TCK672TUCJ): the board's columns (one state with the plain
 * board, `../folds.ts`, K1), and its lanes per lane field (lane keys, the no-value lane as ""),
 * so switching the lane field keeps each field's folds. Kept per board through `UdcStorage`
 * unless the host controls it (`kanbanLanes.folded`). The lane a phone-width board shows is kept
 * beside it.
 */

export {
  type FoldState,
  foldStorageKey,
  loadFolds,
  NO_FOLDS,
  saveFolds,
  toggledIds,
} from "../folds.js";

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
 * The lanes board's folds for its lane field, on the board's folds (`useBoardFolds`): the
 * columns as they say, the lanes the host's (`kanbanLanes.folded`, then nothing is stored) or
 * the board's own, kept through `UdcStorage`. `kanbanLanes.onFoldedChange` hears every change
 * either way.
 */
export function useLaneFolds(args: {
  folds: BoardFolds;
  field: string;
  lanesProp: KanbanLanesProp | undefined;
}) {
  const { folds, field, lanesProp } = args;
  const { state, columns, write, change: changeBoard } = folds;
  const hostFolded = lanesProp?.folded;
  const folded: Required<KanbanFolded> = useMemo(
    () => ({
      columns,
      lanes: hostFolded !== undefined ? (hostFolded.lanes ?? []) : (state.lanes[field] ?? []),
    }),
    [columns, hostFolded, state, field],
  );
  const onFoldedChange = lanesProp?.onFoldedChange;

  const change = useCallback(
    (next: Required<KanbanFolded>) => {
      changeBoard({ columns: next.columns, lanes: { field, keys: next.lanes } });
      onFoldedChange?.({ columns: [...next.columns], lanes: [...next.lanes] });
    },
    [changeBoard, field, onFoldedChange],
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
