import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { ColumnsMenuListProps } from "../table/columnsMenuList.js";
import type { RendererDefinitionBase, RendererEntryBase, RendererProps } from "./base.js";

// The web's renderer types: the platform-neutral contract of base.ts with the web's props and
// lucide-react's icon type filled in. Not reached from `@jsudc/react/headless`, whose type graph
// stays free of lucide-react.
export * from "./base.js";

/** What the web's entry adds to the platform-neutral one. */
interface WebRendererExtras {
  /**
   * The table's only (Q4, 0.25.0): the list the "Table columns" menu draws while `column_order` is
   * on, `ColumnsMenuDndList` from `@jsudc/react/columns-menu-dnd` (needs the `@dnd-kit/*` peers).
   * Left out, the menu ticks columns and has no drag handles.
   */
  columnsMenuList?: ComponentType<ColumnsMenuListProps> | undefined;
}

/** One renderer of the web's registry: its component, tab icon and label. */
export interface RendererEntry
  extends RendererEntryBase<RendererProps, LucideIcon>,
    WebRendererExtras {}

/** One renderer as its subpath exports it (`tableRenderer` from `@jsudc/react/table`). */
export interface RendererDefinition
  extends RendererDefinitionBase<RendererProps, LucideIcon>,
    WebRendererExtras {}

/** Renderer name → entry: what `UdcDataView` draws its tabs with. `createRendererRegistry` builds one. */
export type RendererRegistry = Readonly<Record<string, RendererEntry>>;
