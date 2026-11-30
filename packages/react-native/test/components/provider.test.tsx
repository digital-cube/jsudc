// UdcProvider and the platform wiring (spec 2026-11-30 §7.2).
import { UdcClient } from "@jsudc/core/client";
import { getUdcStorage, useRendererRegistry, useUdcChangeFeed } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { useNativeUiKit } from "../../src/kit/context";
import { useToast } from "../../src/kit/feedback";
import {
  type AppStateLike,
  bindChangeFeedToAppState,
  bindQueryManagers,
} from "../../src/platform/appState";
import { createNativeUdcClient } from "../../src/platform/client";
import { useUdcLinks } from "../../src/provider/links";
import { NATIVE_FALLBACK_POLL_MS, UdcProvider } from "../../src/provider/UdcProvider";
import { createRendererRegistry } from "../../src/renderers/types";
import { createHydratedUdcStorage } from "../../src/storage/hydrated";
import { useUdcScheme, useUdcTheme } from "../../src/theme/theme";
import { darkTheme, lightTheme } from "../../src/theme/themes.generated";

const mockExpoFetch = jest.fn(async () => new Response(JSON.stringify({ ok: true, data: [] })));
jest.mock("expo/fetch", () => ({ fetch: (...args: unknown[]) => mockExpoFetch(...(args as [])) }));

const client = new UdcClient({
  httpUrl: "http://udc.test",
  fetch: jest.fn() as unknown as typeof fetch,
});

function memoryStore(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getAllKeys: async () => [...data.keys()],
    getMany: async (keys: string[]) =>
      Object.fromEntries(keys.map((k) => [k, data.get(k) ?? null])),
    setItem: async (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

/** A fake AppState whose `change` the test drives. */
function fakeAppState(initial = "active") {
  const listeners = new Set<(s: string) => void>();
  const appState = {
    currentState: initial,
    addEventListener: (_: "change", l: (s: string) => void) => {
      listeners.add(l);
      return { remove: () => listeners.delete(l) };
    },
  };
  const emit = (s: string) => {
    appState.currentState = s;
    for (const l of listeners) l(s);
  };
  return { appState: appState as unknown as AppStateLike, emit, listeners };
}

function Probe() {
  const theme = useUdcTheme();
  const { scheme, setScheme } = useUdcScheme();
  const { locale, t } = useI18n();
  return (
    <>
      <Text testID="probe">{`${theme.dark ? "dark" : "light"}|${scheme}|${locale}|${t("NATIVE", "LOADING")}`}</Text>
      <Text testID="set-light" onPress={() => setScheme("light")}>
        light
      </Text>
    </>
  );
}

const seen: (number | null)[] = [];
function Feed() {
  const feed = useUdcChangeFeed();
  seen.push(feed ? feed.fallbackPollMs : null);
  return null;
}

const links = { href: () => "/x", navigate: jest.fn() };
const MyButton = () => <Text>mine</Text>;
function Inside() {
  const reg = useRendererRegistry();
  const l = useUdcLinks();
  const kit = useNativeUiKit();
  const toast = useToast();
  return (
    <>
      <Text testID="inside">{`${Object.keys(reg).join(",")}|${l === links}|${kit.Button === MyButton}`}</Text>
      <Text testID="toast" onPress={() => toast.show({ message: "Saved", durationMs: 0 })}>
        toast
      </Text>
    </>
  );
}

function LinksProbe() {
  return <Text testID="links">{String(useUdcLinks())}</Text>;
}

describe("UdcProvider", () => {
  it("renders the fallback until the storage is read, then sets it as the library's", async () => {
    const store = createHydratedUdcStorage(
      memoryStore({ "udc-theme": "dark", "udc-locale": "sr" }),
    );
    await render(
      <UdcProvider client={client} storage={store} fallback={<Text>Starting</Text>}>
        <Probe />
      </UdcProvider>,
    );
    // Hydration resolves in a microtask: the probe is found once it has.
    expect(await screen.findByTestId("probe")).toHaveTextContent("dark|dark|sr|Učitavanje");
    expect(getUdcStorage()).toBe(store);
    // The scheme choice is stored under the web's key.
    await fireEvent.press(screen.getByTestId("set-light"));
    expect(screen.getByTestId("probe")).toHaveTextContent("light|light|sr|Učitavanje");
    expect(store.get("udc-theme")).toBe("light");
  });

  it("shows the fallback while hydrating", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const store = memoryStore({});
    const slow = createHydratedUdcStorage({
      ...store,
      getAllKeys: async () => {
        await gate;
        return [];
      },
    });
    await render(
      <UdcProvider client={client} storage={slow} fallback={<Text>Starting</Text>}>
        <Probe />
      </UdcProvider>,
    );
    expect(screen.getByText("Starting")).toBeOnTheScreen();
    expect(screen.queryByTestId("probe")).not.toBeOnTheScreen();
    release();
    expect(await screen.findByTestId("probe")).toBeOnTheScreen();
  });

  it("defaults to AsyncStorage, read before the first render", async () => {
    await AsyncStorage.setItem("udc-locale", "de");
    await render(
      <UdcProvider client={client} scheme="light">
        <Probe />
      </UdcProvider>,
    );
    expect(await screen.findByTestId("probe")).toHaveTextContent("light|light|de|Wird geladen");
    await AsyncStorage.removeItem("udc-locale");
  });

  it("takes a synchronous storage as it is, and a fixed theme", async () => {
    const data = new Map<string, string>();
    const sync = {
      get: (k: string) => data.get(k) ?? null,
      set: (k: string, v: string) => void data.set(k, v),
    };
    await render(
      <UdcProvider client={client} storage={sync} theme={darkTheme} scheme="light">
        <Probe />
      </UdcProvider>,
    );
    expect(screen.getByTestId("probe")).toHaveTextContent("dark|light|en|Loading");
    expect(getUdcStorage()).toBe(sync);
  });

  it("follows the scheme with a theme pair", async () => {
    const sync = { get: () => "dark", set: () => {} };
    await render(
      <UdcProvider client={client} storage={sync} theme={{ light: lightTheme, dark: darkTheme }}>
        <Probe />
      </UdcProvider>,
    );
    expect(screen.getByTestId("probe")).toHaveTextContent(/^dark\|dark\|/);
  });

  it("opens a change feed with the native 15 s fallback poll, and none without `changes`", async () => {
    seen.length = 0;
    const sync = { get: () => null, set: () => {} };
    await render(
      <UdcProvider client={client} storage={sync} changes>
        <Feed />
      </UdcProvider>,
    );
    await render(
      <UdcProvider client={client} storage={sync} changes={{ fallbackPollMs: 5000 }}>
        <Feed />
      </UdcProvider>,
    );
    await render(
      <UdcProvider client={client} storage={sync}>
        <Feed />
      </UdcProvider>,
    );
    expect(seen.at(0)).toBe(NATIVE_FALLBACK_POLL_MS);
    expect(NATIVE_FALLBACK_POLL_MS).toBe(15_000);
    expect(seen).toContain(5000);
    expect(seen.at(-1)).toBeNull();
  });

  it("mounts the registries, links, kit overrides and the toaster", async () => {
    const renderers = createRendererRegistry({
      name: "cards",
      component: () => null,
      icon: () => null,
      labelKey: "TAB_CARDS",
      paging: true,
      editMode: false,
    });
    const sync = { get: () => null, set: () => {} };
    await render(
      <UdcProvider
        client={client}
        storage={sync}
        renderers={renderers}
        links={links}
        kit={{ Button: MyButton }}
      >
        <Inside />
      </UdcProvider>,
    );
    expect(screen.getByTestId("inside")).toHaveTextContent("cards|true|true");
    await fireEvent.press(screen.getByTestId("toast"));
    expect(screen.getByRole("alert")).toHaveTextContent("Saved");
  });

  it("has no links without `links` (no window.history to fall back on)", async () => {
    await render(
      <UdcProvider client={client} storage={{ get: () => null, set: () => {} }}>
        <LinksProbe />
      </UdcProvider>,
    );
    expect(screen.getByTestId("links")).toHaveTextContent("null");
  });
});

describe("the platform wiring", () => {
  it("closes the change feed in the background and reopens it on return", () => {
    const { appState, emit, listeners } = fakeAppState();
    const feed = { close: jest.fn(), reconnect: jest.fn() };
    const unbind = bindChangeFeedToAppState(feed, appState);
    emit("inactive");
    expect(feed.close).not.toHaveBeenCalled();
    emit("background");
    emit("background");
    expect(feed.close).toHaveBeenCalledTimes(1);
    emit("active");
    expect(feed.reconnect).toHaveBeenCalledTimes(1);
    emit("active");
    expect(feed.reconnect).toHaveBeenCalledTimes(1);
    unbind();
    expect(listeners.size).toBe(0);
  });

  it("binds TanStack Query's focus to AppState and online to NetInfo", () => {
    const { appState, emit } = fakeAppState();
    let report: (s: { isConnected: boolean | null }) => void = () => {};
    const netInfo = {
      addEventListener: (l: typeof report) => {
        report = l;
        return () => {};
      },
    };
    expect(bindQueryManagers({ appState, netInfo, force: true })).toBe(true);
    emit("background");
    expect(focusManager.isFocused()).toBe(false);
    emit("active");
    expect(focusManager.isFocused()).toBe(true);
    report({ isConnected: false });
    expect(onlineManager.isOnline()).toBe(false);
    report({ isConnected: true });
    expect(onlineManager.isOnline()).toBe(true);
    // Global: a second call without `force` keeps the first binding.
    expect(bindQueryManagers({ appState, netInfo })).toBe(false);
  });

  it("createNativeUdcClient streams through expo/fetch; an explicit fetch wins", async () => {
    const native = createNativeUdcClient({ httpUrl: "http://udc.test" });
    await native.collections().catch(() => {});
    expect(mockExpoFetch).toHaveBeenCalled();
    expect(String((mockExpoFetch.mock.calls[0] as unknown[])[0])).toMatch(
      /^http:\/\/udc\.test\/udc\//,
    );
    const own = jest.fn(async () => new Response("{}"));
    mockExpoFetch.mockClear();
    await createNativeUdcClient({
      httpUrl: "http://udc.test",
      fetch: own as unknown as typeof fetch,
    })
      .collections()
      .catch(() => {});
    expect(own).toHaveBeenCalled();
    expect(mockExpoFetch).not.toHaveBeenCalled();
  });
});
