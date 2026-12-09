// The native root provider (spec 2026-11-30 §7.2): the web's props with native types, plus
// `theme`, `scheme`, `storage` and `i18n`. Under it: the hydrated storage, the theme, the
// translations, the display time zone (`TimezoneProvider`: the host's `zone`, or kept in the
// storage), the kit and its toasts, the client, the change feed and the registries.
import type { UdcClient } from "@jsudc/core/client";
import {
  type BulkActionHandlers,
  type CellRegistry,
  setUdcCanHover,
  setUdcStorage,
  TimezoneProvider,
  UdcActionsProvider,
  UdcCellsProvider,
  UdcChangeFeed,
  UdcChangeFeedContext,
  type UdcChangeFeedOptions,
  UdcClientContext,
  UdcClockProvider,
  type UdcLinks,
  type UdcNow,
  UdcRenderersProvider,
  type UdcStorage,
} from "@jsudc/react/headless";
import { mergeMessages, UdcI18nProvider, type UdcI18nProviderProps } from "@jsudc/react/i18n";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { NATIVE_MESSAGES } from "../i18n/messages.js";
import { I18nPresentContext } from "../i18n/present.js";
import { type NativeIconRegistry, UdcIconsProvider } from "../icons/registry.js";
import { NativeUiKitProvider } from "../kit/context.js";
import { UdcToastProvider } from "../kit/feedback.js";
import type { NativeUiKit } from "../kit/types.js";
import { bindChangeFeedToAppState, bindQueryManagers } from "../platform/appState.js";
import type { RendererRegistry } from "../renderers/types.js";
import { createAsyncStorageUdcStorage } from "../storage/asyncStorage.js";
import { isHydrating } from "../storage/hydrated.js";
import { type UdcScheme, type UdcThemeProp, UdcThemeProvider } from "../theme/theme.js";
import { UdcLinksProvider } from "./links.js";

/** The poll while the change feed is not live, on native (the web's is off). */
export const NATIVE_FALLBACK_POLL_MS = 15_000;

/** `UdcProvider changes={…}` as an object: the feed's options and the `identity` it is scoped to. */
export interface UdcProviderChangesOptions extends UdcChangeFeedOptions {
  /** Who the stream is for; a change reopens it (as on the web). */
  identity?: string | number | boolean | null | undefined;
}

/** `UdcProvider i18n`: the web provider's props; `false` mounts none (the host has its own). */
export type UdcProviderI18n = Omit<UdcI18nProviderProps, "children" | "htmlLang"> | false;

export interface UdcProviderProps {
  client: UdcClient;
  /** `createRendererRegistry(cardsRenderer, …)`. */
  renderers?: RendererRegistry;
  /** Primitives over the package's kit (a partial kit is fine). Keep it stable. */
  kit?: Partial<NativeUiKit>;
  /**
   * Where a lookup link and a `row_link` go (`href`, `navigate`). Without it those draw as plain
   * text: there is no `window.history` to fall back on.
   */
  links?: UdcLinks;
  /** `createCellRegistry(...)` of `@jsudc/react/headless`, with native components. */
  cells?: CellRegistry;
  /** Host icons by name (`{ "user-x": UserXIcon }`, lucide-react-native). */
  icons?: NativeIconRegistry;
  /** Default bulk action handlers, by `kind`. */
  actions?: BulkActionHandlers;
  /**
   * The change feed: `true` or options. On native `fallbackPollMs` defaults to 15 s (the lists
   * poll while the feed is not live), the stream closes in the background and reopens on return.
   */
  changes?: boolean | UdcProviderChangesOptions;
  /** One theme, or `{ light, dark }`. Default: the package's pair, following the scheme. */
  theme?: UdcThemeProp;
  /** The scheme until the user picks one (`useUdcScheme().setScheme`). Default `system`. */
  scheme?: UdcScheme;
  /**
   * Where preferences are kept. Default `createAsyncStorageUdcStorage()`, hydrated before the
   * first render; any synchronous `{ get, set }` (MMKV) is used as it is.
   */
  storage?: UdcStorage;
  /** The translations (`UdcI18nProvider` of `@jsudc/react/i18n`); `false` for none. Default `{}`. */
  i18n?: UdcProviderI18n;
  /** Mounts a `QueryClientProvider` with it; leave it out when the host mounts its own. */
  queryClient?: QueryClient;
  /**
   * The host's clock, epoch milliseconds (`() => clock.now().epochMilliseconds`): mounts the
   * `UdcClockProvider` of `@jsudc/react/headless`, so the calendar's today and now line, the
   * freshness pill, overdue cards, an empty picker and a new reply follow it. A new function
   * whose clock moved is seen at once, without a remount. Default `Date.now()`.
   */
  now?: UdcNow;
  /**
   * The zone every date and time is shown in, owned by the host (a preference of the user's
   * account): `TimezoneProvider zone` of `@jsudc/react/headless`. With it nothing is read from or
   * written to `udc-tz`, the package's zone picker never opens, and a new value re-renders in it
   * without a remount; an invalid zone is the device's. Default: the user's pick, stored under
   * `udc-tz`, the device's zone until there is one.
   */
  zone?: string;
  /**
   * The host's zone picker, called when the calendar's zone label is pressed (`TimezoneProvider
   * onPick`). Without it a `zone` the host owns makes the label plain text.
   */
  onPick?: () => void;
  /** What shows while the storage hydrates. Default nothing. */
  fallback?: ReactNode;
  children?: ReactNode;
}

/**
 * The root of `@jsudc/react-native`. Renders `fallback` until the storage is read, then calls
 * `setUdcStorage` and mounts everything below.
 */
export function UdcProvider({ storage, fallback = null, ...rest }: UdcProviderProps) {
  const [store] = useState<UdcStorage>(() => storage ?? createAsyncStorageUdcStorage());
  const [ready, setReady] = useState(() => !isHydrating(store) || store.hydrated);
  useEffect(() => {
    if (ready || !isHydrating(store)) return;
    let live = true;
    store.hydrate().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [store, ready]);
  // Set during render, before any child reads a preference; the same store every time.
  if (ready) setUdcStorage(store);
  useEffect(() => {
    // A touch platform: the `hover` row actions display is `menu`.
    setUdcCanHover(false);
    bindQueryManagers();
  }, []);
  if (!ready) return <>{fallback}</>;
  return <Ready {...rest} />;
}

function Ready({
  client,
  renderers,
  kit,
  links,
  cells,
  icons,
  actions,
  changes,
  theme,
  scheme,
  i18n = {},
  queryClient,
  now,
  zone,
  onPick,
  children,
}: Omit<UdcProviderProps, "storage" | "fallback">) {
  const feed = useNativeChangeFeed(client, changes);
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
  if (queryClient) inner = <QueryClientProvider client={queryClient}>{inner}</QueryClientProvider>;
  inner = <UdcToastProvider>{inner}</UdcToastProvider>;
  if (now) inner = <UdcClockProvider now={now}>{inner}</UdcClockProvider>;
  // The zone every date and time is drawn in: the host's `zone`, or the device's until the user
  // picks one, kept in the storage under the web's key (`udc-tz`).
  inner = (
    <TimezoneProvider {...(zone !== undefined ? { zone } : {})} {...(onPick ? { onPick } : {})}>
      {inner}
    </TimezoneProvider>
  );
  if (kit) inner = <NativeUiKitProvider kit={kit}>{inner}</NativeUiKitProvider>;
  if (i18n !== false) inner = <NativeI18n {...i18n}>{inner}</NativeI18n>;
  return (
    <UdcThemeProvider {...(theme ? { theme } : {})} {...(scheme ? { scheme } : {})}>
      {inner}
    </UdcThemeProvider>
  );
}

function NativeI18n({ messages, children, ...props }: Omit<UdcI18nProviderProps, "htmlLang">) {
  const merged = useMemo(() => mergeMessages(NATIVE_MESSAGES, messages), [messages]);
  return (
    <UdcI18nProvider {...props} messages={merged} htmlLang={false}>
      <I18nPresentContext.Provider value={true}>{children}</I18nPresentContext.Provider>
    </UdcI18nProvider>
  );
}

/**
 * The feed `changes` asks for, as the web's provider makes it, with the native default
 * `fallbackPollMs` and the app-state binding; left out under another provider with the same
 * client, the outer feed.
 */
function useNativeChangeFeed(
  client: UdcClient,
  changes: UdcProviderProps["changes"],
): UdcChangeFeed | null {
  const outer = useContext(UdcChangeFeedContext);
  const { identity, ...feedOptions } = typeof changes === "object" ? changes : {};
  const optionsKey =
    changes === undefined || changes === false
      ? "false"
      : JSON.stringify({ fallbackPollMs: NATIVE_FALLBACK_POLL_MS, ...feedOptions });
  const own = useMemo(
    () =>
      optionsKey === "false"
        ? null
        : new UdcChangeFeed(client, JSON.parse(optionsKey) as UdcChangeFeedOptions),
    [client, optionsKey],
  );
  useEffect(() => {
    if (!own) return;
    const unbind = bindChangeFeedToAppState(own);
    return () => {
      unbind();
      own.close();
    };
  }, [own]);
  const scoped = useRef<{ feed: UdcChangeFeed | null; identity: unknown } | null>(null);
  useEffect(() => {
    const last = scoped.current;
    scoped.current = { feed: own, identity };
    if (own && last?.feed === own && !Object.is(last.identity, identity)) own.reconnect();
  }, [own, identity]);
  return changes === undefined ? (outer?.client === client ? outer : null) : own;
}
