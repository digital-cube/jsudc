// R6, a planner's side of the drag of a payload (`payloadDrag.ts`): its port, the cell the payload
// is over, the drops whose `onOutsideDrop` has not settled yet, and the card it draws for a drag.
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type CivilDay, dayKey, daysBetween, parseDayKey } from "../time/zoned.js";
import type { PlannerDropTarget, PlannerHostOptions } from "./host.js";
import type { PlannerLinkStore } from "./link.js";
import type { PlannerDragPoint } from "./PlannerDragCard.js";
import {
  type PlannerPayloadSpot,
  type PlannerPort,
  portsToRelist,
  registerPlannerPort,
} from "./payloadDrag.js";
import type { EdgeAutoScroll } from "./scrollController.js";

/** A day cell of a row (`column`) a payload is over (`drop`), or was dropped on (`pending`). */
export interface PlannerDropCell {
  column: number;
  drop?: "allowed" | "refused" | undefined;
  pending?: boolean | undefined;
}

/** What a row draws of it: its head's mark, its cells'. */
export interface PlannerRowDrop {
  head?: Omit<PlannerDropCell, "column"> | undefined;
  cells: readonly PlannerDropCell[];
}

interface Hover {
  spot: PlannerPayloadSpot;
  allowed: boolean;
}

/** What the port reads of its planner, as of its last render. */
export interface PlannerPortParts {
  host: () => PlannerHostOptions | undefined;
  layout: () => HTMLElement | null;
  spotAt: PlannerPort["spotAt"];
  autoScroll: () => EdgeAutoScroll | null;
  relist: () => Promise<unknown>;
  /** The notice of a failed write. */
  fail: (err: unknown) => void;
  carryTo: (at: PlannerDragPoint) => void;
}

/** Before the planner's first render has set its own. */
export const NO_PORT_PARTS: PlannerPortParts = {
  host: () => undefined,
  layout: () => null,
  spotAt: () => null,
  autoScroll: () => null,
  relist: async () => {},
  fail: () => {},
  carryTo: () => {},
};

const same = (a: Hover | null, b: Hover | null) => JSON.stringify(a) === JSON.stringify(b);

export function usePlannerPort(
  collection: string,
  link: PlannerLinkStore | null,
  win: { first: CivilDay; days: number },
  /** Set by the planner on every render, further down (what it reads is not there yet here). */
  parts: RefObject<PlannerPortParts>,
) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [writes, setWrites] = useState<readonly { id: number; spot: PlannerPayloadSpot }[]>([]);
  /** The card of a drag that has a payload only; `card` is called on every render, as the host's. */
  const [carried, setCarried] = useState<{ card: () => ReactNode } | null>(null);
  const seq = useRef(0);

  const port = useMemo<PlannerPort>(() => {
    const now = () => parts.current;
    const self: PlannerPort = {
      collection,
      link,
      takes: () => now().host()?.onOutsideDrop !== undefined,
      layout: () => now().layout(),
      spotAt: (hit, at) => now().spotAt(hit, at),
      allows: (payload, target) => now().host()?.canDropOutside?.(payload, target) !== false,
      mark: (spot, allowed) => {
        const next = spot && { spot, allowed };
        setHover((prev) => (same(prev, next) ? prev : next));
      },
      autoScroll: () => now().autoScroll(),
      carry: (card, at) => {
        if (card) now().carryTo(at);
        setCarried(card && { card });
      },
      carryTo: (at) => now().carryTo(at),
      drop: (payload, spot, from) => {
        const id = ++seq.current;
        setWrites((all) => [...all, { id, spot }]);
        // Called at once, in the drop's own event; a throw is a rejection.
        new Promise<void>((done) => {
          done(now().host()?.onOutsideDrop?.(payload, spot.target));
        })
          .catch((err: unknown) => now().fail(err))
          // Also after a rejection: the host's action may have done a part of it.
          .then(() => Promise.all(portsToRelist(self, from).map((p) => p.relist())))
          .catch(() => {})
          .finally(() => setWrites((all) => all.filter((w) => w.id !== id)));
      },
      relist: () => now().relist(),
    };
    return self;
  }, [collection, link, parts]);
  useEffect(() => registerPlannerPort(port), [port]);

  const firstKey = dayKey(win.first);
  /** Per row key. */
  // biome-ignore lint/correctness/useExhaustiveDependencies: the first day is read through its key
  const rows = useMemo(() => {
    const out = new Map<string, { head?: PlannerRowDrop["head"]; cells: PlannerDropCell[] }>();
    const put = ({ over, target }: PlannerPayloadSpot, what: Omit<PlannerDropCell, "column">) => {
      if (over.type !== "row") return;
      const row = out.get(over.key) ?? { cells: [] };
      out.set(over.key, row);
      if (over.head) {
        row.head = { ...row.head, ...what };
        return;
      }
      const day = parseDayKey(target.day);
      const column = day ? daysBetween(win.first, day) : -1;
      if (column < 0 || column >= win.days) return;
      const cell = row.cells.find((c) => c.column === column);
      if (cell) Object.assign(cell, what);
      else row.cells.push({ column, ...what });
    };
    for (const w of writes) put(w.spot, { pending: true });
    if (hover) put(hover.spot, { drop: hover.allowed ? "allowed" : "refused" });
    return out as ReadonlyMap<string, PlannerRowDrop>;
  }, [hover, writes, firstKey, win.days]);

  return {
    port,
    rows,
    /** A payload is over this planner, or a drop of one is not settled. */
    busy: hover !== null || writes.length > 0,
    /** A payload is over it now. */
    over: hover !== null,
    /** It draws the card of a drag now. */
    carried,
  };
}

/** The spot of a row and a day (or of nobody), chosen without a pointer (`handle.openDropTo`). */
export const chosenSpot = (key: string | null, target: PlannerDropTarget): PlannerPayloadSpot => ({
  over: key === null ? { type: "unplaced", id: "" } : { type: "row", key },
  target,
});
