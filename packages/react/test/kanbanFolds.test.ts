// K1: the folded columns, one state for the plain board and the lanes board (`useBoardFolds`):
// the precedence of `kanbanColumns.folded`, `kanbanLanes.folded.columns` and the stored state,
// what is stored, who hears a change, and ids the board no longer has.

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  effectiveColumns,
  foldedColumnsNow,
  foldStorageKey,
  sameIds,
  useBoardFolds,
} from "../src/kanban/folds";
import type { KanbanColumnsProp, KanbanLanesProp } from "../src/kanban/host";
import { useLaneFolds } from "../src/kanban/lanes/fold";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";

function memoryStorage(initial: Record<string, unknown> = {}) {
  const data = new Map<string, string>(
    Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]),
  );
  const store: UdcStorage = {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
  };
  setUdcStorage(store);
  return data;
}

afterEach(() => setUdcStorage(null));

const KEY = foldStorageKey("tickets", "B");
const stored = (data: Map<string, string>) => JSON.parse(data.get(KEY) ?? "null");

const hook = (props: { columns?: KanbanColumnsProp; lanes?: KanbanLanesProp }) =>
  renderHook(
    (p: { columns?: KanbanColumnsProp; lanes?: KanbanLanesProp }) =>
      useBoardFolds({
        collection: "tickets",
        boardId: "B",
        columnsProp: p.columns,
        lanesProp: p.lanes,
      }),
    { initialProps: props },
  );

describe("K1 folded columns: precedence", () => {
  it("kanbanColumns.folded, else kanbanLanes.folded.columns, else the own state", () => {
    expect(effectiveColumns(["s"], { folded: ["c"] }, { folded: { columns: ["l"] } })).toEqual([
      "c",
    ]);
    expect(effectiveColumns(["s"], { folded: [] }, { folded: { columns: ["l"] } })).toEqual([]);
    expect(effectiveColumns(["s"], undefined, { folded: { columns: ["l"] } })).toEqual(["l"]);
    // `kanbanLanes.folded` given without columns: none folded, as in 0.17.0.
    expect(effectiveColumns(["s"], { onFoldedChange: () => {} }, { folded: {} })).toEqual([]);
    expect(effectiveColumns(["s"], undefined, { onFoldedChange: () => {} })).toEqual(["s"]);
  });

  it("ignores ids the board no longer has, and compares ids in any order", () => {
    expect([...foldedColumnsNow(["b2", "gone", "b1"], ["b1", "b2", "b3"])]).toEqual(["b1", "b2"]);
    expect(sameIds(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameIds(["a"], ["a", "b"])).toBe(false);
  });
});

describe("K1 useBoardFolds", () => {
  it("uncontrolled: reads and writes the lanes board's stored state, its lanes kept", () => {
    const data = memoryStorage({
      [KEY]: { columns: ["b1"], lanes: { priority: ["high"] }, phoneLane: { priority: "low" } },
    });
    const onFoldedChange = vi.fn();
    const { result } = hook({ columns: { onFoldedChange } });
    expect(result.current.columns).toEqual(["b1"]);
    act(() => result.current.setColumn("b2", true));
    expect(result.current.columns).toEqual(["b1", "b2"]);
    expect(onFoldedChange).toHaveBeenLastCalledWith(["b1", "b2"]);
    expect(stored(data)).toEqual({
      columns: ["b1", "b2"],
      lanes: { priority: ["high"] },
      phoneLane: { priority: "low" },
    });
    act(() => result.current.setColumn("b1", false));
    expect(stored(data).columns).toEqual(["b2"]);
    expect(onFoldedChange).toHaveBeenLastCalledWith(["b2"]);
  });

  it("controlled by kanbanColumns.folded: draws the prop, stores nothing, reports the change", () => {
    const data = memoryStorage({ [KEY]: { columns: ["b9"], lanes: {}, phoneLane: {} } });
    const onFoldedChange = vi.fn();
    const { result, rerender } = hook({ columns: { folded: ["b1"], onFoldedChange } });
    expect(result.current.columns).toEqual(["b1"]);
    act(() => result.current.setColumn("b2", true));
    expect(onFoldedChange).toHaveBeenLastCalledWith(["b1", "b2"]);
    expect(result.current.columns).toEqual(["b1"]);
    expect(stored(data).columns).toEqual(["b9"]);
    rerender({ columns: { folded: ["b2"], onFoldedChange } });
    expect(result.current.columns).toEqual(["b2"]);
  });

  it("kanbanLanes.folded holds the columns: nothing stored, both callbacks told", () => {
    const data = memoryStorage();
    const onColumns = vi.fn();
    const onLanes = vi.fn();
    const { result } = hook({
      columns: { onFoldedChange: onColumns },
      lanes: { folded: { columns: ["b1"], lanes: ["high"] }, onFoldedChange: onLanes },
    });
    expect(result.current.columns).toEqual(["b1"]);
    act(() => result.current.setColumn("b2", true));
    expect(onColumns).toHaveBeenLastCalledWith(["b1", "b2"]);
    expect(onLanes).toHaveBeenLastCalledWith({ columns: ["b1", "b2"], lanes: ["high"] });
    expect(data.get(KEY)).toBeUndefined();
  });

  it("the lanes board on it: a lane change tells kanbanColumns nothing, a column change does", () => {
    const data = memoryStorage();
    const onColumns = vi.fn();
    const onLanes = vi.fn();
    const { result } = renderHook(() => {
      const folds = useBoardFolds({
        collection: "tickets",
        boardId: "B",
        columnsProp: { onFoldedChange: onColumns },
        lanesProp: { onFoldedChange: onLanes },
      });
      return useLaneFolds({ folds, field: "priority", lanesProp: { onFoldedChange: onLanes } });
    });
    act(() => result.current.setLane("high", true));
    expect(onColumns).not.toHaveBeenCalled();
    expect(onLanes).toHaveBeenLastCalledWith({ columns: [], lanes: ["high"] });
    act(() => result.current.setColumn("b1", true));
    expect(onColumns).toHaveBeenLastCalledWith(["b1"]);
    expect(onLanes).toHaveBeenLastCalledWith({ columns: ["b1"], lanes: ["high"] });
    expect(stored(data)).toMatchObject({ columns: ["b1"], lanes: { priority: ["high"] } });
  });

  it("the lanes board with kanbanColumns.folded: columns drawn from it, lanes still stored", () => {
    const data = memoryStorage({ [KEY]: { columns: ["b9"], lanes: {}, phoneLane: {} } });
    const { result } = renderHook(() => {
      const folds = useBoardFolds({
        collection: "tickets",
        boardId: "B",
        columnsProp: { folded: ["b2"] },
        lanesProp: undefined,
      });
      return useLaneFolds({ folds, field: "priority", lanesProp: undefined });
    });
    expect(result.current.folded).toEqual({ columns: ["b2"], lanes: [] });
    act(() => result.current.setLane("low", true));
    expect(stored(data)).toMatchObject({ columns: ["b9"], lanes: { priority: ["low"] } });
  });
});
