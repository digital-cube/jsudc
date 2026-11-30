/*
 * A menu leaf's `url` (a route of the web app) as a route of this app (spec 2026-11-30 §9.2):
 * `/udc/<c>?tab=…` → the collection screen with those initial parameters; `/mail` → the Mail
 * tab; `/examples`, `/about` → their screens; `/` → the first collection. Anything else has no
 * screen on the phone (`null`).
 */

export type AppRoute =
  | { pathname: "/udc/[collection]"; params: Record<string, string> & { collection: string } }
  | { pathname: "/mail" | "/examples" | "/about" };

// A web-platform global Expo installs; typed here because React Native's types do not declare it.
declare const URLSearchParams: new (
  init?: string,
) => { forEach(cb: (value: string, key: string) => void): void };

export function routeForMenuUrl(url: string, firstCollection: string | null): AppRoute | null {
  const q = url.indexOf("?");
  const path = (q === -1 ? url : url.slice(0, q)).replace(/(.)\/+$/, "$1");
  const search = q === -1 ? "" : url.slice(q + 1);
  if (path === "/") {
    return firstCollection
      ? { pathname: "/udc/[collection]", params: { collection: firstCollection } }
      : null;
  }
  if (path === "/mail" || path === "/examples" || path === "/about") return { pathname: path };
  const m = /^\/udc\/([A-Za-z0-9_-]+)$/.exec(path);
  if (!m?.[1]) return null;
  const params: Record<string, string> = {};
  new URLSearchParams(search).forEach((value, key) => {
    // `collection` is the route's own parameter; a query cannot replace it.
    if (key !== "collection") params[key] = value;
  });
  return { pathname: "/udc/[collection]", params: { ...params, collection: m[1] } };
}
