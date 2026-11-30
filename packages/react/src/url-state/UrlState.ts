import {
  createContext,
  createElement,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { type UrlStateAdapter, windowLocationAdapter } from "./adapter.js";
import { createMemoryUrlStateAdapter } from "./adapters.js";
import { hasWindowLocation } from "./env.js";

/**
 * The adapter a data view uses without a `UdcUrlStateProvider`: `windowLocationAdapter` where
 * there is an address bar (`window.location` and `history`), else one in-memory query string
 * shared by every view without a provider (React Native, a worker, a server render), so the view
 * works and nothing touches a `window` that is not there. Decided once, when the module loads.
 *
 * @experimental the fallback may change until `@jsudc/react-native` ships.
 */
export const defaultUrlStateAdapter: UrlStateAdapter = hasWindowLocation()
  ? windowLocationAdapter
  : createMemoryUrlStateAdapter();

const UrlStateContext = createContext<UrlStateAdapter>(defaultUrlStateAdapter);

export interface UdcUrlStateProviderProps {
  adapter: UrlStateAdapter;
  children?: ReactNode;
}

/**
 * Route the data view's URL state through `adapter`; without it, `defaultUrlStateAdapter`
 * (`windowLocationAdapter` in a browser).
 */
export function UdcUrlStateProvider({ adapter, children }: UdcUrlStateProviderProps) {
  return createElement(UrlStateContext.Provider, { value: adapter }, children);
}

/** The adapter in effect: the nearest provider's, else `defaultUrlStateAdapter`. */
export function useUrlStateAdapter(): UrlStateAdapter {
  return useContext(UrlStateContext);
}

export type SetUrlSearchParams = (
  next: URLSearchParams | ((prev: URLSearchParams) => URLSearchParams),
  opts?: { replace?: boolean },
) => void;

/**
 * `[params, setParams]` over the adapter in effect, shaped like a router's
 * `useSearchParams`. A function passed to `setParams` gets the query string as
 * the adapter has it now, not as the last render saw it, so two quick updates
 * do not both start from the same state.
 */
export function useUrlSearchParams(): [URLSearchParams, SetUrlSearchParams] {
  const adapter = useUrlStateAdapter();
  const snapshot = () => adapter.get().toString();
  // The snapshot is the string: equal strings are equal state, so no render loop.
  const search = useSyncExternalStore(adapter.subscribe, snapshot, snapshot);
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const setParams = useCallback<SetUrlSearchParams>(
    (next, opts) => adapter.set(typeof next === "function" ? next(adapter.get()) : next, opts),
    [adapter],
  );
  return [params, setParams];
}
