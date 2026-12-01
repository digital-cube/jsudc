// The chart window control (React Native 15/19, spec 2026-11-30 §5.1): part of the package root,
// not of `/chart`, because the data view draws it under the tabs on every tab once a window
// applies, as the web's toolbar does. The presets of `window.presets` as a segmented control, and
// with `allow_custom` "Custom" with a from / to pair on the platform's pickers, wall times read in
// the header's zone. On a tab other than the chart (where the window came along) a button drops
// it. The state is headless' (`useChartWindow`): the `win` / `from` / `to` parameters.
import { type ChartWindowState, presetLabel, wallOf } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { XIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { pickerDateToWall, wallToPickerDate, windowSummary } from "./chartWindow.js";

const CUSTOM = "custom";

/**
 * The window of a chart: presets, "Custom" with from / to, and (`clearable`) a button that drops
 * the window.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function ChartWindowControl({
  win,
  clearable,
}: {
  win: ChartWindowState;
  clearable: boolean;
}) {
  const { DatePicker, IconButton, Segmented } = useNativeUiKit();
  const { t } = useI18n();
  const kt = useKitT();
  const { cfg, sel, range, timeZone } = win;
  const value = sel.kind === "custom" ? CUSTOM : sel.preset;
  const options = [
    ...cfg.presets.map((p) => ({ value: p, label: presetLabel(p, t) })),
    ...(cfg.allow_custom ? [{ value: CUSTOM, label: t("APP", "CHART_CUSTOM") }] : []),
  ];
  const wall = (x: number | null) => (x === null ? null : wallOf(x, timeZone));
  const from = sel.kind === "custom" ? wallToPickerDate(sel.from) : null;
  const to = sel.kind === "custom" ? wallToPickerDate(sel.to) : null;

  return (
    <View testID="chart-window" style={styles.root}>
      {/* What the lists carry, for a screen reader and a flow (spec §7.8). */}
      <View
        testID="chart-window-summary"
        accessible
        accessibilityLabel={windowSummary(win)}
        style={styles.summary}
      />
      <View style={styles.row}>
        <View style={styles.presets}>
          <Segmented
            testID="chart-win"
            label={t("APP", "CHART_WINDOW")}
            value={value}
            scrollable={options.length > 5}
            options={options}
            onChange={(v) =>
              win.setSel(
                v === CUSTOM
                  ? { kind: "custom", from: wall(range[0]), to: wall(range[1]) }
                  : { kind: "preset", preset: v },
              )
            }
          />
        </View>
        {clearable ? (
          <IconButton
            testID="chart-win-clear"
            icon={XIcon}
            label={t("APP", "CHART_CLEAR_WINDOW")}
            variant="ghost"
            onPress={win.clear}
          />
        ) : null}
      </View>
      {sel.kind === "custom" ? (
        <View
          testID="chart-custom"
          accessibilityLabel={kt("CHART_WINDOW_RANGE", {
            from: sel.from ?? "…",
            to: sel.to ?? "…",
          })}
          style={styles.custom}
        >
          <View style={styles.picker}>
            <DatePicker
              testID="chart-from"
              label={t("APP", "CHART_FROM")}
              mode="datetime"
              value={from}
              clearable
              {...(to ? { maximumDate: to } : {})}
              onChange={(d) => win.setSel({ ...sel, from: d ? pickerDateToWall(d) : null })}
            />
          </View>
          <View style={styles.picker}>
            <DatePicker
              testID="chart-to"
              label={t("APP", "CHART_TO")}
              mode="datetime"
              value={to}
              clearable
              {...(from ? { minimumDate: from } : {})}
              onChange={(d) => win.setSel({ ...sel, to: d ? pickerDateToWall(d) : null })}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  presets: { flex: 1 },
  custom: { flexDirection: "row", gap: 8 },
  picker: { flex: 1 },
  summary: { position: "absolute", right: 0, bottom: 0, width: 1, height: 1 },
});
