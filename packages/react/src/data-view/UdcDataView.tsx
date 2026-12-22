import type { ChartViewMode } from "@jsudc/core";
import { BookOpen, FileCode2, InfinityIcon, Rows3 } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useConfirmDialog } from "../actions/useConfirmDialog.js";
import { useWebHasIcon } from "../actions/useRowActionRunner.js";
import { type CellRegistry, UdcCellsProvider } from "../cells/registry.js";
import { ChartWindowControl } from "../chart/ChartWindowControl.js";
import { schemaLabelTerms, useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import type { PlannerHostOptions } from "../planner/host.js";
import type { RendererEntry, RendererRegistry } from "../renderers/types.js";
import { rendererEntry } from "../renderers/web.js";
import { useSchemaEditor } from "../schema-editor/useSchemaEditor.js";
import { UdcColumnsMenu } from "../table/ColumnsMenu.js";
import type { ColumnOrderingProp } from "../table/columnOrder.js";
import type { ColumnResizeProp } from "../table/columnResize.js";
import { ColumnsMenuListContext } from "../table/columnsMenuList.js";
import {
  type ColumnVisibilityProp,
  type UdcTableColumns,
  UdcTableColumnsContext,
} from "../table/columnVisibility.js";
import { ErrorState, NoRendererState } from "../table/states.js";
import type { SortIndicatorMode } from "../table/tableHeader.js";
import type { TableVirtualizeProp } from "../table/useRowWindow.js";
import type { PagingMode } from "../udc/keys.js";
import { useUiKit } from "../ui-kit/context.js";
import type { UrlStateAdapter } from "../url-state/adapter.js";
import { createMemoryUrlStateAdapter, prefixUrlStateAdapter } from "../url-state/adapters.js";
import { UdcUrlStateProvider, useUrlStateAdapter } from "../url-state/UrlState.js";
import { BulkBar } from "./BulkBar.js";
import { resolveChrome } from "./chrome.js";
import { DataViewCountContext } from "./countContext.js";
import { DocTab } from "./DocTab.js";
import { DataViewEmptyContext } from "./emptyState.js";
import { FilePreview } from "./FilePreview.js";
import { FilterBuilder, FilterPills } from "./FilterBuilder.js";
import { FilterChips } from "./FilterChips.js";
import { FolderBar } from "./FolderBar.js";
import { Freshness } from "./Freshness.js";
import { contentSkeletonRows, resolveMaxRows } from "./height.js";
import { LiveIndicator } from "./LiveIndicator.js";
import { DataViewPagerContext } from "./pagerContext.js";
import { SearchBox } from "./SearchBox.js";
import { SourceTab } from "./SourceTab.js";
import { useDataViewTableColumns } from "./tableColumns.js";
import { COUNT_TEXT, TOOLBAR_GAP, TOOLBAR_TOGGLE } from "./toolbarTokens.js";
import {
  type DataViewHostCount,
  type DataViewModelProps,
  useDataViewModel,
} from "./useDataViewModel.js";
import { SOURCE_TAB } from "./useDataViewState.js";

/**
 * One collection: toolbar (search, chips, filter builder, paging mode, count,
 * renderer tabs) over the active renderer. Everything the user picks lives
 * in the URL (see `useDataViewState`).
 */
export interface UdcDataViewProps extends DataViewModelProps<RendererEntry> {
  /** The renderers this view draws its tabs with; the provider's registry when absent. */
  renderers?: RendererRegistry;
  /** Host content at the start of the toolbar, before the search box. */
  toolbarStart?: ReactNode;
  /**
   * Host content right after the search box, before the chips and the Filter button (J2,
   * 0.19.0), in a wrapper `data-testid="toolbar-after-search"`, `data-part="toolbar-after-search"`.
   * Not drawn with `chrome.toolbar: false`.
   */
  toolbarAfterSearch?: ReactNode;
  /**
   * L6: host content in the toolbar's info group, after the row count and before the "Table
   * columns" menu and the paging toggle (where those show), in a wrapper
   * `data-testid="toolbar-before-paging"`, `data-part="toolbar-before-paging"`. Drawn also when
   * the toggle is absent or stands above (`chrome.pagingTogglePlacement: "above"`); not drawn
   * with `chrome.toolbar: false`.
   */
  toolbarBeforePaging?: ReactNode;
  /** Host content at the end of the toolbar, after the row count. */
  toolbarEnd?: ReactNode;
  /**
   * L7: draws the row count in place of the built-in text, wherever the view draws one: the
   * toolbar's count, and the table's and the cards' footer (the pager's range, "All N rows
   * loaded"). It hears what `onCount` hears (`DataViewHostCount`). The skeleton while the first
   * count is on its way stays the view's. Left out, the text is the built-in one.
   */
  renderCount?: ((count: DataViewHostCount) => ReactNode) | undefined;
  /**
   * Where the view keeps its state (search, chips, filter, sort, paging, tab, and
   * the kanban board, chart window and calendar range of its renderers):
   * `"url"` (default) the adapter in effect (`UdcUrlStateProvider`, else the
   * address bar); `"memory"` a store of this view's own that never touches the
   * address bar; or any `UrlStateAdapter`.
   */
  urlState?: "url" | "memory" | UrlStateAdapter | undefined;
  /**
   * A prefix for every parameter the view and its renderers read and write
   * (`inbox.` → `?inbox.q=…&inbox.sort=…`): other parameters are neither read
   * nor removed, so two views, or a view and a host route with a `q` of its
   * own, share one query string. End it with a separator.
   */
  urlPrefix?: string | undefined;
  /**
   * The cell components a column's `render` may name, for this view: added to
   * the provider's (`UdcProvider cells`), a name of this registry winning.
   */
  cells?: CellRegistry | undefined;
  /**
   * The change feed's state ("live" / "reconnecting") beside the freshness
   * pill, when the provider has a feed (`UdcProvider changes`) and the
   * collection offers it. Default `true`; `false` hides it.
   */
  liveIndicator?: boolean | undefined;
  /**
   * Long lists (0.5.0): the table's infinite mode mounts only the rows near the viewport.
   * Left out: once more than 200 rows are loaded. `true` / `false` force it on or off;
   * `{ enabled, threshold, overscan }` sets each. Pages mode is never windowed. See README
   * "Long lists".
   */
  virtualize?: TableVirtualizeProp | undefined;
  /**
   * Resizing the table's columns by hand (a handle on each header's right edge), laid over the
   * view's `column_resize`: the host's word wins. Left out: as the view says (on by default).
   * `false`: no handle on any column; `{ persist: "none", max_width: null, … }` sets single keys.
   * See README "Column sizing".
   */
  columnResize?: ColumnResizeProp | undefined;
  /**
   * The table's sort icon on a sortable column that is not sorted, laid over the view's
   * `sort_indicator`: `always` keeps a dimmed ↕ beside the label at rest, `sorted` shows it on
   * hover of the header only (the default). `user` (P10): as `sorted`, and the sorted column's
   * ↑ / ↓ shows at rest only once the user chose a sort other than the default (`defaultSort`,
   * else the view's `default_sort`); `aria-sort` is the same in every mode. See README "Table
   * header".
   */
  sortIndicator?: SortIndicatorMode | undefined;
  /**
   * A short line at the right edge of each table header cell but the last, laid over the
   * view's `column_dividers` (off by default). See README "Table header".
   */
  columnDividers?: boolean | undefined;
  /**
   * The red `*` after the header label of a table column whose field is required, laid over
   * the view's `required_markers` (on by default). `false`: none in the table's header, e.g. a
   * read-only list; forms and the inline cell editor keep theirs. See README "Table header".
   */
  requiredMarkers?: boolean | undefined;
  /**
   * J4 (0.19.0): hiding the table's columns at run time, laid over the view's
   * `column_visibility`: the host's word wins. `true` / `false` turn the "Table columns" menu on
   * or off; `{ persist: "none" }` sets single keys. See README "Hiding columns".
   */
  columnVisibility?: ColumnVisibilityProp | undefined;
  /**
   * J4 (0.19.0): the table's hidden columns (column ids), controlled. Given, the table draws
   * exactly these (a column with `hideable: false` and an id the table does not have are
   * ignored), stores nothing and only calls `onHiddenColumnsChange`. Left out, the view keeps the
   * person's choice per collection (`column_visibility.persist`).
   */
  hiddenColumns?: readonly string[] | undefined;
  /** J4 (0.19.0): the person hid or showed a column: the new hidden ids, in table order (controlled or not). */
  onHiddenColumnsChange?: ((ids: string[]) => void) | undefined;
  /**
   * Q1 (0.25.0): a person's own order of the table's columns, laid over the view's
   * `column_order`: the host's word wins. `true` / `false` turn it on or off;
   * `{ persist: "none" }` sets single keys. The order itself is changed through
   * `useUdcTableColumns()` / `onTableColumns` (`move`, `setOrder`, `reset`). See README
   * "Ordering columns".
   */
  columnOrdering?: ColumnOrderingProp | undefined;
  /**
   * Q2 (0.25.0): the order of the table's unpinned columns (column ids), controlled. Given, the
   * table draws them in it (a pinned column keeps its place, an id the table does not have is
   * ignored, a column it does not name stands after its nearest named neighbour before it in the
   * view), the stored order is neither read nor written, and a change only calls
   * `onColumnOrderChange`. It turns ordering on where the view has no `column_order`.
   */
  columnOrder?: readonly string[] | undefined;
  /**
   * Q2 (0.25.0): the person moved a column, or reset the order: the ids of every unpinned column
   * in the new order, the hidden ones included (controlled or not).
   */
  onColumnOrderChange?: ((ids: string[]) => void) | undefined;
  /**
   * J4 (0.19.0): for a host whose toolbar stands outside the view: hears the columns menu's
   * state (`UdcTableColumns`: the columns in order with their label, `hidden`, `hideable` and
   * `movable`, `setHidden`, `showAll`, `move`, `setOrder`, `reset`) whenever it changes, `null`
   * while hiding and ordering are both off or another tab is shown. Hand it to
   * `<UdcColumnsMenu columns={…} />` or draw a menu of your own. Inside the view's toolbar slots
   * `<UdcColumnsMenu />` and `useUdcTableColumns()` need nothing.
   */
  onTableColumns?: ((columns: UdcTableColumns | null) => void) | undefined;
  /**
   * The host's planner (J8b, `PlannerHostOptions`): `rows` (every row to draw, in order, the
   * empty ones too) and `groups` (panels that fold), `folded` / `onFoldedChange`, `canDrag`,
   * `canDrop`, `beforeChange` (a patch, `false` or `"handled"`), `onDayOpen`, `nonWorkingDay`,
   * `renderBar`, `renderRowHead`. Read anew on each call. Other renderers ignore it.
   */
  planner?: PlannerHostOptions | undefined;
  /**
   * M15 (0.21.0): the chart tab's view, controlled: `"chart"` or `"table"` (the same aggregated
   * values as a table). Given, the tab shows it whether or not `chart_options.table_toggle` draws
   * the switch, and a flip of the switch only calls `onChartViewChange`. Left out, the tab keeps
   * the person's pick while it is open (it opens on the chart).
   */
  chartView?: ChartViewMode | undefined;
  /** M15: the person flipped the chart tab's "Chart · Table" switch (controlled or not). */
  onChartViewChange?: ((view: ChartViewMode) => void) | undefined;
}

export {
  type ResolvedDataViewChrome,
  type ResolvedPagerOptions,
  resolveChrome,
  resolvePagerOptions,
  type UdcDataViewChrome,
  type UdcDataViewChromePreset,
  type UdcDataViewFooterPlacement,
  type UdcDataViewPagingTogglePlacement,
  type UdcDataViewToolbarPlacement,
  type UdcPagerOptions,
  type UdcPagingToggleIcons,
} from "./chrome.js";
export type { DataViewHostCount } from "./useDataViewModel.js";

export function UdcDataView(props: UdcDataViewProps) {
  const { urlState, urlPrefix } = props;
  const inEffect = useUrlStateAdapter();
  // One memory store per mounted view; created even when unused, it costs an object.
  const [memory] = useState(createMemoryUrlStateAdapter);
  const base =
    urlState === "memory" ? memory : urlState && urlState !== "url" ? urlState : inEffect;
  const adapter = useMemo(
    () => (urlPrefix ? prefixUrlStateAdapter(base, urlPrefix) : base),
    [base, urlPrefix],
  );
  // Without these props the tree is exactly today's: no provider of its own.
  const body = props.cells ? (
    <UdcCellsProvider cells={props.cells}>
      <DataViewBody {...props} />
    </UdcCellsProvider>
  ) : (
    <DataViewBody {...props} />
  );
  if (adapter === inEffect) return body;
  return <UdcUrlStateProvider adapter={adapter}>{body}</UdcUrlStateProvider>;
}

/** N12: a `bare` view's renderer asks for no next page. */
const noNextPage = () => {};

function DataViewBody(props: UdcDataViewProps) {
  const {
    collection,
    toolbarStart,
    toolbarAfterSearch,
    toolbarBeforePaging,
    toolbarEnd,
    renderCount,
    liveIndicator = true,
    virtualize,
    columnResize,
    sortIndicator,
    columnDividers,
    requiredMarkers,
  } = props;
  const { Button, Segmented, Skeleton, useToast } = useUiKit();
  const { toast } = useToast();
  const { t, tMaybe, locale, intlLocale, setSectionTerms } = useI18n();
  const hasIcon = useWebHasIcon();
  // The row actions ask through the kit's dialog and report through its toast.
  const { confirm, dialog: rowDialog } = useConfirmDialog();
  // N12: `chrome="bare"`, a table in the page's flow. Infinite with one load (the rows below never
  // ask for more) works for an offset and a cursor source alike; no selection unless the host
  // asks for it (`selectable`) or for the bulk bar. Web only: a native view is `embedded` there.
  const asked = resolveChrome(props.chrome);
  const bare = asked.preset === "bare";
  const m = useDataViewModel<RendererEntry>({
    ...props,
    ...(bare
      ? {
          pagingMode: "infinite" as const,
          selectable: props.selectable ?? (asked.bulkBar ? undefined : false),
        }
      : {}),
    renderers: props.renderers,
    t,
    tMaybe,
    locale,
    intlLocale,
    hasIcon,
    confirm,
    notify: toast,
  });
  const {
    chrome,
    describe,
    live,
    view,
    schema,
    section,
    title,
    description,
    docText,
    state,
    onDoc,
    onSource,
    onPage,
    sort,
    userTree,
    setUserTree,
    folder,
    folderNav,
    previewRow,
    setPreviewRow,
    listSearch,
    filter,
    baseFilter,
    unwindowedFilter,
    chartWindow,
    onChart,
    countMatches,
    entry,
    page,
    limit,
    data,
    feed,
    bulkDefs,
    selection,
    selecting,
    moreThanLoaded,
    rowActions,
    activation,
    fieldLabel,
    chipLabel,
    onSearch,
    userFiltered,
    count,
    hostCount,
    fetchedAt,
    stale,
    tabs,
    showTabs,
    showToggle,
    resetKey,
  } = m;
  const folderOpts = view?.folder_options;
  // L7: the host's `renderCount` for the renderer's footer; none, no context (today's footer).
  const countValue = useMemo(
    () => (renderCount ? { count: hostCount, render: renderCount } : null),
    [renderCount, hostCount],
  );

  // Labels typed in the field form live in the schema; the headers read them through i18n.
  useEffect(() => {
    if (schema) setSectionTerms(section, schemaLabelTerms(schema));
  }, [schema, section, setSectionTerms]);

  const editor = useSchemaEditor({ collection, schema, fieldLabel });
  // J4, Q1: the hidden table columns and their order, for the toolbar's menu and the table.
  const tableColumns = useDataViewTableColumns({
    collection,
    live,
    onTable: !onPage && state.tab === "table" && entry !== undefined,
    fieldLabel,
    columnVisibility: props.columnVisibility,
    hiddenColumns: props.hiddenColumns,
    onHiddenColumnsChange: props.onHiddenColumnsChange,
    columnOrdering: props.columnOrdering,
    columnOrder: props.columnOrder,
    onColumnOrderChange: props.onColumnOrderChange,
    onTableColumns: props.onTableColumns,
  });
  const columnsMenu = tableColumns.menu;
  // N11: `height="content"`: the view as tall as what it shows. A tab whose renderer draws at its
  // own height (the table, the cards) gets it; any other tab a box of a set height to fill.
  // N12: `bare` is always as tall as its rows, all of them in the page's flow (no `maxRows`).
  const contentMode = bare || props.height === "content";
  const maxRows = contentMode && !bare ? resolveMaxRows(props.maxRows) : undefined;
  // N12: the renderer of a `bare` view is told everything is loaded: no sentinel, no key, asks
  // for a next page. The count (`onCount`'s `total` and `loaded`) is the list's, untouched.
  const rendererData = useMemo(
    () => (bare ? { ...data, hasNextPage: false, fetchNextPage: noNextPage } : data),
    [bare, data],
  );
  const naturalTab = !onDoc && !onSource && (entry === undefined || entry.contentHeight === true);
  const fillBox = contentMode && live !== undefined && !naturalTab;
  // O2: `height="fit"`: the view as tall as what it shows, at most what `"fill"` gives it. The
  // view, its frame and the renderer take their content's height as their basis and shrink to
  // the parent's; a tab whose renderer needs a height (kanban, calendar, …) keeps `"fill"`.
  const fitMode = !contentMode && props.height === "fit" && naturalTab;

  if (describe.error) {
    return (
      <div className="udc:flex udc:flex-1 udc:items-center udc:justify-center">
        <ErrorState error={describe.error} onRetry={() => void describe.refetch()} />
      </div>
    );
  }

  // Where the toolbar and the paging toggle stand (J1): left out, where they always stood.
  const outside = chrome.toolbarPlacement === "outside";
  const toggleInToolbar = chrome.pagingTogglePlacement === "toolbar";
  // In the toolbar the toggle needs a toolbar: `toolbar: false` draws none.
  const toggleAbove = showToggle && !toggleInToolbar;
  const toggleInBar = showToggle && toggleInToolbar && chrome.toolbar;
  // P9: a host's icons; a key left out keeps today's, `null` draws the label alone.
  const toggleIcons = chrome.pagingToggleIcons;
  const pagingToggle = (
    <Segmented<PagingMode>
      aria-label={t("APP", "PAGING")}
      data-testid="paging-toggle"
      {...(toggleInToolbar ? { className: TOOLBAR_TOGGLE } : {})}
      value={state.mode}
      onChange={state.setMode}
      options={[
        {
          value: "pages",
          testId: "paging-pages",
          label: (
            <>
              {toggleIcons.pages === undefined ? <Rows3 /> : toggleIcons.pages}
              {t("APP", "PAGING_PAGES")}
            </>
          ),
        },
        {
          value: "infinite",
          testId: "paging-infinite",
          label: (
            <>
              {toggleIcons.infinite === undefined ? <InfinityIcon /> : toggleIcons.infinite}
              {t("APP", "PAGING_INFINITE")}
            </>
          ),
        },
      ]}
    />
  );
  // Outside the frame a row stands on the page: the frame's side inset, and the gap above the
  // next row (`--udc-data-view-toolbar-gap`, 8 px by default).
  const outsideRow = cn(
    chrome.frame && "udc:mx-6",
    "udc:mb-[var(--udc-data-view-toolbar-gap,0.5rem)]",
  );
  // A row of its own (pills, folder bar, bulk bar) outside the frame: a small card of its own.
  const outsideCard = cn(outsideRow, "udc:rounded-lg udc:border udc:border-border");

  // The toolbar's filter group: the view's chips, the filter builder's Filter button.
  const showChips = Boolean(view?.filters?.length && chrome.chips);
  const showFilterBuilder = Boolean(live?.filterable.fields.length && chrome.filterBuilder);
  // A host's slot in the toolbar (O1): `flex: 0 1 auto`, as wide as its content and never wider
  // than the row. The groups after the search share one wrapping row; a group goes to the next
  // row only when it does not fit beside the previous one. A content whose max-content width is
  // more than it draws (an `<input>` of the default size, a long label that truncates) still
  // makes its slot that wide: that is the content's width to set.
  const SLOT = cn(
    "udc:flex udc:flex-initial udc:min-w-0 udc:max-w-full udc:items-center",
    TOOLBAR_GAP,
  );
  // The host's slot after the search (J2): only when it has something to draw.
  const afterSearch =
    toolbarAfterSearch != null && toolbarAfterSearch !== false ? (
      <div data-testid="toolbar-after-search" data-part="toolbar-after-search" className={SLOT}>
        {toolbarAfterSearch}
      </div>
    ) : null;
  // The host's slot before the columns menu and the paging toggle (L6).
  const beforePaging =
    toolbarBeforePaging != null && toolbarBeforePaging !== false ? (
      <div
        data-testid="toolbar-before-paging"
        data-part="toolbar-before-paging"
        className={cn(SLOT, !view && "udc:ml-auto")}
      >
        {toolbarBeforePaging}
      </div>
    ) : null;

  // The toolbar and the rows of their own under it: inside the frame by default, before it when
  // the toolbar stands outside. Each group carries a `data-part` (J2), a stable hook for a
  // host's CSS: `toolbar`, `toolbar-start`, `toolbar-search`, `toolbar-after-search`,
  // `toolbar-filters`, `toolbar-info`, `toolbar-before-paging` (inside the info group),
  // `toolbar-end`.
  const toolbarRow = chrome.toolbar ? (
    <div
      data-testid="toolbar"
      data-part="toolbar"
      className={cn(
        "udc-toolbar",
        onPage
          ? "udc:hidden"
          : outside
            ? cn("udc:flex udc:flex-wrap udc:items-center", TOOLBAR_GAP, outsideRow)
            : cn(
                "udc:flex udc:flex-wrap udc:items-center udc:border-b udc:border-border udc:px-3 udc:py-2.5",
                TOOLBAR_GAP,
              ),
      )}
    >
      {toolbarStart != null && toolbarStart !== false ? (
        <div data-testid="toolbar-start" data-part="toolbar-start" className={SLOT}>
          {toolbarStart}
        </div>
      ) : null}
      {view ? (
        <>
          {/* A view without a `search` block has nothing to search: no box. */}
          {view.search && chrome.search ? (
            <SearchBox
              value={state.search}
              onChange={onSearch}
              label={m.searchLabel}
              debounceMs={m.searchDebounceMs}
              placeholder={
                tMaybe(section, "SEARCH_PLACEHOLDER") ??
                view.search.placeholder ??
                t("APP", "SEARCH")
              }
            />
          ) : null}
          {afterSearch}
          {/* Its natural width: on a narrow screen the chips wrap as one group, under the search.
              With neither the chips nor the Filter button there is no group (O1): an empty one
              would still cost the row a gap. */}
          {showChips || showFilterBuilder ? (
            <div
              data-part="toolbar-filters"
              className="udc:flex udc:flex-wrap udc:items-center udc:gap-1.5"
            >
              {showChips && view.filters ? (
                <FilterChips
                  configs={view.filters}
                  state={state.chips}
                  onChange={state.setChips}
                  label={chipLabel}
                  schema={schema}
                />
              ) : null}
              {showFilterBuilder && live ? (
                <FilterBuilder
                  fields={live.filterable.fields}
                  tree={userTree}
                  onChange={setUserTree}
                  fieldLabel={fieldLabel}
                  schema={schema}
                  {...(countMatches ? { countMatches } : {})}
                />
              ) : null}
            </div>
          ) : null}
          {/* Wraps in a narrow pane rather than push the page sideways (360px). */}
          <div
            data-part="toolbar-info"
            className={cn(
              "udc:ml-auto udc:flex udc:max-w-full udc:min-w-0 udc:flex-wrap udc:items-center",
              TOOLBAR_GAP,
            )}
          >
            {entry?.toolbar && live ? (
              <entry.toolbar collection={collection} describe={live} />
            ) : null}
            {chartWindow ? <ChartWindowControl win={chartWindow} clearable={!onChart} /> : null}
            {liveIndicator ? <LiveIndicator status={feed.status} /> : null}
            {chrome.freshness ? (
              <Freshness fetchedAt={fetchedAt} stale={stale} source={live?.source} />
            ) : null}
            {chrome.count ? (
              <span
                className={cn("udc:whitespace-nowrap udc:tabular-nums", COUNT_TEXT)}
                data-testid="row-count"
                data-shown={count.shown}
                data-total={count.total ?? undefined}
                data-loading={count.pending ? true : undefined}
              >
                {count.pending ? (
                  <Skeleton className="udc:h-3 udc:w-24" />
                ) : renderCount ? (
                  renderCount(hostCount)
                ) : (
                  count.text
                )}
              </span>
            ) : null}
            {beforePaging}
            {columnsMenu?.enabled && chrome.columnsMenu ? <UdcColumnsMenu /> : null}
            {toggleInBar ? pagingToggle : null}
          </div>
        </>
      ) : (
        <>
          <Skeleton className="udc:h-[var(--udc-toolbar-control-height,2rem)] udc:w-80" />
          {afterSearch}
          <Skeleton className="udc:h-7 udc:w-20 udc:rounded-full" />
          <Skeleton className="udc:h-7 udc:w-24 udc:rounded-full" />
          {beforePaging}
        </>
      )}
      {toolbarEnd != null && toolbarEnd !== false ? (
        <div
          data-testid="toolbar-end"
          data-part="toolbar-end"
          className={cn(SLOT, !view && !beforePaging && "udc:ml-auto")}
        >
          {toolbarEnd}
        </div>
      ) : null}
    </div>
  ) : null;
  const pillsRow =
    live && userTree && !onPage ? (
      <div
        data-testid="filter-pills"
        className={
          outside
            ? cn(
                "udc:flex udc:flex-wrap udc:items-center udc:gap-1.5 udc:bg-muted/40 udc:px-3 udc:py-2",
                outsideCard,
              )
            : "udc:flex udc:flex-wrap udc:items-center udc:gap-1.5 udc:border-b udc:border-border udc:bg-muted/40 udc:px-3 udc:py-2"
        }
      >
        <FilterPills
          fields={live.filterable.fields}
          tree={userTree}
          onChange={setUserTree}
          fieldLabel={fieldLabel}
          schema={schema}
        />
        <Button size="sm" variant="ghost" className="udc:ml-auto" onClick={() => setUserTree(null)}>
          {t("APP", "CLEAR")}
        </Button>
      </div>
    ) : null;
  const folderRow =
    folderNav && !onPage ? (
      <FolderBar
        folder={folder}
        onOpen={folderNav.open}
        {...(outside ? { className: outsideCard } : {})}
      />
    ) : null;
  const bulkRow =
    selecting && !onPage && !selection.isEmpty && chrome.bulkBar ? (
      <BulkBar
        collection={collection}
        section={section}
        defs={bulkDefs}
        selection={selection}
        filter={filter}
        moreThanLoaded={moreThanLoaded}
        total={data.total}
        handlers={props.actions}
        {...(listSearch === undefined ? {} : { allMatching: false })}
        {...(outside ? { className: outsideCard } : {})}
      />
    ) : null;
  const rows = (
    <>
      {toolbarRow}
      {pillsRow}
      {folderRow}
      {bulkRow}
    </>
  );

  // J4: the menu's state reaches a `<UdcColumnsMenu />` in any of the view's slots.
  const drawn = (
    <div
      className={cn(
        "udc-data-view udc:flex udc:flex-col",
        contentMode
          ? "udc:flex-none"
          : fitMode
            ? "udc:max-h-full udc:min-h-0 udc:flex-initial"
            : "udc:min-h-0 udc:flex-1",
      )}
      data-testid="data-view"
      data-height={contentMode ? "content" : fitMode ? "fit" : "fill"}
      data-collection={collection}
    >
      {chrome.header || toggleAbove || showTabs ? (
        <header className="udc:flex udc:flex-wrap udc:items-end udc:justify-between udc:gap-x-6 udc:gap-y-2 udc:px-6 udc:pt-5 udc:pb-4">
          {chrome.header ? (
            <div className="udc:min-w-0" data-testid="data-view-title">
              <h1 className="udc:text-lg udc:font-semibold udc:tracking-tight">{title}</h1>
              {description ? (
                <p className="udc:text-[13px] udc:text-muted-foreground">{description}</p>
              ) : null}
            </div>
          ) : null}
          {/* The tabs scroll inside a narrow pane rather than push the page sideways (360px). */}
          <div
            className={cn(
              "udc-scroll-thin udc:flex udc:max-w-full udc:min-w-0 udc:flex-wrap udc:items-center udc:gap-2 udc:overflow-x-auto",
              !chrome.header && "udc:ml-auto",
            )}
          >
            {toggleAbove ? pagingToggle : null}
            {toggleAbove && showTabs ? (
              <span aria-hidden className="udc:mx-1 udc:h-5 udc:w-px udc:bg-border-strong/70" />
            ) : null}
            {showTabs ? (
              <Segmented
                aria-label="Renderer"
                data-testid="tab-switch"
                value={state.tab}
                onChange={state.setTab}
                options={tabs.map(({ name, entry: e, doc, label, disabled, tooltip }) => {
                  if (doc) {
                    const PageIcon = name === SOURCE_TAB ? FileCode2 : BookOpen;
                    return {
                      value: name,
                      testId: `tab-${name}`,
                      label: (
                        <>
                          <PageIcon />
                          {label}
                        </>
                      ),
                    };
                  }
                  const Icon = e?.icon;
                  return {
                    value: name,
                    testId: `tab-${name}`,
                    disabled,
                    ...(tooltip === undefined ? {} : { tooltip }),
                    label: (
                      <>
                        {Icon ? <Icon /> : null}
                        {label}
                      </>
                    ),
                  };
                })}
              />
            ) : null}
          </div>
        </header>
      ) : null}

      {outside ? rows : null}

      <div
        data-testid="data-view-frame"
        data-framed={chrome.frame}
        data-fill-box={fillBox ? true : undefined}
        className={cn(
          "udc:flex udc:flex-col udc:overflow-hidden",
          chrome.frame &&
            "udc:mx-6 udc:mb-6 udc:rounded-xl udc:border udc:border-border udc:bg-surface udc:shadow-sm udc:shadow-black/[0.03]",
          // `"content"`: no height from the parent; a tab that needs one gets a box of its own.
          !contentMode
            ? fitMode
              ? "udc:min-h-0 udc:flex-initial"
              : "udc:min-h-0 udc:flex-1"
            : fillBox
              ? "udc:h-[var(--udc-data-view-fill-height,30rem)] udc:flex-none"
              : "udc:flex-none",
        )}
      >
        {outside ? null : rows}

        {live && onDoc && docText ? (
          <DocTab markdown={docText} />
        ) : live && onSource ? (
          <SourceTab collection={collection} />
        ) : live && entry ? (
          // J9: the host's `emptyState` and `filtered`, for every `EmptyState` the renderer draws.
          <DataViewEmptyContext.Provider value={m.emptyContext}>
            <DataViewCountContext.Provider value={countValue}>
              <DataViewPagerContext.Provider value={chrome.pager}>
                <entry.component
                  key={state.tab}
                  collection={collection}
                  describe={live}
                  data={rendererData}
                  filter={filter}
                  baseFilter={baseFilter}
                  chartWindow={chartWindow}
                  unwindowedFilter={unwindowedFilter}
                  search={state.search}
                  {...(listSearch === undefined ? {} : { listSearch })}
                  sort={sort}
                  onSort={m.onSort}
                  mode={state.mode}
                  page={page}
                  limit={limit}
                  onPage={state.setPage}
                  filtered={userFiltered}
                  onClearFilters={state.clearFilters}
                  resetKey={resetKey}
                  onSchemaAction={m.schemaEditable ? editor.open : undefined}
                  onCount={m.onRendererCount}
                  folder={folderNav}
                  {...activation}
                  {...(selecting ? { selection } : {})}
                  {...(selecting && props.selectVisibility !== undefined
                    ? { selectVisibility: props.selectVisibility }
                    : {})}
                  {...(selecting && props.selectionLabels !== undefined
                    ? { selectionLabels: props.selectionLabels }
                    : {})}
                  {...(selecting && props.selectControl !== undefined
                    ? { selectControl: props.selectControl }
                    : {})}
                  {...(rowActions ? { rowActions } : {})}
                  {...(virtualize === undefined ? {} : { virtualize })}
                  {...(columnResize === undefined ? {} : { columnResize })}
                  {...(sortIndicator === undefined ? {} : { sortIndicator })}
                  {...(props.defaultSort === undefined ? {} : { defaultSort: props.defaultSort })}
                  {...(columnDividers === undefined ? {} : { columnDividers })}
                  {...(requiredMarkers === undefined ? {} : { requiredMarkers })}
                  {...(tableColumns.hidden.on ? { hiddenColumns: tableColumns.hidden.hidden } : {})}
                  {...(tableColumns.order.on ? { columnOrder: tableColumns.order.order } : {})}
                  {...(props.calendar ? { calendar: props.calendar } : {})}
                  {...(props.kanban ? { kanban: props.kanban } : {})}
                  {...(props.kanbanLanes ? { kanbanLanes: props.kanbanLanes } : {})}
                  {...(props.kanbanColumns ? { kanbanColumns: props.kanbanColumns } : {})}
                  {...(props.planner ? { planner: props.planner } : {})}
                  {...(chrome.footer ? {} : { footer: false })}
                  {...(chrome.footerPlacement === "inline"
                    ? {}
                    : { footerPlacement: chrome.footerPlacement })}
                  {...(contentMode && entry.contentHeight
                    ? { height: "content" as const, ...(maxRows === undefined ? {} : { maxRows }) }
                    : fitMode
                      ? { height: "fit" as const }
                      : {})}
                  {...(props.chartView ? { chartView: props.chartView } : {})}
                  {...(props.onChartViewChange
                    ? { onChartViewChange: props.onChartViewChange }
                    : {})}
                />
              </DataViewPagerContext.Provider>
            </DataViewCountContext.Provider>
          </DataViewEmptyContext.Provider>
        ) : live ? (
          <NoRendererState name={state.tab} />
        ) : (
          <div className="udc:flex udc:flex-col udc:gap-3 udc:p-4">
            {Array.from(
              { length: contentSkeletonRows(contentMode ? "content" : "fill", maxRows, limit, 10) },
              (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
                <Skeleton key={i} className="udc:h-6" />
              ),
            )}
          </div>
        )}
      </div>
      {editor.dialogs}
      {rowActions ? rowDialog : null}
      {folderOpts?.preview ? (
        <FilePreview
          collection={collection}
          row={previewRow}
          pathField={folderOpts.path_field}
          onClose={() => setPreviewRow(null)}
        />
      ) : null}
    </div>
  );
  return (
    <UdcTableColumnsContext.Provider value={columnsMenu}>
      {/* Q4: the menu's sortable list, from this view's own registry when it has one. */}
      <ColumnsMenuListContext.Provider
        value={
          props.renderers
            ? (rendererEntry(props.renderers, "table")?.columnsMenuList ?? null)
            : undefined
        }
      >
        {drawn}
      </ColumnsMenuListContext.Provider>
    </UdcTableColumnsContext.Provider>
  );
}
