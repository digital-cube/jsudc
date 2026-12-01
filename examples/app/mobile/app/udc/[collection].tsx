import { useUdcDescribe } from "@jsudc/react/headless";
import { UdcDataView } from "@jsudc/react-native";
import { UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";
import { Stack, useLocalSearchParams } from "expo-router";
import { useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Narrower than this, a view whose default is the table opens on its cards (spec §9.2). */
const PHONE_WIDTH = 600;

/**
 * `/udc/<collection>`: the collection's data view. Its URL state lives in the route's parameters
 * (`UdcExpoRouterUrlState`): a menu link's `tab` or `board`, a lookup's or a `row_link`'s filter
 * (`f`) open the screen with that state, and what the user changes is written back to the route.
 * On a phone a view whose default renderer is the table opens on its cards. The data view draws
 * the title, so the stack's header keeps only the back button. The filter builder's footer says
 * how many rows its draft would leave (`filterMatchCount`).
 */
export default function CollectionScreen() {
  const { collection } = useLocalSearchParams<{ collection: string }>();
  const { width } = useWindowDimensions();
  const describe = useUdcDescribe(collection);
  const tableByDefault = (describe.data?.view.default_renderer ?? "table") === "table";
  const defaultRenderer = width < PHONE_WIDTH && tableByDefault ? "cards" : undefined;
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <SafeAreaView testID={`collection-${collection}`} edges={["bottom"]} style={{ flex: 1 }}>
        <UdcExpoRouterUrlState>
          <UdcDataView
            key={collection}
            collection={collection}
            defaultRenderer={defaultRenderer}
            filterMatchCount
          />
        </UdcExpoRouterUrlState>
      </SafeAreaView>
    </>
  );
}
