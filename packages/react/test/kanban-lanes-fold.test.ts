// The lanes board's folded state (TCK672TUCJ): kept per board and per lane field through
// `UdcStorage`, ids the board no longer has ignored.

import { afterEach, describe, expect, it } from "vitest";
import {
  foldedNow,
  foldStorageKey,
  foldsOf,
  loadFolds,
  NO_FOLDS,
  saveFolds,
  toggledIds,
  withFolds,
} from "../src/kanban/lanes/fold";
import { setUdcStorage, type UdcStorage } from "../src/lib/storage";

function memoryStorage() {
  const data = new Map<string, string>();
  const store: UdcStorage = {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
  };
  setUdcStorage(store);
  return data;
}

afterEach(() => setUdcStorage(null));

describe("lanes folded-state store", () => {
  it("is keyed per collection and board", () => {
    expect(foldStorageKey("tickets", "B")).toBe("udc:kanban:lanes:tickets:B");
  });

  it("reads nothing folded when nothing is stored, or what is stored does not parse", () => {
    const data = memoryStorage();
    expect(loadFolds("tickets", "B")).toEqual(NO_FOLDS);
    data.set("udc:kanban:lanes:tickets:B", "{not json");
    expect(loadFolds("tickets", "B")).toEqual(NO_FOLDS);
    data.set("udc:kanban:lanes:tickets:B", JSON.stringify([1, 2]));
    expect(loadFolds("tickets", "B")).toEqual(NO_FOLDS);
  });

  it("writes and reads back columns and lanes per lane field, the no-value lane as ''", () => {
    const data = memoryStorage();
    let state = withFolds(NO_FOLDS, "priority", { columns: ["b1"], lanes: ["high", ""] });
    state = withFolds(state, "assignees", { columns: ["b1"], lanes: ["ana"] });
    saveFolds("tickets", "B", state);
    expect(JSON.parse(data.get("udc:kanban:lanes:tickets:B") ?? "")).toEqual({
      columns: ["b1"],
      lanes: { priority: ["high", ""], assignees: ["ana"] },
      phoneLane: {},
    });
    const back = loadFolds("tickets", "B");
    expect(foldsOf(back, "priority")).toEqual({ columns: ["b1"], lanes: ["high", ""] });
    expect(foldsOf(back, "assignees")).toEqual({ columns: ["b1"], lanes: ["ana"] });
    expect(foldsOf(back, "type")).toEqual({ columns: ["b1"], lanes: [] });
    // Another board keeps its own.
    expect(loadFolds("tickets", "C")).toEqual(NO_FOLDS);
  });

  it("drops what is not a string list", () => {
    const data = memoryStorage();
    data.set(
      "udc:kanban:lanes:tickets:B",
      JSON.stringify({
        columns: ["b1", 2, null, "b1"],
        lanes: { priority: ["high", {}], type: "bug" },
        phoneLane: { priority: "low", type: 3 },
      }),
    );
    expect(loadFolds("tickets", "B")).toEqual({
      columns: ["b1"],
      lanes: { priority: ["high"], type: [] },
      phoneLane: { priority: "low" },
    });
  });

  it("ignores ids the board no longer draws", () => {
    const now = foldedNow(
      { columns: ["b1", "gone"], lanes: ["high", "removed", ""] },
      ["b1", "b2"],
      ["low", "high", ""],
    );
    expect([...now.columns]).toEqual(["b1"]);
    expect([...now.lanes]).toEqual(["high", ""]);
  });

  it("toggles an id in or out once", () => {
    expect(toggledIds(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggledIds(["a", "b"], "b", true)).toEqual(["a", "b"]);
    expect(toggledIds(["a", "b"], "a", false)).toEqual(["b"]);
  });
});
