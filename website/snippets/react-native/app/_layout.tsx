// app/_layout.tsx of an Expo Router app: the client, the renderers and the provider.
// #region providers
import { createNativeUdcClient, createRendererRegistry, UdcProvider } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { createExpoRouterLinks } from "@jsudc/react-native/expo-router";
import { kanbanRenderer } from "@jsudc/react-native/kanban";
import { tableRenderer } from "@jsudc/react-native/table";
import { QueryClient } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

// expo/fetch is passed when Expo is there: a fetch whose body streams, so the change feed is live.
const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });
const queryClient = new QueryClient();
const renderers = createRendererRegistry(tableRenderer, cardsRenderer, kanbanRenderer);
// A lookup value and a row_link push /udc/<collection>?<its filter>.
const links = createExpoRouterLinks();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <UdcProvider
        client={client}
        queryClient={queryClient}
        renderers={renderers}
        links={links}
        changes
      >
        <Stack />
      </UdcProvider>
    </GestureHandlerRootView>
  );
}
// #endregion providers
