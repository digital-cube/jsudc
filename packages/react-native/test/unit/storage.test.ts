import { describe, expect, it, vi } from "vitest";
import {
  type AsyncKeyValueStore,
  createHydratedUdcStorage,
  isHydrating,
} from "../../src/storage/hydrated.ts";

function fakeStore(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const store = {
    data,
    getAllKeys: vi.fn(async () => [...data.keys()]),
    getMany: vi.fn(async (keys: string[]) =>
      Object.fromEntries(keys.map((k) => [k, data.get(k) ?? null])),
    ),
    setItem: vi.fn(async (k: string, v: string) => {
      data.set(k, v);
    }),
  } satisfies AsyncKeyValueStore & { data: Map<string, string> };
  return store;
}

/** The AsyncStorage 2.x shape (Expo SDK 58 pins 2.2.0): `multiGet` with pairs, no `getMany`. */
function fakeStoreV2(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const store = {
    data,
    getAllKeys: vi.fn(async () => [...data.keys()] as readonly string[]),
    multiGet: vi.fn(
      async (keys: readonly string[]) =>
        keys.map((k) => [k, data.get(k) ?? null] as [string, string | null]) as readonly [
          string,
          string | null,
        ][],
    ),
    setItem: vi.fn(async (k: string, v: string) => {
      data.set(k, v);
    }),
  } satisfies AsyncKeyValueStore & { data: Map<string, string> };
  return store;
}

describe("createHydratedUdcStorage", () => {
  it("reads every udc* key once, synchronously afterwards", async () => {
    const store = fakeStore({ "udc-theme": "dark", "udc-locale": "sr", "other-app": "x" });
    const s = createHydratedUdcStorage(store);
    expect(isHydrating(s)).toBe(true);
    expect(s.hydrated).toBe(false);
    expect(s.get("udc-theme")).toBeNull();
    await Promise.all([s.hydrate(), s.hydrate()]);
    expect(s.hydrated).toBe(true);
    expect(s.get("udc-theme")).toBe("dark");
    expect(s.get("udc-locale")).toBe("sr");
    expect(s.get("other-app")).toBeNull();
    expect(store.getAllKeys).toHaveBeenCalledTimes(1);
    expect(store.getMany).toHaveBeenCalledWith(["udc-theme", "udc-locale"]);
  });

  it("writes through, and a write during hydration wins over what was read", async () => {
    const store = fakeStore({ "udc-theme": "dark" });
    const s = createHydratedUdcStorage(store);
    const pending = s.hydrate();
    s.set("udc-theme", "light");
    await pending;
    expect(s.get("udc-theme")).toBe("light");
    expect(store.data.get("udc-theme")).toBe("light");
  });

  it("reads through multiGet when the store is AsyncStorage 2.x", async () => {
    const store = fakeStoreV2({ "udc-theme": "dark", "udc-scheme": "x", "other-app": "y" });
    const s = createHydratedUdcStorage(store);
    s.set("udc-scheme", "light");
    await s.hydrate();
    expect(store.multiGet).toHaveBeenCalledWith(["udc-theme", "udc-scheme"]);
    expect(s.get("udc-theme")).toBe("dark");
    expect(s.get("udc-scheme")).toBe("light");
    expect(s.get("other-app")).toBeNull();
    expect(store.data.get("udc-scheme")).toBe("light");
  });

  it("survives a store that fails", async () => {
    const onError = vi.fn();
    const s = createHydratedUdcStorage(
      {
        getAllKeys: async () => {
          throw new Error("disk");
        },
        getMany: async () => ({}),
        setItem: async () => {
          throw new Error("full");
        },
      },
      { onError },
    );
    await s.hydrate();
    expect(s.hydrated).toBe(true);
    s.set("udc-x", "1");
    expect(s.get("udc-x")).toBe("1");
    await new Promise((r) => setTimeout(r, 0));
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
