// A host's attributes on the box of a bar or a card (`barProps` / `cardProps`), and on a day of
// one row (`cellProps`): merged onto the planner's own, never in place of them.
import type { CSSProperties } from "react";
import { cn } from "../lib/utils.js";
import { isPlannerDevelopment } from "./devWarn.js";
import type { PlannerBoxProps, PlannerCellProps } from "./host.js";

type HostBox = PlannerBoxProps | PlannerCellProps;

/**
 * The `data-*` attributes the planner sets on a bar's or a card's box, on some bars or cards
 * and not others: a host's value for one of them is dropped even where the planner has none,
 * so that a host rule on them always means the planner's state.
 */
export const PLANNER_OWNED_DATA: ReadonlySet<string> = new Set([
  "data-testid",
  "data-id",
  "data-row",
  "data-first",
  "data-last",
  "data-undated",
  "data-tone",
  "data-color",
  "data-active",
  "data-drag-source",
  "data-pending",
  "data-clipped-start",
  "data-clipped-end",
  "data-draggable",
  "data-nav-line",
  "data-nav-col",
  "data-nav-bar",
]);

/** The same for a day of one row, in the Week and the Day alike (`hostDataOf`'s `own`). */
export const PLANNER_CELL_DATA: Readonly<Record<string, true>> = {
  "data-day": true,
  "data-planner-day": true,
  "data-today": true,
  "data-weekend": true,
  "data-off": true,
  "data-focus": true,
  "data-drop": true,
  "data-column": true,
  "data-span": true,
  "data-line": true,
};

const warned = new Set<string>();

/** Forget the warnings already given (tests). */
export function resetPlannerBoxWarnings(): void {
  warned.clear();
}

/**
 * The host's `data-*` attributes that may go on the box: neither one the planner owns
 * (`PLANNER_OWNED_DATA`) nor one it sets on this box (`own`). A dropped one warns once per
 * `where` and name in a development build.
 */
export function hostDataOf(
  host: HostBox | undefined,
  own: Readonly<Record<string, unknown>>,
  where: "barProps" | "cardProps" | "cellProps",
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!host) return out;
  for (const [key, value] of Object.entries(host)) {
    if (!key.startsWith("data-") || value === undefined) continue;
    if (PLANNER_OWNED_DATA.has(key) || key in own) {
      const id = `${where}\u0000${key}`;
      if (!warned.has(id) && isPlannerDevelopment()) {
        warned.add(id);
        console.warn(
          `[jsudc] planner.${where} returned "${key}", which the planner sets itself: it is not applied.`,
        );
      }
      continue;
    }
    out[key] = String(value);
  }
  return out;
}

/** The box's class: the planner's, then the host's. */
export const boxClassName = (own: string, host: HostBox | undefined): string =>
  cn(own, host?.className);

/** The box's style: the host's under the planner's own (its layout wins). */
export const boxStyle = (own: CSSProperties, host: HostBox | undefined): CSSProperties =>
  host?.style ? { ...host.style, ...own } : own;
