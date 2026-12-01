// What a tap, a long-press and the "⋮" button do on a row (spec 2026-11-30 §5.2). A tap, first
// match wins: (3) the host's `onRowActivate` activates the row; (4) a view with `row_link` drills
// down into the linked collection, filtered by the row (`rowLinkCondition`), through the host's
// `links`; (5) otherwise the record sheet opens, on the tapped field when the tap landed on an
// editable table cell. An editable cell never outranks rules 3 and 4. A long-press opens the row
// menu, and so does the "⋮" button, drawn when rule 3 or 4 claims the tap so "Details" stays
// reachable. Rules 1 (selection) and 2 (folders) arrive with their tickets (10, 16).
import { type Row, type RowLink, rowLinkCondition } from "@jsudc/core";
import { filterHref, type UdcLinks } from "@jsudc/react/headless";
import { useMemo } from "react";
import { useUdcLinks } from "../provider/links.js";
import { isEditableColumn } from "../record/model.js";
import { useRowSurface } from "../record/RecordHost.js";
import type { RendererProps } from "../renderers/types.js";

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

/** Which tap rule a renderer's rows follow. @experimental */
export type RowTapRule = "activate" | "row_link" | "record" | null;

/** What a renderer's rows do on a tap, a long-press and the "⋮" button. @experimental */
export interface RowGestures {
  /** The rule that claims a tap; `null`: the rows are not pressable by a tap. */
  rule: RowTapRule;
  /** What a tap does; `field` is the editable cell it landed on (rule 5 only). */
  tap: ((row: Row, field?: string) => void) | null;
  /** Whether a tap on this column's cell opens the sheet on its field (rule 5, editable). */
  editsOnTap: (field: string) => boolean;
  /** What a long-press does (the row menu); `null` outside a host. */
  longPress: ((row: Row) => void) | null;
  /** Draw the "⋮" button (rule 3 or 4 claims the tap, and there is a row menu to open). */
  menuButton: boolean;
}

/**
 * The tap, long-press and "⋮" rules of a renderer's rows (§5.2).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowGestures(
  props: Pick<RendererProps, "describe" | "onRowActivate">,
): RowGestures {
  const links = useUdcLinks();
  const surface = useRowSurface();
  const { describe } = props;
  const rowLink = describe.view.row_link;
  const activate = props.onRowActivate;
  return useMemo(() => {
    const editable = new Set(
      describe.view.columns.filter((c) => isEditableColumn(describe, c)).map((c) => c.field),
    );
    const longPress = surface ? (row: Row) => surface.openMenu(row) : null;
    if (activate) {
      return {
        rule: "activate",
        tap: (row: Row) => activate(row),
        editsOnTap: () => false,
        longPress,
        menuButton: surface !== null,
      };
    }
    if (rowLink && links) {
      return {
        rule: "row_link",
        tap: (row: Row) => {
          const href = rowLinkHref(links, rowLink, row);
          if (href !== null) links.navigate(href);
        },
        editsOnTap: () => false,
        longPress,
        menuButton: surface !== null,
      };
    }
    if (surface) {
      return {
        rule: "record",
        tap: (row: Row, field?: string) =>
          surface.openRecord(row, field !== undefined && editable.has(field) ? field : undefined),
        editsOnTap: (field: string) => editable.has(field),
        longPress,
        menuButton: false,
      };
    }
    return { rule: null, tap: null, editsOnTap: () => false, longPress: null, menuButton: false };
  }, [activate, rowLink, links, surface, describe]);
}

/**
 * The tap handler of a renderer's rows, or `null` when no rule claims a tap (the row is then not
 * pressable at all).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowTap(
  props: Pick<RendererProps, "describe" | "onRowActivate">,
): ((row: Row, field?: string) => void) | null {
  return useRowGestures(props).tap;
}
