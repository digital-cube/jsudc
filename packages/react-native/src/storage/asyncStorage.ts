import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createHydratedUdcStorage,
  type HydratedStorageOptions,
  type HydratingUdcStorage,
} from "./hydrated.js";

/**
 * The library's preferences (paging mode, tree expand, time zone, scheme, locale) in
 * AsyncStorage: every `udc*` key read into memory once, writes going through. `UdcProvider`
 * uses one when the host passes no `storage`; it hydrates it before the first render and then
 * calls `setUdcStorage`.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function createAsyncStorageUdcStorage(
  options: HydratedStorageOptions = {},
): HydratingUdcStorage {
  return createHydratedUdcStorage(AsyncStorage, options);
}
