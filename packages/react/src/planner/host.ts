// The planner's host channel (J8b): what a host hands the planner renderer through the data
// view's `planner` prop. Everything declarative stays in `view.yaml` (`planner_options`); this
// holds what a YAML file cannot: the rows and groups the host knows (people, teams), functions,
// and the drawing of a bar or a row head.
import type { Row } from "@jsudc/core";
import { type CSSProperties, type ReactNode, useCallback, useRef } from "react";
import type {
  PlannerDay,
  PlannerDayRange,
  PlannerGroupSpec,
  PlannerRow,
  PlannerRowSpec,
} from "./model.js";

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
  /**
   * How it was asked for: a drag (`drag`) or "Move to…" (`move-to`). Both go through
   * `canDrag`, `canDrop` and this same `beforeChange`.
   */
  via: "drag" | "move-to";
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
  /** The row's value; `null` for the no-value row and for the unplaced column. */
  rowValue: string | null;
  /** The unplaced column (or a host's own drop target of the planner's drag). */
  unplaced?: boolean;
  /**
   * The bar's first day there (`YYYY-MM-DD`). In the Day preset over a range of days: the day of
   * the column under the pointer (`beforeChange` hears the item's resulting days).
   */
  day: PlannerDay;
}

/** Where a card of the Day preset is drawn among its item's days. */
export interface PlannerCardDay {
  /** The day of the column the card is in. */
  day: PlannerDay;
  /** Which of the item's days it is, 1-based ("day 2 of 3"). */
  index: number;
  /** How many days the item has (all of them, not only those in view). */
  of: number;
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

/**
 * What `renderCard` gets besides the row: a card of the Day preset (in a planner row) or of the
 * unplaced column (`plannerRow` `null`; `first` / `last` `null` for an item with no day yet).
 */
export interface PlannerCardContext {
  /** Where the card is drawn: a row of the Day preset, or the unplaced column. */
  placement: "day" | "unplaced";
  plannerRow: PlannerRow | null;
  first: PlannerDay | null;
  last: PlannerDay | null;
  /** The title the default card shows (`title_field`, else the id). */
  title: string;
  dragging: boolean;
  pending: boolean;
  /**
   * The day column the card is in and which of the item's days that is — an item over three
   * days is a card in each of its columns: `{ index: 1, of: 3 }`, `{ index: 2, of: 3 }`, …
   * `null` in the unplaced column.
   */
  day: PlannerCardDay | null;
}

/**
 * A host's attributes on the box of a bar or a card (`barProps`, `cardProps`): `className` is
 * added to the planner's classes, `style` goes under the planner's own (its width, its pointer
 * events win), and each `data-*` is set unless the planner sets it itself (`data-tone`,
 * `data-color`, `data-active`, `data-pending`, `data-drag-source`, `data-draggable`,
 * `data-clipped-*`, `data-undated`, `data-id`, `data-row`, `data-first`, `data-last`,
 * `data-nav-*`, `data-testid`): such a key is dropped, with a warning in a development build.
 * A host rule keyed on its own attribute then sets the bar's variables, e.g.
 * `.udc-planner-bar[data-priority="high"] { --udc-planner-bar-edge: …; --udc-planner-bar-bg: … }`.
 */
export interface PlannerBoxProps {
  className?: string | undefined;
  style?: CSSProperties | undefined;
  [key: `data-${string}`]: string | undefined;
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
   * Draw only the rows of `rows` that hold an item in the loaded window ("Show free people"
   * off): the Week with the weeks the strip has loaded at either end, the Day's day or days. The
   * data view's filter and search count. A group with no row left is not drawn; the no-value row
   * and the unplaced column are not affected. While a drag and its write last the rows do not
   * change; "Move to…" still offers every row. Without `rows` it does nothing (those rows come
   * from the items). Default `false`.
   */
  hideEmptyRows?: boolean | undefined;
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
  /**
   * A click (or Enter) on a day of the Week's head. Without it, and with `day` among the
   * view's `presets`, a day of the head opens the Day preset on that day.
   */
  onDayOpen?: ((day: PlannerDay) => void) | undefined;
  /**
   * The Day preset's days, from the host's own filter (a "planned day" range): one column per
   * day, at most `PLANNER_DAY_RANGE_MAX` (a longer range is cut; `to` before `from` is one day).
   * It wins over the URL's `?date=&to=`, which the planner then does not write.
   */
  dayRange?: PlannerDayRange | undefined;
  /**
   * Hears the Day's navigation — ‹ ›, "Today", a day opened from the Week's head — as the range
   * it asks for. With `dayRange` set the host applies it (no handler: those controls are
   * disabled); without, the planner writes the URL and tells this too.
   */
  onDayRangeChange?: ((range: PlannerDayRange) => void) | undefined;
  /**
   * The Week's days to show and mark, from the host's own filter (a "planned day" or a range of
   * them): when it is set and whenever its days change, the strip scrolls its first day to near
   * its start (a range wider than the strip shows its start), loading the whole weeks that hold
   * it first when it is outside the loaded window. Its day heads and day cells carry
   * `data-focus`, and a day head's name says it is marked. Not followed when it starts more than
   * `PLANNER_FOCUS_MAX_WEEKS` (52) weeks before or after the window (a development build warns
   * once). `to` before `from` is the one day `from`. A change is a change of its days (an inline
   * object with the same days is none), so a person's own scrolling afterwards stays;
   * `undefined` again takes the marks away and leaves the strip where it is. The Day preset
   * ignores it (`dayRange` is its days).
   */
  focusRange?: PlannerDayRange | undefined;
  /** Shade this day as not worked (weekends are shaded anyway). Called while drawing: keep it cheap. */
  nonWorkingDay?: ((day: PlannerDay) => boolean) | undefined;
  /** The bar's content (marks such as "late", "double booked"); the bar's box stays jsudc's. */
  renderBar?: ((row: Row, ctx: PlannerBarContext) => ReactNode) | undefined;
  /**
   * Attributes on a bar's own box (the Week's `planner-bar`, and the drop preview's
   * `planner-bar-preview`): see `PlannerBoxProps`. Called while drawing: keep it cheap.
   */
  barProps?: ((row: Row, ctx: PlannerBarContext) => PlannerBoxProps | undefined) | undefined;
  /** A row head's content; default its label and its count. */
  renderRowHead?: ((row: PlannerRow, ctx: PlannerRowHeadContext) => ReactNode) | undefined;
  /**
   * A card's content (the Day preset, the unplaced column); the card's box stays jsudc's.
   * Without it a card draws `renderBar` when there is one (with the card's days; `""` for an
   * item with no day), else its title.
   */
  renderCard?: ((row: Row, ctx: PlannerCardContext) => ReactNode) | undefined;
  /**
   * Attributes on a card's own box — the Day preset's and the unplaced column's cards, and the
   * drop preview's (`ctx.dragging`): see `PlannerBoxProps`. With `renderCardActions` the box is
   * the card's frame (`planner-card-frame`), which holds the card's button and the controls.
   * Called while drawing: keep it cheap.
   */
  cardProps?: ((row: Row, ctx: PlannerCardContext) => PlannerBoxProps | undefined) | undefined;
  /**
   * A card's own controls — real buttons ("Assign", "Plan") under its content, inside the card's
   * frame but outside its `<button>` (`data-testid="planner-card-actions"`, a `group` named by
   * the card's title). For the cards of the Day preset and of the unplaced column (`ctx.placement`,
   * `ctx.day`), not for the Week's bars. `null` / `undefined` / `false`: none for that card, which
   * is then drawn as without the option.
   *
   * A press there never starts the planner's drag and a click there never activates the item;
   * the host's handlers run as they are. From the keyboard they come after their card: Tab from
   * the focused card reaches them (only that card's are in the tab order), then leaves the grid;
   * Shift+Tab goes back to the card. Arrows, Enter and Space there are the host's; `M` and
   * Shift+F10 work on the card only. Also called for a pending or dragged card (`ctx.pending`,
   * `ctx.dragging`): disabling them then is the host's choice. The drop preview draws none.
   */
  renderCardActions?: ((row: Row, ctx: PlannerCardContext) => ReactNode) | undefined;
  /**
   * `false`: no unplaced column for this render (a technician who reads only their own row) —
   * not drawn in any state (no folded strip, no toggle), its undated query not sent, no drop
   * target, not offered by "Move to…". The window's items with no row value are then drawn
   * nowhere and not counted: unlike the view's `unplaced.enabled: false`, they do not fall back
   * to the no-value row of the grid. `undefined`: the view's `planner_options.unplaced`. There is
   * no `true`: a host cannot turn on a column the view does not configure.
   */
  unplaced?: false | undefined;
  /** The unplaced column folded, controlled; else kept through `UdcStorage` per collection. */
  unplacedFolded?: boolean | undefined;
  /** Hears every fold and unfold of the unplaced column, controlled or not. */
  onUnplacedFoldedChange?: ((folded: boolean) => void) | undefined;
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
