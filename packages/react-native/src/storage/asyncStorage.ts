import AsyncStorageModule from "@react-native-async-storage/async-storage";
import {
  type AsyncKeyValueStore,
  createHydratedUdcStorage,
  type HydratedStorageOptions,
  type HydratingUdcStorage,
} from "./hydrated.js";

/**
 * The AsyncStorage store, whichever major is installed. 3.x is an ES module; 2.x (the one Expo
 * SDK 58 pins) is typed as CommonJS, so under `NodeNext` its default import is typed as the
 * module namespace, and an interop that does not unwrap it hands over `{ default }` at runtime.
 */
function asyncStorage(): AsyncKeyValueStore {
  const mod = AsyncStorageModule as unknown as AsyncKeyValueStore & {
    default?: AsyncKeyValueStore;
  };
  return typeof mod.getAllKeys === "function" ? mod : (mod.default as AsyncKeyValueStore);
}

/**
 * The library's preferences (paging mode, tree expand, time zone, scheme, locale) in
 * AsyncStorage: every `udc*` key read into memory once, writes going through. `UdcProvider`
 * uses one when the host passes no `storage`; it hydrates it before the first render and then
 * calls `setUdcStorage`.
 */
export function createAsyncStorageUdcStorage(
  options: HydratedStorageOptions = {},
): HydratingUdcStorage {
  return createHydratedUdcStorage(asyncStorage(), options);
}
