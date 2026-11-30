// The tree's optimistic moves, without the drag (React Native 2/19).
import type { Row, TreeOptions } from "@jsudc/core";
import { idOf, sortSiblings } from "./model.js";

/**
 * A node moved in this session, drawn at its new place until the lists are read again.
 * @experimental
 */
export interface Moved {
  row: Row;
  parent: string | null;
  order: number;
}

/**
 * Rows as drawn under `parent`: the loaded ones minus those moved away, plus those moved here.
 * @experimental
 */
export function withMoves(
  rows: readonly Row[],
  parent: string | null,
  moved: ReadonlyMap<string, Moved>,
  ctx: { opts: Pick<TreeOptions, "parent_field" | "order_field" | "sibling_sort"> },
): Row[] {
  const { opts } = ctx;
  const stay = rows.filter((r) => {
    const m = moved.get(idOf(r));
    return !m || m.parent === parent;
  });
  const here = [...moved.values()]
    .filter((m) => m.parent === parent && !stay.some((r) => idOf(r) === idOf(m.row)))
    .map((m) => m.row);
  const patched = [...stay, ...here].map((r) => {
    const m = moved.get(idOf(r));
    return m ? { ...r, [opts.parent_field]: m.parent, [opts.order_field]: m.order } : r;
  });
  return sortSiblings(patched, opts.sibling_sort);
}
