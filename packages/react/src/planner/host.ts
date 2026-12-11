// The planner's host channel (J8b): what a host hands the planner renderer through the data
// view's `planner` prop. Everything declarative stays in `view.yaml` (`planner_options`); this
// holds what a YAML file cannot: the rows and groups the host knows (people, teams), functions,
// and the drawing of a bar or a row head.
import type { Row } from "@jsudc/core";
import { type ReactNode, useCallback, useRef } from "react";
import type { PlannerDay, PlannerGroupSpec, PlannerRow, PlannerRowSpec } from "./model.js";

/** What a write of the planner is: a drag of a bar's body, or of one of its ends. */
export type PlannerChangeKind = "move" | "resize";

/** One change the planner is about to write, as `beforeChange` is asked about it. */
export interface PlannerChange {
  /** The item's row as the planner has it. */
  row: Row;
  kind: PlannerChangeKind;
  /** The fields the planner would send (`update`'s `row`). */
  patch: Record<string, unknown>;
  /** The row value the bar was dragged from, and the one it was dropped in (`null`: no value). */
  fromRow: string | null;
  toRow: string | null;
  /** The item's first day after the change (`YYYY-MM-DD`). */
  day: PlannerDay;
  /** Its last day after the change. */
  lastDay: PlannerDay;
}

/**
 * `beforeChange`'s answer, the calendar's three: a patch — sent in place of the planner's, with
 * the row's id and version —, `false` — nothing is sent, the bar snaps back — or `"handled"` —
 * the host wrote the change itself (a server action); nothing is sent and the window is listed
 * again.
 */
export type PlannerChangeAnswer = Record<string, unknown> | false | "handled";

/** Where a dragged bar would land, as `canDrop` is asked about it. */
export interface PlannerDropTarget {
  /** The row's value; `null` for the no-value row. */
  rowValue: string | null;
  /** The bar's first day there (`YYYY-MM-DD`). */
  day: PlannerDay;
}

/** What `renderBar` gets besides the row. */
export interface PlannerBarContext {
  /** The planner row the bar is drawn in (a person). */
  plannerRow: PlannerRow;
  first: PlannerDay;
  last: PlannerDay;
  /** The title the default bar shows (`title_field`, else the id). */
  title: string;
  /** Being dragged, or drawn where it was dropped while the write is pending. */
  dragging: boolean;
  pending: boolean;
  /** It begins before the strip's first day / ends after its last. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** What `renderRowHead` gets besides the row. */
export interface PlannerRowHeadContext {
  /** Items drawn in the row (in the window). */
  count: number;
}

/**
 * What a host hands the planner renderer (`<UdcDataView planner={…}>`). Read anew on every
 * call, so an inline object is fine.
 */
export interface PlannerHostOptions {
  /**
   * Every row to draw, in order, the empty ones too ("who is free"). Without it, a row per value
   * the loaded items hold. An item whose value has no row here goes to the no-value row.
   */
  rows?: readonly PlannerRowSpec[] | undefined;
  /**
   * Groups of rows, each a panel with a head that folds (a person's team is not a field of the
   * work order). A row value in no group goes last, in a panel without a head.
   */
  groups?: readonly PlannerGroupSpec[] | undefined;
  /** Folded group keys, controlled; else kept through `UdcStorage` per collection. */
  folded?: readonly string[] | undefined;
  /** Hears every fold and unfold, controlled or not. */
  onFoldedChange?: ((folded: string[]) => void) | undefined;
  /** May this item be dragged? Default: every item, when the collection can `mutate`. */
  canDrag?: ((row: Row) => boolean) | undefined;
  /** May the dragged item land here? Asked while dragging, for the row and day under the pointer. */
  canDrop?: ((row: Row, target: PlannerDropTarget) => boolean) | undefined;
  /**
   * Asked before a drop writes anything: a patch to send instead, `false` (snap back) or
   * `"handled"` (nothing is sent; the window is listed again). While it is pending the bar stays
   * where it was dropped. A rejection shows as a failed write.
   */
  beforeChange?:
    | ((change: PlannerChange) => Promise<PlannerChangeAnswer> | PlannerChangeAnswer)
    | undefined;
  /** A click on a day of the head. */
  onDayOpen?: ((day: PlannerDay) => void) | undefined;
  /** Shade this day as not worked (weekends are shaded anyway). Called while drawing: keep it cheap. */
  nonWorkingDay?: ((day: PlannerDay) => boolean) | undefined;
  /** The bar's content (marks such as "late", "double booked"); the bar's box stays jsudc's. */
  renderBar?: ((row: Row, ctx: PlannerBarContext) => ReactNode) | undefined;
  /** A row head's content; default its label and its count. */
  renderRowHead?: ((row: PlannerRow, ctx: PlannerRowHeadContext) => ReactNode) | undefined;
}

/** What the planner does after asking: send a patch, or send nothing (`cancel`, `handled`). */
export type PlannerChangeOutcome =
  | { send: Record<string, unknown> }
  | { skip: "cancel" | "handled" };

/**
 * Ask the host about a change: without `beforeChange` the planner's own patch is sent. An answer
 * that is neither a patch, `false` nor `"handled"` rejects.
 */
export async function askPlannerChange(
  host: PlannerHostOptions | undefined,
  change: PlannerChange,
): Promise<PlannerChangeOutcome> {
  const ask = host?.beforeChange;
  if (!ask) return { send: change.patch };
  const answer = await ask(change);
  if (answer === false) return { skip: "cancel" };
  if (answer === "handled") return { skip: "handled" };
  if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) {
    return { send: answer };
  }
  throw new Error(
    `planner.beforeChange answered ${JSON.stringify(answer) ?? String(answer)}: a patch, false or "handled" was expected`,
  );
}

/** The latest `planner` prop, read on each call: a stable function over an inline object. */
export function usePlannerHost(host: PlannerHostOptions | undefined) {
  const latest = useRef(host);
  latest.current = host;
  const ask = useCallback((change: PlannerChange) => askPlannerChange(latest.current, change), []);
  const get = useCallback(() => latest.current, []);
  return { ask, get };
}
