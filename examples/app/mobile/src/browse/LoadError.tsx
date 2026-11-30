import { useI18n, useNativeUiKit, useUdcTheme } from "@jsudc/react-native";
import { Text, View } from "react-native";
import { useBackendUrl } from "../session";

/** The backend did not answer: where the app looked, why, and a retry. */
export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useI18n();
  const { colors: c } = useUdcTheme();
  const kit = useNativeUiKit();
  const url = useBackendUrl();
  return (
    <View style={{ padding: 24, gap: 12 }} testID="load-error">
      <Text style={{ color: c.foreground, fontSize: 17, fontWeight: "600" }}>
        {t("MOBILE", "LOAD_FAILED", { url })}
      </Text>
      <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{error.message}</Text>
      <View style={{ alignSelf: "flex-start" }}>
        <kit.Button label={t("MOBILE", "RETRY")} variant="outline" onPress={onRetry} />
      </View>
    </View>
  );
}
