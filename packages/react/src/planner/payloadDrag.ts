// R6: a drag of something that is no row of the planner it lands on. The source is a host's
// element (`usePlannerDraggable({ payload })`), or a bar, a card or a row head of another planner
// (`dragPayload`, `rowDragPayload`); the planner that receives it asks its host
// (`canDropOutside`, `onOutsideDrop`) and writes nothing itself.
//
// Every mounted planner has a PORT here. The drag belongs to none of them: it asks what is under
// the pointer, finds the port whose grid that is in, and lets that one mark the cell, scroll its
// strip at the edges and take the drop. So a planner needs no provider to receive; of several
// planners of one collection, those linked with the source (`<UdcPlannerLink>`) go first.
import type { ReactNode } from "react";
import type { PlannerDragPointer } from "./dnd.js";
import {
  PLANNER_DROP_ATTR,
  PLANNER_DROP_COLLECTION_ATTR,
  type PlannerDragOver,
  setPlannerDragSnapshot,
} from "./dragSnapshot.js";
import type { PlannerDropTarget } from "./host.js";
import type { PlannerLinkStore } from "./link.js";
import type { PlannerDragPoint } from "./PlannerDragCard.js";
import { trackPlannerPointer } from "./pointerDrag.js";
import type { EdgeAutoScroll } from "./scrollController.js";

/** A place a payload is over: what the drag shows, and what the host is asked about. */
export interface PlannerPayloadSpot {
  over: NonNullable<PlannerDragOver>;
  target: PlannerDropTarget;
}

/** A mounted planner, as the drag of a payload sees it. */
export interface PlannerPort {
  readonly collection: string;
  /** The `<UdcPlannerLink>` it is under. */
  readonly link: PlannerLinkStore | null;
  /** Its host has `onOutsideDrop`. */
  takes(): boolean;
  /** Its grid and its unplaced column (not its dock, where another planner may be). */
  layout(): HTMLElement | null;
  /** The row and the day (or the row's head) at the pointer. */
  spotAt(hit: Element, at: PlannerDragPoint): PlannerPayloadSpot | null;
  /** `canDropOutside`. */
  allows(payload: unknown, target: PlannerDropTarget): boolean;
  /** Mark the place the payload is over (`null`: none any more). */
  mark(spot: PlannerPayloadSpot | null, allowed: boolean): void;
  autoScroll(): EdgeAutoScroll | null;
  /** Draw the card the drag carries (`null`: over), and move it. */
  carry(card: (() => ReactNode) | null, at: PlannerDragPoint): void;
  carryTo(at: PlannerDragPoint): void;
  /** The drop: `onOutsideDrop`, the pending state, the listings. */
  drop(payload: unknown, spot: PlannerPayloadSpot, from: PlannerPort | null): void;
  /** List its window again. */
  relist(): Promise<unknown>;
}

const ports: PlannerPort[] = [];

export function registerPlannerPort(port: PlannerPort): () => void {
  ports.push(port);
  return () => {
    const at = ports.indexOf(port);
    if (at >= 0) ports.splice(at, 1);
  };
}

/** Who lists again after a drop: the planner that took it, the source's, and those linked to it. */
export const portsToRelist = (port: PlannerPort, from: PlannerPort | null): PlannerPort[] =>
  ports.filter((p) => p === port || p === from || (port.link !== null && p.link === port.link));

export interface PlannerPayloadSource {
  payload: unknown;
  /** The collections whose planners may take it; `undefined`: any. */
  to?: readonly string[] | undefined;
  /** The planner it is dragged out of: no target of it. */
  from: PlannerPort | null;
  link: PlannerLinkStore | null;
}

/** The planners that may take it: those linked with the source first, then the last mounted. */
function takersOf({ to, from, link }: PlannerPayloadSource): PlannerPort[] {
  const all = ports.filter((p) => p !== from && p.takes() && (!to || to.includes(p.collection)));
  const near = (p: PlannerPort) => link !== null && p.link === link;
  return [...all.filter(near).reverse(), ...all.filter((p) => !near(p)).reverse()];
}

/** Does any planner on the page take it now? */
export const hasPayloadTaker = (source: PlannerPayloadSource) => takersOf(source).length > 0;

export interface PlannerPayloadDrag {
  /** The pointer is at `at`; `moved`: it moved there (else the page did). */
  update(at: PlannerDragPoint, moved: boolean): void;
  /** Off every planner that may take it (back in the source's own grid). */
  leave(): void;
  /** The end: a drop where it is (`commit`), or nothing. */
  finish(commit: boolean): void;
}

export function createPayloadDrag(doc: Document, source: PlannerPayloadSource): PlannerPayloadDrag {
  const { payload, from } = source;
  const autos = new Map<PlannerPort, EdgeAutoScroll | null>();
  let now: { port: PlannerPort; spot: PlannerPayloadSpot; allowed: boolean } | null = null;

  const find = (at: PlannerDragPoint, takers: readonly PlannerPort[]) => {
    const hit = doc.elementFromPoint?.(at.x, at.y) as Element | null | undefined;
    if (!hit) return null;
    const inside = takers.find((p) => p.layout()?.contains(hit));
    // A drop target: a planner's unplaced column, or a host's own (`usePlannerDropTarget`).
    const dropEl = hit.closest?.(`[${PLANNER_DROP_ATTR}]`);
    if (dropEl) {
      const collection = dropEl.getAttribute(PLANNER_DROP_COLLECTION_ATTR);
      const port =
        inside?.collection === collection
          ? inside
          : takers.find((p) => p.collection === collection);
      const id = dropEl.getAttribute(PLANNER_DROP_ATTR) ?? "";
      if (port) {
        const spot: PlannerPayloadSpot = {
          over: { type: "unplaced", id },
          target: { rowValue: null, unplaced: true, day: "" },
        };
        return { port, spot };
      }
    }
    const spot = inside?.spotAt(hit, at);
    return inside && spot ? { port: inside, spot } : null;
  };
  const clear = () => {
    now?.port.mark(null, false);
    now = null;
    for (const auto of autos.values()) auto?.stop();
  };

  return {
    update(at, moved) {
      const takers = takersOf(source);
      if (moved) {
        for (const port of takers) {
          if (!autos.has(port)) autos.set(port, port.autoScroll());
          // Each scrolls only while the pointer is over its own grid.
          autos.get(port)?.update(at.x, at.y);
        }
      }
      const found = find(at, takers);
      if (now && now.port !== found?.port) now.port.mark(null, false);
      now = found && { ...found, allowed: found.port.allows(payload, found.spot.target) };
      now?.port.mark(now.spot, now.allowed);
      setPlannerDragSnapshot({
        collection: now?.port.collection ?? "",
        id: "",
        over: now?.spot.over ?? null,
        moved: now !== null,
        allowed: now?.allowed === true,
        payload: true,
        to: [...new Set(takers.map((p) => p.collection))],
      });
    },
    leave: clear,
    finish(commit) {
      const at = now;
      clear();
      if (commit && at?.allowed) at.port.drop(payload, at.spot, from);
    },
  };
}

/** A press on a source that has a payload only: a host's element, a row head, a fixed bar. */
export function startPayloadDrag(
  doc: Document,
  pointer: Omit<PlannerDragPointer, "button">,
  source: PlannerPayloadSource & {
    /** What follows the pointer. */
    card?: (() => ReactNode) | undefined;
    /** The press became a drag; the drag is over (`touch`: a finger's). */
    onStart?: (() => void) | undefined;
    onEnd?: ((touch: boolean) => void) | undefined;
    hold?: ((held: boolean) => void) | undefined;
  },
): void {
  // The card is drawn by a planner: the source's, else one that may take the payload.
  const drawer = source.from ?? takersOf(source)[0];
  if (!drawer || !hasPayloadTaker(source)) return;
  const drag = createPayloadDrag(doc, source);
  trackPlannerPointer(doc, pointer, {
    start(at) {
      source.onStart?.();
      drawer.carry(source.card ?? null, at);
    },
    move(at, moved) {
      if (moved) drawer.carryTo(at);
      drag.update(at, moved);
    },
    end({ commit, started, touch }) {
      if (!started) return;
      drag.finish(commit);
      setPlannerDragSnapshot(null);
      drawer.carry(null, { x: 0, y: 0 });
      source.onEnd?.(touch);
    },
    hold: source.hold,
  });
}
