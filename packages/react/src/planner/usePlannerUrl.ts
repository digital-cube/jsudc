// What the planner shows, kept as the calendar keeps its own (J8c): `?preset=&date=` through
// the data view's URL state (`useUrlSearchParams`: the address bar, or the host's adapter), so
// the Day preset and its day survive a reload and a link. The same two parameters as the
// calendar's: a link to a day opens either on that day. `&to=` makes the Day a range of days
// (`?preset=day&date=2026-12-08&to=2026-12-12`): absent, unparsable or before `date` it is one
// day; longer than `PLANNER_DAY_RANGE_MAX` days it is cut to that many.
import {
  isPlannerPreset,
  type PlannerOptions,
  type PlannerPreset,
  plannerPresets,
} from "@jsudc/core";
import { addDays, type CivilDay, dayKey, parseDayKey } from "../time/zoned.js";
import { useUrlSearchParams } from "../url-state/UrlState.js";
import { plannerDayRangeDays } from "./model.js";

export const PLANNER_PRESET_PARAM = "preset";
export const PLANNER_DATE_PARAM = "date";
/** The Day range's last day (`YYYY-MM-DD`, inclusive). */
export const PLANNER_TO_PARAM = "to";

/** What `usePlannerUrl` returns. */
export type PlannerUrl = ReturnType<typeof usePlannerUrl>;

/** The Day's days: its first, and how many (1 … `PLANNER_DAY_RANGE_MAX`). */
export interface PlannerUrlDays {
  first: CivilDay;
  days: number;
}

/**
 * `?preset=&date=&to=`: the preset (one of the view's `presets`, else its default) and the Day's
 * day — or range of days.
 */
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
  const rangeOf = (p: URLSearchParams): PlannerUrlDays => {
    const first = dayOf(p);
    return { first, days: plannerDayRangeDays(first, parseDayKey(p.get(PLANNER_TO_PARAM))) };
  };
  // From the address bar as it is now, not as the last render saw it (two quick clicks). A
  // `null` value takes the parameter out.
  const update = (edit: (p: URLSearchParams) => Record<string, string | null>) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        for (const [k, v] of Object.entries(edit(now))) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  /** The parameters of a range of `days` days from `first` (one day: no `to`). */
  const rangeParams = (first: CivilDay, days: number) => ({
    [PLANNER_DATE_PARAM]: dayKey(first),
    [PLANNER_TO_PARAM]: days > 1 ? dayKey(addDays(first, days - 1)) : null,
  });
  const range = rangeOf(params);
  return {
    presets,
    preset: presetOf(params),
    day: range.first,
    /** The Day's days (`days` 1 without `to`). */
    range,
    setPreset: (p: PlannerPreset) => update(() => ({ [PLANNER_PRESET_PARAM]: p })),
    /** The Day on that one day (the range, if any, ends). */
    setDay: (d: CivilDay) => update(() => rangeParams(d, 1)),
    /** The Day on `days` days from `first`. */
    setRange: (first: CivilDay, days: number) => update(() => rangeParams(first, days)),
    /** On by the range's length: a day, or (a range of 5 days) 5 days. */
    step: (dir: 1 | -1) =>
      update((p) => {
        const r = rangeOf(p);
        return rangeParams(addDays(r.first, dir * r.days), r.days);
      }),
    /** The Day preset on `d` (a day of the Week's head): one day. */
    openDay: (d: CivilDay) =>
      update(() => ({ [PLANNER_PRESET_PARAM]: "day", ...rangeParams(d, 1) })),
  };
}
