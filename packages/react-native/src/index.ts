// @jsudc/react-native: the provider, storage, theme, i18n, the native kit, icons and the renderer
// registry (React Native 3/19, spec 2026-11-30 §7). Reaches `@jsudc/react` only through
// `@jsudc/react/headless` and `@jsudc/react/i18n`, never `react-dom` (test/imports.test.ts walks
// it).

// Cells: one native `CellValue` for every surface, and the cell registry (headless') a host
// fills with native components.
// Selection, bulk and row actions, host actions (React Native 10/19). The model is headless'
// (`useRowSelection`, `planBulkAction`, the executor); `useUdcAction` and the handler types are
// re-exported so a host's screen imports them from one place.
export {
  type BulkActionContext,
  type BulkActionHandler,
  type BulkActionHandlers,
  type CellComponent,
  type CellDefinition,
  type CellProps,
  type CellRegistry,
  createCellRegistry,
  MATCH_ALL,
  type RowActions,
  type RowSelection,
  UdcActionsProvider,
  UdcCellsProvider,
  type UdcFieldValue,
  type UdcFieldValuesResult,
  type UseUdcFieldValuesArgs,
  useCellRegistry,
  useUdcAction,
  // L8: the values found in a column (`distinct`), for a host's own filter chip; no UI here.
  useUdcFieldValues,
} from "@jsudc/react/headless";
// i18n: the web's provider and dictionary (`@jsudc/react/i18n`) and the kit's own words.
export {
  intlLocaleOf,
  LOCALES,
  type Locale,
  type Messages,
  makeT,
  mergeMessages,
  TRANSLATIONS,
  UdcI18nProvider,
  useI18n,
} from "@jsudc/react/i18n";
export { Badges, CellValue, type CellValueProps } from "./cells/CellValue.js";
export {
  Blank,
  HeadingGlyph,
  SPARKLINE_SIZE,
  Sparkline,
  type SparklineProps,
} from "./cells/Sparkline.js";
export { cellTone, toneFill } from "./cells/tone.js";
// The data view (React Native 5/19): the shell over headless' `useDataViewModel`.
export { ChartWindowControl } from "./data-view/ChartWindowControl.js";
export {
  instantToPickerDate,
  pickerDateToWall,
  rememberWindow,
  WINDOW_PARAMS,
  wallToPickerDate,
  windowParams,
  windowStorageKey,
  windowSummary,
} from "./data-view/chartWindow.js";
export {
  appliedChips,
  boundOf,
  chipSummary,
  sortableColumns,
  sortSummary,
  withChip,
} from "./data-view/chips.js";
export { FilePreview } from "./data-view/FilePreview.js";
export {
  type DraftCount,
  FilterSheet,
  type FilterSheetProps,
  useDraftCount,
  useLookupChipSummary,
} from "./data-view/FilterSheet.js";
export { FolderBar, FolderLabel, UP_LABEL } from "./data-view/FolderBar.js";
export {
  FilterBuilderScreen,
  type FilterBuilderScreenProps,
} from "./data-view/filter/FilterBuilderScreen.js";
export { FilterPills, type FilterPillsProps } from "./data-view/filter/FilterPills.js";
export {
  groupInner,
  groupPadding,
  insertSuggestion,
  MIN_CONTROL_WIDTH,
  negatedRoot,
  rootMemberCount,
  rootMembers,
  withoutRootMember,
} from "./data-view/filter/model.js";
export {
  type FolderFieldRef,
  folderOfParams,
  folderStorageKey,
  rememberFolder,
} from "./data-view/folder.js";
export {
  FRESHNESS_TICK_MS,
  FreshnessPill,
  LiveDot,
} from "./data-view/Live.js";
export { decodeEntities, isOpenableHref, Markdown, markdownTokens } from "./data-view/Markdown.js";
export { Pager, type PagerProps } from "./data-view/Pager.js";
export { DocTab, SourceTab, sourceLines } from "./data-view/Pages.js";
export {
  bytesToBase64,
  type FilePreviewContent,
  PreviewError,
  type PreviewFailure,
  type PreviewKind,
  previewKind,
  readPreview,
} from "./data-view/preview.js";
export { SEARCH_DEBOUNCE_MS } from "./data-view/SearchField.js";
export {
  BulkBar,
  type BulkBarProps,
  SelectionHeader,
  type SelectionHeaderProps,
  useActionConfirm,
} from "./data-view/Selection.js";
export { SortSheet, type SortSheetProps } from "./data-view/SortSheet.js";
export { EmptyState, ErrorState, ListSkeleton, NoRendererState } from "./data-view/states.js";
export {
  resolveChrome,
  UdcDataView,
  type UdcDataViewChrome,
  type UdcDataViewChromePreset,
  type UdcDataViewProps,
  type UdcInitialParams,
} from "./data-view/UdcDataView.js";
export { NATIVE_MESSAGES, NATIVE_SECTION, NATIVE_TERMS, type NativeTerm } from "./i18n/messages.js";
// Icons and renderers.
export { FALLBACK_ICON, LUCIDE_ICONS } from "./icons/lucide.js";
export {
  type NativeIconRegistry,
  resolveIcon,
  UdcIcon,
  UdcIconsProvider,
  useIconRegistry,
  useResolveIcon,
} from "./icons/registry.js";
// The kit.
export { NativeUiKitProvider, useNativeUiKit } from "./kit/context.js";
export { defaultNativeUiKit } from "./kit/default.js";
export { type ToastApi, UdcToastOutlet, UdcToastProvider, useToast } from "./kit/feedback.js";
export type * from "./kit/types.js";
export { MIN_TOUCH } from "./kit/types.js";
// Lookups and links (React Native 7/19): a lookup value, and what a tap on a row does.
export {
  LOOKUP_PICKER_DEBOUNCE_MS,
  LookupPicker,
  type LookupPickerProps,
} from "./lookup/LookupPicker.js";
export { LookupValue, type LookupValueProps, lookupHref } from "./lookup/LookupValue.js";
export {
  type AppStateLike,
  bindChangeFeedToAppState,
  bindQueryManagers,
} from "./platform/appState.js";
export { createNativeUdcClient } from "./platform/client.js";
export type { NetInfoLike } from "./platform/optional.js";
export { UdcLinksProvider, useUdcLinks } from "./provider/links.js";
// The provider and its wiring.
export {
  NATIVE_FALLBACK_POLL_MS,
  UdcProvider,
  type UdcProviderChangesOptions,
  type UdcProviderI18n,
  type UdcProviderProps,
} from "./provider/UdcProvider.js";
// The record sheet and editing (React Native 9/19): the sheet, its field list and editors (the
// calendar's event detail and the map's card draw fields with them), the row menu's host.
export { FieldEditor, type FieldEditorProps } from "./record/editors.js";
export {
  initialDraft,
  isEditableColumn,
  type RecordDraft,
  type RecordField,
  recordFields,
  recordPatch,
  saveProblems,
  wallDate,
  wallDateIso,
} from "./record/model.js";
export { RecordFields, type RecordFieldsProps } from "./record/RecordFields.js";
export {
  RecordHost,
  type RecordHostProps,
  type RowSurface,
  useRowSurface,
} from "./record/RecordHost.js";
export {
  type RecordEditor,
  type RecordEditorOptions,
  RecordSheet,
  type RecordSheetProps,
  useRecordEditor,
  useRecordTitle,
} from "./record/RecordSheet.js";
export { AllRowsStatus } from "./renderers/AllRowsStatus.js";
export {
  createRendererRegistry,
  type RendererDefinition,
  type RendererEntry,
  type RendererProps,
  type RendererRegistry,
} from "./renderers/types.js";
export {
  ACTION_ICONS,
  actionIcon,
  RowCheckbox,
  RowEndActions,
  SHOW_ACTIONS,
  SWIPE_BUTTON_WIDTH,
  SWIPE_SLOP,
  SwipeGroup,
  SwipeRow,
  type SwipeRowProps,
  useActionIcon,
} from "./rows/RowActionParts.js";
export {
  folderTap,
  INLINE_ACTIONS_MAX,
  inlineActionsOf,
  isDestructiveAction,
  type RowGestures,
  type RowTapRule,
  rowLinkHref,
  SWIPE_ACTIONS_MAX,
  swipeActionsOf,
  useRowGestures,
  useRowTap,
} from "./rows/rowTap.js";
export {
  SCROLL_TAP_GUARD_MS,
  type ScrollTapGuard,
  TAP_SLOP,
  useScrollTapGuard,
} from "./rows/scrollGuard.js";
// Storage.
export { createAsyncStorageUdcStorage } from "./storage/asyncStorage.js";
export {
  type AsyncKeyValueStore,
  createHydratedUdcStorage,
  type HydratedStorageOptions,
  type HydratingUdcStorage,
} from "./storage/hydrated.js";
// The device smoke test (ticket 4 runs it on the emulator).
export { deviceSmokePassed, runDeviceSmokeTest, type SmokeCheck } from "./testing/deviceSmoke.js";
// Theme.
export {
  COLOR_TOKENS,
  cssColor,
  oklchToRgb,
  parseCssTokens,
  themesFromCss,
  type UdcColorToken,
  type UdcTheme,
  type UdcThemeColors,
} from "./theme/css.js";
export {
  fontFamilyOf,
  resolveToken,
  THEME_STORAGE_KEY,
  type UdcScheme,
  type UdcThemeContextValue,
  type UdcThemeProp,
  UdcThemeProvider,
  type UdcThemeProviderProps,
  useResolveToken,
  useUdcScheme,
  useUdcTheme,
} from "./theme/theme.js";
export { darkTheme, lightTheme } from "./theme/themes.generated.js";
