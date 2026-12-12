// What is folded on a planner (J8b): the keys of its host's groups. Kept per collection through
// `UdcStorage` unless the host controls it (`planner.folded` / `onFoldedChange`), as the kanban
// lanes' folds are.
import { useCallback, useMemo, useState } from "react";
import { storage } from "../lib/storage.js";

export const plannerFoldStorageKey = (collection: string) => `udc:planner:folds:${collection}`;

/** The collection's stored folds: none when nothing is stored or it does not parse. */
export function loadPlannerFolds(collection: string): string[] {
  const raw = storage.get(plannerFoldStorageKey(collection));
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v)
      ? [...new Set(v.filter((x): x is string => typeof x === "string"))]
      : [];
  } catch {
    return [];
  }
}

export function savePlannerFolds(collection: string, folded: readonly string[]): void {
  storage.set(plannerFoldStorageKey(collection), JSON.stringify(folded));
}

/**
 * The planner's folds: the host's (`folded`; nothing is stored then) or its own, kept through
 * `UdcStorage` per collection. `onFoldedChange` hears every change either way.
 */
export function usePlannerFolds(args: {
  collection: string;
  folded?: readonly string[] | undefined;
  onFoldedChange?: ((folded: string[]) => void) | undefined;
}) {
  const { collection, folded: hostFolded, onFoldedChange } = args;
  const controlled = hostFolded !== undefined;
  const [own, setOwn] = useState<{ collection: string; keys: string[] }>(() => ({
    collection,
    keys: controlled ? [] : loadPlannerFolds(collection),
  }));
  // Another collection: its own folds.
  const ownKeys =
    own.collection === collection ? own.keys : controlled ? [] : loadPlannerFolds(collection);
  if (own.collection !== collection) setOwn({ collection, keys: ownKeys });
  const folded = useMemo(() => new Set<string>(hostFolded ?? ownKeys), [hostFolded, ownKeys]);

  const change = useCallback(
    (next: string[]) => {
      if (!controlled) {
        setOwn({ collection, keys: next });
        savePlannerFolds(collection, next);
      }
      onFoldedChange?.(next);
    },
    [controlled, collection, onFoldedChange],
  );

  return useMemo(
    () => ({
      folded,
      /** Fold (`true`) or open one group. */
      set: (key: string, on: boolean) => {
        const rest = [...folded].filter((k) => k !== key);
        change(on ? [...rest, key] : rest);
      },
      /** Fold every group of `keys`, or (`false`) open them all. */
      setAll: (keys: readonly string[], on: boolean) =>
        change(
          on ? [...new Set([...folded, ...keys])] : [...folded].filter((k) => !keys.includes(k)),
        ),
    }),
    [folded, change],
  );
}

export const plannerUnplacedStorageKey = (collection: string) =>
  `udc:planner:unplaced-folded:${collection}`;

/**
 * The unplaced column folded to a strip (J8c): the host's (`unplacedFolded`; nothing is stored
 * then) or its own, kept through `UdcStorage` per collection.
 */
export function usePlannerUnplacedFold(args: {
  collection: string;
  folded?: boolean | undefined;
  onFoldedChange?: ((folded: boolean) => void) | undefined;
}) {
  const { collection, folded: hostFolded, onFoldedChange } = args;
  const load = (c: string) => storage.get(plannerUnplacedStorageKey(c)) === "1";
  const [own, setOwn] = useState(() => ({ collection, folded: load(collection) }));
  const ownFolded = own.collection === collection ? own.folded : load(collection);
  if (own.collection !== collection) setOwn({ collection, folded: ownFolded });
  const folded = hostFolded ?? ownFolded;
  const set = useCallback(
    (next: boolean) => {
      if (hostFolded === undefined) {
        setOwn({ collection, folded: next });
        storage.set(plannerUnplacedStorageKey(collection), next ? "1" : "0");
      }
      onFoldedChange?.(next);
    },
    [hostFolded, collection, onFoldedChange],
  );
  return { folded, set };
}
