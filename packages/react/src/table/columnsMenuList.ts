// The seam between the "Table columns" menu and its sortable list (Q4): the main entry draws the
// menu and may not reach dnd-kit (an optional peer), so the list that drags comes from the host's
// renderer registry, on the table's entry (`columnsMenuList`). `ColumnsMenuDndList`
// (`@jsudc/react/columns-menu-dnd`) is the library's.
import { type ComponentType, createContext, type ReactNode, useContext } from "react";
import { rendererEntry, useRendererRegistry } from "../renderers/web.js";
import type { UdcTableColumnItem, UdcTableColumns } from "./columnVisibility.js";

/** What the columns menu hands the list that draws its rows while ordering is on. */
export interface ColumnsMenuListProps {
  /** The menu's state: `columns` in the person's order, and `move` for a drop. */
  state: UdcTableColumns;
  /** A column's checkbox and label, as the menu draws them without ordering. */
  renderItem: (column: UdcTableColumnItem) => ReactNode;
}

/**
 * Set by a `UdcDataView` with `renderers` of its own: their list, `null` when they carry none.
 * `undefined`: the provider's registry decides.
 */
export const ColumnsMenuListContext = createContext<
  ComponentType<ColumnsMenuListProps> | null | undefined
>(undefined);

/** The registered list, `null` when the host registered none (no dnd-kit). */
export function useColumnsMenuList(): ComponentType<ColumnsMenuListProps> | null {
  const own = useContext(ColumnsMenuListContext);
  const registry = useRendererRegistry();
  return own === undefined ? (rendererEntry(registry, "table")?.columnsMenuList ?? null) : own;
}
