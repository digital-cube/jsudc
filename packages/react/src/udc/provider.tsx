import type { UdcClient } from "@jsudc/core/client";
import { type ReactNode, useContext, useEffect, useMemo, useRef } from "react";
import { type BulkActionHandlers, UdcActionsProvider } from "../actions/bulk.js";
import { type CellRegistry, UdcCellsProvider } from "../cells/registry.js";
import { type IconRegistry, UdcIconsProvider } from "../icons/registry.js";
import { type UdcLinks, UdcLinksProvider } from "../lookup/links.js";
import type { RendererRegistry } from "../renderers/types.js";
import { UdcRenderersProvider } from "../renderers/web.js";
import { UdcClockProvider, type UdcNow } from "../time/clock.js";
import { UdcUiProvider } from "../ui-kit/context.js";
import type { UiKit } from "../ui-kit/types.js";
import { UdcChangeFeed, type UdcChangeFeedOptions } from "./changeFeed.js";
import { UdcChangeFeedContext } from "./changes.js";
import { UdcClientContext } from "./client.js";

/**
 * `UdcProvider changes={…}` as an object: the feed's options and the
 * `identity` the stream is scoped to.
 */
export interface UdcProviderChangesOptions extends UdcChangeFeedOptions {
  /**
   * Who the stream is for, when `UdcClient`'s `headers` is a function whose
   * answer changes (a demo user switcher, an account switcher, an
   * impersonation switch). The server scopes a stream once, when it opens;
   * when `identity` changes the provider calls `UdcChangeFeed.reconnect()`,
   * so the stream follows the new user, without remounting anything below.
   * Compared with `Object.is`: a user id, not a new object per render.
   */
  identity?: string | number | boolean | null | undefined;
}

export {
  createUdcQueryClient,
  shouldRetry,
  type UdcQueryClientOptions,
  useUdcClient,
} from "./client.js";

/**
 * The root provider: the client, the renderers `UdcDataView` draws its tabs
 * with, and optionally the UI kit they draw with. Without `kit` the kit in
 * effect is kept (an outer `UdcUiProvider`'s, else `defaultUiKit`); without
 * `renderers` the outer `UdcRenderersProvider`'s registry is kept (else none:
 * every tab says no renderer is registered).
 */
export function UdcProvider({
  client,
  kit,
  renderers,
  links,
  cells,
  icons,
  actions,
  changes,
  now,
  children,
}: {
  client: UdcClient;
  /**
   * Where a lookup link and a `row_link` go: the address of a collection's
   * view, and how to navigate there. Default `defaultUdcLinks` (`/c/<name>`);
   * `UdcReactRouterUrlState collectionPath` sets it for react-router.
   */
  links?: UdcLinks;
  kit?: UiKit;
  /** `createRendererRegistry(tableRenderer, …)`, or `RENDERERS` from `@jsudc/react/all`. */
  renderers?: RendererRegistry;
  /** `createCellRegistry(...)`: the cell components a column's `render` may name (README "Custom cells"). */
  cells?: CellRegistry;
  /**
   * The host's icons, by name: `{ "user-x": UserX }` (lucide-react components). An
   * `icon: lucide:user-x` (a row or bulk action's, a table's icon cell, a tree's node
   * icon) draws the registered one, which wins over a built-in icon of the same name;
   * so an action whose icon the library does not bundle still gets a button in the
   * `hover` bar instead of going behind ⋮ (README "Row actions"). Nested providers
   * add up, an inner one's names winning.
   */
  icons?: IconRegistry;
  /**
   * The default handlers of the bulk actions of every data view below, by
   * `kind` (README "Selection and bulk actions"); a view's `actions` win.
   */
  actions?: BulkActionHandlers;
  /**
   * The change feed (README "Live updates"): `true`, or options, opens one
   * stream for the collections the views below show, and they refetch when
   * the server says their rows changed instead of on their timer. Off by
   * default: no connection. Left out under another `UdcProvider` with the
   * same client, the outer feed is used. `identity` (see
   * `UdcProviderChangesOptions`) reopens the stream when the user behind the
   * client's `headers` changes.
   */
  changes?: boolean | UdcProviderChangesOptions;
  /**
   * The host's clock, epoch milliseconds (`() => clock.now().epochMilliseconds`): mounts a
   * `UdcClockProvider`, so today, the now line, ages and overdue follow it. Default
   * `Date.now()`.
   */
  now?: UdcNow;
  children: ReactNode;
}) {
  const outer = useContext(UdcChangeFeedContext);
  const { identity, ...feedOptions } = typeof changes === "object" ? changes : {};
  const optionsKey =
    typeof changes === "object" ? JSON.stringify(feedOptions) : String(changes ?? false);
  // `changes` is read through its key: a new but equal options object keeps the feed.
  const own = useMemo(
    () =>
      optionsKey === "false"
        ? null
        : new UdcChangeFeed(
            client,
            optionsKey === "true" ? {} : (JSON.parse(optionsKey) as UdcChangeFeedOptions),
          ),
    [client, optionsKey],
  );
  useEffect(() => (own ? () => own.close() : undefined), [own]);
  // A new identity behind the client's `headers`: the same feed, its stream reopened for it.
  const scoped = useRef<{ feed: UdcChangeFeed | null; identity: unknown } | null>(null);
  useEffect(() => {
    const last = scoped.current;
    scoped.current = { feed: own, identity };
    if (own && last?.feed === own && !Object.is(last.identity, identity)) own.reconnect();
  }, [own, identity]);
  const feed = changes === undefined ? (outer?.client === client ? outer : null) : own;

  let inner = (
    <UdcClientContext.Provider value={client}>
      <UdcChangeFeedContext.Provider value={feed}>{children}</UdcChangeFeedContext.Provider>
    </UdcClientContext.Provider>
  );
  if (links) inner = <UdcLinksProvider links={links}>{inner}</UdcLinksProvider>;
  if (cells) inner = <UdcCellsProvider cells={cells}>{inner}</UdcCellsProvider>;
  if (icons) inner = <UdcIconsProvider icons={icons}>{inner}</UdcIconsProvider>;
  if (actions) inner = <UdcActionsProvider actions={actions}>{inner}</UdcActionsProvider>;
  if (renderers) inner = <UdcRenderersProvider renderers={renderers}>{inner}</UdcRenderersProvider>;
  if (now) inner = <UdcClockProvider now={now}>{inner}</UdcClockProvider>;
  return kit ? <UdcUiProvider kit={kit}>{inner}</UdcUiProvider> : inner;
}
