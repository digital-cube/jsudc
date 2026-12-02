import { createUdcQueryClient, setUdcStorage } from "@jsudc/react/headless";
import {
  createAsyncStorageUdcStorage,
  createNativeUdcClient,
  createRendererRegistry,
  UdcProvider,
  useI18n,
  useUdcTheme,
} from "@jsudc/react-native";
import { calendarRenderer } from "@jsudc/react-native/calendar";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { chartRenderer } from "@jsudc/react-native/chart";
import { createExpoRouterLinks } from "@jsudc/react-native/expo-router";
import { kanbanRenderer } from "@jsudc/react-native/kanban";
import { mapRenderer } from "@jsudc/react-native/map";
import { tableRenderer } from "@jsudc/react-native/table";
import { treeRenderer } from "@jsudc/react-native/tree";
import { EXAMPLE_MESSAGES } from "@jsudc/shared/messages";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { initBrand, themeOf, useBrand } from "../src/brand";
import { EXAMPLE_CELLS } from "../src/cells";
import { initClock } from "../src/clock";
import { EXAMPLE_ICONS } from "../src/icons";
import {
  demoUserHeaders,
  initSession,
  markSignedOut,
  subscribeSession,
  useBackendUrl,
  useDemoUser,
} from "../src/session";

/*
 * The root: the preferences (AsyncStorage) are read before anything else, then the session (demo
 * user, backend URL), then the providers of @jsudc/react-native with the example's dictionary
 * and icons, the links between collections (Expo Router pushes of `/udc/<collection>?…`) and the
 * change feed (reopened for another demo user), and the stack: the tabs, the collection screen,
 * the smoke test, the kit gallery, and the end-to-end flows' frozen clock (src/clock.ts).
 */

/** A lookup value and a `row_link` push the collection screen with its filter in the route. */
const LINKS = createExpoRouterLinks();

const storage = createAsyncStorageUdcStorage();

/** The renderers of the collection screen; each arrives with its ticket (kanban, calendar, …). */
const RENDERERS = createRendererRegistry(
  tableRenderer,
  cardsRenderer,
  kanbanRenderer,
  calendarRenderer,
  treeRenderer,
  mapRenderer,
  chartRenderer,
);

export default function RootLayout() {
  const [ready, setReady] = useState(storage.hydrated);
  useEffect(() => {
    if (ready) return;
    void storage.hydrate().then(() => {
      setUdcStorage(storage);
      initClock();
      initSession();
      initBrand();
      setReady(true);
    });
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Providers>
          <Navigation />
        </Providers>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Providers({ children }: { children: ReactNode }) {
  const backendUrl = useBackendUrl();
  // A new origin is a new client; the headers function reads the demo user per request.
  const client = useMemo(
    () => createNativeUdcClient({ httpUrl: backendUrl, headers: demoUserHeaders }),
    [backendUrl],
  );
  // "Not signed in" from the server (the mailbox without a user): Settings says so.
  const [queryClient] = useState(() => createUdcQueryClient({ onUnauthenticated: markSignedOut }));
  const [user] = useDemoUser();
  // The brand is the provider's theme pair: Acme's from brand.css, or the package's own.
  const [brand] = useBrand();
  const theme = themeOf(brand);
  // The stream is scoped to the user the server sees: another user reopens it.
  const changes = useMemo(() => ({ identity: user }), [user]);
  // Another user, or another backend: every cached answer was someone else's.
  useEffect(() => subscribeSession(() => void queryClient.resetQueries()), [queryClient]);
  return (
    <UdcProvider
      client={client}
      storage={storage}
      queryClient={queryClient}
      renderers={RENDERERS}
      links={LINKS}
      changes={changes}
      {...(theme ? { theme } : {})}
      cells={EXAMPLE_CELLS}
      icons={EXAMPLE_ICONS}
      i18n={{ messages: EXAMPLE_MESSAGES }}
    >
      {children}
    </UdcProvider>
  );
}

function Navigation() {
  const theme = useUdcTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const navTheme = useMemo(() => {
    const base = theme.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: theme.dark,
      colors: {
        ...base.colors,
        primary: c.primary,
        background: c.background,
        card: c.surface,
        text: c.foreground,
        border: c.border,
        notification: c.semDanger,
      },
    };
  }, [theme, c]);
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.foreground,
          headerShadowVisible: false,
          // iOS titles the back button with the screen below, and the tabs have no title of
          // their own: it read "(tabs)". The chevron alone; Android has no back title anyway.
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="udc/[collection]" options={{ title: "" }} />
        <Stack.Screen name="smoke" options={{ title: t("MOBILE", "SMOKE") }} />
        <Stack.Screen name="gallery" options={{ title: t("MOBILE", "GALLERY") }} />
        <Stack.Screen name="clock" options={{ title: t("MOBILE", "CLOCK") }} />
        <Stack.Screen name="examples" options={{ title: t("MENU", "EXAMPLES") }} />
        <Stack.Screen name="about" options={{ title: t("MENU", "ABOUT") }} />
      </Stack>
    </ThemeProvider>
  );
}
