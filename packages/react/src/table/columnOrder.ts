// A person's own order of the table's columns (Q1-Q3, TCKXH2XP9E): the effective settings, the
// rule that lays a kept order over the view's, and the order kept per collection or controlled
// by the host. Shaped as column hiding is (`columnVisibility.ts`): the view's `column_order` is
// read loosely, so a server on an older `@jsudc/core` that sends none changes nothing.
import { useCallback, useMemo, useRef, useState } from "react";
import { storage } from "../lib/storage.js";

/** The table-level settings: the view's `column_order` block, every key filled. */
export interface ColumnOrderingOptions {
  /** `true`: the person may arrange the unpinned columns. */
  enabled: boolean;
  /** `local`: the order is kept through `UdcStorage` per collection; `none`: component state. */
  persist: "local" | "none";
}

/**
 * `UdcDataView`'s `columnOrdering`: laid over the view's `column_order`, the host's word winning.
 * `true` / `false` set `enabled`. (`columnOrder` is the controlled list of ids.)
 */
export type ColumnOrderingProp = boolean | Partial<ColumnOrderingOptions>;

/** The defaults: what a view without `column_order` gets (off). Same as `@jsudc/core`'s. */
export const DEFAULT_COLUMN_ORDERING: Readonly<ColumnOrderingOptions> = Object.freeze({
  enabled: false,
  persist: "local",
});

function overlay(base: ColumnOrderingOptions, block: unknown): ColumnOrderingOptions {
  if (typeof block === "boolean") return { ...base, enabled: block };
  if (typeof block !== "object" || block === null) return base;
  const b = block as Record<string, unknown>;
  const next = { ...base };
  if (typeof b.enabled === "boolean") next.enabled = b.enabled;
  if (b.persist === "local" || b.persist === "none") next.persist = b.persist;
  return next;
}

/**
 * The table's settings: the defaults, then the view's `column_order` (a block or a boolean), then
 * the host's `columnOrdering` prop. Ill-formed keys are ignored.
 */
export function resolveTableColumnOrdering(
  viewBlock: unknown,
  prop?: ColumnOrderingProp | undefined,
): ColumnOrderingOptions {
  const fromView = overlay({ ...DEFAULT_COLUMN_ORDERING }, viewBlock);
  return prop === undefined ? fromView : overlay(fromView, prop);
}

/**
 * `ids` (the unpinned columns in the view's order) in the person's `order`. An id of `order` that
 * is not among `ids` is ignored. A column `order` does not name (the view added it later) stands
 * right after the nearest column before it in the view's order that `order` does name, or at the
 * start when there is none; several such columns keep the view's order among themselves.
 */
export function arrangeColumnIds(ids: readonly string[], order: readonly string[]): string[] {
  const known = new Set(ids);
  const named = new Set(order.filter((id) => known.has(id)));
  const start: string[] = [];
  const after = new Map<string, string[]>([...named].map((id) => [id, []]));
  let bucket = start;
  for (const id of ids) {
    const own = after.get(id);
    if (own) bucket = own;
    else bucket.push(id);
  }
  return [...start, ...[...named].flatMap((id) => [id, ...(after.get(id) ?? [])])];
}

/** The `UdcStorage` key of a collection's column order. */
export const columnOrderStorageKey = (collection: string) => `udc:table:order:${collection}`;

/** The order kept for a collection: `null` when none is stored or it does not parse. */
export function loadColumnOrder(collection: string): string[] | null {
  const raw = storage.get(columnOrderStorageKey(collection));
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}

export function saveColumnOrder(collection: string, order: readonly string[]): void {
  storage.set(columnOrderStorageKey(collection), JSON.stringify(order));
}

/** Forget a collection's order: the entry is removed, so the table follows the view's again. */
export function clearColumnOrder(collection: string): void {
  storage.remove?.(columnOrderStorageKey(collection));
}

/** A column a person may move: every one without a `pin`, whatever the pane's width. */
export const columnMovable = (c: { pin?: unknown }): boolean =>
  c.pin !== "left" && c.pin !== "right";

export interface UseColumnOrderArgs {
  collection: string;
  /** The table's columns in the view's order (`tableColumnOrder` without an order). */
  columns: readonly { id: string; config: { pin?: unknown } }[];
  options: ColumnOrderingOptions;
  /** Controlled: the host's order. Given, the store is neither read nor written. */
  columnOrder?: readonly string[] | undefined;
  /**
   * Every change the person makes: the ids of all unpinned columns in the new order, the hidden
   * ones included (controlled or not).
   */
  onColumnOrderChange?: ((ids: string[]) => void) | undefined;
}

export interface ColumnOrderState {
  /** Whether ordering applies at all: the settings are `enabled`, or the host controls the order. */
  on: boolean;
  /** The ids of the unpinned columns as drawn, the hidden ones included; off, the view's order. */
  order: string[];
  /**
   * Move one column to `toIndex` among the unpinned columns (the hidden ones count). A pinned or
   * unknown id and an index out of range are ignored.
   */
  move: (id: string, toIndex: number) => void;
  /** Set the whole order; pinned and unknown ids are dropped, unnamed columns placed by the rule. */
  setOrder: (ids: readonly string[]) => void;
  /**
   * Back to the view's order. Uncontrolled: the stored order is removed. Controlled:
   * `onColumnOrderChange` gets the view's order.
   */
  reset: () => void;
  /** The order is the view's. */
  isDefault: boolean;
}

const sameOrder = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * The person's column order of a collection's table. Uncontrolled: read from `UdcStorage` and
 * written on each change (`persist: "local"`), or in this component's state (`none`).
 * Controlled (`columnOrder`): the host's list, nothing read or stored.
 */
export function useColumnOrder(args: UseColumnOrderArgs): ColumnOrderState {
  const { collection, columns, options } = args;
  const controlled = args.columnOrder !== undefined;
  const on = options.enabled || controlled;
  // Whether the store holds the order: read only then, so a controlled table never touches it.
  const stored = options.enabled && !controlled && options.persist === "local";
  const [state, setState] = useState(() => ({
    collection,
    stored,
    order: stored ? loadColumnOrder(collection) : null,
  }));
  // Another collection in the same view, or settings that arrived with the describe.
  let current = state;
  if (state.collection !== collection || state.stored !== stored) {
    current = { collection, stored, order: stored ? loadColumnOrder(collection) : null };
    setState(current);
  }

  const viewOrder = useMemo(
    () => columns.filter((c) => columnMovable(c.config)).map((c) => c.id),
    [columns],
  );
  // The host's list by value, so an inline array is not a change.
  const controlledKey = args.columnOrder && JSON.stringify(args.columnOrder);
  const kept = useMemo<readonly string[] | null>(
    () => (controlledKey === undefined ? current.order : JSON.parse(controlledKey)),
    [controlledKey, current.order],
  );
  const order = useMemo(
    () => (on && kept ? arrangeColumnIds(viewOrder, kept) : viewOrder),
    [on, kept, viewOrder],
  );
  const isDefault = sameOrder(order, viewOrder);

  // The handler of the last render, so an inline one is not a change either.
  const onChange = useRef(args.onColumnOrderChange);
  onChange.current = args.onColumnOrderChange;

  const setOrder = useCallback(
    (ids: readonly string[]) => {
      const next = arrangeColumnIds(viewOrder, ids);
      if (!on || sameOrder(next, order)) return;
      if (!controlled) {
        if (stored) saveColumnOrder(collection, next);
        setState({ collection, stored, order: next });
      }
      onChange.current?.(next);
    },
    [on, controlled, stored, collection, viewOrder, order],
  );

  const move = useCallback(
    (id: string, toIndex: number) => {
      if (!order.includes(id) || !Number.isInteger(toIndex)) return;
      if (toIndex < 0 || toIndex >= order.length) return;
      const next = order.filter((x) => x !== id);
      next.splice(toIndex, 0, id);
      setOrder(next);
    },
    [order, setOrder],
  );

  const reset = useCallback(() => {
    if (!on) return;
    if (!controlled) {
      if (stored) clearColumnOrder(collection);
      setState({ collection, stored, order: null });
    }
    if (!sameOrder(order, viewOrder)) onChange.current?.([...viewOrder]);
  }, [on, controlled, stored, collection, order, viewOrder]);

  return useMemo(
    () => ({ on, order, move, setOrder, reset, isDefault }),
    [on, order, move, setOrder, reset, isDefault],
  );
}
