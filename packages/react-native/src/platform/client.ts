import { UdcClient, type UdcClientOptions } from "@jsudc/core/client";
import { optionalExpoFetch } from "./optional.js";

/**
 * `new UdcClient(opts)` with `expo/fetch` as its `fetch` (spec 2026-11-30 §7.2): React Native's
 * global `fetch` cannot stream a response body, so the change feed would never become live
 * (the provider then polls every 15 s, `fallbackPollMs`). An explicit `opts.fetch` wins; without
 * Expo the global `fetch` is used.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function createNativeUdcClient(opts: UdcClientOptions): UdcClient {
  const fetch = opts.fetch ?? optionalExpoFetch() ?? globalThis.fetch.bind(globalThis);
  return new UdcClient({ ...opts, fetch });
}
