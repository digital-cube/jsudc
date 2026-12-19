// `UdcDataView` on React Native (spec 2026-11-30 §5.1, §7.5, §8.1): the web's data view drawn with
// native parts over the same model (`useDataViewModel` of `@jsudc/react/headless`). Top to
// bottom: the header (title, description, the "⋯" menu with the paging mode, Clear filters, Doc,
// Source and Fields as they apply), the renderer tabs, the search, the chips row (the applied quick filters, "Filters", the sort
// chip), the renderer, and the footer (the count; the pager in `pages` mode).
//
// The header carries the live dot (the change feed's state), the chips row the freshness pill of
// a fetched source (React Native 7/19).
//
// The filter tree (React Native 8/19): its pills in the chips row, the Filters chip counting the
// quick filters and the root's members, and the builder screen, opened by "Advanced" in the
// filter sheet (or by the Filters chip when the view has no quick filters).
//
// The record sheet and the row menu (React Native 9/19): a `RecordHost` around the renderer, so a
// row's tap (rule 5), long-press and "⋮" reach them.
//
// Selection, bulk and row actions, activation (React Native 10/19): while rows are selected the
// selection header stands in for the header and the bulk bar sits above the footer; the renderer
// gets the selection, the row actions (asking through the kit's dialog, reporting through the
// toast) and the activation props; the row menu lists the actions and "Select to here".
//
// The chart window (React Native 15/19): its control under the tabs on every tab once a window
// applies (the chart's default preset on the chart tab; a picked one everywhere), with a button
// that drops it on the other tabs. A picked window is also remembered per collection
// (`rememberWindow`), so a screen opened again, after a restart too, applies it, as a reloaded URL
// does on the web.
//
// Folders, the file preview, the Doc and Source tabs (React Native 16/19): a folder listing
// (`folder_options`) draws the breadcrumb row over the renderer, its rows open folders and files
// (tap rule 2, `useRowGestures`) and a file opens the preview sheet; the open folder is the `f`
// parameter, as on the web, also remembered per collection (`rememberFolder`), so a screen opened
// again, after a restart too, opens it. The Doc and Source pages are tabs of the segmented control
// and items of the "⋯" menu (the `docTab` / `sourceTab` chrome flags), drawn instead of the
// renderer, without the toolbar and the count.
//
// The schema editor (React Native 17/19): "Fields" in the "⋯" menu when the schema may be edited
// (`capabilities.schema_edit` and the active renderer has `editMode`, headless' `schemaEditable`)
// opens the Fields screen of `@jsudc/react-native/schema-editor`.
import {
  type ChartViewMode,
  type FilterChipConfig,
  type FilterNode,
  type LookupDef,
  lookupOf,
} from "@jsudc/core";
import {
  andWindow,
  type CellRegistry,
  type ChipState,
  type ChipValue,
  composeFilter,
  createMemoryUrlStateAdapter,
  DataViewEmptyContext,
  type DataViewHostCount,
  type DataViewModelProps,
  DOC_TAB,
  defaultUrlStateAdapter,
  prefixUrlStateAdapter,
  pruneTree,
  SOURCE_TAB,
  UdcCellsProvider,
  UdcUrlStateProvider,
  type UrlStateAdapter,
  useDataViewModel,
  useUdcDescribe,
  useUrlStateAdapter,
} from "@jsudc/react/headless";
import { schemaLabelTerms, useI18n } from "@jsudc/react/i18n";
import {
  ArrowUpDownIcon,
  BookOpenIcon,
  CheckIcon,
  Columns3Icon,
  EllipsisIcon,
  FileCode2Icon,
  InfinityIcon,
  ListFilterIcon,
  Rows3Icon,
  SearchXIcon,
} from "lucide-react-native";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { resolveIcon, useIconRegistry } from "../icons/registry.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import type { MenuItem } from "../kit/types.js";
import { RecordHost } from "../record/RecordHost.js";
import type { RendererEntry, RendererRegistry } from "../renderers/types.js";
import { SwipeGroup } from "../rows/RowActionParts.js";
import { FieldsScreen } from "../schema-editor/FieldsScreen.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { ChartWindowControl } from "./ChartWindowControl.js";
import { rememberWindow, windowStorageKey } from "./chartWindow.js";
import { appliedChips, chipSummary, sortableColumns, sortSummary, withChip } from "./chips.js";
import { FilePreview } from "./FilePreview.js";
import { type DraftCount, FilterSheet, useLookupChipSummary } from "./FilterSheet.js";
import { FolderBar } from "./FolderBar.js";
import { FilterBuilderScreen } from "./filter/FilterBuilderScreen.js";
import { FilterPills } from "./filter/FilterPills.js";
import { rootMemberCount } from "./filter/model.js";
import { type FolderFieldRef, folderStorageKey, rememberFolder } from "./folder.js";
import { FreshnessPill, LiveDot } from "./Live.js";
import { Pager } from "./Pager.js";
import { DocTab, SourceTab } from "./Pages.js";
import { SearchField } from "./SearchField.js";
import { BulkBar, SelectionHeader, useActionConfirm } from "./Selection.js";
import { SortSheet } from "./SortSheet.js";
import { ErrorState, ListSkeleton, NoRendererState } from "./states.js";

/** The URL-state parameters a screen opens with: `tab`, `q`, `cf`, `f`, `sort`, `mode`, `p`, `board`, … */
export type UdcInitialParams = string | Record<string, string>;

/**
 * `UdcDataView`'s props: the web's, with native types, plus `defaultRenderer` and
 * `initialParams`.
 */
export interface UdcDataViewProps extends DataViewModelProps<RendererEntry> {
  /** The renderers this view draws its tabs with; the provider's registry when absent. */
  renderers?: RendererRegistry;
  /** Host content at the start of the toolbar, before the search field. */
  toolbarStart?: ReactNode;
  /** Host content at the end of the chips row. */
  toolbarEnd?: ReactNode;
  /**
   * Web only (J2, 0.19.0): accepted so one props object serves both platforms, and ignored —
   * the phone's toolbar has no slot after the search.
   */
  toolbarAfterSearch?: ReactNode;
  /**
   * Web only (L6): accepted so one props object serves both platforms, and ignored — the phone's
   * toolbar has no paging toggle or columns menu to stand before.
   */
  toolbarBeforePaging?: ReactNode;
  /**
   * Web only (L7): accepted and ignored — the phone draws the model's count text, which reads
   * `APP.SHOWING_MATCH` with `countUnfiltered` while filtered. `onCount` hears the same numbers.
   */
  renderCount?: ((count: DataViewHostCount) => ReactNode) | undefined;
  /**
   * Web only (M15): accepted so one props object serves both platforms, and ignored — the phone's
   * chart tab draws the chart; its table is the view's table tab.
   */
  chartView?: ChartViewMode | undefined;
  /** Web only (M15): accepted and never called — the phone draws no "Chart · Table" switch. */
  onChartViewChange?: ((view: ChartViewMode) => void) | undefined;
  /**
   * Where the view keeps its state. Default: a memory store of this view's own (seeded with
   * `initialParams`), unless a `UdcUrlStateProvider` is mounted above it (the expo-router
   * adapter), whose adapter it then uses. `"memory"` always takes its own store; any
   * `UrlStateAdapter` is used as it is.
   */
  urlState?: "memory" | UrlStateAdapter | undefined;
  /** A prefix for every parameter the view reads and writes (`list.` → `list.q`, `list.sort`). */
  urlPrefix?: string | undefined;
  /** Cell components a column's `render` may name, for this view, over the provider's. */
  cells?: CellRegistry | undefined;
  /** The live dot in the header: live / reconnecting / offline. Default `true`. */
  liveIndicator?: boolean | undefined;
  /**
   * The renderer to open in when the state has no `tab`, instead of the view's
   * `default_renderer` (cards on a phone: `width < 600 ? "cards" : undefined`). Ignored when the
   * view does not offer it or no renderer of that name is registered.
   */
  defaultRenderer?: string | undefined;
  /** The view's own store starts with these parameters (a menu link's `?tab=…&board=…`). */
  initialParams?: UdcInitialParams | undefined;
}

/** `inner` with `tab` read as `tab` when the state has none. */
function withDefaultTab(inner: UrlStateAdapter, tab: string): UrlStateAdapter {
  return {
    get() {
      const params = inner.get();
      if (!params.has("tab")) params.set("tab", tab);
      return params;
    },
    set: (next, opts) => inner.set(next, opts),
    subscribe: (listener) => inner.subscribe(listener),
  };
}

/**
 * One collection on a phone: tabs, search, quick filters, sort, paging and count over the
 * active renderer.
 */
export function UdcDataView(props: UdcDataViewProps) {
  const { collection, urlState, urlPrefix, defaultRenderer, initialParams } = props;
  const inEffect = useUrlStateAdapter();
  // One memory store per mounted view, seeded once.
  const [memory] = useState(() =>
    createMemoryUrlStateAdapter(
      typeof initialParams === "string" ? initialParams : { ...(initialParams ?? {}) },
    ),
  );
  const base =
    urlState && urlState !== "memory"
      ? urlState
      : urlState === "memory" || inEffect === defaultUrlStateAdapter
        ? memory
        : inEffect;
  // The view's folder field, once its describe says it has folders (set by the body).
  const folderField = useRef<string | null>(null) as FolderFieldRef;
  const adapter = useMemo(() => {
    const scoped = urlPrefix ? prefixUrlStateAdapter(base, urlPrefix) : base;
    const remembered = rememberFolder(
      rememberWindow(scoped, windowStorageKey(collection)),
      folderStorageKey(collection),
      folderField,
    );
    return defaultRenderer ? withDefaultTab(remembered, defaultRenderer) : remembered;
  }, [base, urlPrefix, defaultRenderer, collection]);
  const body = props.cells ? (
    <UdcCellsProvider cells={props.cells}>
      <DataViewBody {...props} folderField={folderField} />
    </UdcCellsProvider>
  ) : (
    <DataViewBody {...props} folderField={folderField} />
  );
  return <UdcUrlStateProvider adapter={adapter}>{body}</UdcUrlStateProvider>;
}

function DataViewBody(props: UdcDataViewProps & { folderField: FolderFieldRef }) {
  const { collection, toolbarStart, toolbarEnd, folderField } = props;
  // Before the model reads the state: a folder listing's remembered folder applies from the
  // render its describe arrives on.
  const described = useUdcDescribe(collection);
  folderField.current = described.data?.view.folder_options?.path_field ?? null;
  const kit = useNativeUiKit();
  const { Chip, IconButton, Menu, Segmented, Skeleton } = kit;
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, tMaybe, locale, intlLocale, setSectionTerms } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  const icons = useIconRegistry();
  const hasIcon = useCallback((name: string) => resolveIcon(name, icons) !== null, [icons]);
  const { confirm, dialog } = useActionConfirm();
  const notify = useCallback(
    (n: { variant: "success" | "warning" | "danger"; title: string; description?: string }) => {
      toast.show({
        message: n.description ? `${n.title}: ${n.description}` : n.title,
        tone: n.variant === "success" ? "success" : n.variant === "warning" ? "warning" : "danger",
      });
    },
    [toast],
  );
  const m = useDataViewModel<RendererEntry>({
    ...props,
    renderers: props.renderers,
    t,
    tMaybe,
    locale,
    intlLocale,
    hasIcon,
    confirm,
    notify,
  });
  const { view, live, state, entry, data, count } = m;
  // Labels typed in the field form live in the schema (`fielddef.label`, EN and SR); the headers,
  // the record sheet and every other label read them through i18n, as on the web.
  useEffect(() => {
    if (m.schema) setSectionTerms(m.section, schemaLabelTerms(m.schema));
  }, [m.schema, m.section, setSectionTerms]);
  const liveDot = props.liveIndicator === false ? null : <LiveDot status={m.feed.status} />;
  const [sheet, setSheet] = useState<null | "filters" | "sort" | "builder" | "fields">(null);
  const [focusChip, setFocusChip] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const draftCount = useDraftFilter(props.filter, m);

  if (m.describe.error) {
    return (
      <View testID="data-view" style={styles.root}>
        <ErrorState error={m.describe.error} onRetry={() => void m.describe.refetch()} />
      </View>
    );
  }

  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const yesNo = { yes: t("APP", "YES"), no: t("APP", "NO") };
  const filters = view?.filters ?? [];
  const applied = appliedChips(filters, state.chips);
  const sortCols =
    view && !m.onPage ? sortableColumns(view.columns, m.schema, sortableOf(live)) : [];
  const sortText = sortSummary(m.sort, m.fieldLabel);

  const menuItems: MenuItem[] = [];
  if (m.showToggle) {
    for (const mode of ["pages", "infinite"] as const) {
      menuItems.push({
        key: mode,
        label: `${t("APP", "PAGING")}: ${t("APP", mode === "pages" ? "PAGING_PAGES" : "PAGING_INFINITE")}`,
        icon: state.mode === mode ? CheckIcon : mode === "pages" ? Rows3Icon : InfinityIcon,
        onPress: () => state.setMode(mode),
      });
    }
  }
  // The Doc and Source pages, also reachable from the menu (a view whose tabs are hidden).
  for (const tab of m.tabs) {
    if (!tab.doc) continue;
    const source = tab.name === SOURCE_TAB;
    menuItems.push({
      key: tab.name,
      label: tab.label,
      icon: state.tab === tab.name ? CheckIcon : source ? FileCode2Icon : BookOpenIcon,
      onPress: () => state.setTab(tab.name),
    });
  }
  if (m.schemaEditable && m.schema) {
    menuItems.push({
      key: "fields",
      label: kt("FIELDS"),
      icon: Columns3Icon,
      onPress: () => setSheet("fields"),
    });
  }
  menuItems.push({
    key: "clear-filters",
    label: t("APP", "CLEAR_FILTERS"),
    icon: SearchXIcon,
    // Only jsudc's own filters: the host's `filter` (and its `filtered` flag, J9) is the host's.
    disabled: !m.userFiltered,
    onPress: m.clearFilters,
  });
  const menuButton = (
    <IconButton
      testID="view-menu-button"
      icon={EllipsisIcon}
      label={kt("MORE")}
      variant="ghost"
      onPress={() => setMenuOpen(true)}
    />
  );

  const toolbarOn = m.chrome.toolbar && !m.onPage;
  const chipsOn = m.chrome.chips && filters.length > 0;
  const builderFields = live?.filterable.fields ?? [];
  const builderOn = m.chrome.filterBuilder && builderFields.length > 0;
  const treeCount = rootMemberCount(m.userTree);
  const filterCount = (chipsOn ? applied.length : 0) + treeCount;
  // Selection mode: some row is selected (a long-press started it; Done, or the last row
  // unticked, ends it).
  const selectionMode = m.selecting && !m.onPage && !m.selection.isEmpty;
  const showPager =
    m.paging &&
    !m.onPage &&
    state.mode === "pages" &&
    !(data.error && data.rows.length === 0) &&
    (data.total === null ? data.rows.length > 0 || m.page > 1 : data.total > 0);

  return (
    <View testID="data-view" style={[styles.root, { backgroundColor: c.background }]}>
      {selectionMode ? (
        <SelectionHeader
          selection={m.selection}
          moreThanLoaded={m.moreThanLoaded}
          total={data.total}
          {...(m.listSearch === undefined ? {} : { allMatching: false })}
        />
      ) : m.chrome.header ? (
        <View style={styles.header}>
          <View style={styles.titles} testID="data-view-title">
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[
                styles.title,
                { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {m.title}
            </Text>
            {m.description ? (
              <Text numberOfLines={2} style={[styles.description, { color: c.mutedForeground }]}>
                {m.description}
              </Text>
            ) : null}
          </View>
          {liveDot}
          {menuButton}
        </View>
      ) : null}

      {m.showTabs ? (
        <View style={styles.tabs}>
          <View style={styles.tabsInner}>
            <Segmented
              testID="tab"
              label={kt("RENDERER")}
              value={state.tab}
              scrollable={m.tabs.length > 4}
              options={m.tabs.map((tab) => ({
                value: tab.name,
                label: tab.label,
                ...(tab.entry
                  ? { icon: tab.entry.icon }
                  : tab.doc
                    ? { icon: tab.name === DOC_TAB ? BookOpenIcon : FileCode2Icon }
                    : {}),
                disabled: tab.disabled,
              }))}
              onChange={state.setTab}
              onDisabledPress={(name) => {
                const tab = m.tabs.find((x) => x.name === name);
                if (tab?.tooltip) toast.show({ message: tab.tooltip, tone: "muted" });
              }}
            />
          </View>
          {m.chrome.header ? null : (
            <>
              {liveDot}
              {menuButton}
            </>
          )}
        </View>
      ) : m.chrome.header ? null : (
        <View style={styles.menuOnly}>
          {liveDot}
          {menuButton}
        </View>
      )}
      {entry?.toolbar && live && !m.onPage ? (
        <View style={styles.rendererToolbar}>
          <entry.toolbar collection={collection} describe={live} />
        </View>
      ) : null}
      {m.chartWindow && !m.onPage ? (
        <View style={styles.rendererToolbar}>
          <ChartWindowControl win={m.chartWindow} clearable={state.tab !== "chart"} />
        </View>
      ) : null}

      {toolbarOn ? (
        <View testID="toolbar" style={styles.toolbar}>
          {toolbarStart != null && toolbarStart !== false ? (
            <View testID="toolbar-start" style={styles.slot}>
              {toolbarStart}
            </View>
          ) : null}
          {view ? (
            <>
              {view.search && m.chrome.search ? (
                <SearchField
                  value={state.search}
                  onChange={m.onSearch}
                  label={m.searchLabel}
                  debounceMs={m.searchDebounceMs}
                  placeholder={
                    tMaybe(m.section, "SEARCH_PLACEHOLDER") ??
                    view.search.placeholder ??
                    t("APP", "SEARCH")
                  }
                />
              ) : null}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.chips}
                testID="chips-row"
              >
                {chipsOn || builderOn ? (
                  <Chip
                    testID="filters-chip"
                    icon={ListFilterIcon}
                    label={filterCount ? `${kt("FILTERS")} · ${filterCount}` : kt("FILTERS")}
                    selected={treeCount > 0}
                    onPress={() => {
                      setFocusChip(null);
                      setSheet(chipsOn ? "filters" : "builder");
                    }}
                  />
                ) : null}
                {chipsOn
                  ? applied.map(({ cfg, value }) => (
                      <AppliedChip
                        key={cfg.field}
                        cfg={cfg}
                        value={value}
                        lookup={
                          cfg.kind === "select" ? lookupOf(m.schema?.fields[cfg.field]) : undefined
                        }
                        label={m.chipLabel(cfg)}
                        summary={chipSummary(value, fmt, yesNo)}
                        onPress={() => {
                          setFocusChip(cfg.field);
                          setSheet("filters");
                        }}
                        onRemove={() => state.setChips(withChip(state.chips, cfg.field, null))}
                        removeLabel={`${t("APP", "CLEAR")} ${m.chipLabel(cfg)}`}
                      />
                    ))
                  : null}
                {live && m.userTree ? (
                  <FilterPills
                    fields={builderFields}
                    tree={m.userTree}
                    onChange={m.setUserTree}
                    fieldLabel={m.fieldLabel}
                    schema={m.schema}
                    onReveal={(text) => toast.show({ message: text, tone: "muted" })}
                    {...(builderOn ? { onPress: () => setSheet("builder") } : {})}
                  />
                ) : null}
                {sortCols.length > 0 ? (
                  <Chip
                    testID="sort-chip"
                    icon={ArrowUpDownIcon}
                    label={sortText ?? kt("SORT")}
                    selected={sortText !== null}
                    onPress={() => setSheet("sort")}
                  />
                ) : null}
                {m.chrome.freshness ? (
                  <FreshnessPill fetchedAt={m.fetchedAt} stale={m.stale} source={live?.source} />
                ) : null}
                {toolbarEnd != null && toolbarEnd !== false ? (
                  <View testID="toolbar-end" style={styles.slot}>
                    {toolbarEnd}
                  </View>
                ) : null}
              </ScrollView>
            </>
          ) : (
            <View style={styles.toolbarSkeleton}>
              <Skeleton height={44} />
              <Skeleton height={28} width="60%" />
            </View>
          )}
        </View>
      ) : null}

      {m.folderNav && !m.onPage ? <FolderBar folder={m.folder} onOpen={m.folderNav.open} /> : null}

      <View style={styles.body}>
        {live && m.onDoc && m.docText ? (
          <DocTab markdown={m.docText} />
        ) : live && m.onSource ? (
          <SourceTab collection={collection} />
        ) : live && entry ? (
          <RecordHost
            collection={collection}
            describe={live}
            rowActions={m.rowActions}
            selection={m.selecting ? m.selection : undefined}
          >
            <SwipeGroup>
              {/* J9: the host's `emptyState` and `filtered`, for every `EmptyState` it draws. */}
              <DataViewEmptyContext.Provider value={m.emptyContext}>
                <entry.component
                  key={state.tab}
                  collection={collection}
                  describe={live}
                  data={data}
                  filter={m.filter}
                  baseFilter={m.baseFilter}
                  chartWindow={m.chartWindow}
                  unwindowedFilter={m.unwindowedFilter}
                  search={state.search}
                  {...(m.listSearch === undefined ? {} : { listSearch: m.listSearch })}
                  sort={m.sort}
                  onSort={m.onSort}
                  mode={state.mode}
                  page={m.page}
                  limit={m.limit}
                  onPage={state.setPage}
                  filtered={m.userFiltered}
                  onClearFilters={m.clearFilters}
                  resetKey={m.resetKey}
                  onSchemaAction={undefined}
                  onCount={m.onRendererCount}
                  folder={m.folderNav}
                  {...m.activation}
                  {...(m.rowActions ? { rowActions: m.rowActions } : {})}
                  {...(m.selecting ? { selection: m.selection } : {})}
                  {...(props.calendar ? { calendar: props.calendar } : {})}
                  {...(props.kanban ? { kanban: props.kanban } : {})}
                />
              </DataViewEmptyContext.Provider>
            </SwipeGroup>
          </RecordHost>
        ) : live ? (
          <NoRendererState name={state.tab} />
        ) : (
          <ListSkeleton />
        )}
      </View>

      {selectionMode && view ? (
        <BulkBar
          collection={collection}
          section={m.section}
          defs={m.bulkDefs}
          selection={m.selection}
          filter={m.filter}
          handlers={props.actions}
          confirm={confirm}
          notify={notify}
        />
      ) : null}

      {m.chrome.count || showPager ? (
        <View testID="data-view-footer" style={[styles.footer, { borderTopColor: c.border }]}>
          {showPager ? (
            <Pager
              page={m.page}
              limit={m.limit}
              total={data.total}
              shown={data.rows.length}
              onPage={state.setPage}
              options={m.chrome.pager}
            />
          ) : null}
          {m.chrome.count && !m.onPage ? (
            count.pending ? (
              <Skeleton testID="row-count-pending" height={12} width={120} />
            ) : count.text ? (
              <Text
                testID="row-count"
                style={[styles.count, { color: c.mutedForeground }]}
                accessibilityLabel={count.text}
              >
                {count.text}
              </Text>
            ) : null
          ) : null}
        </View>
      ) : null}

      {view && filters.length > 0 ? (
        <FilterSheet
          open={sheet === "filters"}
          onClose={() => setSheet(null)}
          configs={filters}
          chips={state.chips}
          onApply={state.setChips}
          label={m.chipLabel}
          focus={focusChip}
          count={draftCount}
          schema={m.schema}
          {...(builderOn ? { onAdvanced: () => setSheet("builder") } : {})}
        />
      ) : null}
      {view && builderOn ? (
        <FilterBuilderScreen
          open={sheet === "builder"}
          onClose={() => setSheet(null)}
          fields={builderFields}
          tree={m.userTree}
          onApply={m.setUserTree}
          fieldLabel={m.fieldLabel}
          schema={m.schema}
          countMatches={m.countMatches}
        />
      ) : null}
      {sortCols.length > 0 ? (
        <SortSheet
          open={sheet === "sort"}
          onClose={() => setSheet(null)}
          columns={sortCols}
          sort={m.sort}
          onSort={m.onSort}
          onClear={() => state.setSort([])}
          label={m.fieldLabel}
        />
      ) : null}
      {m.schemaEditable && m.schema ? (
        <FieldsScreen
          open={sheet === "fields"}
          onClose={() => setSheet(null)}
          collection={collection}
          schema={m.schema}
          columns={view?.columns ?? []}
          title={m.title}
          fieldLabel={m.fieldLabel}
        />
      ) : null}
      {view?.folder_options?.preview ? (
        <FilePreview
          collection={collection}
          row={m.previewRow}
          pathField={view.folder_options.path_field}
          onClose={() => m.setPreviewRow(null)}
        />
      ) : null}
      <Menu
        testID="view-menu"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={m.title}
        items={menuItems}
      />
      {dialog}
    </View>
  );
}

/** An applied quick filter in the chips row; a lookup chip names the rows it keeps by label. */
function AppliedChip({
  cfg,
  value,
  lookup,
  label,
  summary,
  onPress,
  onRemove,
  removeLabel,
}: {
  cfg: FilterChipConfig;
  value: ChipValue;
  lookup: LookupDef | undefined;
  label: string;
  summary: string | null;
  onPress: () => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  const { Chip } = useNativeUiKit();
  const names = useLookupChipSummary(lookup, value.kind === "select" ? value.values : []);
  return (
    <Chip
      testID={`chip-${cfg.field}`}
      label={`${label}: ${lookup ? names : summary}`}
      selected
      onPress={onPress}
      onRemove={onRemove}
      removeLabel={removeLabel}
    />
  );
}

/** `describe.sortable` as headless reads it, typed loosely (a source may not send it). */
function sortableOf(live: unknown): ReadonlySet<string> | null {
  const raw = (live as { sortable?: { fields?: unknown } } | undefined)?.sortable?.fields;
  return Array.isArray(raw) ? new Set(raw.filter((f): f is string => typeof f === "string")) : null;
}

type Model = ReturnType<typeof useDataViewModel<RendererEntry>>;

/**
 * A draft of the chips composed as the view composes its filter (the host's filter, the search,
 * the tree, the chart window): what the filter sheet counts. `undefined` when the source does not
 * count (`total_count: false`).
 */
function useDraftFilter(hostFilter: FilterNode | undefined, m: Model): DraftCount | undefined {
  const { collection, view, schema, state, listSearch, live } = m;
  const counts = live?.capabilities.total_count !== false && view !== undefined;
  const windowCond = m.chartWindow?.cond;
  const compose = useCallback(
    (draft: ChipState): FilterNode | undefined => {
      const user = composeFilter({
        search: listSearch === undefined ? state.search : "",
        searchConfig: view?.search,
        chips: draft,
        chipConfigs: view?.filters as FilterChipConfig[] | undefined,
        tree: schema ? pruneTree(state.tree, schema) : state.tree,
      });
      const parts = [hostFilter, user].filter((p): p is FilterNode => p !== undefined);
      return andWindow(parts.length > 1 ? { and: parts } : parts[0], windowCond);
    },
    [hostFilter, listSearch, state.search, state.tree, view, schema, windowCond],
  );
  return useMemo(
    () => (counts ? { collection, compose, search: listSearch } : undefined),
    [counts, collection, compose, listSearch],
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 4,
    paddingTop: 8,
  },
  titles: { flex: 1, minWidth: 0 },
  title: { fontSize: 20, fontWeight: "700", letterSpacing: -0.2 },
  description: { fontSize: 13, marginTop: 2 },
  tabs: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 4,
  },
  tabsInner: { flex: 1 },
  menuOnly: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  rendererToolbar: { paddingHorizontal: 12, paddingTop: 8 },
  toolbar: { paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  toolbarSkeleton: { gap: 8 },
  slot: { flexDirection: "row", alignItems: "center", gap: 8 },
  chips: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 8, paddingRight: 12 },
  body: { flex: 1, minHeight: 0 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 4,
  },
  count: { fontSize: 12, fontVariant: ["tabular-nums"] },
});

export {
  resolveChrome,
  type UdcDataViewChrome,
  type UdcDataViewChromePreset,
} from "@jsudc/react/headless";
