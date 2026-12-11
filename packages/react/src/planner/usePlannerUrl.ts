// What the planner shows, kept as the calendar keeps its own (J8c): `?preset=&date=` through
// the data view's URL state (`useUrlSearchParams`: the address bar, or the host's adapter), so
// the Day preset and its day survive a reload and a link. The same two parameters as the
// calendar's: a link to a day opens either on that day.
import {
  isPlannerPreset,
  type PlannerOptions,
  type PlannerPreset,
  plannerPresets,
} from "@jsudc/core";
import { addDays, type CivilDay, dayKey, parseDayKey } from "../time/zoned.js";
import { useUrlSearchParams } from "../url-state/UrlState.js";

export const PLANNER_PRESET_PARAM = "preset";
export const PLANNER_DATE_PARAM = "date";

/** `?preset=&date=`: the preset (one of the view's `presets`, else its default) and the Day's day. */
export function usePlannerUrl(
  opts: Pick<PlannerOptions, "presets" | "default_preset">,
  today: CivilDay,
) {
  const [params, setParams] = useUrlSearchParams();
  const presets = plannerPresets(opts);
  const presetOf = (p: URLSearchParams): PlannerPreset => {
    const raw = p.get(PLANNER_PRESET_PARAM);
    return isPlannerPreset(raw) && presets.includes(raw) ? raw : opts.default_preset;
  };
  const dayOf = (p: URLSearchParams) => parseDayKey(p.get(PLANNER_DATE_PARAM)) ?? today;
  // From the address bar as it is now, not as the last render saw it (two quick clicks).
  const update = (edit: (p: URLSearchParams) => Record<string, string>) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        for (const [k, v] of Object.entries(edit(now))) next.set(k, v);
        return next;
      },
      { replace: true },
    );
  return {
    presets,
    preset: presetOf(params),
    day: dayOf(params),
    setPreset: (p: PlannerPreset) => update(() => ({ [PLANNER_PRESET_PARAM]: p })),
    setDay: (d: CivilDay) => update(() => ({ [PLANNER_DATE_PARAM]: dayKey(d) })),
    step: (dir: 1 | -1) =>
      update((p) => ({ [PLANNER_DATE_PARAM]: dayKey(addDays(dayOf(p), dir)) })),
    /** The Day preset on `d` (a day of the Week's head). */
    openDay: (d: CivilDay) =>
      update(() => ({ [PLANNER_PRESET_PARAM]: "day", [PLANNER_DATE_PARAM]: dayKey(d) })),
  };
}
