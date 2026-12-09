import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import type { LegendEntry } from "./legend.js";
import { ACCENT } from "./model.js";

/**
 * The legend of `group_field`: one toggle per value, its swatch and its name. A hidden value is
 * drawn struck and hollow; "Show all" brings every one back.
 */
export function CalendarLegend({
  entries,
  onToggle,
  onShowAll,
}: {
  entries: readonly LegendEntry[];
  onToggle: (key: string) => void;
  onShowAll: () => void;
}) {
  const { t } = useI18n();
  const anyHidden = entries.some((e) => !e.visible);
  return (
    <section
      data-testid="cal-legend"
      aria-label={t("APP", "CAL_LEGEND")}
      className="udc:flex udc:flex-wrap udc:items-center udc:gap-1.5 udc:border-b udc:border-border udc:px-3 udc:py-1.5"
    >
      {entries.map((e) => {
        const c = e.color ?? ACCENT;
        return (
          <button
            key={e.key}
            type="button"
            aria-pressed={e.visible}
            data-testid={`cal-legend-${e.key}`}
            data-color={e.color ?? ""}
            title={t("APP", e.visible ? "CAL_LEGEND_HIDE" : "CAL_LEGEND_SHOW", { name: e.label })}
            onClick={() => onToggle(e.key)}
            className={cn(
              "udc:inline-flex udc:h-6 udc:max-w-56 udc:items-center udc:gap-1.5 udc:rounded-full udc:border udc:border-border udc:px-2 udc:text-[11px] udc:font-medium udc:hover:bg-selected",
              e.visible ? "udc:text-foreground" : "udc:text-muted-foreground udc:line-through",
            )}
          >
            <span
              aria-hidden
              className="udc:size-2.5 udc:shrink-0 udc:rounded-full udc:border-2"
              style={{ borderColor: c, background: e.visible ? c : "transparent" }}
            />
            <span className="udc:truncate">{e.label}</span>
          </button>
        );
      })}
      {anyHidden ? (
        <button
          type="button"
          data-testid="cal-legend-all"
          onClick={onShowAll}
          className="udc:h-6 udc:rounded-full udc:px-2 udc:text-[11px] udc:font-medium udc:text-muted-foreground udc:hover:text-foreground"
        >
          {t("APP", "CAL_LEGEND_ALL")}
        </button>
      ) : null}
    </section>
  );
}
