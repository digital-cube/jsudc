import { createRendererRegistry } from "@jsudc/react";
import { ColumnsMenuDndList } from "@jsudc/react/columns-menu-dnd";
import { tableRenderer } from "@jsudc/react/table";

// npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
export const renderers = createRendererRegistry({
  ...tableRenderer,
  columnsMenuList: ColumnsMenuDndList,
});
