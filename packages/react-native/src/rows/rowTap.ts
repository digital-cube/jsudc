// What a tap, a long-press, a swipe and the "⋮" button do on a row (spec 2026-11-30 §5.2). A tap,
// first match wins: (1) selection mode is on → toggle the row; (2) a folder row of a folder listing
// (`folder_options`) opens the folder, and a file row its preview when the view has one (React
// Native 16/19); (3) the host passed
// `onRowActivate` → activate; (4) a view with `row_link` drills down into the linked collection,
// filtered by the row (`rowLinkCondition`), through the host's `links`; (5) otherwise the record
// sheet opens, on the tapped field when the tap landed on an editable table cell. An editable cell
// never outranks rules 1 to 4.
//
// A long-press starts selection mode when the view selects (`RendererProps.selection`: the view's
// `multiselect`, declared `bulk_actions`, or the host's `selectable`); otherwise, and while
// selecting, it opens the row menu. The "⋮" button is drawn when the view has row actions shown
// as `menu` or `hover` (a touch device cannot hover), and when rule 3 or 4 claims the tap so
// "Details" stays reachable; `inline` draws the eligible actions as icon buttons instead. A swipe
// left is the phone's hover bar: the eligible actions that are not `placement: menu`, at most
// `row_actions_max` and never more than three (React Native 10/19).
import { type ActionDef, type Row, type RowLink, rowLinkCondition } from "@jsudc/core";
import {
  type FolderNav,
  filterHref,
  isFolderRow,
  type RowActions,
  type UdcLinks,
} from "@jsudc/react/headless";
import { useMemo } from "react";
import { useUdcLinks } from "../provider/links.js";
import { isEditableColumn } from "../record/model.js";
import { useRowSurface } from "../record/RecordHost.js";
import type { RendererProps } from "../renderers/types.js";

/** The most buttons a swipe shows, whatever `row_actions_max` says. */
export const SWIPE_ACTIONS_MAX = 3;

/** The most icon buttons an `inline` row draws before the rest go behind "⋮". */
export const INLINE_ACTIONS_MAX = 3;

/**
 * The address a `row_link` drills down to from `row`; `null` without links or a view of the
 * target (the row is then not tappable by this rule).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function rowLinkHref(links: UdcLinks | null, rowLink: RowLink, row: Row): string | null {
  if (!links) return null;
  return filterHref(links, rowLink.collection, rowLinkCondition(row, rowLink));
}

/** Which tap rule a renderer's rows follow (rule 1, selecting, outranks each). @experimental */
export type RowTapRule = "activate" | "row_link" | "record" | null;

/**
 * The actions a swipe left shows on `row`: the `hover` bar's (`split(row).bar`: eligible, not
 * `placement: menu`, up to `row_actions_max`), never more than three.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function swipeActionsOf(actions: RowActions | undefined, row: Row): ActionDef[] {
  if (!actions) return [];
  return actions.split(row).bar.slice(0, SWIPE_ACTIONS_MAX);
}

/**
 * An `inline` row's icon buttons and whether the rest need the "⋮": every eligible action when
 * the view declares at most three, else the first two and the "⋮".
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function inlineActionsOf(
  actions: RowActions | undefined,
  row: Row,
): { buttons: ActionDef[]; more: boolean } {
  if (actions?.display !== "inline") return { buttons: [], more: false };
  const eligible = actions.eligible(row);
  // The view's count decides, so every row of a table has the same column.
  if (actions.defs.length <= INLINE_ACTIONS_MAX) return { buttons: eligible, more: false };
  return { buttons: eligible.slice(0, INLINE_ACTIONS_MAX - 1), more: true };
}

/** A row action drawn in red: `variant: destructive`, or the built-in delete. @experimental */
export function isDestructiveAction(def: ActionDef): boolean {
  return def.variant === "destructive" || def.kind === "delete";
}

/** What a renderer's rows do on a tap, a long-press, a swipe and the "⋮" button. @experimental */
export interface RowGestures {
  /** The rule that claims a tap outside selection mode; `null`: no rule (nor selection). */
  rule: RowTapRule;
  /** What a tap does; `field` is the editable cell it landed on (rule 5 only). */
  tap: ((row: Row, field?: string) => void) | null;
  /** Whether a tap on this column's cell opens the sheet on its field (rule 5, editable). */
  editsOnTap: (field: string) => boolean;
  /** What a long-press does (start selecting, or the row menu); `null`: nothing. */
  longPress: ((row: Row) => void) | null;
  /** Opens the row menu ("⋮"); `null` outside a host. */
  openMenu: ((row: Row) => void) | null;
  /** Draw the "⋮" button at the row's end. */
  menuButton: boolean;
  /** The view selects (a long-press starts selection mode). */
  selectable: boolean;
  /** Selection mode is on: rows draw a checkbox and a tap toggles. */
  selecting: boolean;
  isSelected: (id: string) => boolean;
  /** Flip one row's selection. */
  toggle: (row: Row) => void;
  /** The row drawn as active (row activation), else `null`. */
  activeRowId: string | null;
  /** The view's row actions, when it declares any. */
  actions: RowActions | undefined;
  /** `row_actions_display: inline`: icon buttons in the row instead of a "⋮". */
  inline: boolean;
  /** The widest a row's `inline` buttons get, in buttons (what sizes the table's column). */
  inlineSlots: number;
  /** Whether a swipe left may show a tray on this render (row actions, not selecting). */
  swipes: boolean;
}

/**
 * The tap, long-press, swipe and "⋮" rules of a renderer's rows (§5.2).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowGestures(
  props: Pick<
    RendererProps,
    | "describe"
    | "onRowActivate"
    | "activeRowId"
    | "onActiveRowChange"
    | "selection"
    | "rowActions"
    | "folder"
  >,
): RowGestures {
  const links = useUdcLinks();
  const surface = useRowSurface();
  const { describe, selection, rowActions, onRowActivate, onActiveRowChange, folder } = props;
  const activeRowId = props.activeRowId ?? null;
  const rowLink = describe.view.row_link;
  return useMemo(() => {
    const editable = new Set(
      describe.view.columns.filter((c) => isEditableColumn(describe, c)).map((c) => c.field),
    );
    const openMenu = surface ? (row: Row) => surface.openMenu(row) : null;
    const selectable = selection !== undefined;
    const selecting = selectable && !selection.isEmpty;
    const toggle = (row: Row) => selection?.toggle(row.__meta.id);
    const isSelected = (id: string) => selection?.isSelected(id) ?? false;
    // Activation on (any of its props): a tap on another row moves the active row first.
    const activationOn = onActiveRowChange !== undefined;
    const moveActive = (row: Row) => {
      if (activationOn && activeRowId !== row.__meta.id) onActiveRowChange?.(row);
    };

    let rule: RowTapRule = null;
    let base: ((row: Row, field?: string) => void) | null = null;
    if (onRowActivate) {
      rule = "activate";
      base = (row) => {
        moveActive(row);
        onRowActivate(row);
      };
    } else if (rowLink && links) {
      rule = "row_link";
      base = (row) => {
        moveActive(row);
        const href = rowLinkHref(links, rowLink, row);
        if (href !== null) links.navigate(href);
      };
    } else if (surface) {
      rule = "record";
      base = (row, field) => {
        moveActive(row);
        surface.openRecord(row, field !== undefined && editable.has(field) ? field : undefined);
      };
    } else if (activationOn) {
      base = (row) => moveActive(row);
    }
    // Rule 2: a folder row opens the folder, a file row its preview; other rows go on to 3 to 5.
    const ruled = folder ? folderTap(folder, base) : base;
    // Rule 1: while selecting, a tap toggles; nothing else outranks it.
    const tap = selecting ? (row: Row) => toggle(row) : ruled;
    const longPress =
      selectable && !selecting ? (row: Row) => toggle(row) : openMenu ? openMenu : null;
    const display = rowActions?.display;
    const hasActions = rowActions !== undefined && rowActions.defs.length > 0;
    const inline = hasActions && display === "inline";
    const menuButton =
      openMenu !== null &&
      ((hasActions && display !== "inline") ||
        rule === "activate" ||
        rule === "row_link" ||
        (inline && rowActions.defs.length > INLINE_ACTIONS_MAX));
    return {
      rule,
      tap,
      editsOnTap: (field: string) =>
        !selecting && rule === "record" && folder === undefined && editable.has(field),
      longPress,
      openMenu,
      menuButton,
      selectable,
      selecting,
      isSelected,
      toggle,
      activeRowId,
      actions: hasActions ? rowActions : undefined,
      inline,
      inlineSlots: !inline
        ? 0
        : rowActions.defs.length > INLINE_ACTIONS_MAX
          ? INLINE_ACTIONS_MAX - 1
          : rowActions.defs.length,
      swipes: hasActions && !selecting,
    };
  }, [
    onRowActivate,
    onActiveRowChange,
    activeRowId,
    rowLink,
    links,
    surface,
    describe,
    selection,
    rowActions,
    folder,
  ]);
}

/**
 * Tap rule 2 over `next` (rules 3 to 5): a folder row (`..` too) opens its folder, a file row its
 * preview when the view has one; any other row, and a file without a preview, goes on to `next`.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function folderTap(
  nav: FolderNav,
  next: ((row: Row, field?: string) => void) | null,
): (row: Row, field?: string) => void {
  return (row, field) => {
    if (isFolderRow(row, nav)) {
      nav.open(String(row[nav.options.path_field] ?? ""));
      return;
    }
    if (nav.openFile) {
      nav.openFile(row);
      return;
    }
    next?.(row, field);
  };
}

/**
 * The tap handler of a renderer's rows, or `null` when no rule claims a tap (the row is then not
 * pressable at all).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowTap(
  props: Pick<
    RendererProps,
    | "describe"
    | "onRowActivate"
    | "activeRowId"
    | "onActiveRowChange"
    | "selection"
    | "rowActions"
    | "folder"
  >,
): ((row: Row, field?: string) => void) | null {
  return useRowGestures(props).tap;
}
