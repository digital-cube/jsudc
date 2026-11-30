// TanStack Query and the change feed follow the app's foreground state (spec 2026-11-30 §7.2).
import type { UdcChangeFeed } from "@jsudc/react/headless";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";
import { type NetInfoLike, optionalNetInfo } from "./optional.js";

/** What the bindings use of React Native's `AppState`; injected in tests. */
export interface AppStateLike {
  currentState: AppStateStatus | string | null;
  addEventListener(type: "change", listener: (state: AppStateStatus) => void): { remove(): void };
}

let bound = false;

/**
 * Binds TanStack Query's `focusManager` to `AppState` (a query refetches when the app returns
 * to the foreground, a timer stops in the background) and its `onlineManager` to NetInfo when it
 * is installed. Global, like the managers: the first call binds, later calls do nothing unless
 * `force`. Returns whether it bound.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function bindQueryManagers({
  appState = AppState as AppStateLike,
  netInfo = optionalNetInfo(),
  force = false,
}: {
  appState?: AppStateLike;
  netInfo?: NetInfoLike | null;
  force?: boolean;
} = {}): boolean {
  if (bound && !force) return false;
  bound = true;
  focusManager.setEventListener((setFocused) => {
    const sub = appState.addEventListener("change", (state) => setFocused(state === "active"));
    return () => sub.remove();
  });
  if (netInfo) {
    onlineManager.setEventListener((setOnline) =>
      netInfo.addEventListener((state) => setOnline(state.isConnected !== false)),
    );
  }
  return true;
}

/**
 * Closes `feed`'s stream when the app goes to the background and reopens it on its return (the
 * server's `ready` then makes the feed refetch what changed meanwhile). Returns the unbinding.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function bindChangeFeedToAppState(
  feed: Pick<UdcChangeFeed, "close" | "reconnect">,
  appState: AppStateLike = AppState as AppStateLike,
): () => void {
  let away = appState.currentState === "background";
  const sub = appState.addEventListener("change", (state) => {
    if (state === "background" && !away) {
      away = true;
      feed.close();
    } else if (state === "active" && away) {
      away = false;
      feed.reconnect();
    }
  });
  return () => sub.remove();
}
