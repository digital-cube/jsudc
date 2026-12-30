// The planner's host channel (J8b): what a host hands the planner renderer through the data
// view's `planner` prop. Everything declarative stays in `view.yaml` (`planner_options`); this
// holds what a YAML file cannot: the rows and groups the host knows (people, teams), functions,
// and the drawing of a bar or a row head.
import type { PlannerPreset, Row } from "@jsudc/core";
import {
  type CSSProperties,
  type FocusEventHandler,
  type ReactNode,
  type Ref,
  useCallback,
  useRef,
} from "react";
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
  /**
   * The item's first day after the change (`YYYY-MM-DD`); `""` for an item that has no day and
   * gets none (dropped on a row's head, or on the unplaced column).
   */
  day: PlannerDay;
  /** Its last day after the change; `""` with `day`. */
  lastDay: PlannerDay;
  /**
   * Dropped on the row's head (`rowHeadDrop`): the row changes, the item's days do not, and
   * `patch` holds the row field only. An item with no day (`day` is `""`) still has none: answer
   * with a patch that plans it, or with `"handled"`. Not set on any other change.
   */
  rowHead?: boolean;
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

/** Where a dragged bar would land, as `canDrop` (of a payload: `canDropOutside`) is asked about it. */
export interface PlannerDropTarget {
  /** The row's value; `null` for the no-value row and for the unplaced column. */
  rowValue: string | null;
  /** The unplaced column (or a host's own drop target of the planner's drag). */
  unplaced?: boolean;
  /**
   * The row's head (`rowHeadDrop`): this row, on the item's own days. `day` is then its first day
   * now. Not set for a day of the row.
   */
  rowHead?: boolean;
  /**
   * The bar's first day there (`YYYY-MM-DD`). In the Day preset over a range of days: the day of
   * the column under the pointer (`beforeChange` hears the item's resulting days). `""` for an
   * item with no day over the unplaced column or a row's head, which give it none. Of a payload
   * (`onOutsideDrop`): the day of the cell, `""` with `unplaced` and `rowHead`.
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
  /**
   * The box got the focus: a click, Tab, or the grid's arrows (the roving focus moves the DOM
   * focus onto the bar or card it reaches), so a host's preview opens from the keyboard as it
   * does on hover. With `renderCardActions` the box is the card's frame: a focus of the card or
   * of one of its controls (React's `onFocus` bubbles; `e.target` says which).
   */
  onFocus?: FocusEventHandler<HTMLElement> | undefined;
  /** The box lost the focus (`e.relatedTarget`: where it went). */
  onBlur?: FocusEventHandler<HTMLElement> | undefined;
  [key: `data-${string}`]: string | undefined;
}

/** What `cellProps` gets besides the day and the row. */
export interface PlannerCellContext {
  /** `"weeks"`: a day of the strip; `"day"`: a cell of the Day, or of its range of days. */
  preset: PlannerPreset;
  today: boolean;
  /** Saturday or Sunday. */
  weekend: boolean;
  /** The host's `nonWorkingDay`. */
  off: boolean;
}

/**
 * A host's attributes on a day of one row (`cellProps`), merged as `PlannerBoxProps`: `className`
 * is added, `style` goes under the planner's own, and a `data-*` the planner sets itself on a
 * cell (`data-day`, `data-today`, `data-weekend`, `data-off`, `data-focus`, `data-drop`, …) is
 * dropped, with a warning in a development build.
 */
export interface PlannerCellProps {
  className?: string | undefined;
  style?: CSSProperties | undefined;
  /**
   * The day's tooltip ("Ana: on leave"), and for assistive technology the description of the
   * day's cell, after its name (the row and the full date).
   */
  title?: string | undefined;
  [key: `data-${string}`]: string | undefined;
}

/** What `renderRowHead` gets besides the row. */
export interface PlannerRowHeadContext {
  /** Items drawn in the row (in the window). */
  count: number;
  /**
   * The planner is in its narrow layout (`narrowBelow`): the row heads are
   * `--udc-planner-row-head-width-narrow` (6rem) wide — leave an avatar out, say.
   */
  narrow: boolean;
}

/** What `renderCorner` gets. */
export interface PlannerCornerContext {
  /**
   * The planner is in its narrow layout (`narrowBelow`): the corner is
   * `--udc-planner-row-head-width-narrow` (6rem) wide.
   */
  narrow: boolean;
  /** The preset shown: the Week's head is months, weeks and days, the Day's is one line. */
  preset: PlannerPreset;
}

/** What `renderUnplacedHead` gets: the unplaced column's head as the library draws it. */
export interface PlannerUnplacedHeadContext {
  /** The items the column holds (its two lists; the undated one by its query's total). */
  count: number;
  /** Folded to its strip (in the narrow layout: to one line). */
  folded: boolean;
  /** Its title (`unplaced.label`, else `empty_label`, else "Unassigned"). */
  label: string;
  /** The planner is in its narrow layout (the column stacked above the grid). */
  narrow: boolean;
}

/**
 * What `renderDayHead` gets besides the day: a day head of the Week, of the Day, or of a Day
 * over a range of days, as the library marks it.
 */
export interface PlannerDayHeadContext {
  /** The preset the head belongs to. */
  preset: PlannerPreset;
  today: boolean;
  /** Saturday or Sunday. */
  weekend: boolean;
  /** The host's `nonWorkingDay`. */
  off: boolean;
  /**
   * The items of the grid's rows on that day (an item over several days counts on each of
   * them; the unplaced column's items and a drag's preview do not count). In the Week: those of
   * the loaded window.
   */
  count: number;
  /** A day of the Week's `focusRange` (the head's `data-focus`); always `false` in the Day. */
  focused: boolean;
}

/** What `renderWeekHead` gets: one week of the Week's head (its ISO number). */
export interface PlannerWeekHead {
  /** The ISO week number and its year. */
  week: number;
  year: number;
  /** Its first and last day in the strip (a week cut at either end of the window: those shown). */
  first: PlannerDay;
  last: PlannerDay;
}

/** What `renderWeekHead` gets besides the week. */
export interface PlannerWeekHeadContext {
  /** The library's own text ("W50"; the i18n key `PLANNER_WEEK`). */
  label: string;
  /** Today is one of its days. */
  current: boolean;
}

/** What `renderEmptyCell` gets besides the day and the row. */
export interface PlannerEmptyCellContext {
  /** Always `"day"`: only the Day preset's cells hold a text (the Week's are a strip). */
  preset: PlannerPreset;
  today: boolean;
  weekend: boolean;
  off: boolean;
  /** The view's `planner_options.empty_cell_label` (`null` when unset). */
  label: string | null;
}

/** One group of rows, as `renderGroupHead` gets it (`groups`' entry). */
export type PlannerGroup = PlannerGroupSpec;

/** What `renderGroupHead` gets besides the group. */
export interface PlannerGroupHeadContext {
  folded: boolean;
  /** Its rows drawn (after `hideEmptyRows`). */
  rowCount: number;
  /** The items in its rows (as each row's head counts them, summed). */
  itemCount: number;
  /** The library's own text for the count ("3 people", `PLANNER_ROWS`). */
  rowsLabel: string;
}

/** The default `narrowBelow`: under 768px of the planner's own width it is narrow. */
export const PLANNER_NARROW_BELOW = 768;

/** The days in sight, for a host's own label ("Week 50"). */
export interface PlannerVisibleDays {
  /** The first and the last day wholly in sight, beside the row heads (cut by 1px: whole). */
  from: PlannerDay;
  to: PlannerDay;
  /** The ISO week that holds `from`, and its year. */
  week: number;
  year: number;
}

/**
 * What the planner shows, for a host's own toolbar (`onViewChange`, `PlannerHandle.getView`):
 * the preset and, in the Day, its days and the label the built-in toolbar draws; the days in
 * sight and whether "Today" would change anything.
 */
export interface PlannerView {
  preset: PlannerPreset;
  /** The view's presets, in order (`planner_options.presets`). */
  presets: readonly PlannerPreset[];
  /** The Day's days (one day: `from` = `to`); `null` in the Week. */
  days: PlannerDayRange | null;
  /** The Day's label ("Tuesday, October 27, 2026", or the range's); `null` in the Week. */
  label: string | null;
  /**
   * The Day's ‹ › and "Today" cannot move it (the host's `dayRange` without
   * `onDayRangeChange`): `step` and `today` then do nothing in the Day.
   */
  navLocked: boolean;
  /**
   * The Week: the days of the strip in sight, as it is scrolled; the Day: its days. `null` in a
   * Week that is not laid out (a hidden tab) or too narrow for one whole day.
   */
  visible: PlannerVisibleDays | null;
  /**
   * The Week: the strip stands where `today()` puts it, within 1px (or at its end, when that is
   * as far as it goes). The Day: it shows today alone; a range that holds today does not count.
   */
  atToday: boolean;
}

/**
 * The planner's controls, for a host that draws its own toolbar (`planner.toolbar: false`):
 * pass a ref as `planner.handle`. Each does what the built-in control does.
 */
export interface PlannerHandle {
  /** The view now: what `onViewChange` last heard, or hears within a frame. */
  getView(): PlannerView;
  /** The presets' switch: the URL's `?preset=`, or (`planner.preset` set) `onPresetChange` only. */
  setPreset(preset: PlannerPreset): void;
  /**
   * "Today": the Week scrolls the strip to today (the corner's button); the Day goes back to
   * one day, today (through `onDayRangeChange` under the host's `dayRange`).
   */
  today(): void;
  /**
   * ‹ ›: the Day moves by its length (a day, or a range's days); the Week scrolls the strip by
   * a week.
   */
  step(dir: 1 | -1): void;
  /**
   * Opens "Move to…" for a row of the collection the grid does not draw — a row of the host's own
   * list, as `list` returned it (its id and version): what a drag of `usePlannerDraggable` does,
   * from the keyboard. It starts from the row's own value, or from none. `canDrag(row)` `false`:
   * nothing opens. The change is asked and written as any "Move to…" (`canDrop`, `beforeChange`
   * with `via: "move-to"`). Closed, the focus is back on the element that had it.
   */
  openMoveTo(row: Row): void;
  /**
   * R6, what a drop of a payload on this planner does, from the keyboard: a dialog as "Move to…"
   * with the row and the day; the choice is asked of `canDropOutside` and confirmed calls
   * `onOutsideDrop`. No row is chosen at first; the day is the Day's, else today. `title` names the
   * payload in the dialog's title. Nothing opens without `onOutsideDrop`. Closed, the focus is
   * back on the element that had it.
   */
  openDropTo(payload: unknown, opts?: { title?: string | undefined }): void;
}

/** What the grid keeps at least above an open dock (px), without `dock.minGrid`. */
export const PLANNER_DOCK_MIN_GRID = 224;
/** Under this height (px) the dock folds, without `dock.minSize`. */
export const PLANNER_DOCK_MIN_SIZE = 88;
/** The dock's share of the height, without `dock.size` and `dock.defaultSize`. */
export const PLANNER_DOCK_SIZE = 0.4;

/** What `dock.render` gets. */
export interface PlannerDockContext {
  /**
   * The dock is folded: draw its strip (the tabs, a count) — at most `minSize` tall, the rest is
   * cut. Always `false` where there is no handle to open it again: the narrow layout, and a
   * planner with no height of its own to share.
   */
  folded: boolean;
  /**
   * The planner is in its narrow layout (`narrowBelow`): the dock stands under the grid at its
   * content's height, so a data view in it wants `height="content"`.
   */
  narrow: boolean;
}

/**
 * The host's panel under the grid (`planner.dock`, R1). The grid (with the unplaced column) and
 * the dock share the planner's height, less its toolbar and the 12px handle between them; a
 * size is the dock's share of that height, 0–1.
 */
export interface PlannerDockOptions {
  /**
   * The dock's content, anything: another `<UdcDataView>` too (a flex child of the dock, it
   * fills it and scrolls inside). Taller content scrolls in the dock.
   */
  render: (ctx: PlannerDockContext) => ReactNode;
  /** The size, controlled (nothing is stored); else kept through `UdcStorage` per collection. */
  size?: number | undefined;
  /**
   * The size to start from without `size` and with none stored, and what a double click on the
   * handle goes back to (opening a folded dock). Default `PLANNER_DOCK_SIZE` (0.4).
   */
  defaultSize?: number | undefined;
  /**
   * Hears every size asked for, controlled or not: each move of a drag, a key, a double click.
   * A drag that folds the dock gives back the size it began from.
   */
  onSizeChange?: ((size: number) => void) | undefined;
  /**
   * What the grid keeps at least (px) while the dock is open. In a planner too short for it and
   * for `minSize` the dock is drawn folded until there is room; no handler is called. Default
   * `PLANNER_DOCK_MIN_GRID` (224).
   */
  minGrid?: number | undefined;
  /** Dragged under this height (px) the dock folds. Default `PLANNER_DOCK_MIN_SIZE` (88). */
  minSize?: number | undefined;
  /**
   * The dock folded, controlled (not stored); else kept through `UdcStorage` per collection.
   * Unfolded, it is at its last open size.
   */
  folded?: boolean | undefined;
  /** Hears every fold and unfold, controlled or not. */
  onFoldedChange?: ((folded: boolean) => void) | undefined;
}

/** The handle between the row heads and the days (`rowHeadResize`): its limits, in px. */
export interface PlannerRowHeadResize {
  /** The narrowest the heads get, also where `minDays` leaves them less. */
  min: number;
  /** The widest. */
  max: number;
  /**
   * What the days keep of the grid's visible width at least: in a planner that shrinks the heads
   * give way, down to `min`, and are as wide as before when there is room again. No handler is
   * called for it.
   */
  minDays: number;
  /**
   * The handle, and any width but the token's, only while the planner's own box is at least this
   * wide. Narrower, the token's width holds and there is no handle; no handler is called.
   * Default: at any width (the narrow layout never has them).
   */
  above?: number | undefined;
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
   * A row's head takes a drop too: "this row, on the item's own day". Every row of the grid, in
   * the Week and the Day, the no-value row included; a bar, a card, a card of the unplaced column
   * and a host's own element (`usePlannerDraggable`) — never a resize. Only the row field changes.
   * `canDrop` is asked with `{ rowValue, rowHead: true, day }` and `beforeChange` with
   * `rowHead: true`, `day` the item's own (`""` when it has none). While a drag is over it the
   * head carries `data-drop="allowed"` or `"refused"` (a ring, its colour
   * `--udc-planner-row-head-drop-color` / `-refused-color`), and the grid shows no drop preview.
   * The head of the row the item is in changes nothing. Default `false`: over a head the drag is over
   * its row, on the day hidden under the head. A payload (`onOutsideDrop`) lands on a head likewise.
   */
  rowHeadDrop?: boolean | undefined;
  /**
   * R6: this planner takes what is no row of its collection — a payload dragged from a host's
   * element (`usePlannerDraggable({ payload })`), or from a bar or a row head of another planner
   * (its `dragPayload`, `rowDragPayload`). Called on the drop, with the row and the day; the planner
   * writes nothing (no `canDrop`, no `beforeChange`): do it here, e.g. a server action that creates
   * items. Until the promise settles and the window is listed again, the cell shows
   * `data-pending`. Listed again are this planner, those linked to it (`<UdcPlannerLink>`) and the
   * one the payload came from. A rejection shows as a failed write. Without it no payload can be
   * dropped here.
   */
  onOutsideDrop?:
    | ((payload: unknown, target: PlannerDropTarget) => Promise<void> | void)
    | undefined;
  /**
   * May this payload land here? Asked while dragging, for the row and the day under the pointer
   * (`rowHead: true` for a row's head under `rowHeadDrop`; `unplaced: true` for the unplaced column
   * and a `usePlannerDropTarget` element), and by `handle.openDropTo` for the choice. The cell
   * shows the answer, `data-drop="allowed"` or `"refused"`: a ring, its colour
   * `--udc-planner-cell-drop-color` / `-refused-color`. Default: everywhere.
   */
  canDropOutside?: ((payload: unknown, target: PlannerDropTarget) => boolean) | undefined;
  /**
   * R6: what a bar or a card of this planner is to another planner. Not `undefined`: dragged out
   * of this grid it carries that payload, and lands on a planner with `onOutsideDrop`; dragged
   * within the grid it is moved as ever. An item `canDrag` refuses (or any, in a collection that
   * cannot `mutate`) is then draggable for its payload alone. Also called while drawing: keep it
   * cheap.
   */
  dragPayload?: ((row: Row) => unknown) | undefined;
  /**
   * The same for a whole row: not `undefined`, the row's head is dragged onto another planner (a
   * press on a control in it is the control's). Also called while drawing: keep it cheap.
   */
  rowDragPayload?: ((row: PlannerRow) => unknown) | undefined;
  /**
   * The card that follows the pointer with a payload of `dragPayload` or `rowDragPayload`, as
   * `usePlannerDraggable`'s `preview`. Without it: the item's title, the row's label.
   */
  renderDragPayload?: ((payload: unknown) => ReactNode) | undefined;
  /**
   * The payload without a pointer: `M` or Shift+F10 on a row head with a payload, or on an item
   * that has one and cannot be moved here; for an item that can (`M` is its "Move to…"), the entry
   * "Place in another planner…" of its menu. Open the receiving planner's `handle.openDropTo(payload)`.
   */
  onPayloadMenu?: ((payload: unknown) => void) | undefined;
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
  /**
   * How a Week bar draws its priority edge (`--udc-planner-bar-edge`): `"border"` (default), its
   * 3px left border, in place of `--udc-planner-bar-border` on that side; `"inside"`, a 3px
   * stripe inside the bar's border, as tall as the bar less the border, its corners following
   * the bar's — so a `--udc-planner-bar-border: 1px solid …` shows on every side with the edge
   * within it. Drag, the resize handles and the keyboard work the same. The root carries
   * `data-bar-edge="inside"`.
   */
  barEdge?: "border" | "inside" | undefined;
  /**
   * The room a card's ⋯ (its "Move to…" menu) takes (P13): `"full-height"` (default, as 0.23.0),
   * the card's right padding is 1.75rem down its whole height and the ⋯ is centred; under
   * `"title-line"`, the ⋯ stands at the card's top end (`--udc-planner-card-menu-top`, 0.25rem)
   * and takes room on the title's line only — the library's title, or the host's element marked
   * `className="udc-planner-card-title-line"` in `renderCard` (it gets
   * `padding-inline-end: --udc-planner-card-menu-room`, 1.5rem) — so every line under it runs the
   * card's full width (its padding being `--udc-planner-card-padding`, unset `.25rem .5rem`).
   * Cards with `renderCardActions` and the Day column's cards alike. The root carries
   * `data-card-menu="title-line"`.
   */
  cardMenuRoom?: "full-height" | "title-line" | undefined;
  /** A row head's content; default its label and its count (`ctx.narrow`: the narrow layout). */
  renderRowHead?: ((row: PlannerRow, ctx: PlannerRowHeadContext) => ReactNode) | undefined;
  /**
   * The host's content in the head's corner, over the row heads: a control, the names of the row
   * heads' columns. It is not in a button, so it may hold controls: ordinary tab stops before the
   * grid's own, whose keys stay theirs. Its box is the whole corner, from the head's first line
   * to its last: give the content `height: 100%`, a control at the top and the names on the
   * bottom line, in an element with `className="udc-planner-corner-names"` (as tall as the Week's
   * line of days, `--udc-planner-corner-names-height`). The library's buttons (the fold-all with
   * groups, "Today" unless `cornerToday: false` or in the Day) then stand at the corner's top
   * end, over that box and not in it, so the names keep their columns whatever buttons there are.
   */
  renderCorner?: ((ctx: PlannerCornerContext) => ReactNode) | undefined;
  /**
   * The row heads scroll sideways on their own: content of `renderRowHead` and `renderCorner`
   * wider than the heads (a grid of fixed columns; its `min-width` says how wide) moves under
   * their width, all of it together, and the days stay where they are. By a wheel, a drag or a
   * swipe over them, by the scrollbar under them (shown while the pointer is over the planner or
   * the focus is in it) or its arrow keys. The group heads and the library's corner buttons do
   * not scroll. Linked planners each scroll their own. Default `false`.
   */
  rowHeadScroll?: boolean | undefined;
  /**
   * A mouse press on the empty grid, dragged, moves the strip (the Day: up and down; a Day range
   * both ways). Never from a bar, a card or a control, whose press is their own; touch scrolls
   * natively either way. `false`: a mouse moves it by the wheel and the scrollbars only, and with
   * `rowHeadScroll` a mouse drag over the row heads does not move them. Default `true`.
   */
  pan?: boolean | undefined;
  /**
   * A day head's content — the Week's days, the Day's day and a Day range's days. The head cell
   * stays the library's: its `role`, the roving `tabIndex`, `onDayOpen`'s button (the content
   * goes inside it), `data-day` / `data-today` / `data-weekend` / `data-off` / `data-focus`, its
   * name (the full date, so the content is what is seen, not what is read), the shade and
   * today's mark. Without it: the short weekday and the date (the Day: the full date). Keep the
   * content free of controls (it may sit in a button). Called while drawing: keep it cheap.
   */
  renderDayHead?: ((day: PlannerDay, ctx: PlannerDayHeadContext) => ReactNode) | undefined;
  /**
   * A week's head in the Week ("Week 50"); the cell, its sticky label and its name stay the
   * library's. Without it: `ctx.label` ("W50"; the app's i18n may reword `PLANNER_WEEK`).
   */
  renderWeekHead?: ((week: PlannerWeekHead, ctx: PlannerWeekHeadContext) => ReactNode) | undefined;
  /**
   * The content of an empty day cell of the Day preset (one day or a range), over
   * `planner_options.empty_cell_label` (`ctx.label`). Not drawn while the window is loading, nor
   * in a cell the drag's drop preview is in. It is hidden from assistive technology (the cell's
   * own name says the row and the day, and an empty cell has no card to read): visual only. `null`
   * leaves that cell empty.
   */
  renderEmptyCell?:
    | ((day: PlannerDay, row: PlannerRow, ctx: PlannerEmptyCellContext) => ReactNode)
    | undefined;
  /**
   * Attributes on a day of one row (a day nobody of the team is there, hatched, and who is away
   * in its `title`): see `PlannerCellProps`. In the Day it is the row's day cell. The Week has no
   * element per day: a box is drawn for the days this answers for and only those, over the
   * shading and under the bars; a press on it still pans, and a drop lands on its day. It is
   * hidden from assistive technology unless it has a `title`: then it is a cell of the row, named by
   * the row and the date. Called while drawing, for every loaded day of every row drawn (none of
   * a folded group), and again when the function is another one: keep it cheap (a lookup in a map
   * built beforehand), and the same function between renders where you can.
   */
  cellProps?:
    | ((day: PlannerDay, row: PlannerRow, ctx: PlannerCellContext) => PlannerCellProps | undefined)
    | undefined;
  /**
   * A group head's content, beside the library's fold button (its chevron, its name "Fold …",
   * `aria-expanded`, the keyboard's stop) — the host's content is not inside the button, so it
   * may hold controls of its own. Without it: the group's label and its rows' count, inside the
   * button. Its ground is `--udc-planner-group-head-bg`.
   */
  renderGroupHead?: ((group: PlannerGroup, ctx: PlannerGroupHeadContext) => ReactNode) | undefined;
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
  /**
   * "Move to…" offers this label among its rows with no unplaced column drawn (`unplaced: false`,
   * or a view without one): choosing it takes every row value off, as a drop on
   * `usePlannerDropTarget` does — `canDrop` asked with `{ rowValue: null, unplaced: true }`,
   * `beforeChange` with `toRow: null`, the days kept. So the keyboard can do what the pointer
   * does with a host's own target. With the built-in column on, the column's own entry is there
   * and this is ignored.
   */
  moveToUnplaced?: { label: string } | undefined;
  /** The unplaced column folded, controlled; else kept through `UdcStorage` per collection. */
  unplacedFolded?: boolean | undefined;
  /** Hears every fold and unfold of the unplaced column, controlled or not. */
  onUnplacedFoldedChange?: ((folded: boolean) => void) | undefined;
  /**
   * The unplaced column's head: the host's content beside the library's fold button (which
   * stays, with its arrow and its name). Without it: the column's label and its count, inside
   * that button. Drawn folded too (`ctx.folded`: the strip, or one line in the narrow layout).
   */
  renderUnplacedHead?: ((ctx: PlannerUnplacedHeadContext) => ReactNode) | undefined;
  /**
   * Where the unplaced column's fold button is: `"start"` (default), first in the head;
   * `"end-on-hover"`, at the head's end (after the label and the count, or the host's
   * `renderUnplacedHead`), a 1.5rem square shown while the pointer is over the head or anything
   * there has the focus — it keeps its tab stop and its name, and shows always on a device that
   * does not hover. Folded, the button is first and shown, as with `"start"`.
   *
   * `"end-overlay"` (P7): as `"end-on-hover"`, but the button is out of the flow — it stands at
   * the head's end over its content and takes no room, so the host's `renderUnplacedHead` is the
   * head's full width (less its 0.625rem padding on either side) whether the button shows or not.
   * Its top is `--udc-planner-unplaced-fold-top` (unset: centred in the head). Without
   * `renderUnplacedHead` the label and the count keep the button's room at the end, so it never
   * covers the count. Folded, and in the narrow layout folded, as `"end-on-hover"`.
   */
  unplacedFoldButton?: "start" | "end-on-hover" | "end-overlay" | undefined;
  /**
   * The unplaced column's two lists as sections (`true`) or one list (`false`) for this render,
   * over the view's `planner_options.unplaced.sections` (default `true`: "Scheduled" and "No
   * date", each titled). One list keeps the order — the window's items, then those with no day.
   */
  unplacedSections?: boolean | undefined;
  /**
   * A panel of the host's under the grid (a table of the unplanned work, a second planner),
   * outside its scroll frame, with a handle between the two (`planner-dock-handle`, a focusable
   * `separator`): a drag, Arrow Up / Down by 5%, Home the most room, End folds, a double click
   * back to `defaultSize`. The planner needs a height to share: `UdcDataView`'s `height="fill"`
   * in a parent that has one, or `"content"` (its box is `--udc-data-view-fill-height` tall).
   * Without one the dock takes its content's height and there is no handle, as in the narrow
   * layout. See `PlannerDockOptions`.
   */
  dock?: PlannerDockOptions | undefined;
  /**
   * The row heads' width in px, controlled, over the token (`--udc-frame-row-head-width`, 12rem);
   * the host may change it at any time. Alone it draws no handle. With `rowHeadResize` it is drawn
   * within its limits, and nothing is stored. The narrow layout keeps its own width
   * (`--udc-planner-row-head-width-narrow`). Linked planners (`<UdcPlannerLink>`) have one width:
   * give each the same; of different ones that of the first planner shown holds.
   */
  rowHeadWidth?: number | undefined;
  /**
   * Hears every width the handle asks for, controlled or not, as whole px: once at the end of a
   * drag (the planner draws the drag itself; set `rowHeadWidth` in the handler, or the heads go
   * back), and at each key and double click that changes it. Linked, that of the planner whose
   * handle was used.
   */
  onRowHeadWidthChange?: ((px: number) => void) | undefined;
  /**
   * A handle on the line between the row heads and the days (`planner-row-head-handle`, a
   * focusable `separator`): a drag, Arrow Left / Right by 16px, Home / End to the narrowest and
   * the widest, a double click back to the token's width. Without `rowHeadWidth` the width is kept
   * through `UdcStorage` per collection. See `PlannerRowHeadResize`.
   */
  rowHeadResize?: PlannerRowHeadResize | undefined;
  /**
   * The narrow layout under this width (px) of the planner's own box — not the window's, so a
   * planner in a narrow panel is narrow too: the unplaced column stacked above the grid (full
   * width, at most `--udc-planner-unplaced-max-height` tall, its list scrolling inside), the row
   * heads `--udc-planner-row-head-width-narrow` wide, the corner's "Today" an icon. The root
   * carries `data-narrow`. `false`: never. Default `PLANNER_NARROW_BELOW` (768).
   */
  narrowBelow?: number | false | undefined;
  /**
   * `false`: no head — the lines of months, weeks and days, and the corner with "Collapse all" and
   * "Today" — for a planner linked to another (`<UdcPlannerLink>`) that stands right under it, so
   * the days are named once. The day cells keep their names (the row and the full date), and the
   * keyboard has no head line to go to. Default `true`.
   */
  head?: boolean | undefined;
  /**
   * `false`: no built-in toolbar (the presets' switch, the Day's "Today", ‹ › and its label),
   * for a host that draws its own with `handle` / `preset` and `onViewChange`. The corner's
   * fold-all and "Today" stay. Default: drawn when the view has more than one preset or shows
   * the Day.
   */
  toolbar?: boolean | undefined;
  /**
   * The preset shown, controlled (one of the view's `presets`; another is ignored): the URL's
   * `?preset=` is then neither read nor written, and the presets' switch, a day opened from the
   * Week's head and `handle.setPreset` only call `onPresetChange`.
   */
  preset?: PlannerPreset | undefined;
  /**
   * `false`: no "Today" in the Week's corner (for a host's own button: `handle.today()` still
   * scrolls the strip to today). Default `true`.
   */
  cornerToday?: boolean | undefined;
  /**
   * The corner's fold-all ("Collapse every region", with groups): `"always"` (default) shown;
   * `"on-hover"`, a 1.5rem square shown while the pointer is over the corner or it has the
   * focus — it keeps its tab stop and its name, and shows always on a device that does not hover.
   */
  cornerFold?: "always" | "on-hover" | undefined;
  /** Hears every change of preset asked for, controlled or not. */
  onPresetChange?: ((preset: PlannerPreset) => void) | undefined;
  /**
   * Hears what the planner shows whenever it changes (and once on mount): a host toolbar's label.
   * The Week's scroll changes `visible` and `atToday`: told at most once a frame, and only when one
   * of them has another value.
   */
  onViewChange?: ((view: PlannerView) => void) | undefined;
  /** The planner's controls for a host toolbar (`PlannerHandle`). */
  handle?: Ref<PlannerHandle | null> | undefined;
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
