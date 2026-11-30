// @jsudc/react-native/expo-router (spec 2026-11-30 §7.6): an Expo Router app's links between
// collections and a screen's URL state in its route parameters. The package root depends on no
// navigation library; this subpath imports `expo-router` (an optional peer).
//
//   <UdcProvider links={createExpoRouterLinks()} …>
//   // app/udc/[collection].tsx
//   <UdcExpoRouterUrlState><UdcDataView collection={collection} /></UdcExpoRouterUrlState>
//
// A lookup value and a `row_link` then push `/udc/<collection>?f=…`, and the screen they open
// reads that filter (and `tab`, `q`, `cf`, `sort`, `board`, …) from its route, so a deep link
// `…/udc/tickets?tab=table&f=…` opens as the web URL does.
import type { UdcLinks, UrlStateAdapter } from "@jsudc/react/headless";
import { UdcUrlStateProvider } from "@jsudc/react/headless";
import { router as expoRouter, type Href, useLocalSearchParams } from "expo-router";
import { type ReactNode, useMemo, useRef } from "react";

/** What the links use of Expo Router's `router`; injected in tests. */
export interface ExpoRouterLike {
  push(href: Href): void;
}

export interface ExpoRouterLinksOptions {
  /**
   * The route of a collection's screen; `null` for a collection the app has no screen of (its
   * lookups are then plain text, a `row_link` to it does nothing). Default `/udc/<collection>`.
   */
  path?: (collection: string) => string | null;
  /** Default Expo Router's `router`. */
  router?: ExpoRouterLike;
}

/** `/udc/<collection>`: the route the example app (and the web app) gives a collection. */
export const defaultCollectionPath = (collection: string): string =>
  `/udc/${encodeURIComponent(collection)}`;

/**
 * `UdcProvider links` for an Expo Router app: `href` is `<path>?<search>`, `navigate` a router
 * push (a new screen on the stack, so "back" returns).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function createExpoRouterLinks({
  path = defaultCollectionPath,
  router = expoRouter,
}: ExpoRouterLinksOptions = {}): UdcLinks {
  return {
    href(collection, search) {
      const p = path(collection);
      if (p === null) return null;
      const qs = search.toString();
      return `${p}${qs ? `?${qs}` : ""}`;
    },
    navigate(href) {
      router.push(href as Href);
    },
  };
}

/** Route parameters as a query string, without `exclude` (the route's own segments). */
export function paramsToSearch(
  params: Readonly<Record<string, string | string[] | undefined>>,
  exclude: readonly string[],
): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (exclude.includes(k) || v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) if (one !== "") out.append(k, one);
  }
  return out;
}

/**
 * What `setParams` must be given to turn the route's `prev` parameters into `next`: each key of
 * `next` with its value, each key only in `prev` as `undefined` (removed).
 */
export function paramsPatch(
  prev: URLSearchParams,
  next: URLSearchParams,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of prev.keys()) out[k] = undefined;
  for (const [k, v] of next) out[k] = v;
  return out;
}

const noSubscription = () => () => {};

export interface UdcExpoRouterUrlStateProps {
  children?: ReactNode;
  /** The route's own parameters (its dynamic segments), never URL state. Default `["collection"]`. */
  exclude?: readonly string[];
  /** Default Expo Router's `router`. */
  router?: { setParams(params: Record<string, string | undefined>): void };
}

/**
 * Keeps the URL state of the data views below in this screen's route parameters: they read
 * their initial state from the route (a menu link's `?tab=…`, a drill-down's `?f=…`) and write
 * every change back with `setParams` (the screen's entry is updated, no new one is pushed).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function UdcExpoRouterUrlState({
  children,
  exclude = ["collection"],
  router = expoRouter as unknown as NonNullable<UdcExpoRouterUrlStateProps["router"]>,
}: UdcExpoRouterUrlStateProps) {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const search = paramsToSearch(params, exclude).toString();
  // What the last `set` wrote, until the route renders it: a second update in the same tick
  // starts from the first one's result.
  const latest = useRef(search);
  const adapter = useMemo<UrlStateAdapter>(() => {
    latest.current = search;
    return {
      get: () => new URLSearchParams(latest.current),
      set(next) {
        const prev = new URLSearchParams(latest.current);
        latest.current = next.toString();
        router.setParams(paramsPatch(prev, next));
      },
      // The route's parameters re-render this provider, which builds a new adapter.
      subscribe: noSubscription,
    };
  }, [search, router]);
  return <UdcUrlStateProvider adapter={adapter}>{children}</UdcUrlStateProvider>;
}
