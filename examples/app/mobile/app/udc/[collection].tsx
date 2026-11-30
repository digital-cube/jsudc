import { useI18n } from "@jsudc/react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Placeholder } from "../../src/ui";

/**
 * `/udc/<collection>`: a placeholder that names the collection and the tab it was opened on,
 * until the data view arrives (React Native 5/19). The other parameters of the menu's url
 * (`board`, a filter) are the screen's initial URL state then.
 */
export default function CollectionScreen() {
  const { t } = useI18n();
  const { collection, tab } = useLocalSearchParams<{ collection: string; tab?: string }>();
  const title = t("COLLECTIONS", collection ?? "");
  return (
    <>
      <Stack.Screen options={{ title }} />
      <Placeholder
        testID={`collection-${collection}`}
        title={title}
        lines={[
          `/udc/${collection}`,
          tab ? t("MOBILE", "COLLECTION_TAB", { tab }) : t("MOBILE", "COLLECTION_DEFAULT_TAB"),
          t("MOBILE", "COLLECTION_SOON"),
        ]}
      />
    </>
  );
}
