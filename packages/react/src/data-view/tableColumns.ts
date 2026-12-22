import { useEffect, useMemo, useRef } from "react";
import {
  type ColumnOrderingProp,
  type ColumnOrderState,
  columnMovable,
  resolveTableColumnOrdering,
  useColumnOrder,
} from "../table/columnOrder.js";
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
  columnOrdering?: ColumnOrderingProp | undefined;
  columnOrder?: readonly string[] | undefined;
  onColumnOrderChange?: ((ids: string[]) => void) | undefined;
  onTableColumns?: ((columns: UdcTableColumns | null) => void) | undefined;
}

/**
 * The data view's hidden table columns (J4) and their order (Q1): one state per view, so a switch
 * to another tab and back keeps it, shared by the toolbar's menu (through
 * `UdcTableColumnsContext`) and the table (`RendererProps.hiddenColumns` / `columnOrder`). `menu`
 * is `null` while hiding and ordering are both off or another tab is shown.
 */
export function useDataViewTableColumns(args: DataViewTableColumnsArgs): {
  hidden: HiddenColumnsState;
  order: ColumnOrderState;
  menu: UdcTableColumns | null;
} {
  const { collection, live, onTable, fieldLabel } = args;
  const blocks = live?.view as { column_visibility?: unknown; column_order?: unknown } | undefined;
  const viewBlock = blocks?.column_visibility;
  const propKey = JSON.stringify(args.columnVisibility ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the prop by value (`propKey`), so an inline object is not a change
  const options = useMemo(
    () => resolveTableColumnVisibility(viewBlock, args.columnVisibility),
    [viewBlock, propKey],
  );
  const orderBlock = blocks?.column_order;
  const orderPropKey = JSON.stringify(args.columnOrdering ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the prop by value (`orderPropKey`)
  const orderOptions = useMemo(
    () => resolveTableColumnOrdering(orderBlock, args.columnOrdering),
    [orderBlock, orderPropKey],
  );
  const viewColumns = live?.view.columns;
  const fields = live?.schema.fields;
  const inViewOrder = useMemo(
    () => (viewColumns && fields ? tableColumnOrder(viewColumns, fields) : []),
    [viewColumns, fields],
  );
  const order = useColumnOrder({
    collection,
    columns: inViewOrder,
    options: orderOptions,
    columnOrder: args.columnOrder,
    onColumnOrderChange: args.onColumnOrderChange,
  });
  const columns = useMemo(
    () =>
      order.on && viewColumns && fields
        ? tableColumnOrder(viewColumns, fields, order.order)
        : inViewOrder,
    [order.on, order.order, viewColumns, fields, inViewOrder],
  );
  const hidden = useHiddenColumns({
    collection,
    columns,
    options,
    hiddenColumns: args.hiddenColumns,
    onHiddenColumnsChange: args.onHiddenColumnsChange,
  });
  const menu = useMemo<UdcTableColumns | null>(() => {
    if (!(hidden.on || order.on) || !onTable || columns.length === 0) return null;
    const set = new Set(hidden.hidden);
    return {
      enabled: options.enabled,
      hidingEnabled: hidden.on,
      orderEnabled: order.on,
      columns: columns.map((c) => ({
        id: c.id,
        field: c.field,
        label: fieldLabel(c.field),
        hidden: set.has(c.id),
        hideable: hidden.on && columnHideable(c.config),
        hiddenByDefault: columnHiddenByDefault(c.config),
        pin: columnMovable(c.config) ? null : (c.config.pin ?? null),
        movable: order.on && columnMovable(c.config),
      })),
      hidden: hidden.hidden,
      setHidden: hidden.setHidden,
      showAll: hidden.showAll,
      move: order.move,
      setOrder: order.setOrder,
      reset: () => {
        hidden.reset();
        order.reset();
      },
      isDefault: hidden.isDefault && order.isDefault,
    };
  }, [hidden, order, onTable, columns, options.enabled, fieldLabel]);

  // A host whose toolbar stands outside the view hears the state (`onTableColumns`).
  const report = useRef(args.onTableColumns);
  report.current = args.onTableColumns;
  useEffect(() => {
    report.current?.(menu);
  }, [menu]);
  useEffect(() => () => report.current?.(null), []);

  return { hidden, order, menu };
}
