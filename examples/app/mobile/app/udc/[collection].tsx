import { useUdcDescribe } from "@jsudc/react/headless";
import { UdcDataView } from "@jsudc/react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Narrower than this, a view whose default is the table opens on its cards (spec §9.2). */
const PHONE_WIDTH = 600;

/**
 * `/udc/<collection>`: the collection's data view. The other parameters of the route (a menu
 * link's `tab`, `board`, a filter) are the view's initial URL state; on a phone a view whose
 * default renderer is the table opens on its cards. The data view draws the title, so the
 * stack's header keeps only the back button.
 */
export default function CollectionScreen() {
  const { collection, ...rest } = useLocalSearchParams<{ collection: string }>();
  const { width } = useWindowDimensions();
  const describe = useUdcDescribe(collection);
  // The route's parameters, as plain strings, read once when the screen opens.
  const [initialParams] = useState(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(rest as Record<string, string | string[] | undefined>)) {
      const value = Array.isArray(v) ? v[0] : v;
      if (value !== undefined) out[k] = value;
    }
    return out;
  });
  const tableByDefault = (describe.data?.view.default_renderer ?? "table") === "table";
  const defaultRenderer = width < PHONE_WIDTH && tableByDefault ? "cards" : undefined;
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <SafeAreaView testID={`collection-${collection}`} edges={["bottom"]} style={{ flex: 1 }}>
        <UdcDataView
          key={collection}
          collection={collection}
          initialParams={initialParams}
          defaultRenderer={defaultRenderer}
        />
      </SafeAreaView>
    </>
  );
}
