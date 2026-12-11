import { parseWindowPreset } from "@jsudc/core";
import { X } from "lucide-react";
import { joinWall, splitWall } from "../datepicker/model.js";
import { useI18n } from "../i18n/i18n.js";
import { useUiKit } from "../ui-kit/context.js";
import { presetLabel } from "./presetLabel.js";
import type { ChartWindowState } from "./useChartWindow.js";
import { wallOf } from "./window.js";

const CUSTOM = "custom";

export { presetLabel };

/**
 * The window of a chart, in the toolbar row: the presets, "Custom" with a
 * from / to pair of wall times in the header's zone, and (on a tab other than
 * the chart, where the window came along from the URL) a button that drops it.
 */
export function ChartWindowControl({
  win,
  clearable,
}: {
  win: ChartWindowState;
  clearable: boolean;
}) {
  const { Button, Segmented } = useUiKit();
  const { t } = useI18n();
  const { cfg, sel, range, timeZone } = win;
  const value = sel.kind === "custom" ? CUSTOM : sel.preset;
  const options = [
    ...cfg.presets.map((p) => ({
      value: p,
      testId: `chart-win-${p}`,
      label: presetLabel(p, t),
      tooltip: t(
        "APP",
        parseWindowPreset(p)?.unit === "h" ? "CHART_LAST_HOURS" : "CHART_LAST_DAYS",
        {
          n: parseWindowPreset(p)?.n ?? 0,
        },
      ),
    })),
    ...(cfg.allow_custom
      ? [{ value: CUSTOM, testId: "chart-win-custom", label: t("APP", "CHART_CUSTOM") }]
      : []),
  ];
  const wall = (t: number | null) => (t === null ? "" : wallOf(t, timeZone));

  return (
    <div className="udc:flex udc:flex-wrap udc:items-center udc:gap-2" data-testid="chart-window">
      <Segmented<string>
        aria-label={t("APP", "CHART_WINDOW")}
        data-testid="chart-presets"
        value={value}
        onChange={(v) =>
          win.setSel(
            v === CUSTOM
              ? { kind: "custom", from: wall(range[0]) || null, to: wall(range[1]) || null }
              : { kind: "preset", preset: v },
          )
        }
        options={options}
      />
      {sel.kind === "custom" ? (
        <div className="udc:flex udc:items-center udc:gap-1.5 udc:text-xs udc:text-muted-foreground">
          <WallField
            label={t("APP", "CHART_FROM")}
            timeLabel={`${t("APP", "CHART_FROM")} · ${t("APP", "DATE_TIME")}`}
            testId="chart-from"
            value={sel.from}
            max={sel.to}
            onChange={(from) => win.setSel({ ...sel, from })}
          />
          <WallField
            label={t("APP", "CHART_TO")}
            timeLabel={`${t("APP", "CHART_TO")} · ${t("APP", "DATE_TIME")}`}
            testId="chart-to"
            value={sel.to}
            min={sel.from}
            onChange={(to) => win.setSel({ ...sel, to })}
          />
        </div>
      ) : null}
      {clearable ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("APP", "CHART_CLEAR_WINDOW")}
          data-testid="chart-win-clear"
          onClick={win.clear}
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}

/**
 * One end of a custom window: the kit's `DatePicker` for the day and a time field, as a wall time
 * in the header's zone (`2026-10-26T08:00`, what `parseWall` reads); `null` while it has no day.
 */
function WallField({
  label,
  timeLabel,
  testId,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  timeLabel: string;
  testId: string;
  value: string | null;
  min?: string | null;
  max?: string | null;
  onChange: (wall: string | null) => void;
}) {
  const { DatePicker, Input } = useUiKit();
  const { date, time } = splitWall(value ?? "");
  const set = (d: string, tm: string) => onChange(d ? joinWall(d, tm) : null);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a labelled pair of fields, not a form section.
    <div role="group" aria-label={label} className="udc:flex udc:items-center udc:gap-1">
      <span aria-hidden>{label}</span>
      <DatePicker
        aria-label={label}
        data-testid={testId}
        className="udc:w-36"
        value={date || null}
        min={min ? splitWall(min).date : null}
        max={max ? splitWall(max).date : null}
        onChange={(d) => set(d ?? "", d ? time : "")}
      />
      <Input
        type="time"
        aria-label={timeLabel}
        data-testid={`${testId}-time`}
        className="udc:h-8 udc:w-[6.5rem] udc:px-2 udc:text-xs"
        value={time}
        onChange={(e) => set(date, e.target.value)}
      />
    </div>
  );
}
