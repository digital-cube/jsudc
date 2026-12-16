// L7: the host's `renderCount`, for every count a renderer draws in its footer (the pager's
// range, the infinite list's "All N rows loaded"). The web data view provides it around the
// renderer only when the host passed `renderCount`, so without one every footer is exactly what
// it was. No JSX here: the headless entry exports it.
import { createContext, type ReactNode, useContext } from "react";
import type { DataViewHostCount } from "./useDataViewModel.js";

/** What the data view provides around its renderer (`DataViewCountContext`). */
export interface DataViewCountValue {
  /** The count as the host's `onCount` hears it. */
  count: DataViewHostCount;
  /** The host's `renderCount`. */
  render: (count: DataViewHostCount) => ReactNode;
}

export const DataViewCountContext = createContext<DataViewCountValue | null>(null);

/**
 * The host's count, drawn (`renderCount(count)`), for a footer that draws a count of its own;
 * `undefined` outside a data view or when the host passed no `renderCount`.
 */
export function useDataViewCountNode(): ReactNode | undefined {
  const ctx = useContext(DataViewCountContext);
  return ctx ? ctx.render(ctx.count) : undefined;
}
