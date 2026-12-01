// What a renderer over headless' `useUdcAllRows` shows above its content (the kanban, and the
// calendar, tree, map and chart after it), as the web's `AllRowsStatus`: a thin bar filling while
// the pages load, and a notice when the cap cut the rows short.
import type { UdcAllRowsResult } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { StyleSheet, Text, View } from "react-native";
import { toneColors } from "../kit/styles.js";
import { useUdcTheme } from "../theme/theme.js";

/**
 * The loading bar and the capped notice of an all-rows renderer.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function AllRowsStatus({ result }: { result: UdcAllRowsResult }) {
  const theme = useUdcTheme();
  const { t, intlLocale } = useI18n();
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const { progress } = result;
  const pct = progress?.total ? Math.min(100, (progress.loaded / progress.total) * 100) : null;
  const warning = toneColors(theme, "warning");
  return (
    <>
      {result.isFetching ? (
        <View
          testID="all-rows-progress"
          accessibilityRole="progressbar"
          {...(pct === null
            ? {}
            : { accessibilityValue: { min: 0, max: 100, now: Math.round(pct) } })}
          style={[styles.track, { backgroundColor: theme.colors.muted }]}
        >
          <View
            style={[styles.bar, { backgroundColor: theme.colors.primary, width: `${pct ?? 33}%` }]}
          />
        </View>
      ) : null}
      {result.capped && result.total !== null ? (
        <Text
          testID="all-rows-capped"
          style={[styles.capped, { backgroundColor: warning.bg, color: warning.fg }]}
        >
          {t("APP", "CAPPED", { shown: fmt(result.rows.length), total: fmt(result.total) })}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  track: { height: 2, width: "100%", overflow: "hidden" },
  bar: { height: 2 },
  capped: { fontSize: 12, paddingHorizontal: 16, paddingVertical: 6 },
});
