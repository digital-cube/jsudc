// @jsudc/react/table: the table renderer. Needs the `@tanstack/react-table` peer.
import { Table2 } from "lucide-react";
import type { RendererDefinition } from "../renderers/types.js";
import { TableRenderer } from "./TableRenderer.js";

export {
  ColumnDivider,
  ColumnResizeHandle,
  type ColumnResizeHandleProps,
} from "./ColumnResizeHandle.js";
export { UdcColumnsMenu, type UdcColumnsMenuProps } from "./ColumnsMenu.js";
export { CellValue, displayText, renderKind } from "./cells.js";
export {
  autoColumnFloor,
  type ColumnSizing,
  columnCap,
  hiddenAtWidth,
  isFillWidth,
  type LayoutInput,
  type LayoutOptions,
  layoutColumnWidths,
  pinFollowsPane,
  pinnedAtWidth,
  usePaneWidth,
  visibleColumns,
} from "./columnLayout.js";
export {
  arrangeColumnIds,
  type ColumnOrderingOptions,
  type ColumnOrderingProp,
  type ColumnOrderState,
  clearColumnOrder,
  columnMovable,
  columnOrderStorageKey,
  DEFAULT_COLUMN_ORDERING,
  loadColumnOrder,
  resolveTableColumnOrdering,
  saveColumnOrder,
  type UseColumnOrderArgs,
  useColumnOrder,
} from "./columnOrder.js";
export {
  appliedColumnWidths,
  type ColumnResizeBounds,
  type ColumnResizeKeys,
  type ColumnResizeOptions,
  type ColumnResizeProp,
  type ColumnWidthsState,
  clampColumnWidth,
  columnResizeBounds,
  columnWidthsStorageKey,
  DEFAULT_COLUMN_RESIZE,
  freezeColumnWidths,
  loadColumnWidths,
  resolveTableResize,
  saveColumnWidths,
  useColumnWidths,
} from "./columnResize.js";
export {
  type ColumnChoices,
  type ColumnVisibilityKeys,
  type ColumnVisibilityOptions,
  type ColumnVisibilityProp,
  clearColumnChoices,
  columnHiddenByDefault,
  columnHideable,
  DEFAULT_COLUMN_VISIBILITY,
  defaultHiddenColumnIds,
  type HiddenColumnsState,
  hiddenColumnIds,
  hiddenColumnsStorageKey,
  loadColumnChoices,
  resolveTableColumnVisibility,
  saveColumnChoices,
  showEveryColumn,
  tableColumnOrder,
  type UdcTableColumnItem,
  type UdcTableColumns,
  UdcTableColumnsContext,
  type UseHiddenColumnsArgs,
  useHiddenColumns,
  useUdcTableColumns,
  type VisibilityColumn,
} from "./columnVisibility.js";
export { Pager } from "./Pager.js";
export { TableRenderer, type TableRendererProps } from "./TableRenderer.js";
export {
  DEFAULT_TABLE_HEADER,
  resolveTableHeader,
  type SortIndicatorMode,
  type TableHeaderOptions,
} from "./tableHeader.js";
export type { TableVirtualization, TableVirtualizeProp } from "./useRowWindow.js";

/** `createRendererRegistry(tableRenderer, …)`: the `table` tab, paged, with the schema editor. */
export const tableRenderer: RendererDefinition = {
  name: "table",
  component: TableRenderer,
  icon: Table2,
  labelKey: "TAB_TABLE",
  paging: true,
  editMode: true,
  contentHeight: true,
};
