import { UdcClient } from "@jsudc/core/client";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  askBeforeMove,
  type KanbanMove,
  type KanbanMoveAnswer,
  refusedBuckets,
  useKanbanHost,
} from "../src/kanban/host";
import { persistOrder } from "../src/kanban/persist";
import { listOf, mockUdcFetch, row } from "./fetchMock";

const move: KanbanMove = {
  row: row("c1", 3, { title: "A", bucket_id: "b1", order: 100 }),
  fromBucket: "b1",
  toBucket: "b2",
  fromLane: null,
  toLane: null,
  order: 150,
  patch: { bucket_id: "b2", order: 150 },
};

describe("askBeforeMove", () => {
  it("without a host or a beforeMove, the kanban's own patch is sent", async () => {
    expect(await askBeforeMove(undefined, move)).toEqual({ send: move.patch });
    expect(await askBeforeMove({}, move)).toEqual({ send: move.patch });
  });

  it("a patch is sent in place of the kanban's", async () => {
    const beforeMove = vi.fn(() => ({ bucket_id: "b3", order: 7 }));
    expect(await askBeforeMove({ beforeMove }, move)).toEqual({
      send: { bucket_id: "b3", order: 7 },
    });
    expect(beforeMove).toHaveBeenCalledWith(move);
  });

  it('false cancels, "handled" skips (also from a promise)', async () => {
    expect(await askBeforeMove({ beforeMove: () => false }, move)).toEqual({ skip: "cancel" });
    expect(await askBeforeMove({ beforeMove: async () => "handled" as const }, move)).toEqual({
      skip: "handled",
    });
  });

  it.each([[true], [null], [undefined], [["x"]], ["yes"], [3]])(
    "any other answer (%j) rejects",
    async (answer) => {
      await expect(
        askBeforeMove({ beforeMove: () => answer as unknown as KanbanMoveAnswer }, move),
      ).rejects.toThrow(/kanban\.beforeMove answered .*a patch, false or "handled" was expected/);
    },
  );

  it("a rejection of the host's promise is passed on", async () => {
    await expect(
      askBeforeMove({ beforeMove: () => Promise.reject(new Error("no way")) }, move),
    ).rejects.toThrow("no way");
  });
});

describe("refusedBuckets", () => {
  const card = move.row;

  it("without canDrop nothing is refused", () => {
    expect(refusedBuckets(undefined, card, "b1", ["b1", "b2"]).size).toBe(0);
    expect(refusedBuckets({}, card, "b1", ["b1", "b2"]).size).toBe(0);
  });

  it("asks once per other bucket, never for the card's own; false refuses", () => {
    const canDrop = vi.fn((_r, t: { bucket: string }) => t.bucket !== "b3");
    const refused = refusedBuckets({ canDrop }, card, "b1", ["b1", "b2", "b3"]);
    expect([...refused]).toEqual(["b3"]);
    expect(canDrop).toHaveBeenCalledTimes(2);
    expect(canDrop).toHaveBeenCalledWith(card, { bucket: "b2", lane: null });
    expect(canDrop).not.toHaveBeenCalledWith(card, { bucket: "b1", lane: null });
  });
});

describe("useKanbanHost", () => {
  it("is stable and calls the latest prop", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ open }) => useKanbanHost({ onCardOpen: open }), {
      initialProps: { open: first },
    });
    const host = result.current;
    rerender({ open: second });
    expect(result.current).toBe(host);
    expect(host.openCard(move.row)).toBe(true);
    expect(second).toHaveBeenCalledWith(move.row);
    expect(first).not.toHaveBeenCalled();
  });

  it("openCard answers false without onCardOpen", () => {
    const { result } = renderHook(() => useKanbanHost(undefined));
    expect(result.current.openCard(move.row)).toBe(false);
  });
});

describe("persistOrder confirm", () => {
  const plan = {
    id: "m",
    bucketId: "b1",
    moved: true,
    order: 150,
    collision: false,
    prevId: "p",
    nextId: "n",
  };
  const base = (fetch: typeof globalThis.fetch) => ({
    client: new UdcClient({ httpUrl: "http://api", fetch }),
    collection: "tickets",
    orderField: "order",
    scope: { bucket_id: "b1" },
    version: 3,
    patch: { bucket_id: "b1" },
  });

  it("sends the confirmed row in one update", async () => {
    const mock = mockUdcFetch({});
    const mutate = vi.fn(async () => ({}));
    const confirm = vi.fn(async () => ({ send: { bucket_id: "b9", order: 1 } }));
    const res = await persistOrder({ ...base(mock.fetch), plan, mutate, confirm });
    expect(res).toEqual({ reindexed: false });
    expect(confirm).toHaveBeenCalledWith(150, { bucket_id: "b1", order: 150 });
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({
      op: "update",
      id: "m",
      row: { bucket_id: "b9", order: 1 },
      expected_version: 3,
    });
  });

  it("a skip sends nothing and says why", async () => {
    const mock = mockUdcFetch({});
    const mutate = vi.fn(async () => ({}));
    for (const skip of ["cancel", "handled"] as const) {
      const res = await persistOrder({
        ...base(mock.fetch),
        plan,
        mutate,
        confirm: async () => ({ skip }),
      });
      expect(res).toEqual({ reindexed: false, skipped: skip });
    }
    expect(mutate).not.toHaveBeenCalled();
  });

  it("after a reindex it is asked once, with the replanned order", async () => {
    const mock = mockUdcFetch({
      reindex: () => ({ ok: { updated: 2 } }),
      list: () => ({ ok: listOf([row("p", 2, { order: 100 }), row("n", 2, { order: 200 })]) }),
      read: () => ({ ok: { row: row("m", 4, { order: 7 }) } }),
    });
    const mutate = vi.fn(async () => ({}));
    const confirm = vi.fn(async (_o: number, r: Record<string, unknown>) => ({ send: r }));
    const res = await persistOrder({
      ...base(mock.fetch),
      plan: { ...plan, collision: true, order: 100 },
      mutate,
      confirm,
    });
    expect(res).toEqual({ reindexed: true });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith(150, { bucket_id: "b1", order: 150 });
    expect(mutate).toHaveBeenCalledWith({
      op: "update",
      id: "m",
      row: { bucket_id: "b1", order: 150 },
      expected_version: 4,
    });
  });
});
