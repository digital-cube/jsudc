// J9 (0.19.0): the empty state a host decides. The data view (web and React Native) puts the
// host's `emptyState` render prop and its `filtered` flag in this context around the renderer, so
// every `EmptyState` a renderer draws (the built-in ones and a host renderer's that uses the
// exported component) honours them without a new renderer prop. No JSX here: the headless entry
// exports it.
import { createContext, type ReactNode, useContext } from "react";

/** What the host's `emptyState` render prop hears. */
export interface DataViewEmptyStateContext {
  /**
   * The list is narrowed: the user searched, picked a chip or built a filter tree, or the host
   * said its own `filter` narrows it (`filtered` prop). The built-in empty state shows its
   * "nothing matches" variant exactly when this is true.
   */
  filtered: boolean;
  /**
   * Clears jsudc's own search, chips and filter tree (what the built-in "Clear filters" does).
   * The host's `filter` is not touched: the host clears it in its own handler.
   */
  clear: () => void;
}

/** The `UdcDataView` prop: the host's empty state, drawn in place of the built-in one. */
export type DataViewEmptyStateRender = (ctx: DataViewEmptyStateContext) => ReactNode;

/** What the data view provides around its renderer (`DataViewEmptyContext`). */
export interface DataViewEmptyValue {
  /** The host's `filtered` prop: its own `filter` narrows the list. */
  hostFiltered: boolean;
  /** jsudc's "Clear filters" (the model's `clearFilters`). */
  clear: () => void;
  /** The host's `emptyState`, when it passed one. */
  render?: DataViewEmptyStateRender | undefined;
}

/**
 * Provided by `UdcDataView` (web and React Native) around its renderer from the model's
 * `emptyContext`; read by `EmptyState`. Absent, `EmptyState` is exactly what it was before J9.
 */
export const DataViewEmptyContext = createContext<DataViewEmptyValue | null>(null);

/** The data view's empty-state context, `null` outside a data view. */
export function useDataViewEmpty(): DataViewEmptyValue | null {
  return useContext(DataViewEmptyContext);
}

/**
 * What an `EmptyState` draws, from what its renderer passed (`filtered`: the user filtered, as
 * `RendererProps.filtered` says) and the data view's context: the variant (`filtered`), whether
 * "Clear filters" is offered (only for jsudc's own filters: a host-only filter is the host's to
 * clear, so the built-in hides the button), and the host's render with its context.
 */
export function resolveEmptyState(
  rendererFiltered: boolean,
  onClear: () => void,
  ctx: DataViewEmptyValue | null,
): {
  filtered: boolean;
  showClear: boolean;
  host: DataViewEmptyStateRender | undefined;
  hostContext: DataViewEmptyStateContext;
} {
  const filtered = rendererFiltered || (ctx?.hostFiltered ?? false);
  return {
    filtered,
    showClear: rendererFiltered,
    host: ctx?.render,
    hostContext: { filtered, clear: ctx?.clear ?? onClear },
  };
}
