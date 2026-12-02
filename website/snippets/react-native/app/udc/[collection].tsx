// app/udc/[collection].tsx: one screen for every collection, its state in the route.
// #region screen
import { UdcDataView } from "@jsudc/react-native";
import { UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";
import { useLocalSearchParams } from "expo-router";
import { useWindowDimensions } from "react-native";

export default function CollectionScreen() {
  const { collection } = useLocalSearchParams<{ collection: string }>();
  const { width } = useWindowDimensions();
  return (
    // ?tab=kanban&board=… or a lookup's ?f=… open the view as the web URL does.
    <UdcExpoRouterUrlState exclude={["collection"]}>
      <UdcDataView
        key={collection}
        collection={collection}
        // A phone opens a table-first view on its cards; the table stays one tab away.
        defaultRenderer={width < 600 ? "cards" : undefined}
        filterMatchCount
      />
    </UdcExpoRouterUrlState>
  );
}
// #endregion screen
