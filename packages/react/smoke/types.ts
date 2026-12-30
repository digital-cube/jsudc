// The published declarations as a host sees them: every subpath through the package's own
// `exports` (a self-reference to dist/, so run it after `npm run build`), compiled once under
// moduleResolution NodeNext and once under Bundler (smoke/tsconfig.*.json). An import the
// declarations cannot resolve turns its types into `any`; the @ts-expect-error lines fail then.
import type {
  ChartViewMode,
  DescribeResponse,
  FilterNode,
  PlannerUnplaced,
  PlannerUnplacedSide,
  Row,
  SortKey,
} from "@jsudc/core";
import {
  type CalendarHostOptions,
  type CellProps,
  type CellRegistry,
  type ColumnOrderingProp,
  type ColumnResizeProp,
  type ColumnsMenuListProps,
  type ColumnVisibilityProp,
  createCellRegistry,
  createMemoryUrlStateAdapter,
  createRendererRegistry,
  type DataViewEmptyStateContext,
  type DataViewEmptyStateRender,
  type DataViewHeight,
  type DataViewHostCount,
  type FolderNav,
  type KanbanColumnsProp,
  type KanbanDropAnswer,
  type KanbanHostOptions,
  type KanbanLanesProp,
  type KanbanPendingMove,
  type FileRejection as MainFileRejection,
  type ProgressProps as MainProgressProps,
  type StepperStep as MainStepperStep,
  type PagingMode,
  prefixUrlStateAdapter,
  type RendererCount,
  type RendererDefinition,
  type RendererProps,
  type RowActions,
  RowActionsControls,
  type RowActivationProps,
  type RowSelectControl,
  type RowSelection,
  type RowSelectionLabels,
  type RowSelectVisibility,
  type SortIndicatorMode,
  type TableVirtualizeProp,
  type UdcCollectionResult,
  UdcColumnsMenu,
  UdcDataView,
  type UdcDataViewProps,
  UdcProvider,
  type UdcTableColumnItem,
  type UdcTableColumns,
  type UiCalendarProps,
  type UiKit,
  useRowMenu,
  type useUdcAllRows,
  type useUdcCollection,
  useUdcTableColumns,
  windowLocationAdapter,
} from "@jsudc/react";
import { RENDERERS } from "@jsudc/react/all";
import { cardsRenderer } from "@jsudc/react/cards";
import { ColumnsMenuDndList } from "@jsudc/react/columns-menu-dnd";
import {
  type ActionConfirm,
  type ActionNotify,
  type BulkActionHandlers,
  type DataViewEmptyValue,
  type DataViewModel,
  type DataViewModelProps,
  defaultChipLabel,
  editorKind,
  eligibleRowActions,
  type FilterWordToken,
  filterHref,
  filterWordTokens,
  createCellRegistry as headlessCells,
  createMemoryUrlStateAdapter as headlessMemory,
  prefixUrlStateAdapter as headlessPrefix,
  createRendererRegistry as headlessRegistry,
  resolveTab as headlessResolveTab,
  iconNameOf,
  isRowMenuKey,
  layoutColumnWidths,
  type PlannerHostOptions,
  pageWindow,
  type RendererDefinitionBase,
  type RendererPropsBase,
  rowActionDefs,
  setUdcCanHover,
  setUdcStorage,
  treeToDraft,
  type UdcLinks,
  type UdcStorage,
  useActionExecutor,
  type useDataViewModel,
  type useDataViewState,
  useRowActivation,
  useRowSelection,
  useUdcAction,
  useUdcMutateMany,
} from "@jsudc/react/headless";
import {
  intlLocaleOf,
  LOCALES,
  type Locale,
  makeT,
  mergeMessages,
  schemaLabelTerms,
  TRANSLATIONS,
  tableSection,
  UdcI18nProvider,
  useI18n,
} from "@jsudc/react/i18n";
import {
  formatPlannerDayRange,
  inFocus,
  PLANNER_DAY_RANGE_MAX,
  PLANNER_FOCUS_MAX_WEEKS,
  PLANNER_TO_PARAM,
  type PlannerBoxProps,
  type PlannerCardContext,
  type PlannerCardDay,
  type PlannerCellContext,
  type PlannerCellProps,
  type PlannerCornerContext,
  type PlannerDayRange,
  type PlannerDockContext,
  type PlannerDockOptions,
  type PlannerDraggableArgs,
  type PlannerDropTargetArgs,
  type PlannerHostOptions as PlannerEntryHostOptions,
  type PlannerFocusDays,
  type PlannerHandle,
  type PlannerPanel,
  type PlannerPayloadDraggableArgs,
  type PlannerRow,
  type PlannerRowHeadResize,
  type PlannerView,
  type PlannerVisibleDays,
  plannerDayWindow,
  plannerFilledRows,
  plannerFocusDays,
  plannerFocusExtent,
  plannerPanels,
  UdcPlannerLink,
  type UdcPlannerLinkProps,
} from "@jsudc/react/planner";
import { UdcReactRouterUrlState } from "@jsudc/react/react-router";
import { tableRenderer } from "@jsudc/react/table";
import {
  Calendar,
  Command,
  CommandEmpty,
  type CommandFilter,
  CommandGroup,
  CommandInput,
  CommandItem,
  type CommandItemProps,
  CommandList,
  type CommandProps,
  CommandSeparator,
  CommandStatus,
  type CommandStatusProps,
  commandFilter,
  defaultUiKit,
  FileDropzone,
  type FileDropzoneProps,
  fileMatchesAccept,
  HoverCard,
  HoverCardContent,
  type HoverCardProps,
  HoverCardTrigger,
  Progress,
  type ProgressProps,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  type SheetContentProps,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  type SheetSide,
  SheetTitle,
  SheetTrigger,
  Stepper,
  type StepperProps,
  type StepperStep,
  Toaster,
  usePopoverClose,
} from "@jsudc/react/ui";
import { Inbox, type LucideIcon } from "lucide-react";
import { type ComponentType, createElement, type ReactNode, type SetStateAction } from "react";

const registry = createRendererRegistry(tableRenderer, cardsRenderer);

// @ts-expect-error a number is not a renderer registry
export const notRegistry: typeof registry = 42;
// @ts-expect-error a number is not a renderer definition
createRendererRegistry(7);
// @ts-expect-error useDataViewState takes arguments of its own type, not a symbol
export const notArgs: Parameters<typeof useDataViewState> = [Symbol()];

// The RendererProps contract (README "Renderers"): a host-written renderer, compiled against the
// published declarations. Renaming, removing or retyping one of these props fails here.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
export const rendererContract: Equal<
  RendererProps,
  {
    collection: string;
    describe: DescribeResponse;
    data: UdcCollectionResult;
    filter: FilterNode | undefined;
    baseFilter: FilterNode | undefined;
    chartWindow?: RendererProps["chartWindow"];
    unwindowedFilter?: FilterNode | undefined;
    search: string;
    listSearch?: string | undefined;
    sort: SortKey[];
    onSort: (field: string, multi: boolean) => void;
    mode: PagingMode;
    page: number;
    limit: number;
    onPage: (page: number) => void;
    filtered: boolean;
    onClearFilters: () => void;
    resetKey: string;
    onSchemaAction?: RendererProps["onSchemaAction"];
    onCount: (count: RendererCount | null) => void;
    folder?: FolderNav | undefined;
    onRowActivate?: ((row: Row) => void) | undefined;
    activeRowId?: string | null | undefined;
    onActiveRowChange?: ((row: Row | null) => void) | undefined;
    selection?: RowSelection | undefined;
    rowActions?: RowActions | undefined;
    calendar?: CalendarHostOptions | undefined;
    kanban?: KanbanHostOptions | undefined;
    kanbanLanes?: KanbanLanesProp | undefined;
    kanbanColumns?: KanbanColumnsProp | undefined;
    virtualize?: TableVirtualizeProp | undefined;
    columnResize?: ColumnResizeProp | undefined;
    hiddenColumns?: readonly string[] | undefined;
    columnOrder?: readonly string[] | undefined;
    sortIndicator?: SortIndicatorMode | undefined;
    defaultSort?: readonly SortKey[] | undefined;
    columnDividers?: boolean | undefined;
    requiredMarkers?: boolean | undefined;
    selectVisibility?: RowSelectVisibility | undefined;
    selectControl?: RowSelectControl | undefined;
    selectionLabels?: RowSelectionLabels | undefined;
    planner?: PlannerHostOptions | undefined;
    chartView?: ChartViewMode | undefined;
    onChartViewChange?: ((view: ChartViewMode) => void) | undefined;
    height?: DataViewHeight | undefined;
    maxRows?: number | undefined;
    footer?: boolean | undefined;
    footerPlacement?: RendererProps["footerPlacement"];
  }
> = true;

// RendererProps exactly as 0.3.1 published it: a host renderer written against it still is a
// renderer of 0.4.0 (every prop added since is optional).
interface RendererProps031 {
  collection: string;
  describe: DescribeResponse;
  data: UdcCollectionResult;
  filter: FilterNode | undefined;
  baseFilter: FilterNode | undefined;
  chartWindow?: RendererProps["chartWindow"];
  unwindowedFilter?: FilterNode | undefined;
  search: string;
  sort: SortKey[];
  onSort: (field: string, multi: boolean) => void;
  mode: PagingMode;
  page: number;
  limit: number;
  onPage: (page: number) => void;
  filtered: boolean;
  onClearFilters: () => void;
  resetKey: string;
  onSchemaAction?: RendererProps["onSchemaAction"];
  onCount: (count: RendererCount | null) => void;
  folder?: FolderNav | undefined;
}
function OldList({ data }: RendererProps031) {
  return createElement("ol", null, String(data.rows.length));
}
export const oldRenderer: RendererDefinition = {
  name: "old",
  component: OldList,
  icon: Inbox,
  labelKey: "TAB_OLD",
  paging: true,
  editMode: false,
};
// …and the props a 0.4.0 view hands it still satisfy 0.3.1's shape.
export const narrowed: ComponentType<RendererProps> = OldList;
export const widened = (p: RendererProps): RendererProps031 => p;

// Row activation (README "Row activation and keyboard"): on the view, and through the headless
// hook in a host renderer.
function ActiveList({ data, onRowActivate, activeRowId, onActiveRowChange }: RendererProps) {
  const nav = useRowActivation({ rows: data.rows, onRowActivate, activeRowId, onActiveRowChange });
  const items = data.rows.map((row) =>
    createElement(
      "li",
      { key: row.__meta.id, ...nav.rowProps(row), onClick: (e) => nav.handleClick(e, row) },
      String(row.subject),
    ),
  );
  return createElement("ul", { role: nav.enabled ? "grid" : undefined }, items);
}
export const activation: RowActivationProps = {
  onRowActivate: (row: Row) => row.__meta.id,
  activeRowId: null,
  onActiveRowChange: (row: Row | null) => row?.__meta.id,
};
export const activeView: UdcDataViewProps = { collection: "messages", ...activation };
// @ts-expect-error activeRowId is a row id, not a row
export const badActive: UdcDataViewProps = { collection: "x", activeRowId: { id: "m1" } };

// Custom cells (README "Custom cells"): registered on the provider or per view.
function Sender({ value, row, column, def, collection, surface }: CellProps) {
  const size = column.render_options?.size;
  return createElement(
    "span",
    { title: `${collection}/${row.__meta.id}/${def?.type}/${surface}/${String(size)}` },
    String(value),
  );
}
export const cells: CellRegistry = createCellRegistry({ name: "sender", component: Sender });
export const cellsHeadless: CellRegistry = headlessCells({ name: "sender", component: Sender });
export const withCells: UdcDataViewProps = { collection: "messages", cells };
// @ts-expect-error a cell definition needs a component
createCellRegistry({ name: "sender" });

/** A message list drawn by the host: one line per row, subject and sender. */
function MessageList({ data, filtered, onClearFilters, mode, page, limit, onPage }: RendererProps) {
  if (data.isLoading) return createElement("p", null, "Loading…");
  if (data.rows.length === 0) {
    return filtered
      ? createElement("button", { type: "button", onClick: onClearFilters }, "Clear filters")
      : createElement("p", null, "No messages");
  }
  const lines = data.rows.map((row) =>
    createElement("li", { key: row.__meta.id }, `${String(row.subject)} · ${String(row.from)}`),
  );
  const more =
    mode === "infinite"
      ? data.hasNextPage
        ? createElement("button", { type: "button", onClick: data.fetchNextPage }, "More")
        : null
      : data.total !== null && page * limit < data.total
        ? createElement("button", { type: "button", onClick: () => onPage(page + 1) }, "Next")
        : null;
  return createElement("div", null, createElement("ul", null, lines), more);
}

export const messageList: RendererDefinition = {
  name: "messages",
  component: MessageList,
  icon: Inbox,
  labelKey: "TAB_MESSAGES",
  paging: true,
  editMode: false,
};
export const hostRegistry = createRendererRegistry(tableRenderer, messageList);

// Embedding: a host filter, no chrome, toolbar slots, state under a prefix or in memory.
export const embedded: UdcDataViewProps = {
  collection: "messages",
  renderers: hostRegistry,
  filter: { field: "folder", op: "eq", value: "inbox" },
  chrome: { preset: "embedded", tabs: true },
  pagingMode: "pages",
  toolbarStart: createElement("button", { type: "button" }, "Refresh"),
  toolbarEnd: null,
  urlPrefix: "inbox.",
  urlState: prefixUrlStateAdapter(windowLocationAdapter, "list."),
};
export const inMemory: UdcDataViewProps = { collection: "messages", urlState: "memory" };
// N11 (0.22.0): a list as tall as its rows inside a page that scrolls as a whole.
export const contentHeight: UdcDataViewProps = {
  collection: "locations",
  height: "content",
  maxRows: 10,
};
// N12 (0.22.0): a collection's table flowing in the page, and the footer flag on its own.
export const bareTable: UdcDataViewProps = {
  collection: "devices",
  chrome: "bare",
  pageSize: 10,
  onRowActivate: (r) => void r.__meta.id,
};
export const bareWithFooter: UdcDataViewProps = {
  collection: "devices",
  chrome: { preset: "bare", footer: true, bulkBar: true },
};
export const noFooter: UdcDataViewProps = { collection: "devices", chrome: { footer: false } };
// @ts-expect-error the height is "fill" or "content", not a number of px
export const badHeight: UdcDataViewProps = { collection: "x", height: 480 };

// The toolbar for a host (0.19.0, J1-J3): the count it hears, a slot after the search, the
// search's debounce. Each prop listed here, so renaming or retyping one fails.
export const hostCount: Equal<
  DataViewHostCount,
  // L7: `filtered` and `unfiltered_total` beside the two counts; N6: the paging mode in force.
  {
    total: number | null;
    loaded: number;
    filtered: boolean;
    unfiltered_total: number | null;
    mode: PagingMode;
  }
> = true;
export const hostToolbar: UdcDataViewProps = {
  collection: "tickets",
  chrome: { toolbar: false },
  onCount: (c: DataViewHostCount) => void c.loaded,
  toolbarAfterSearch: createElement("button", { type: "button" }, "Mine"),
  searchDebounceMs: 0,
};
export const hostToolbarProps: Equal<
  Pick<UdcDataViewProps, "onCount" | "toolbarAfterSearch" | "searchDebounceMs">,
  {
    onCount?: ((count: DataViewHostCount) => void) | undefined;
    toolbarAfterSearch?: ReactNode;
    searchDebounceMs?: number | undefined;
  }
> = true;
// @ts-expect-error the debounce is a number of ms, not a string
export const badDebounce: UdcDataViewProps = { collection: "x", searchDebounceMs: "300" };
// @ts-expect-error onCount hears `{ total, loaded }`, not the renderer's `RendererCount`
export const badOnCount: UdcDataViewProps = { collection: "x", onCount: (c: RendererCount) => c };

// The host's empty state (0.19.0, J9): its render prop with `{ filtered, clear }` and the host's
// `filtered` flag. Each listed, so renaming or retyping one fails.
export const emptyContextShape: Equal<
  DataViewEmptyStateContext,
  { filtered: boolean; clear: () => void }
> = true;
export const hostEmpty: UdcDataViewProps = {
  collection: "tickets",
  filter: { field: "assignee", op: "eq", value: "me" },
  filtered: true,
  emptyState: ({ filtered, clear }: DataViewEmptyStateContext) =>
    createElement("button", { type: "button", onClick: clear }, filtered ? "Start over" : "Add"),
};
export const hostEmptyProps: Equal<
  Pick<UdcDataViewProps, "emptyState" | "filtered">,
  {
    emptyState?: DataViewEmptyStateRender | undefined;
    filtered?: boolean | undefined;
  }
> = true;
// @ts-expect-error `filtered` is a boolean
export const badFiltered: UdcDataViewProps = { collection: "x", filtered: "yes" };
// @ts-expect-error `emptyState` is a render function, not a node
export const badEmptyState: UdcDataViewProps = { collection: "x", emptyState: "Nothing" };
export const fromHeadless = [headlessMemory(), headlessPrefix(createMemoryUrlStateAdapter(), "a.")];
// Hiding the table's columns (0.19.0, J4): the host's props, the menu's state and the exported
// menu. Each listed, so renaming or retyping one fails.
export const hiddenColumnsProps: Equal<
  Pick<
    UdcDataViewProps,
    "columnVisibility" | "hiddenColumns" | "onHiddenColumnsChange" | "onTableColumns"
  >,
  {
    columnVisibility?: ColumnVisibilityProp | undefined;
    hiddenColumns?: readonly string[] | undefined;
    onHiddenColumnsChange?: ((ids: string[]) => void) | undefined;
    onTableColumns?: ((columns: UdcTableColumns | null) => void) | undefined;
  }
> = true;
export const columnVisibilityShape: Equal<
  ColumnVisibilityProp,
  boolean | Partial<{ enabled: boolean; persist: "local" | "none" }>
> = true;
export const tableColumnsShape: Equal<
  UdcTableColumns,
  {
    enabled: boolean;
    hidingEnabled: boolean;
    orderEnabled: boolean;
    columns: UdcTableColumnItem[];
    hidden: string[];
    setHidden: (id: string, hidden: boolean) => void;
    showAll: () => void;
    move: (id: string, toIndex: number) => void;
    setOrder: (ids: readonly string[]) => void;
    reset: () => void;
    isDefault: boolean;
  }
> = true;
export const tableColumnItemShape: Equal<
  UdcTableColumnItem,
  {
    id: string;
    field: string;
    label: string;
    hidden: boolean;
    hideable: boolean;
    hiddenByDefault: boolean;
    pin: "left" | "right" | null;
    movable: boolean;
  }
> = true;
export const hostHides: UdcDataViewProps = {
  collection: "companies",
  columnVisibility: { persist: "none" },
  hiddenColumns: ["legal_form"],
  onHiddenColumnsChange: (ids: string[]) => ids.length,
  chrome: { columnsMenu: false },
  toolbarEnd: createElement(UdcColumnsMenu),
};
export const outsideMenu = (columns: UdcTableColumns | null) =>
  createElement(UdcColumnsMenu, { columns });
export const readColumns: () => UdcTableColumns | null = useUdcTableColumns;
// Q4: the columns menu's sortable list, on the table's entry of the registry.
export const columnsMenuListShape: Equal<
  ColumnsMenuListProps,
  { state: UdcTableColumns; renderItem: (column: UdcTableColumnItem) => ReactNode }
> = true;
export const sortableTable: RendererDefinition = {
  ...oldRenderer,
  name: "table",
  columnsMenuList: ColumnsMenuDndList,
};
export const sortableRegistry = createRendererRegistry(sortableTable);
// @ts-expect-error hiddenColumns is a list of column ids
export const badHidden: UdcDataViewProps = { collection: "x", hiddenColumns: "legal_form" };
export const badVisibility: UdcDataViewProps = {
  collection: "x",
  // @ts-expect-error persist is "local" or "none"
  columnVisibility: { persist: "server" },
};
// Ordering the table's columns (Q1-Q3): the settings prop, the controlled pair.
export const columnOrderProps: Equal<
  Pick<UdcDataViewProps, "columnOrdering" | "columnOrder" | "onColumnOrderChange">,
  {
    columnOrdering?: ColumnOrderingProp | undefined;
    columnOrder?: readonly string[] | undefined;
    onColumnOrderChange?: ((ids: string[]) => void) | undefined;
  }
> = true;
export const columnOrderingShape: Equal<
  ColumnOrderingProp,
  boolean | Partial<{ enabled: boolean; persist: "local" | "none" }>
> = true;
export const hostOrders: UdcDataViewProps = {
  collection: "companies",
  columnOrdering: { persist: "none" },
  columnOrder: ["industry", "city"],
  onColumnOrderChange: (ids: string[]) => ids.length,
};
export const badOrdering: UdcDataViewProps = {
  collection: "x",
  // @ts-expect-error `columnOrdering` holds the settings; the ids go to `columnOrder`
  columnOrdering: ["industry", "city"],
};
// @ts-expect-error a chrome preset is "full", "embedded" or "bare"
export const badChrome: UdcDataViewProps = { collection: "x", chrome: "minimal" };

// RendererProps exactly as 0.4.0 published it: a host renderer written against it still is a
// renderer of 0.5.0 (`selection` is optional).
type RendererProps040 = Omit<RendererProps, "selection">;
function List040({ data, onRowActivate }: RendererProps040) {
  return createElement("ol", { onClick: () => onRowActivate?.(data.rows[0] as Row) });
}
export const renderer040: RendererDefinition = {
  name: "r040",
  component: List040,
  icon: Inbox,
  labelKey: "TAB_R040",
  paging: true,
  editMode: false,
};

// Selection and bulk actions (README "Selection and bulk actions").
function SelectList({ data, selection }: RendererProps) {
  const items = data.rows.map((row) =>
    createElement("input", {
      key: row.__meta.id,
      type: "checkbox",
      checked: selection?.isSelected(row.__meta.id) ?? false,
      onChange: () => selection?.toggle(row.__meta.id, { range: false }),
    }),
  );
  return createElement("div", { "data-count": selection?.count ?? "all" }, items);
}
export const bulkHandlers: BulkActionHandlers = {
  archive: ({ ids, filter, exceptIds, rows, collection, clearSelection }) => {
    clearSelection();
    return [ids, filter, exceptIds, rows.length, collection];
  },
};
export const selectable: UdcDataViewProps = {
  collection: "messages",
  selectable: true,
  actions: bulkHandlers,
};
// @ts-expect-error a handler is a function of the action's context
export const badHandlers: BulkActionHandlers = { archive: "archive" };
export const selectionHooks = [useRowSelection, useUdcMutateMany, useUdcAction, SelectList];

// Row actions (README "Row actions").
function ActionList({ data, rowActions }: RendererProps) {
  const menu = useRowMenu();
  const items = data.rows.map((row) =>
    rowActions
      ? createElement(RowActionsControls, { key: row.__meta.id, row, rowActions, menu })
      : null,
  );
  return createElement("div", { "data-display": rowActions?.display ?? "none" }, items);
}
export function runFirst(actions: RowActions, row: Row): Promise<void> | undefined {
  const [first] = actions.eligible(row);
  return first ? actions.run(first, row) : undefined;
}
export const rowDefs = rowActionDefs({ row_actions: ["delete"], row_action_defs: undefined });
export const rowEligible = (row: Row) => eligibleRowActions(rowDefs, row).map((d) => d.kind);
export const menuKey = isRowMenuKey({
  key: ".",
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
});
export const rowHandlers: BulkActionHandlers = {
  archive: ({ row, ids }) => [row?.__meta.id, ids],
};
// @ts-expect-error `run` takes the def and the row
export const badRun = (actions: RowActions) => actions.run("archive");

export const used = [
  ActionList,
  ActiveList,
  RENDERERS,
  UdcDataView,
  UdcProvider,
  UdcReactRouterUrlState,
  defaultUiKit,
  Toaster,
];

// J14 (0.19.0): HoverCard and Command, standalone exports of ./ui (not UiKit members).
export const hoverCardProps: HoverCardProps = { openDelay: 200, closeDelay: 300 };
export const hoverCard = createElement(
  HoverCard,
  hoverCardProps,
  createElement(HoverCardTrigger, { asChild: true }, createElement("span", { tabIndex: 0 }, "Ada")),
  createElement(HoverCardContent, { side: "bottom" }, "Analyst"),
);
export const single: CommandProps = {
  label: "Owner",
  value: "ada",
  onValueChange: (v: string | null) => void v,
};
export const multi: CommandProps = {
  multiple: true,
  value: ["ada"],
  onValueChange: (v: string[]) => void v,
  keepOpen: true,
};
// @ts-expect-error multiple takes a list, not one key
export const multiWrong: CommandProps = { multiple: true, value: "ada" };
export const byPrefix: CommandFilter = (item, search) => item.text.startsWith(search);
export const itemProps: CommandItemProps = { value: "ada", keywords: ["analyst"], disabled: false };
export const commandParts = [
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandStatus,
  commandFilter,
  usePopoverClose,
];

// M11: the check mark at the end, Home / End left to the text, a status line under the list.
export const crmCommand: CommandProps = { checkPosition: "end", homeEnd: "input" };
// @ts-expect-error the mark stands at "start" or "end"
export const wrongSide: CommandProps = { checkPosition: "left" };
// @ts-expect-error Home / End go to the "list" or the "input"
export const wrongHomeEnd: CommandProps = { homeEnd: "caret" };
export const statusProps: CommandStatusProps = { children: "The first 20 of 140" };

// M12: Sheet, a modal panel at the side, standalone exports of ./ui (not UiKit members).
export const sheetSide: SheetSide = "left";
export const sheetContentProps: SheetContentProps = {
  side: "right",
  showCloseButton: false,
  closeLabel: "Zatvori",
  onOpenAutoFocus: (e: Event) => e.preventDefault(),
};
// @ts-expect-error a sheet stands at the "right" or the "left"
export const sheetWrongSide: SheetContentProps = { side: "top" };
export const sheet = createElement(
  Sheet,
  { open: true, onOpenChange: (o: boolean) => void o },
  createElement(SheetTrigger, null, "Open"),
  createElement(
    SheetContent,
    sheetContentProps,
    createElement(
      SheetHeader,
      null,
      createElement(SheetTitle, null, "Part"),
      createElement(SheetDescription, null, "Front axle"),
    ),
    createElement(SheetBody, null, "…"),
    createElement(SheetFooter, null, createElement(SheetClose, null, "Cancel")),
  ),
);

// M13: Progress and Stepper, standalone exports of ./ui; their types from the main entry too.
export const progressProps: ProgressProps = { value: 40, max: 120, "aria-label": "Import" };
export const progressIndeterminate: MainProgressProps = { value: null, "aria-labelledby": "t" };
// @ts-expect-error a progress value is a number
export const progressWrongValue: ProgressProps = { value: "40%" };
export const progress = createElement(Progress, progressProps);
export const importSteps: readonly MainStepperStep[] = [
  { id: "file", label: "File" },
  { id: "columns", label: "Columns", description: "Excel → parts", state: "error" },
  { id: "import", label: "Import", disabled: true },
];
export const stepperProps: StepperProps = {
  steps: importSteps,
  current: "columns",
  orientation: "vertical",
  onStepSelect: (id: string) => void id,
  "aria-label": "Import of parts",
};
// @ts-expect-error a step's only state of its own is "error"
export const stepWrongState: StepperStep = { id: "x", label: "X", state: "done" };
// @ts-expect-error a stepper stands "horizontal" or "vertical"
export const stepperWrongOrientation: StepperProps = { ...stepperProps, orientation: "row" };
export const stepper = createElement(Stepper, stepperProps);

// M14: FileDropzone, a standalone export of ./ui; its types from the main entry too.
export const dropzoneProps: FileDropzoneProps = {
  value: [] as readonly File[],
  onChange: (files: File[]) => void files,
  accept: ".xlsx,.xls",
  maxSize: 5 * 1024 * 1024,
  error: "The server could not read row 12.",
  onReject: (rejected: MainFileRejection[]) => void rejected.map((r) => r.reason),
  children: ({ dragOver, hint }) => (dragOver ? "Let go" : hint),
  "aria-label": "Parts file",
};
// @ts-expect-error a dropzone's value is a list of files, also when it takes one
export const dropzoneSingleValue: FileDropzoneProps = { ...dropzoneProps, value: null };
// @ts-expect-error the reasons are "type", "size" and "count"
export const dropzoneWrongReason: MainFileRejection = { file: new File([], "a"), reason: "big" };
export const dropzone = createElement(FileDropzone, dropzoneProps);
export const accepted: boolean = fileMatchesAccept(new File([], "a.xlsx"), ".xlsx");

// L10: the month grid inline, a slot of the kit; range mode is controlled to the half-picked step.
export const rangeCalendar: UiCalendarProps = {
  mode: "range",
  value: { from: "2026-12-08", to: null },
  onChange: (v) => void v?.to,
  months: 1,
  weekStartsOn: 1,
  footer: createElement("button", { type: "button" }, "Clear"),
};
export const singleCalendar = createElement(Calendar, {
  mode: "single",
  value: "2026-12-08",
  onChange: (v: string | null) => void v,
  month: "2026-12",
  onMonthChange: (m: string) => void m,
  isDayDisabled: (d: string) => d.endsWith("-25"),
});
// @ts-expect-error a single calendar's value is one day, not a range
export const calendarWrong: UiCalendarProps = {
  mode: "single",
  value: { from: null, to: null },
  onChange: () => {},
};
export const calendarSlot: UiKit["Calendar"] = Calendar;

// Search answered by the source (0.5.0): `search` on the list hooks, `listSearch` on a renderer.
export const allRowsWithSearch: Parameters<typeof useUdcAllRows>[0] = {
  collection: "mail",
  search: "invoice",
};
export const pagedWithSearch: Parameters<typeof useUdcCollection>[0] = {
  collection: "mail",
  mode: "pages",
  pageLimit: 50,
  search: "invoice",
};
// @ts-expect-error the search text is a string
export const notSearch: Parameters<typeof useUdcAllRows>[0] = { collection: "mail", search: 3 };

// The platform seams (0.12.0, experimental): what `@jsudc/react-native` builds on.
export const memoryStorage: UdcStorage = { get: () => null, set: () => {} };
setUdcStorage(memoryStorage);
setUdcStorage(null);
setUdcCanHover(false);
// @ts-expect-error a storage needs get and set
setUdcStorage({ get: () => null });
// The web's renderer entry keeps lucide-react's icon; a native one takes any icon type.
export const webIcon: Equal<RendererDefinition["icon"], LucideIcon> = true;
// The web-only props: the table's virtualize, columnResize, hiddenColumns, columnOrder (Q1), sortIndicator,
// defaultSort (P10),
// columnDividers, requiredMarkers, selectVisibility, selectControl (P5) and selectionLabels, the planner's host
// channel, the chart tab's view (M15), the height under `height="content"` (N11), the
// footer flag (N12) and the footer's placement (O2).
export const webProps: Equal<
  Omit<
    RendererProps,
    | "virtualize"
    | "columnResize"
    | "hiddenColumns"
    | "columnOrder"
    | "sortIndicator"
    | "defaultSort"
    | "columnDividers"
    | "requiredMarkers"
    | "selectVisibility"
    | "selectControl"
    | "selectionLabels"
    | "planner"
    | "chartView"
    | "onChartViewChange"
    | "height"
    | "maxRows"
    | "footer"
    | "footerPlacement"
  >,
  RendererPropsBase
> = true;
const nativeRenderer: RendererDefinitionBase<RendererPropsBase, { glyph: string }> = {
  name: "cards",
  component: () => null,
  icon: { glyph: "grid" },
  labelKey: "TAB_CARDS",
  paging: true,
  editMode: false,
};
export const nativeRegistry = headlessRegistry(nativeRenderer);
export const nativeTab: string = headlessResolveTab(nativeRegistry, "", ["cards"], "table");
export const glyph: string | undefined = nativeRegistry.cards?.icon.glyph;
export const viewOpts: Parameters<typeof useDataViewState>[2] = { defaultRenderer: "cards" };
// The i18n subpath.
export const locale: Locale = LOCALES[0];
export const t = makeT(locale, mergeMessages(TRANSLATIONS, { APP: { X: { en: "x" } } }));
export const i18nUsed = [UdcI18nProvider, useI18n, schemaLabelTerms, tableSection, intlLocaleOf];

// The logic lifted into headless (React Native 2/19, experimental): helpers, the filter words,
// the action executor and the data view's model, with no web type in their signatures.
export const lifted = [editorKind, pageWindow, layoutColumnWidths, defaultChipLabel, iconNameOf];
export const words: FilterWordToken[] = filterWordTokens(treeToDraft(null, []), {
  words: { fields: [], name: (f: string) => f },
  t: (_s: string, term: string) => term,
  intlLocale: "en",
  top: true,
});
export const links: UdcLinks = { href: () => null, navigate: () => {} };
export const href: string | null = filterHref(links, "mail", { and: [] });
export const askNever: ActionConfirm = async () => false;
export const notifyNothing: ActionNotify = () => {};
export const executor: typeof useActionExecutor = useActionExecutor;
// The model's props are UdcDataView's, without the markup; a native entry type passes.
export const modelProps: DataViewModelProps<RendererDefinitionBase<RendererPropsBase, string>> = {
  collection: "mail",
  filterMatchCount: true,
};
export const webModelProps: DataViewModelProps = { collection: "mail" } satisfies UdcDataViewProps;
export type ModelResult = DataViewModel;
// The renderer's channel and the host's `onCount` have two names in the model's result.
// J9: the model's two flags and the context a view provides around its renderer.
export const modelEmpty: Equal<
  Pick<DataViewModel, "filtered" | "userFiltered" | "emptyContext">,
  { filtered: boolean; userFiltered: boolean; emptyContext: DataViewEmptyValue }
> = true;
export const modelCounts: Equal<
  Pick<DataViewModel, "onRendererCount" | "searchDebounceMs" | "searchLabel">,
  {
    onRendererCount: (value: SetStateAction<RendererCount | null>) => void;
    searchDebounceMs: number;
    searchLabel: string;
  }
> = true;
export const modelOptions: Parameters<typeof useDataViewModel>[0] = {
  collection: "mail",
  t: (_s, term) => term,
  tMaybe: () => null,
  locale: "en",
  intlLocale: "en",
  hasIcon: () => false,
  confirm: askNever,
  notify: notifyNothing,
};
// @ts-expect-error the model needs the platform's words
export const noWords: Parameters<typeof useDataViewModel>[0] = { collection: "mail" };
// The planner's Day over a range of days: the host's range and its handler, a card's
// day, the limit, the URL's `to`.
export const dayRange: PlannerDayRange = { from: "2026-12-08", to: "2026-12-12" };
export const rangeHost: PlannerEntryHostOptions = {
  dayRange,
  onDayRangeChange: (r: PlannerDayRange) => void r.to,
};
export const cardDay: Equal<PlannerCardContext["day"], PlannerCardDay | null> = true;
export const cardDayShape: Equal<PlannerCardDay, { day: string; index: number; of: number }> = true;
export const rangeMax: number = PLANNER_DAY_RANGE_MAX;
export const toParam: string = PLANNER_TO_PARAM;
export const rangeDays: number = plannerDayWindow(
  { y: 2026, m: 12, d: 8 },
  { y: 2026, m: 12, d: 12 },
  5,
).days;
export const rangeTitle: string = formatPlannerDayRange(
  { y: 2026, m: 12, d: 8 },
  { y: 2026, m: 12, d: 12 },
  "en",
);
// The planner's hideEmptyRows: the host's flag, the model's filter (frozen during a drag) and
// the groups with no row left.
export const hideHost: PlannerEntryHostOptions = {
  rows: [{ value: 1, label: "Ana" }],
  hideEmptyRows: true,
};
export const hideFlag: Equal<PlannerEntryHostOptions["hideEmptyRows"], boolean | undefined> = true;
const someRows: PlannerRow[] = [{ key: "1", value: "1", raw: 1, label: "Ana" }];
export const filledRows: PlannerRow[] = plannerFilledRows(someRows, new Map([["1", [1]]]));
export const frozenRows: PlannerRow[] = plannerFilledRows(someRows, new Map(), new Set(["1"]));
export const hiddenGroups: PlannerPanel[] = plannerPanels(filledRows, [], {
  hideEmptyGroups: true,
});
// The planner's renderCardActions: the host's controls under a card, given the card's context.
export const actionsHost: PlannerEntryHostOptions = {
  renderCardActions: (_row: Row, ctx: PlannerCardContext) =>
    ctx.placement === "unplaced" ? ctx.title : null,
};
export const actionsFn: Equal<
  PlannerEntryHostOptions["renderCardActions"],
  ((row: Row, ctx: PlannerCardContext) => ReactNode) | undefined
> = true;
// The kanban's host (0.19.0, J11 + J12): where a card waits while `beforeMove` is pending, and
// `canDrop`'s third answer. Each listed, so renaming or retyping one fails.
export const pendingMoveShape: Equal<KanbanPendingMove, "origin" | "target"> = true;
export const pendingMoveProp: Equal<
  KanbanHostOptions["pendingMove"],
  KanbanPendingMove | undefined
> = true;
export const dropAnswerShape: Equal<KanbanDropAnswer, boolean | "warn"> = true;
export const canDropShape: Equal<
  KanbanHostOptions["canDrop"],
  ((row: Row, target: { bucket: string; lane: string | null }) => KanbanDropAnswer) | undefined
> = true;
export const kanbanWaits: KanbanHostOptions = {
  beforeMove: async (move) => move.patch,
  pendingMove: "origin",
  canDrop: (_row, { bucket }) => (bucket === "won" ? "warn" : bucket !== "lost"),
};
// @ts-expect-error pendingMove is "origin" or "target"
export const badPending: KanbanHostOptions = { pendingMove: "source" };
// @ts-expect-error canDrop answers a boolean or "warn"
export const badDrop: KanbanHostOptions = { canDrop: () => "maybe" };

// The planner's unplaced column off for a render (the host's `false`, never `true`) and on the
// start side (core's `unplaced.side`, always present once parsed).
export const unplacedOff: PlannerEntryHostOptions = { unplaced: false };
export const unplacedFlag: Equal<PlannerEntryHostOptions["unplaced"], false | undefined> = true;
export const unplacedSide: Equal<PlannerUnplacedSide, "start" | "end"> = true;
export const unplacedParsedSide: Equal<PlannerUnplaced["side"], PlannerUnplacedSide> = true;
// R1: the host's panel under the grid, and what its content is told.
export const plannerDock: PlannerDockOptions = {
  render: (ctx: PlannerDockContext) => (ctx.folded || ctx.narrow ? null : "Unplanned"),
  size: 0.4,
  defaultSize: 0.4,
  onSizeChange: (size: number) => void size.toFixed(2),
  minGrid: 224,
  minSize: 88,
  folded: false,
  onFoldedChange: (folded: boolean) => void folded,
};
export const dockHost: PlannerHostOptions = { dock: plannerDock };
// R2-R4: a host's elements in the drag, "Move to…" from the host and onto nobody.
declare const someHostRow: Row;
export const hostSource: PlannerDraggableArgs = {
  collection: "work_orders",
  row: someHostRow,
  disabled: false,
  preview: () => "Carried",
};
export const hostTarget: PlannerDropTargetArgs = { collection: "work_orders", disabled: true };
export const openMoveTo = (handle: PlannerHandle) => handle.openMoveTo(someHostRow);
export const moveToNobody: PlannerHostOptions = {
  unplaced: false,
  moveToUnplaced: { label: "Unassigned" },
};
// R6: a payload that is no row of the planner it lands on: its sources, its receiver.
export const payloadSource: PlannerPayloadDraggableArgs = {
  payload: { visit: 7 },
  to: ["work_orders"],
  preview: () => "Carried",
};
export const payloadHost: PlannerHostOptions = {
  canDropOutside: (payload: unknown, { rowHead }) => payload !== null && !rowHead,
  onOutsideDrop: async (_payload, { rowValue, day }) => void `${rowValue} ${day}`,
  dragPayload: (row) => (row.done ? undefined : { visit: row.__meta.id }),
  rowDragPayload: (plannerRow) => plannerRow.value ?? undefined,
  renderDragPayload: () => "Carried",
  onPayloadMenu: (payload) => void payload,
};
export const openDropTo = (handle: PlannerHandle) =>
  handle.openDropTo({ visit: 7 }, { title: "Visit 7" });
// @ts-expect-error a row, or a payload: not both
export const bothSources: PlannerDraggableArgs = { ...hostSource, payload: 1 };
// R7: planners linked to one strip, a follower without a head.
export const linkedPlanners: (props: UdcPlannerLinkProps) => ReactNode = UdcPlannerLink;
export const headless: PlannerHostOptions = { head: false, toolbar: false };
// R5: a drop on a row's head. `day` stays a string (`""`: the item has none).
export const rowHeadDrop: PlannerHostOptions = {
  rowHeadDrop: true,
  canDrop: (_row, { rowHead, day }) => !rowHead || day.length > 0,
  beforeChange: ({ rowHead, day, patch }) => (rowHead && day === "" ? "handled" : patch),
};
// R8: the row heads' width, controlled, with its handle; `above` may be left out.
export const rowHeadResize: PlannerRowHeadResize = { min: 140, max: 420, minDays: 480 };
export const rowHeadHost: PlannerHostOptions = {
  rowHeadWidth: 220,
  onRowHeadWidthChange: (px: number) => void px.toFixed(0),
  rowHeadResize: { ...rowHeadResize, above: 900 },
};
// R9: the corner as a host slot, the row heads scrolled on their own.
export const cornerHost: PlannerHostOptions = {
  rowHeadScroll: true,
  renderCorner: ({ narrow, preset }: PlannerCornerContext) =>
    narrow ? null : preset === "weeks" ? "Town" : "Day",
};
// R10: a day of one row; what `barProps` returns may be returned here too.
export const cellHost: PlannerHostOptions = {
  pan: false,
  cellProps: (day, row, { preset, today, weekend, off }: PlannerCellContext) =>
    today || weekend || off
      ? { className: preset, title: `${row.label} ${day}`, "data-away": "yes" }
      : undefined,
};
export const cellBox: PlannerCellProps = { className: "x" } satisfies PlannerBoxProps;
// @ts-expect-error a cell's attributes, not its handlers
export const cellHandler: PlannerCellProps = { onClick: () => {} };
// R11: the days in sight, `null` while there are none.
export const weekLabel = ({ visible, atToday }: PlannerView): string =>
  visible ? `${visible.week}/${visible.year} ${visible.from}..${visible.to} ${atToday}` : "";
export const visibleType: Equal<PlannerView["visible"], PlannerVisibleDays | null> = true;
// @ts-expect-error a dock draws something
export const emptyDock: PlannerDockOptions = {};

// The Week's focus range (the host's day filter): a `PlannerDayRange`, and its headless pieces.
export const focusHost: PlannerEntryHostOptions = { focusRange: dayRange };
export const focusRangeType: Equal<
  PlannerEntryHostOptions["focusRange"],
  PlannerDayRange | undefined
> = true;
export const focusDays: PlannerFocusDays | null = plannerFocusDays(dayRange);
export const focusMax: number = PLANNER_FOCUS_MAX_WEEKS;
export const focusGrow = focusDays
  ? plannerFocusExtent({ first: focusDays.first, days: 28 }, focusDays)
  : "far";
export const focusGrowType: Equal<typeof focusGrow, { before: number; after: number } | "far"> =
  true;
export const focusHas: boolean = focusDays ? inFocus(focusDays, focusDays.first) : false;
