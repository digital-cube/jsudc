import { useUdcDescribe } from "@jsudc/react/headless";
import { UdcDataView } from "@jsudc/react-native";
import { UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useLayoutEffect } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BRAND_PARAM, isBrand, setBrand } from "../../src/brand";

/** The route's own parameters, never the data view's URL state. */
const OWN = ["collection", BRAND_PARAM];

/** Narrower than this, a view whose default is the table opens on its cards (spec §9.2). */
const PHONE_WIDTH = 600;

/**
 * `/udc/<collection>`: the collection's data view. Its URL state lives in the route's parameters
 * (`UdcExpoRouterUrlState`): a menu link's `tab` or `board`, a lookup's or a `row_link`'s filter
 * (`f`) open the screen with that state, and what the user changes is written back to the route.
 * On a phone a view whose default renderer is the table opens on its cards. The data view draws
 * the title, so the stack's header keeps only the back button. The filter builder's footer says
 * how many rows its draft would leave (`filterMatchCount`). `?brand=acme` (the web's link from
 * /examples) picks that brand, stored as Settings would, and leaves the route without it.
 */
export default function CollectionScreen() {
  const { collection, brand } = useLocalSearchParams<{ collection: string; brand?: string }>();
  const router = useRouter();
  useLayoutEffect(() => {
    if (brand === undefined) return;
    if (isBrand(brand)) setBrand(brand);
    router.setParams({ [BRAND_PARAM]: undefined });
  }, [brand, router]);
  const { width } = useWindowDimensions();
  const describe = useUdcDescribe(collection);
  const tableByDefault = (describe.data?.view.default_renderer ?? "table") === "table";
  const defaultRenderer = width < PHONE_WIDTH && tableByDefault ? "cards" : undefined;
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <SafeAreaView testID={`collection-${collection}`} edges={["bottom"]} style={{ flex: 1 }}>
        <UdcExpoRouterUrlState exclude={OWN}>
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
