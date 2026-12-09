// The calendar's legend on React Native (TCK2EEYK7J): the sheet the toolbar's "Calendars" button
// opens, one switch per value of `group_field` with its swatch. The state is headless'
// (`useCalendarGroups`, `useLegendEntries`): a hidden value is in the view's URL state and left
// out of the `list`, as on the web.
import { ACCENT, type LegendEntry } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { StyleSheet, View } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { useResolveToken, useUdcTheme } from "../theme/theme.js";

export function LegendSheet({
  open,
  entries,
  onClose,
  onToggle,
  onShowAll,
}: {
  open: boolean;
  entries: readonly LegendEntry[];
  onClose: () => void;
  onToggle: (key: string) => void;
  onShowAll: () => void;
}) {
  const { Button, Sheet, Switch } = useNativeUiKit();
  const { t } = useI18n();
  const c = useUdcTheme().colors;
  const resolve = useResolveToken();
  const anyHidden = entries.some((e) => !e.visible);
  return (
    <Sheet
      testID="cal-legend"
      open={open}
      onClose={onClose}
      title={t("APP", "CAL_LEGEND")}
      footer={
        anyHidden ? (
          <Button testID="cal-legend-all" label={t("APP", "CAL_LEGEND_ALL")} onPress={onShowAll} />
        ) : undefined
      }
    >
      {entries.map((e) => {
        const color = resolve(e.color ?? ACCENT);
        return (
          <View key={e.key} style={[styles.row, { borderBottomColor: c.border }]}>
            <View
              testID={`cal-legend-swatch-${e.key}`}
              style={[
                styles.swatch,
                { borderColor: color, backgroundColor: e.visible ? color : "transparent" },
              ]}
            />
            <View style={styles.switch}>
              <Switch
                testID={`cal-legend-${e.key}`}
                label={e.label}
                value={e.visible}
                onValueChange={() => onToggle(e.key)}
              />
            </View>
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  switch: { flex: 1 },
});
