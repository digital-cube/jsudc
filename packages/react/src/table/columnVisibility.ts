// Hiding and showing a table's columns at run time (J4, TCKUDJ6R9T): the effective settings, the
// person's choices kept per collection, and the ids hidden now. The view's `column_visibility`
// and a column's `hideable` / `hidden_by_default` are read loosely, as `column_resize` is, so the
// table works against a server on an older `@jsudc/core` that sends none of them: absent is off,
// the table as before.
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { storage } from "../lib/storage.js";

/** The table-level settings: the view's `column_visibility` block, every key filled. */
export interface ColumnVisibilityOptions {
  /** `true`: the person may hide and show columns (the toolbar's "Table columns" menu). */
  enabled: boolean;
  /** `local`: the choice is kept through `UdcStorage` per collection; `none`: component state. */
  persist: "local" | "none";
}

/**
 * `UdcDataView`'s `columnVisibility`: laid over the view's `column_visibility`, the host's word
 * winning. `true` / `false` set `enabled`.
 */
export type ColumnVisibilityProp = boolean | Partial<ColumnVisibilityOptions>;

/** The defaults: what a view without `column_visibility` gets (off). Same as `@jsudc/core`'s. */
export const DEFAULT_COLUMN_VISIBILITY: Readonly<ColumnVisibilityOptions> = Object.freeze({
  enabled: false,
  persist: "local",
});

const record = (x: unknown): Record<string, unknown> | undefined =>
  typeof x === "object" && x !== null && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : undefined;

function overlay(base: ColumnVisibilityOptions, block: unknown): ColumnVisibilityOptions {
  if (typeof block === "boolean") return { ...base, enabled: block };
  const b = record(block);
  if (!b) return base;
  const next = { ...base };
  if (typeof b.enabled === "boolean") next.enabled = b.enabled;
  if (b.persist === "local" || b.persist === "none") next.persist = b.persist;
  return next;
}

/**
 * The table's settings: the defaults, then the view's `column_visibility` (a block or a boolean),
 * then the host's `columnVisibility` prop. Ill-formed keys are ignored.
 */
export function resolveTableColumnVisibility(
  viewBlock: unknown,
  prop?: ColumnVisibilityProp | undefined,
): ColumnVisibilityOptions {
  const fromView = overlay({ ...DEFAULT_COLUMN_VISIBILITY }, viewBlock);
  return prop === undefined ? fromView : overlay(fromView, prop);
}

/** The keys of a column config that hiding reads, as they may arrive from any server. */
export interface ColumnVisibilityKeys {
  hideable?: unknown;
  hidden_by_default?: unknown;
}

/** Whether a person may hide the column: anything but `hideable: false`. */
export const columnHideable = (c: ColumnVisibilityKeys): boolean => c.hideable !== false;

/** Whether the column starts hidden: `hidden_by_default: true` on a column that may be hidden. */
export const columnHiddenByDefault = (c: ColumnVisibilityKeys): boolean =>
  c.hidden_by_default === true && columnHideable(c);

/** One column as the hiding reads it: its id and its config. */
export interface VisibilityColumn {
  id: string;
  config: ColumnVisibilityKeys;
}

/**
 * The person's choices: column id → hidden (`true`) or shown (`false`). A column without an
 * entry follows its `hidden_by_default`, so a column the view later marks hidden by default
 * starts hidden for a person who never touched it, and a stored choice wins over the view.
 */
export type ColumnChoices = Readonly<Record<string, boolean>>;

/** The `UdcStorage` key of a collection's hidden columns. */
export const hiddenColumnsStorageKey = (collection: string) => `udc:table:hidden:${collection}`;

/** The choices kept for a collection: `{}` when none are stored or they do not parse. */
export function loadColumnChoices(collection: string): Record<string, boolean> {
  const raw = storage.get(hiddenColumnsStorageKey(collection));
  if (!raw) return {};
  try {
    const v = record(JSON.parse(raw)) ?? {};
    const out: Record<string, boolean> = {};
    for (const [id, hidden] of Object.entries(v)) {
      if (typeof hidden === "boolean") out[id] = hidden;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveColumnChoices(collection: string, choices: ColumnChoices): void {
  storage.set(hiddenColumnsStorageKey(collection), JSON.stringify(choices));
}

/**
 * Forget a collection's choices: the entry is removed, not overwritten with the defaults, so
 * every column follows its `hidden_by_default` again, one the view marks later included.
 */
export function clearColumnChoices(collection: string): void {
  storage.remove?.(hiddenColumnsStorageKey(collection));
}

/**
 * The ids hidden now, in the order of `columns`: the host's list when it controls them
 * (`controlled`), else the choices over each column's `hidden_by_default`. A column that may not
 * be hidden is never among them, and an id the table does not have is ignored.
 */
export function hiddenColumnIds(
  columns: readonly VisibilityColumn[],
  choices: ColumnChoices,
  controlled?: readonly string[] | undefined,
): string[] {
  const listed = controlled ? new Set(controlled) : undefined;
  return columns
    .filter((c) => {
      if (!columnHideable(c.config)) return false;
      if (listed) return listed.has(c.id);
      const own = choices[c.id];
      return own ?? columnHiddenByDefault(c.config);
    })
    .map((c) => c.id);
}

/** The ids hidden on a first visit (no choice made), in the order of `columns`. */
export const defaultHiddenColumnIds = (columns: readonly VisibilityColumn[]): string[] =>
  hiddenColumnIds(columns, {});

/** The choices that show every column: an explicit "shown" for each, so none starts hidden. */
export function showEveryColumn(columns: readonly VisibilityColumn[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const c of columns) if (columnHideable(c.config)) out[c.id] = false;
  return out;
}

/** The same ids, in any order. */
const sameIds = (a: readonly string[], b: readonly string[]) => {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((x) => set.has(x));
};

export interface UseHiddenColumnsArgs {
  collection: string;
  /** The table's columns, in the order the table draws them. */
  columns: readonly VisibilityColumn[];
  options: ColumnVisibilityOptions;
  /** Controlled: the host's hidden ids. Given, nothing is stored and only `onChange` is called. */
  hiddenColumns?: readonly string[] | undefined;
  /** Every change the person makes: the new hidden ids, in table order (controlled or not). */
  onHiddenColumnsChange?: ((ids: string[]) => void) | undefined;
}

export interface HiddenColumnsState {
  /**
   * Whether hiding applies at all: the settings are `enabled`, or the host controls the ids.
   * Off, `hidden` is empty and the table is as before.
   */
  on: boolean;
  /** The ids hidden now, in table order. */
  hidden: string[];
  /** Hide (`true`) or show (`false`) one column; ignored for a column that may not be hidden. */
  setHidden: (id: string, hidden: boolean) => void;
  /** Show every column, the `hidden_by_default` ones included. */
  showAll: () => void;
  /**
   * Back to the first-visit set (`hidden_by_default`). Uncontrolled: the stored choices of the
   * collection are removed. Controlled: `onHiddenColumnsChange` gets the default set. Column
   * widths (`column_resize`) are a separate state and are not touched.
   */
  reset: () => void;
  /** The ids hidden now are exactly the default set (a menu disables its reset then). */
  isDefault: boolean;
}

const NO_IDS: string[] = [];

/**
 * The hidden columns of a collection's table. Uncontrolled: the person's choices, read from
 * `UdcStorage` on mount and written on each change (`persist: "local"`), or in this component's
 * state (`none`). Controlled (`hiddenColumns`): the host's list, nothing stored.
 */
export function useHiddenColumns(args: UseHiddenColumnsArgs): HiddenColumnsState {
  const { collection, columns, options, hiddenColumns, onHiddenColumnsChange } = args;
  const controlled = hiddenColumns !== undefined;
  const on = options.enabled || controlled;
  const persist = options.persist;
  const [state, setState] = useState(() => ({
    collection,
    choices: persist === "local" ? loadColumnChoices(collection) : {},
  }));
  // Another collection in the same view (a host that swaps it): its own choices.
  let current = state;
  if (state.collection !== collection) {
    current = { collection, choices: persist === "local" ? loadColumnChoices(collection) : {} };
    setState(current);
  }
  const choices = current.choices;

  const hidden = useMemo(
    () => (on ? hiddenColumnIds(columns, choices, hiddenColumns) : NO_IDS),
    [on, columns, choices, hiddenColumns],
  );

  const defaults = useMemo(() => defaultHiddenColumnIds(columns), [columns]);
  const isDefault = !on || sameIds(hidden, defaults);

  const commit = useCallback(
    (nextChoices: Record<string, boolean>, nextHidden: string[]) => {
      if (!controlled) {
        setState((prev) => {
          if (persist === "local") saveColumnChoices(prev.collection, nextChoices);
          return { ...prev, choices: nextChoices };
        });
      }
      if (!sameIds(nextHidden, hidden)) onHiddenColumnsChange?.(nextHidden);
    },
    [controlled, persist, hidden, onHiddenColumnsChange],
  );

  const setHidden = useCallback(
    (id: string, hide: boolean) => {
      const column = columns.find((c) => c.id === id);
      if (!on || !column || !columnHideable(column.config)) return;
      const nextChoices = { ...choices, [id]: hide };
      const set = new Set(hidden);
      if (hide) set.add(id);
      else set.delete(id);
      commit(
        nextChoices,
        columns.filter((c) => set.has(c.id)).map((c) => c.id),
      );
    },
    [on, columns, choices, hidden, commit],
  );

  const showAll = useCallback(() => {
    if (!on) return;
    commit({ ...choices, ...showEveryColumn(columns) }, []);
  }, [on, choices, columns, commit]);

  const reset = useCallback(() => {
    if (!on) return;
    if (!controlled) {
      setState((prev) => {
        if (persist === "local") clearColumnChoices(prev.collection);
        return { ...prev, choices: {} };
      });
    }
    if (!sameIds(defaults, hidden)) onHiddenColumnsChange?.(defaults);
  }, [on, controlled, persist, defaults, hidden, onHiddenColumnsChange]);

  return useMemo(
    () => ({ on, hidden, setHidden, showAll, reset, isDefault }),
    [on, hidden, setHidden, showAll, reset, isDefault],
  );
}

/** One entry of the columns menu (`useUdcTableColumns`), in table order. */
export interface UdcTableColumnItem {
  /** The column's id (`id ?? field`). */
  id: string;
  field: string;
  /** The column's translated label, as its header shows it. */
  label: string;
  hidden: boolean;
  /** `false`: the column may not be hidden (`hideable: false`); the menu draws it disabled. */
  hideable: boolean;
  /** The column starts hidden (`hidden_by_default: true` on a column that may be hidden). */
  hiddenByDefault: boolean;
}

/**
 * What the columns menu draws and does (J4): the table's columns in order with their state, and
 * the setters. `enabled`: the view (or the host's `columnVisibility`) turned the menu on; a
 * host controlling `hiddenColumns` gets the list with `enabled: false` when the view did not.
 */
export interface UdcTableColumns {
  enabled: boolean;
  columns: UdcTableColumnItem[];
  /** The ids hidden now, in table order. */
  hidden: string[];
  setHidden: (id: string, hidden: boolean) => void;
  showAll: () => void;
  /**
   * Back to the first-visit set: the stored choices removed, or (controlled) the host's handler
   * called with the default set. Column widths are not reset.
   */
  reset: () => void;
  /** The hidden set is the default one: nothing to reset. */
  isDefault: boolean;
}

/** The view's columns state, provided by `UdcDataView` around its toolbar and its renderer. */
export const UdcTableColumnsContext = createContext<UdcTableColumns | null>(null);

/**
 * The columns state of the `UdcDataView` this is drawn in (its toolbar slots included), `null`
 * outside one or while hiding is off. Draw a menu of your own from it, or place
 * `<UdcColumnsMenu />`.
 */
export function useUdcTableColumns(): UdcTableColumns | null {
  return useContext(UdcTableColumnsContext);
}

/** A view column as `tableColumnOrder` reads it. */
export interface OrderColumn extends ColumnVisibilityKeys {
  field: string;
  id?: string | undefined;
  pin?: "left" | "right" | null | undefined;
}

/**
 * The table's columns in the order it draws them: pinned left, unpinned, pinned right, each in
 * the view's order; a column of a soft-deleted field is left out, as the table leaves it out.
 */
export function tableColumnOrder<C extends OrderColumn>(
  columns: readonly C[],
  fields: Readonly<Record<string, { deleted?: boolean | undefined } | undefined>>,
): { id: string; field: string; config: C }[] {
  const live = columns.filter((c) => fields[c.field]?.deleted !== true);
  const at = (c: C) => (c.pin === "left" ? 0 : c.pin === "right" ? 2 : 1);
  return [0, 1, 2].flatMap((group) =>
    live
      .filter((c) => at(c) === group)
      .map((c) => ({ id: c.id ?? c.field, field: c.field, config: c })),
  );
}
