// What a tap on a row does (spec 2026-11-30 §5.2), first match wins. Drawn so far: (3) the host's
// `onRowActivate` activates the row; (4) a view with `row_link` drills down into the linked
// collection, filtered by the row (`rowLinkCondition`), through the host's `links`. Rules 1
// (selection), 2 (folders) and 5 (the record sheet) arrive with their tickets (10, 16, 9).
import { type Row, type RowLink, rowLinkCondition } from "@jsudc/core";
import { filterHref, type UdcLinks } from "@jsudc/react/headless";
import { useMemo } from "react";
import { useUdcLinks } from "../provider/links.js";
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

/**
 * The tap handler of a renderer's rows, or `null` when no rule claims a tap (the row is then not
 * pressable at all).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowTap(
  props: Pick<RendererProps, "describe" | "onRowActivate">,
): ((row: Row) => void) | null {
  const links = useUdcLinks();
  const rowLink = props.describe.view.row_link;
  const activate = props.onRowActivate;
  return useMemo(() => {
    if (activate) return (row: Row) => activate(row);
    if (!rowLink || !links) return null;
    return (row: Row) => {
      const href = rowLinkHref(links, rowLink, row);
      if (href !== null) links.navigate(href);
    };
  }, [activate, rowLink, links]);
}
