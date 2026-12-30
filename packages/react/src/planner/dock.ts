// The planner's dock (`planner.dock`, R1), the parts that draw nothing: its limits, the size a
// share comes out at, what a key asks for, and its size and fold — the host's, or its own kept
// per collection through `UdcStorage`, as the planner's other folds are (`fold.ts`).
import { useCallback, useState } from "react";
import { storage } from "../lib/storage.js";
import {
  PLANNER_DOCK_MIN_GRID,
  PLANNER_DOCK_MIN_SIZE,
  PLANNER_DOCK_SIZE,
  type PlannerDockOptions,
} from "./host.js";

/** What Arrow Up / Down add or take, as a share. */
export const PLANNER_DOCK_STEP = 0.05;

/** A share as it is told and stored: 0–1, four decimals. */
export const dockShare = (v: number): number =>
  Math.round(Math.min(1, Math.max(0, v)) * 10_000) / 10_000;

const px = (v: number | undefined, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;

/** A given share, `undefined` for none (or no number). */
const share = (v: number | undefined): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? dockShare(v) : undefined;

/** `defaultSize`, else the library's. */
export const dockDefaultSize = (dock: Pick<PlannerDockOptions, "defaultSize">): number =>
  share(dock.defaultSize) ?? PLANNER_DOCK_SIZE;

/** The limits of an open dock in a height of `room` px (0: not measured yet). */
export interface DockLimits {
  room: number;
  /** The least px it is open at (`minSize`); under it, it folds. */
  minPx: number;
  /** The most: what `minGrid` leaves. */
  maxPx: number;
  /** The same as shares of `room`. */
  min: number;
  max: number;
  /** `minGrid` and `minSize` do not both fit: the grid keeps its height, the dock is folded. */
  tight: boolean;
}

export function dockLimits(
  dock: Pick<PlannerDockOptions, "minGrid" | "minSize">,
  room: number,
): DockLimits {
  const minPx = px(dock.minSize, PLANNER_DOCK_MIN_SIZE);
  if (!(room > 0)) return { room: 0, minPx, maxPx: 0, min: 0, max: 1, tight: false };
  const maxPx = Math.max(0, room - px(dock.minGrid, PLANNER_DOCK_MIN_GRID));
  return { room, minPx, maxPx, min: minPx / room, max: maxPx / room, tight: maxPx < minPx };
}

/** The share an open dock is drawn at: the asked one within the limits. */
export const dockDrawnShare = (size: number, l: DockLimits): number =>
  l.tight ? 0 : Math.min(l.max, Math.max(l.min, size));

/** What a key on the handle asks for; a member left out does not change. */
export interface DockMove {
  size?: number;
  folded?: boolean;
}

/**
 * The handle's keys: Arrow Up / Down by 5% (down under `minSize` folds), Home the most room, End
 * folds. On a folded dock Arrow Up and Home open it at its last open size. `null`: not a key of
 * the handle; `{}`: one with nothing to change.
 */
export function dockKeyMove(
  key: string,
  at: { size: number; folded: boolean },
  l: DockLimits,
): DockMove | null {
  if (key !== "ArrowUp" && key !== "ArrowDown" && key !== "Home" && key !== "End") return null;
  if (l.tight) return {};
  if (at.folded) return key === "ArrowUp" || key === "Home" ? { folded: false } : {};
  if (key === "End") return { folded: true };
  const now = dockDrawnShare(at.size, l);
  if (key === "ArrowDown") {
    const next = now - PLANNER_DOCK_STEP;
    // A hair under the limit is the limit (the shares are rounded).
    return next <= 0 || next < l.min - 0.0001 ? { folded: true } : { size: dockShare(next) };
  }
  const next = dockShare(key === "Home" ? l.max : Math.min(l.max, now + PLANNER_DOCK_STEP));
  return next === dockShare(now) ? {} : { size: next };
}

export const plannerDockSizeStorageKey = (collection: string) =>
  `udc:planner:dock-size:${collection}`;
export const plannerDockFoldStorageKey = (collection: string) =>
  `udc:planner:dock-folded:${collection}`;

/** The collection's stored size, `null` when none is stored or it is no share. */
export function loadPlannerDockSize(collection: string): number | null {
  const raw = storage.get(plannerDockSizeStorageKey(collection));
  if (!raw) return null;
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 && v <= 1 ? v : null;
}

/**
 * The dock's size (its last open one, while it is folded) and its fold: each the host's (`size`,
 * `folded`; not stored then) or its own, kept through `UdcStorage` per collection.
 */
export function usePlannerDockState(collection: string, dock: PlannerDockOptions) {
  const { onSizeChange, onFoldedChange, folded: hostFolded } = dock;
  const hostSize = share(dock.size);
  const load = (c: string) => ({
    collection: c,
    size: loadPlannerDockSize(c),
    folded: storage.get(plannerDockFoldStorageKey(c)) === "1",
  });
  const [stored, setOwn] = useState(() => load(collection));
  // Another collection: its own size and fold.
  const own = stored.collection === collection ? stored : load(collection);
  if (own !== stored) setOwn(own);

  const sizeControlled = hostSize !== undefined;
  const setSize = useCallback(
    (size: number) => {
      if (!sizeControlled) {
        setOwn((o) => ({ ...o, size }));
        storage.set(plannerDockSizeStorageKey(collection), String(size));
      }
      onSizeChange?.(size);
    },
    [sizeControlled, collection, onSizeChange],
  );
  const foldControlled = hostFolded !== undefined;
  const setFolded = useCallback(
    (folded: boolean) => {
      if (!foldControlled) {
        setOwn((o) => ({ ...o, folded }));
        storage.set(plannerDockFoldStorageKey(collection), folded ? "1" : "0");
      }
      onFoldedChange?.(folded);
    },
    [foldControlled, collection, onFoldedChange],
  );
  return {
    size: hostSize ?? own.size ?? dockDefaultSize(dock),
    folded: hostFolded ?? own.folded,
    setSize,
    setFolded,
  };
}
