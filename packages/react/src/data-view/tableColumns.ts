import { useEffect, useMemo, useRef } from "react";
import {
  type ColumnVisibilityProp,
  columnHiddenByDefault,
  columnHideable,
  type HiddenColumnsState,
  type OrderColumn,
  resolveTableColumnVisibility,
  tableColumnOrder,
  type UdcTableColumns,
  useHiddenColumns,
} from "../table/columnVisibility.js";

/** What the data view reads of the live describe; absent while it loads. */
interface LiveView {
  view: { columns: readonly OrderColumn[] };
  schema: { fields: Readonly<Record<string, { deleted?: boolean | undefined } | undefined>> };
}

export interface DataViewTableColumnsArgs {
  collection: string;
  live: LiveView | undefined;
  /** The table tab is the one shown: the menu's state is offered only then. */
  onTable: boolean;
  fieldLabel: (field: string) => string;
  columnVisibility?: ColumnVisibilityProp | undefined;
  hiddenColumns?: readonly string[] | undefined;
  onHiddenColumnsChange?: ((ids: string[]) => void) | undefined;
  onTableColumns?: ((columns: UdcTableColumns | null) => void) | undefined;
}

/**
 * The data view's hidden table columns (J4): one state per view, so a switch to another tab and
 * back keeps it, shared by the toolbar's menu (through `UdcTableColumnsContext`) and the table
 * (`RendererProps.hiddenColumns`). `menu` is `null` while hiding is off or another tab is shown.
 */
export function useDataViewTableColumns(args: DataViewTableColumnsArgs): {
  hidden: HiddenColumnsState;
  menu: UdcTableColumns | null;
} {
  const { collection, live, onTable, fieldLabel } = args;
  const viewBlock = (live?.view as { column_visibility?: unknown } | undefined)?.column_visibility;
  const propKey = JSON.stringify(args.columnVisibility ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the prop by value (`propKey`), so an inline object is not a change
  const options = useMemo(
    () => resolveTableColumnVisibility(viewBlock, args.columnVisibility),
    [viewBlock, propKey],
  );
  const viewColumns = live?.view.columns;
  const fields = live?.schema.fields;
  const columns = useMemo(
    () => (viewColumns && fields ? tableColumnOrder(viewColumns, fields) : []),
    [viewColumns, fields],
  );
  const hidden = useHiddenColumns({
    collection,
    columns,
    options,
    hiddenColumns: args.hiddenColumns,
    onHiddenColumnsChange: args.onHiddenColumnsChange,
  });
  const menu = useMemo<UdcTableColumns | null>(() => {
    if (!hidden.on || !onTable || columns.length === 0) return null;
    const set = new Set(hidden.hidden);
    return {
      enabled: options.enabled,
      columns: columns.map((c) => ({
        id: c.id,
        field: c.field,
        label: fieldLabel(c.field),
        hidden: set.has(c.id),
        hideable: columnHideable(c.config),
        hiddenByDefault: columnHiddenByDefault(c.config),
      })),
      hidden: hidden.hidden,
      setHidden: hidden.setHidden,
      showAll: hidden.showAll,
      reset: hidden.reset,
      isDefault: hidden.isDefault,
    };
  }, [hidden, onTable, columns, options.enabled, fieldLabel]);

  // A host whose toolbar stands outside the view hears the state (`onTableColumns`).
  const report = useRef(args.onTableColumns);
  report.current = args.onTableColumns;
  useEffect(() => {
    report.current?.(menu);
  }, [menu]);
  useEffect(() => () => report.current?.(null), []);

  return { hidden, menu };
}
