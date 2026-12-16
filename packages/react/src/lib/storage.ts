// Helpers without a styling dependency, for the headless entry; `lib/utils` re-exports them.

/**
 * Where the library keeps a user's preferences (the paging mode, a tree's expanded nodes, the
 * time zone, the theme, the locale): read synchronously, during render. The browser's
 * `localStorage` unless a host sets another with `setUdcStorage`.
 */
export interface UdcStorage {
  /** The stored value, `null` when there is none. */
  get(key: string): string | null;
  set(key: string, value: string): void;
  /**
   * Remove the key (a preference back to its default). Optional: a storage without it gets an
   * empty value instead, which the library reads as "nothing stored".
   */
  remove?(key: string): void;
}

/** localStorage that never throws (private mode, disabled storage, SSR). */
const localStorageBackend: UdcStorage = {
  get(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Not persisted; the in-memory state still applies.
    }
  },
  remove(key) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Not removed; the in-memory state still applies.
    }
  },
};

let backend: UdcStorage = localStorageBackend;

/**
 * Replace the storage every preference of the library is read from and written to, for a
 * platform without `localStorage` (React Native: an in-memory copy of AsyncStorage, MMKV).
 * Its calls must be synchronous and should not throw. `null` restores `localStorage`. Call it
 * before the first render that reads a preference: what is already on screen is not re-read.
 */
export function setUdcStorage(next: UdcStorage | null): void {
  backend = next ?? localStorageBackend;
}

/** The storage in effect (see `setUdcStorage`). */
export function getUdcStorage(): UdcStorage {
  return backend;
}

/**
 * The library's storage: `localStorage` that never throws, or what `setUdcStorage` set. A
 * failing host storage counts as an empty one, as `localStorage` does.
 */
export const storage: UdcStorage = {
  get(key) {
    try {
      return backend.get(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      backend.set(key, value);
    } catch {
      // Not persisted; the in-memory state still applies.
    }
  },
  remove(key) {
    try {
      if (backend.remove) backend.remove(key);
      else backend.set(key, "");
    } catch {
      // Not removed; the in-memory state still applies.
    }
  },
};

/** `revenue_eur` → `Revenue eur`. */
export function humanize(name: string): string {
  const words = name.replace(/[_-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
