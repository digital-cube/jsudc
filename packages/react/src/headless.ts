// @jsudc/react/headless: the hooks and models with no markup, for a host that draws its own
// renderer (Material, Ant, plain HTML) on the same data, filters and URL state. No JSX, no
// CSS and no renderer peer is reachable from here (test/entries.test.ts walks the imports):
// it needs only `react`, `@tanstack/react-query` and `@jsudc/core`.

// Row selection (ids, or all that match except some) and what runs a bulk action (0.5.0).
export * from "./actions/bulk.js";
// The actions one row offers (`row_action_defs` / `row_actions`, filtered by `when`) (0.5.0).
export * from "./actions/row.js";
// Can the device hover: what turns the `hover` row actions display into `menu` on touch (0.8.1).
export * from "./actions/useCanHover.js";
// The calendar's host channel: `CalendarHostOptions` (the data view's `calendar` prop), `beforeChange`.
export * from "./calendar/host.js";
export * from "./calendar/legend.js";
// Each renderer's model and state hook.
export * from "./calendar/model.js";
export * from "./calendar/useCalendarUrl.js";
export * from "./cards/cardModel.js";
export * from "./cells/registry.js";
export * from "./chart/model.js";
export * from "./chart/useChartWindow.js";
export * from "./chart/window.js";
// The data view's state: tab, search, chips, filter tree, sort, paging, in the URL.
export * from "./data-view/compose.js";
// L7: the host's `renderCount`, as the web data view hands it to a renderer's footer.
export * from "./data-view/countContext.js";
// J9: the host's empty state (`emptyState`, `filtered`), as the data view hands it to `EmptyState`.
export * from "./data-view/emptyState.js";
export * from "./data-view/folder.js";
// N11: `UdcDataView height="content"` / `maxRows`, the arithmetic of the table's capped scroller.
export * from "./data-view/height.js";
export * from "./data-view/liveView.js";
// 0.22.0: the view's `chrome.pager`, as the web data view hands it to the pager.
export * from "./data-view/pagerContext.js";
export * from "./data-view/urlState.js";
export * from "./data-view/useDataViewState.js";
// The date picker's month model (J7): weeks, week start, min / max, keyboard moves, a range.
export * from "./datepicker/model.js";
// A card's tags (scalar or array, coloured by `tags_color: field`) and its body icon's warning.
export * from "./kanban/cardIcon.js";
export * from "./kanban/cardTags.js";
// The kanban's host channel: `KanbanHostOptions` (the data view's `kanban` prop), `beforeMove`.
export * from "./kanban/host.js";
// The lanes board's model (lanes, cells, the drop in a cell, the multi-value rule).
export * from "./kanban/lanes/fold.js";
export * from "./kanban/lanes/model.js";
export * from "./kanban/model.js";
export * from "./kanban/persist.js";
export * from "./kanban/useKanbanBoard.js";
// A date range: `formatRange` where the runtime has it, a fallback where it does not (Hermes).
export { formatDateRange, formatRangeFallback, RANGE_SEPARATOR } from "./lib/intlRange.js";
// Where preferences are kept (paging mode, tree expand, time zone, theme, locale): `localStorage`
// unless a host replaces it, e.g. on React Native.
export { getUdcStorage, setUdcStorage, type UdcStorage } from "./lib/storage.js";
export * from "./lookup/label.js";
export * from "./lookup/options.js";
export * from "./lookup/useUdcLookup.js";
export * from "./map/model.js";
// The planner renderer's pure half (J8b): the window and its filter, the runs of days by month
// and ISO week, rows from a field or the host, groups, the packing of bars onto lines, the patch
// a drop writes; and its host channel (`PlannerHostOptions`, `beforeChange`).
export * from "./planner/host.js";
export * from "./planner/model.js";
// The scroll frame's controller (J8a): one sideways position for a head and panels of rows,
// where it opens, a reset, mouse panning and the edge auto-scroll of a drag (the styled frame is
// `@jsudc/react/planner`).
export * from "./planner/scrollController.js";
export * from "./planner/useScrollFrame.js";
// Which renderer draws a tab (the registry holds components, but this module imports none). The
// platform-neutral forms: generic in the renderer's props and icon, so no web type (no
// lucide-react) is reached; the root entry has them typed with the web's `RendererDefinition`.
export * from "./renderers/base.js";
export * from "./renderers/context.js";
export * from "./renderers/registry.js";
// Row activation and keyboard movement over a list of rows.
export * from "./rows/useRowActivation.js";
export * from "./rows/useRowSelection.js";
export * from "./table/format.js";
export * from "./table/style.js";
export * from "./table/transforms.js";
// Long lists (0.5.0): the arithmetic of the table's row window, for a host renderer.
export * from "./table/useRowWindow.js";
// The host's clock ("now" for today, the now line, ages, overdue): `Date.now()` without one.
export * from "./time/clock.js";
// Time zones: the display zone preference and the zoned formatting.
export * from "./time/timezone.js";
export * from "./time/zoned.js";
export * from "./tree/expand.js";
// The tree's drop plan shares its names with the kanban's: prefixed here.
export {
  type BuiltTree,
  buildTree,
  canDrop,
  type DropPlan as TreeDropPlan,
  type DropTarget,
  dropId,
  dropParent,
  findMatchRanges,
  highlightParts,
  i18nKey,
  idOf,
  lazyChildrenQuery,
  lazyRootsQuery,
  numberOf,
  parentLookup,
  parentOf,
  parseDropId,
  planDrop as planTreeDrop,
  REPLY_AUTHOR,
  reparentRequest,
  replyRow,
  rootCondition,
  searchExpansion,
  siblingsQuery,
  sortSiblings,
} from "./tree/model.js";
// The client context and the hooks over @jsudc/core's client.
export {
  UdcChangeFeed,
  type UdcChangeFeedOptions,
  type UdcChangeFeedStatus,
} from "./udc/changeFeed.js";
export {
  UdcChangeFeedContext,
  type UdcChangesResult,
  type UseUdcChangesOptions,
  useUdcChangeFeed,
  useUdcChanges,
} from "./udc/changes.js";
export * from "./udc/client.js";
export * from "./udc/fieldValues.js";
export * from "./udc/hooks.js";
export * from "./udc/keys.js";
export * from "./url-state/adapter.js";
export * from "./url-state/adapters.js";
export * from "./url-state/UrlState.js";

// ---------------------------------------------------------------------------------------------
// React Native 2/19 (spec 2026-11-30 §6.2): the logic the web components held, lifted out so a
// host without a DOM draws on the same code.

// The action executor: a bulk or row action run with injected `confirm` and `notify`, and the
// row actions a renderer gets over it.
export * from "./actions/executor.js";
// The calendar's prefill from the filter, the chart's preset label, a `busy` refusal's words,
// the tree's optimistic moves.
export * from "./calendar/prefill.js";
export * from "./chart/presetLabel.js";
// A chip's default label; a fetched copy's age and TTL; a file's URL.
export * from "./data-view/chipLabel.js";
// The data view's composition as data: everything `UdcDataView` computes before it draws, and
// its frame flags resolved against their preset.
export * from "./data-view/chrome.js";
export * from "./data-view/files.js";
// The filter builder: the draft model of pull request #10, as it is; the text mode's message.
export * from "./data-view/filterDraft.js";
export * from "./data-view/filterTextMessage.js";
// The words of a draft as tokens (the "Reads as" sentence and the pills) and the debounced
// "4 of 12 rows match" request.
export * from "./data-view/filterWords.js";
export * from "./data-view/freshnessText.js";
export * from "./data-view/useDataViewModel.js";
// Icon names: `lucide:<name>` → a name, and a registry looked up by name.
export * from "./icons/names.js";
// The translator the helpers and hooks below take (`useI18n().t` on the web).
export type { Translate } from "./lib/translate.js";
export * from "./lookup/linkModel.js";
// Lookups without their JSX: the batch, a value's labels, links between collections.
export {
  type BatchEntry,
  batchCovers,
  type LookupBatch,
  LookupBatchContext,
  useLookupBatch,
  useLookupBatchContext,
} from "./lookup/lookupBatch.js";
export * from "./lookup/lookupRows.js";
// The schema editor's form helpers (each platform draws its own form over them).
export * from "./schema-editor/fieldForm.js";
// Column sizing against a pane: the arithmetic (not `usePaneWidth`, which measures a DOM node).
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
  visibleColumns,
} from "./table/columnLayout.js";
// Q1: a person's column order: the settings, the rule for a kept order, the order kept.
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
} from "./table/columnOrder.js";
// Resizing columns by hand: the settings, the bounds, the kept widths (the handle is the table's).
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
} from "./table/columnResize.js";
// J4: hiding columns at run time: the settings, the kept choices, the ids hidden now.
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
} from "./table/columnVisibility.js";
// Cell editing: which editor, what it shows, what it commits, a field's validation message.
export * from "./table/editing.js";
// The pager's page window; the sparkline's and the heading glyph's arithmetic.
export * from "./table/pageWindow.js";
export * from "./table/spark.js";
// The table header's options (J3): the sort icon at rest, the column dividers.
export {
  DEFAULT_TABLE_HEADER,
  resolveTableHeader,
  type SortIndicatorMode,
  type TableHeaderOptions,
} from "./table/tableHeader.js";
export * from "./tree/moves.js";
export * from "./udc/busyMessage.js";
