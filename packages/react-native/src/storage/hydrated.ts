// A synchronous UdcStorage over an asynchronous store (spec 2026-11-30 §7.2): the library reads
// its preferences during render, so the `udc*` keys are read into memory once, before the first
// render, and every write goes to memory at once and to the store behind it.
import type { UdcStorage } from "@jsudc/react/headless";

/**
 * The part of AsyncStorage this needs; any store with the same shape serves. Both majors fit:
 * 3.x reads several keys with `getMany` (a record), 2.x — the one Expo SDK 58 pins — with
 * `multiGet` (key/value pairs).
 */
export type AsyncKeyValueStore = {
  getAllKeys(): Promise<readonly string[]>;
  setItem(key: string, value: string): Promise<void>;
} & (
  | { getMany(keys: string[]): Promise<Record<string, string | null>> }
  | {
      multiGet(keys: readonly string[]): Promise<readonly (readonly [string, string | null])[]>;
    }
);

/** `keys`' values from `store`, through whichever of `getMany`/`multiGet` it has. */
async function readMany(
  store: AsyncKeyValueStore,
  keys: string[],
): Promise<Record<string, string | null>> {
  if ("getMany" in store) return store.getMany(keys);
  return Object.fromEntries(await store.multiGet(keys));
}

/**
 * A `UdcStorage` that must be hydrated before it is read: `UdcProvider storage` awaits
 * `hydrate()` and renders nothing until then.
 */
export interface HydratingUdcStorage extends UdcStorage {
  /** Reads the keys into memory; the same promise for every call. Never rejects. */
  hydrate(): Promise<void>;
  readonly hydrated: boolean;
}

export interface HydratedStorageOptions {
  /** The keys kept: those starting with it. Default `"udc"` (`udc-theme`, `udc-locale`, …). */
  prefix?: string;
  /** A write the store refused (the value stays in memory for this session). */
  onError?: (error: unknown) => void;
}

/** Is `storage` one that must be hydrated first? */
export function isHydrating(storage: UdcStorage): storage is HydratingUdcStorage {
  return typeof (storage as Partial<HydratingUdcStorage>).hydrate === "function";
}

/**
 * The in-memory, write-through storage over `store`. A read before `hydrate()` resolved sees
 * only what was written since; a key the store could not read counts as absent.
 */
export function createHydratedUdcStorage(
  store: AsyncKeyValueStore,
  { prefix = "udc", onError }: HydratedStorageOptions = {},
): HydratingUdcStorage {
  const memory = new Map<string, string>();
  const written = new Set<string>();
  let hydrated = false;
  let pending: Promise<void> | null = null;
  return {
    get(key) {
      return memory.get(key) ?? null;
    },
    set(key, value) {
      memory.set(key, value);
      written.add(key);
      if (!key.startsWith(prefix)) return;
      store.setItem(key, value).catch((error: unknown) => onError?.(error));
    },
    get hydrated() {
      return hydrated;
    },
    hydrate() {
      pending ??= (async () => {
        try {
          const keys = (await store.getAllKeys()).filter((k) => k.startsWith(prefix));
          const values = keys.length ? await readMany(store, [...keys]) : {};
          for (const [key, value] of Object.entries(values)) {
            // A write made while the read was in flight is newer than what was read.
            if (value !== null && !written.has(key)) memory.set(key, value);
          }
        } catch (error) {
          onError?.(error);
        } finally {
          hydrated = true;
        }
      })();
      return pending;
    },
  };
}
