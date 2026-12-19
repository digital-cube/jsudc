// 0.22.0 (N2–N5): the view's `chrome.pager`, resolved, for the pager a renderer draws in its
// footer. The web data view provides it around the renderer; outside a data view the pager is
// the 0.21 one. No JSX here: the headless entry exports it.
import { createContext, useContext } from "react";
import { type ResolvedPagerOptions, resolvePagerOptions } from "./chrome.js";

/** What the data view provides around its renderer (`chrome.pager`, resolved). */
export const DataViewPagerContext = createContext<ResolvedPagerOptions | null>(null);

const DEFAULTS = resolvePagerOptions(undefined);

/** The pager options in effect: the data view's `chrome.pager`, else every default. */
export function useDataViewPagerOptions(): ResolvedPagerOptions {
  return useContext(DataViewPagerContext) ?? DEFAULTS;
}
