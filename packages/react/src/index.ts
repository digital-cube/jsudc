// @jsudc/react: the public surface. The data view, the providers and the renderer registry;
// the stylesheet is `@jsudc/react/styles.css` (its variables alone: `@jsudc/react/tokens.css`).
// The renderers are subpaths (`@jsudc/react/table`, `/cards`, `/kanban`, `/calendar`, `/tree`,
// `/map`, `/chart`; all of them: `@jsudc/react/all`), so this entry imports none of them and
// none of their peers. Hooks and models without markup: `@jsudc/react/headless`. The UI
// primitives (Radix + Tailwind) and the default kit: `@jsudc/react/ui`.

export {
  type BulkActionContext,
  type BulkActionHandler,
  type BulkActionHandlers,
  type BulkActionPlan,
  bulkActionEligible,
  MATCH_ALL,
  planBulkAction,
  selectionTarget,
  UdcActionsProvider,
  type UdcActionsProviderProps,
  useBulkActionHandlers,
} from "./actions/bulk.js";
export {
  RowActionsControls,
  type RowActionsControlsProps,
  type RowMenuState,
  type RowMenuVia,
  rowActionsColumnWidth,
  rowMenuHandlers,
  useRowMenu,
} from "./actions/RowActionsMenu.js";
// Row actions (0.5.0): what a row offers and how it runs (also in `@jsudc/react/headless`),
// and the buttons and menu the table and the cards draw them with.
export {
  DEFAULT_ROW_ACTIONS_MAX,
  eligibleRowActions,
  isRowMenuKey,
  type RowActionSplit,
  type RowActions,
  type RowActionsDisplay,
  type RowMenuKeyEvent,
  rowActionDefs,
  rowActionPlacement,
  rowActionsDisplay,
  rowActionsMax,
  splitRowActions,
} from "./actions/row.js";
// Can the device hover: `hover` draws as `menu` on touch (0.8.1; also in headless).
export {
  effectiveRowActionsDisplay,
  setUdcCanHover,
  useCanHover,
} from "./actions/useCanHover.js";
// The calendar's host channel, `UdcDataView calendar` (also in `@jsudc/react/headless`).
export type {
  CalendarChange,
  CalendarChangeAnswer,
  CalendarChangeKind,
  CalendarHostOptions,
  MinuteRange,
} from "./calendar/host.js";
// Custom cells: components a column's `render` names, registered like the renderers.
export {
  type CellComponent,
  type CellDefinition,
  type CellProps,
  type CellRegistry,
  cellComponent,
  createCellRegistry,
  mergeCellRegistries,
  UdcCellsProvider,
  type UdcCellsProviderProps,
  useCellRegistry,
} from "./cells/registry.js";
// The date pickers (J7): `DatePicker` and `DateRangePicker` of the default kit, and the month grid
// they draw, `Calendar` (L10) (also in `@jsudc/react/ui`, and slots of `UiKit`); their month model
// is in `@jsudc/react/headless`.
export { Calendar } from "./components/ui/calendar.js";
export { DatePicker, DateRangePicker } from "./components/ui/date-picker.js";
// The standalone FileDropzone (M14): its types here, the component in `@jsudc/react/ui`.
export type {
  FileDropzoneProps,
  FileDropzoneRenderState,
  FileDropzoneState,
  FileRejection,
  FileRejectReason,
} from "./components/ui/file-dropzone.js";
// The standalone Progress and Stepper (M13): their types here, the components themselves in
// `@jsudc/react/ui` (type-only, so the main entry does not ship them).
export type { ProgressProps, ProgressState } from "./components/ui/progress.js";
export type {
  StepperOrientation,
  StepperProps,
  StepperStep,
  StepperStepState,
} from "./components/ui/stepper.js";
// L7: the host's `renderCount` for a renderer's footer (also in headless).
export {
  DataViewCountContext,
  type DataViewCountValue,
  useDataViewCountNode,
} from "./data-view/countContext.js";
// J9 (0.19.0): the host's empty state, `UdcDataView emptyState` / `filtered` (also in headless).
export {
  DataViewEmptyContext,
  type DataViewEmptyStateContext,
  type DataViewEmptyStateRender,
  type DataViewEmptyValue,
  resolveEmptyState,
  useDataViewEmpty,
} from "./data-view/emptyState.js";
// N11 (0.22.0): `height="content"` / `maxRows` (also in headless).
export {
  type ContentMetrics,
  contentMaxHeight,
  contentSkeletonRows,
  type DataViewHeight,
  resolveMaxRows,
} from "./data-view/height.js";
export { LiveIndicator } from "./data-view/LiveIndicator.js";
// Which headers offer a sort (0.6.0): `describe.sortable` and a column's `sortable: false`.
export { columnSortable, sourceSortable } from "./data-view/liveView.js";
// 0.22.0 (N2–N5): `chrome.pager`, resolved, for the pager a renderer draws (also in headless).
export { DataViewPagerContext, useDataViewPagerOptions } from "./data-view/pagerContext.js";
// One collection: the tabs its view declares, each drawn by a registered renderer.
export {
  type DataViewHostCount,
  type ResolvedDataViewChrome,
  type ResolvedPagerOptions,
  resolveChrome,
  resolvePagerOptions,
  UdcDataView,
  type UdcDataViewChrome,
  type UdcDataViewChromePreset,
  type UdcDataViewFooterPlacement,
  type UdcDataViewPagingTogglePlacement,
  type UdcDataViewProps,
  type UdcDataViewToolbarPlacement,
  type UdcPagerOptions,
  type UdcPagingToggleIcons,
} from "./data-view/UdcDataView.js";
export type { DateRange, Weekday } from "./datepicker/model.js";
// Strings: the provider, the library dictionary and the helpers over it.
export {
  formatMessage,
  type I18nDatePatterns,
  INTL_LOCALE,
  type IntlLocales,
  intlLocaleOf,
  isLocale,
  LOCALE_STORAGE_KEY,
  lookup,
  lookupMessage,
  type Messages,
  makeT,
  mergeMessages,
  messageLocales,
  type Overlay,
  pluralCategory,
  schemaLabelTerms,
  tableSection,
  UdcI18nProvider,
  type UdcI18nProviderProps,
  useDatePatterns,
  useI18n,
  type Vars,
} from "./i18n/i18n.js";
export {
  type BuiltinLocale,
  LOCALES,
  type Locale,
  type Message,
  type PluralCategory,
  type PluralMessage,
  type Term,
  TRANSLATIONS,
  type Translations,
} from "./i18n/translations.js";
export { type DateFormat, useDateFormat } from "./i18n/useDateFormat.js";
// Icons, theme, helpers, renderer registry and types, the time zone.
export { LUCIDE_ICONS } from "./icons/lucide.generated.js";
// The host's icons (`UdcProvider icons`): names `resolveIcon` and the action buttons know first.
export {
  bareIconName,
  type IconRegistry,
  mergeIconRegistries,
  registeredIcon,
  UdcIconsProvider,
  type UdcIconsProviderProps,
  useIconRegistry,
} from "./icons/registry.js";
export { FALLBACK_ICON, resolveIcon } from "./icons/resolve.js";
// The kanban's host channel, `UdcDataView kanban` (also in `@jsudc/react/headless`).
export type {
  KanbanBucketActions,
  KanbanCardBodyContext,
  KanbanCardMenuContext,
  KanbanColumnsProp,
  KanbanDropAnswer,
  KanbanDropTarget,
  KanbanFolded,
  KanbanHostOptions,
  KanbanLaneSpec,
  KanbanLanesProp,
  KanbanMove,
  KanbanMoveAnswer,
  KanbanPendingMove,
} from "./kanban/host.js";
export { UDC_SCOPE_CLASS } from "./lib/scope.js";
// Where preferences are kept: `localStorage` unless a host replaces it.
export { getUdcStorage, setUdcStorage, type UdcStorage } from "./lib/storage.js";
export { THEME_STORAGE_KEY, type Theme, ThemeProvider, useTheme } from "./lib/theme.js";
export { cn, humanize, storage } from "./lib/utils.js";
export {
  type BatchEntry,
  batchCovers,
  type LookupBatch,
  UdcLookupBatch,
  useLookupBatch,
  useLookupBatchContext,
} from "./lookup/batch.js";
export { LookupCombobox } from "./lookup/LookupCombobox.js";
export { LookupSelectChip } from "./lookup/LookupSelectChip.js";
export { LookupValue, useLookupLabels, useLookupRows } from "./lookup/LookupValue.js";
export { lookupColor, lookupExtras, lookupLabel } from "./lookup/label.js";
export {
  defaultUdcLinks,
  filterHref,
  followLink,
  type UdcLinks,
  UdcLinksProvider,
  useUdcLinks,
} from "./lookup/links.js";
export {
  LOOKUP_OPTIONS_LIMIT,
  type LookupOption,
  type LookupOptionsResult,
  optionsFilter,
  useLookupOptions,
} from "./lookup/options.js";
export {
  asLookup,
  fetchLookupRows,
  keyString,
  type LookupRequest,
  type LookupRows,
  lookupKeys,
  lookupQuery,
  type UdcLookupResult,
  useUdcLookup,
  useUdcLookups,
  valueKeys,
} from "./lookup/useUdcLookup.js";
export { resolveTab } from "./renderers/registry.js";
export {
  type FolderNav,
  isFolderRow,
  type RendererCount,
  type RendererDefinition,
  type RendererDefinitionBase,
  type RendererEntry,
  type RendererEntryBase,
  type RendererNames,
  type RendererProps,
  type RendererPropsBase,
  type RendererRegistry,
} from "./renderers/types.js";
// The renderer registry, typed with the web's definitions (the generic forms are in headless).
export {
  createRendererRegistry,
  type RendererTab,
  rendererEntry,
  rendererTabs,
  UdcRenderersProvider,
  type UdcRenderersProviderProps,
  useRendererRegistry,
} from "./renderers/web.js";
// Row activation and keyboard movement, for a host renderer (also in `@jsudc/react/headless`).
export {
  NO_ROW_ACTIVATE,
  ownsKeys,
  type RowActivation,
  type RowActivationProps,
  type RowActivationRowProps,
  rowActivationEnabled,
  type UseRowActivationOptions,
  useRowActivation,
} from "./rows/useRowActivation.js";
// Row selection and bulk actions (0.5.0; also in `@jsudc/react/headless`).
export {
  EMPTY_SELECTION,
  pageSelectionState,
  type RowSelectControl,
  type RowSelection,
  type RowSelectionLabels,
  type RowSelectionState,
  type RowSelectVisibility,
  selectAllMatching,
  selectionCount,
  selectionHas,
  selectionIsEmpty,
  selectRange,
  setPageSelection,
  toggleSelection,
  type UseRowSelectionOptions,
  useRowSelection,
} from "./rows/useRowSelection.js";
// J4: hiding the table's columns at run time: the menu, its state, `UdcDataView`'s `columnVisibility`.
export { UdcColumnsMenu, type UdcColumnsMenuProps } from "./table/ColumnsMenu.js";
// Q1: a person's order of the table's columns: `UdcDataView`'s `columnOrdering`.
export {
  type ColumnOrderingOptions,
  type ColumnOrderingProp,
  DEFAULT_COLUMN_ORDERING,
  resolveTableColumnOrdering,
} from "./table/columnOrder.js";
// Resizing columns by hand: the options of `UdcDataView`'s `columnResize` (also in headless).
export {
  type ColumnResizeOptions,
  type ColumnResizeProp,
  DEFAULT_COLUMN_RESIZE,
  resolveTableResize,
} from "./table/columnResize.js";
export type { ColumnsMenuListProps } from "./table/columnsMenuList.js";
export {
  type ColumnVisibilityOptions,
  type ColumnVisibilityProp,
  DEFAULT_COLUMN_VISIBILITY,
  resolveTableColumnVisibility,
  type UdcTableColumnItem,
  type UdcTableColumns,
  useUdcTableColumns,
} from "./table/columnVisibility.js";
export { EmptyState, ErrorState, NoRendererState } from "./table/states.js";
// The table header's options (J3): `UdcDataView`'s `sortIndicator` / `columnDividers`.
export {
  DEFAULT_TABLE_HEADER,
  resolveTableHeader,
  type SortIndicatorMode,
  type TableHeaderOptions,
} from "./table/tableHeader.js";
// Long lists (0.5.0): the table's row window, its options (also in `@jsudc/react/headless`).
export {
  DEFAULT_VIRTUAL_OVERSCAN,
  DEFAULT_VIRTUAL_THRESHOLD,
  resolveVirtualization,
  type TableVirtualization,
  type TableVirtualizeProp,
  virtualizationApplies,
} from "./table/useRowWindow.js";
export { UdcClockProvider, type UdcNow, useUdcClock, useUdcNow } from "./time/clock.js";
export {
  BROWSER_TZ,
  COMMON_ZONES,
  TimezoneProvider,
  type TimezoneProviderProps,
  type TimezoneState,
  TZ_STORAGE_KEY,
  useTimezone,
} from "./time/timezone.js";
export {
  allZones,
  browserZone,
  isValidZone,
  offsetLabel,
  offsetMinutes,
  zoneCity,
} from "./time/zoned.js";
export { i18nKey } from "./tree/model.js";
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
export {
  type UdcFieldValue,
  type UdcFieldValuesResult,
  type UseUdcFieldValuesArgs,
  useUdcFieldValues,
} from "./udc/fieldValues.js";
// The hooks over @jsudc/core's client, the client context and the TanStack Query client.
export {
  ALL_ROWS_MAX,
  applyToListRows,
  callAction,
  type FetchAllRowsArgs,
  fetchAllRows,
  freshnessOf,
  mutateManyTouches,
  pageOffset,
  patchRowInList,
  pollInterval,
  type UdcAllRowsResult,
  type UdcCollectionResult,
  type UdcMutateManyVars,
  type UdcMutateVars,
  type UseUdcActionOptions,
  type UseUdcAllRowsArgs,
  type UseUdcCollectionArgs,
  useUdcAction,
  useUdcAllRows,
  useUdcCollection,
  useUdcCollections,
  useUdcDescribe,
  useUdcMutate,
  useUdcMutateMany,
  useUdcSchema,
  useUdcSource,
} from "./udc/hooks.js";
export {
  type FieldValuesKeyParams,
  type ListKeyParams,
  type PagingMode,
  udcKeys,
} from "./udc/keys.js";
export {
  createUdcQueryClient,
  shouldRetry,
  UdcProvider,
  type UdcProviderChangesOptions,
  type UdcQueryClientOptions,
  useUdcClient,
} from "./udc/provider.js";
// The UI kit: the primitives every renderer draws with, from context. The default kit and the
// primitives themselves are `@jsudc/react/ui`; a host brings its own through the provider.
export {
  type ButtonSize,
  type ButtonVariant,
  type PreventableEvent,
  type ResolvedUiKit,
  resolveUiKit,
  type SegmentedOption,
  type SelectOption,
  type ToastInput,
  type ToastVariant,
  UdcUiProvider,
  type UdcUiProviderProps,
  type UiBlockProps,
  type UiButtonProps,
  type UiCalendarBaseProps,
  type UiCalendarProps,
  type UiCalendarRangeProps,
  type UiCalendarSingleProps,
  type UiCheckboxProps,
  type UiDatePickerBaseProps,
  type UiDatePickerProps,
  type UiDateRangePickerProps,
  type UiDialogContentProps,
  type UiDialogProps,
  type UiDropdownMenuContentProps,
  type UiDropdownMenuItemProps,
  type UiDropdownMenuProps,
  type UiDropdownMenuRadioGroupProps,
  type UiDropdownMenuRadioItemProps,
  type UiDropdownMenuSubContentProps,
  type UiDropdownMenuSubProps,
  type UiDropdownMenuSubTriggerProps,
  type UiInputProps,
  type UiKbdProps,
  type UiKit,
  type UiNativeSelectProps,
  type UiPopoverAnchorProps,
  type UiPopoverContentProps,
  type UiPopoverProps,
  type UiSegmentedProps,
  type UiSelectProps,
  type UiSkeletonProps,
  type UiSpinnerProps,
  type UiTipProps,
  type UiTriggerProps,
  useUiKit,
} from "./ui-kit/index.js";
// URL state: where the data view keeps filters, sort and page. `window.location` by default;
// a router's adapter through the provider (the package ships one on a subpath, see README).
export {
  createMemoryUrlStateAdapter,
  defaultUrlStateAdapter,
  type MemoryUrlStateAdapter,
  prefixUrlStateAdapter,
  type SetUrlSearchParams,
  UdcUrlStateProvider,
  type UdcUrlStateProviderProps,
  type UrlStateAdapter,
  useUrlSearchParams,
  useUrlStateAdapter,
  windowLocationAdapter,
} from "./url-state/index.js";
