// The data view's composition without its markup (React Native 2/19): what
// `UdcDataView` computes before it draws anything — describe and the live view, the URL state,
// the composed filters, the paged list, the count, the selection, the row actions, the tabs.
// The web's `UdcDataView` is its first consumer; a native data view draws the same model.
// No i18n and no icon registry here (the headless graph has no `.tsx`): `t`, the locale and
// `hasIcon` are arguments, as are `confirm` and `notify` for the row actions.

import {
  type ActionDef,
  type FilterChipConfig,
  type FilterNode,
  type Row,
  resolveSearchDebounceMs,
  SORT_CYCLE_DEFAULT,
  type SortKey,
  sourceAnswersSearch,
} from "@jsudc/core";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BulkActionHandlers } from "../actions/bulk.js";
import {
  type ActionConfirm,
  type ActionNotify,
  type TranslateMaybe,
  useRowActions,
} from "../actions/executor.js";
import { rowActionDefs, rowActionsDisplay, rowActionsMax } from "../actions/row.js";
import type { CalendarHostOptions } from "../calendar/host.js";
import { useChartWindow } from "../chart/useChartWindow.js";
import { andWindow } from "../chart/window.js";
import type { KanbanColumnsProp, KanbanHostOptions, KanbanLanesProp } from "../kanban/host.js";
import { humanize } from "../lib/storage.js";
import type { Translate } from "../lib/translate.js";
import type { FolderNav, RendererCount, RendererEntryBase } from "../renderers/base.js";
import { useRendererRegistry } from "../renderers/context.js";
import { rendererEntry, rendererTabs, resolveTab } from "../renderers/registry.js";
import { rowActivationEnabled } from "../rows/useRowActivation.js";
import {
  type RowSelectControl,
  type RowSelectionLabels,
  type RowSelectionState,
  type RowSelectVisibility,
  useRowSelection,
} from "../rows/useRowSelection.js";
import { useUdcChanges } from "../udc/changes.js";
import { useUdcClient } from "../udc/client.js";
import { useUdcCollection, useUdcDescribe } from "../udc/hooks.js";
import { type PagingMode, udcKeys } from "../udc/keys.js";
import { resolveChrome, type UdcDataViewChrome, type UdcDataViewChromePreset } from "./chrome.js";
import { composeFilter } from "./compose.js";
import type { DataViewEmptyStateRender, DataViewEmptyValue } from "./emptyState.js";
import type { CountMatches, FilterMatchCount } from "./filterWords.js";
import { joinFolder, splitFolder } from "./folder.js";
import type { DataViewHeight } from "./height.js";
import { liveDescribe, liveSort, pruneTree, sourceSortable } from "./liveView.js";
import { cycleSort } from "./urlState.js";
import { DOC_TAB, SOURCE_TAB, useDataViewState } from "./useDataViewState.js";

/** The entry members the model reads: whether the tab pages the list, offers the schema editor. */
type ModelEntry = Pick<RendererEntryBase<never, unknown>, "paging" | "editMode" | "labelKey">;

/**
 * What a data view is given: the props of `UdcDataView` that are not markup.
 */
export interface DataViewModelProps<E extends ModelEntry = RendererEntryBase> {
  collection: string;
  /** The renderers this view draws its tabs with; the provider's registry when absent. */
  renderers?: Readonly<Record<string, E>> | undefined;
  /**
   * A filter of the host's (the open folder of a mail client): ANDed into every
   * list the view and its renderers load, counted in "of M", but not shown as a
   * chip or pill, not written to the URL, not removed by "clear filters" and not
   * "the user filtered" for the empty state.
   */
  filter?: FilterNode | undefined;
  /** Which parts of the view's frame are drawn: everything by default. See `UdcDataViewChrome`. */
  chrome?: UdcDataViewChromePreset | UdcDataViewChrome | undefined;
  /**
   * N11 (0.22.0): where the view's height comes from. `"fill"` (default, as before): the view
   * fills its parent (a flex column or a box of a set height) and its rows scroll inside.
   * `"content"`: the view takes no height from its parent and is as tall as what it shows, for a
   * list inside a page that scrolls as a whole: the header, the toolbar (wrapping makes it
   * taller), the table's header row, its rows and its footer; no blank space under the last
   * row. The table's rows scroll inside only past `maxRows`; the cards flow at their natural
   * height. Renderers that need a height (kanban, calendar, planner, map, chart, tree, the
   * Docs / Source tabs) keep their fill layout in a box `--udc-data-view-fill-height` tall
   * (30rem by default). O2 (0.23.0): `"fit"`: as tall as what it shows, as under `"content"`,
   * but at most as tall as `"fill"` would make it: a short list ends under its footer with no
   * blank space in the frame, a long one fills its parent and its rows scroll inside, the row
   * window and Infinite loading as under `"fill"` (`maxRows` is ignored). The table and the cards;
   * any other tab keeps `"fill"`. The parent is the one `"fill"` needs (a flex column, or a box
   * of a set height). Web only: React Native accepts it and ignores it. See README "Height".
   */
  height?: DataViewHeight | undefined;
  /**
   * N11 (0.22.0): with `height="content"`, the table's rows show at most this many rows (a whole
   * number, at least 1); past it they scroll inside a box `maxRows` rows tall, and the row window
   * and Infinite loading keep working in it. Left out, every loaded row is in the page's flow
   * (the row window is then off). Ignored with `height="fill"` and `height="fit"`.
   */
  maxRows?: number | undefined;
  /** The paging mode to open in, instead of the view's `pagination`. */
  pagingMode?: PagingMode | undefined;
  /**
   * The rows of each load in `infinite` mode, instead of the view's `page_size_default` (else
   * 50), and the rows on a page in `pages` mode too unless `pagesPageSize` or the view's
   * `page_size_pages` says otherwise. The count, the pager and "select all on page" follow it.
   * A new value on a mounted view goes back to page 1, as a new filter does; the active row
   * stays. Not written into the URL. See README "Long lists".
   */
  pageSize?: number | undefined;
  /**
   * N6 (0.22.0): the rows on a page in `pages` mode only, instead of the view's
   * `page_size_pages`, `pageSize` and `page_size_default` (in that order). Infinite mode keeps
   * `pageSize`, else `page_size_default`. A switch of mode goes to page 1 and loads at the size
   * of the new mode. Ignored by a source that pages by cursor only (it has no `pages` mode).
   * See README "Long lists".
   */
  pagesPageSize?: number | undefined;
  /**
   * The order the rows come in until the user picks one, instead of the view's `default_sort`
   * (`[]`: none, even if the view has one). Sent as the list's `sort` while the URL state has no
   * `sort`, shown in the headers, not written into the URL; it steps aside while a search
   * answered by the source is typed. See README "Default sort".
   */
  defaultSort?: readonly SortKey[] | undefined;
  /**
   * A row was activated: Enter on it, or a plain click. With a `row_link` view
   * a plain click then activates, and Cmd / Ctrl-click or the middle button
   * follow the link. Passing this, `activeRowId` or `onActiveRowChange` turns
   * on row activation: one tab stop for the rows, ArrowUp / ArrowDown, `j` /
   * `k`, Home / End move the active row, Enter activates it.
   */
  onRowActivate?: ((row: Row) => void) | undefined;
  /**
   * The row drawn as active (`aria-selected`, `data-active`, `--selected`).
   * Passed: controlled (`null` for none; follow `onActiveRowChange`). Left out
   * while activation is on: the view keeps it itself.
   */
  activeRowId?: string | null | undefined;
  /** The active row changed by the user: the keys (no Enter needed) or a click on another row. */
  onActiveRowChange?: ((row: Row | null) => void) | undefined;
  /**
   * Row selection (checkboxes in the table and the cards, the bulk bar):
   * `true` or `false` forces it on or off. Left out, it is on when the view
   * says `multiselect: true` or declares `bulk_actions`.
   */
  selectable?: boolean | undefined;
  /**
   * M9: the selected row ids, controlled by the host (follow `onSelectionChange`). The view
   * then shows exactly these ids as selected and never clears them itself: not on a new filter,
   * search, sort, page or refetch. That is how a selection "survives the filter": a person
   * picks rows from several filtered views and the host holds all of them. An id whose row is
   * not loaded, or not in the current filter, stays in the list. Ids only: "select all N that
   * match" is not offered (a list of ids cannot express it); the header checkbox selects or
   * clears the loaded rows and leaves the other ids alone, and its checked / mixed / empty
   * state is that of the loaded rows. Left out: the view keeps the selection itself and clears
   * it when the filter or the search changes, as before.
   */
  selection?: readonly string[] | undefined;
  /**
   * M9: the selected ids after each change. With `selection`: every change the user makes (a
   * checkbox, Space, a shift-range, the header checkbox, the bulk bar's clear, what a bulk action
   * leaves selected). Without it (the host only listens): every change while the selection is
   * in id mode, including the clearing a new filter or search does; NOT called while it is
   * "every row that matches" (the bulk bar's offer), which ids cannot name: listen to
   * `onSelectionStateChange` for that.
   */
  onSelectionChange?: ((ids: string[]) => void) | undefined;
  /**
   * M9: the whole selection after each change, in either mode (`RowSelectionState`: `{ mode:
   * "ids", ids }` or `{ mode: "matching", except }`, both with the shift-range `anchor`).
   */
  onSelectionStateChange?: ((state: RowSelectionState) => void) | undefined;
  /**
   * M9: when the table draws its selection checkboxes (`RowSelectVisibility`): `"always"`
   * (default) or `"hover"`. The web table only; the cards and React Native ignore it.
   */
  selectVisibility?: RowSelectVisibility | undefined;
  /**
   * P5: what draws the selection checkboxes (`RowSelectControl`): `"native"` (default), the
   * browser's, or `"kit"`, the UI kit's `Checkbox`. The web table and cards; React Native
   * ignores it.
   */
  selectControl?: RowSelectControl | undefined;
  /**
   * M9: the accessible names of the selection checkboxes (`RowSelectionLabels`): `all` the
   * table's header checkbox, `row(row)` a row's or a card's. Default `APP.SELECT_PAGE` /
   * `APP.SELECT_ROW`. The web only; React Native ignores it.
   */
  selectionLabels?: RowSelectionLabels | undefined;
  /**
   * Handlers of the view's `bulk_actions`, by `kind`, before the provider's
   * (`UdcProvider actions`). An action without one goes to the server: see
   * README "Selection and bulk actions".
   */
  actions?: BulkActionHandlers | undefined;
  /**
   * The filter builder's footer says how many rows the draft would leave ("4 of 12 rows
   * match"), asked while the user edits (debounced) through the view's own list request: the
   * draft composed with the search, the chips and the host's filter. Off by default: each
   * edit costs two counted requests.
   */
  filterMatchCount?: boolean | undefined;
  /**
   * The host's functions for the calendar tab (`CalendarHostOptions`): `beforeChange` is asked
   * before a move, a resize, an edit or a Delete writes, and answers with the patch to send,
   * `false` (nothing is sent, the event snaps back) or `"handled"` (the host wrote it; the window
   * is listed again). Functions only: the calendar's settings are `calendar_options`. Read anew
   * on each call, so an inline object is fine. Other renderers ignore it.
   */
  calendar?: CalendarHostOptions | undefined;
  /**
   * The host's functions for the kanban tab (`KanbanHostOptions`): `beforeMove` is asked once
   * per card drop before anything is written, and answers with the patch to send, `false`
   * (nothing is sent, the card goes back) or `"handled"` (the host wrote it; the cards are
   * listed again); `canDrop` says which columns a dragged card may land in; `onCardOpen`
   * replaces the kanban's own card detail. Functions only: the kanban's settings are
   * `kanban_options`. Read anew on each call, so an inline object is fine. Other renderers
   * ignore it.
   */
  kanban?: KanbanHostOptions | undefined;
  /**
   * The web kanban's lanes (swimlanes), as data (`KanbanLanesProp`): `field` controls the lane
   * field (`null`: no lanes; leave it out and the kanban keeps the choice, starting at
   * `kanban_options.lanes.field`), `onFieldChange` hears the "Lanes:" select, `lanes` names the
   * lanes and their order, `emptyLabel` / `hideEmpty` override the option. React Native
   * ignores it.
   */
  kanbanLanes?: KanbanLanesProp | undefined;
  /**
   * The web kanban's folded columns (K1, `KanbanColumnsProp`), on the plain board and the lanes
   * board: `folded` controls them (bucket ids; before `kanbanLanes.folded.columns`),
   * `onFoldedChange` hears every column folded or unfolded. Folding is on where
   * `kanban_options.board.buckets_foldable` says. React Native ignores it.
   */
  kanbanColumns?: KanbanColumnsProp | undefined;
  /**
   * J1 (0.19.0): the host hears the count of rows that match the search, the chips, the filter
   * builder and its own `filter` — for a title such as "Support (71)" when the view draws no
   * count of its own (`chrome.toolbar: false`, `chrome.count: false`; it is called with those
   * too). `total` is every matching row, `null` when the source does not count
   * (`total_count: false`); `loaded` is how many of them the view has (the page in `pages`
   * mode, everything loaded so far in `infinite` mode). Called once the count settles and again
   * whenever it changes; never while a new count is on its way (the first page, a new search
   * or filter being fetched), so it never repeats a stale number. Not to be confused with
   * `RendererProps.onCount`, which a renderer reports to the view; on a renderer without paging
   * (tree, map, chart, kanban, calendar, planner) this reports what that renderer counts.
   */
  onCount?: ((count: DataViewHostCount) => void) | undefined;
  /**
   * J3 (0.19.0): how long the search box waits after the last keystroke, in ms, over the view's
   * `search.debounce_ms` (else 300). `0` searches on every keystroke. A value that is not a
   * whole number ≥ 0 is ignored.
   */
  searchDebounceMs?: number | undefined;
  /**
   * J9 (0.19.0): the host's own empty state, drawn in place of the built-in one by every renderer
   * that draws one (the table's under its header, inside its frame). `ctx.filtered`: the user
   * filtered, or the host said so (`filtered`); `ctx.clear()` clears jsudc's own search, chips
   * and filter tree, not the host's `filter` (clear that in your own handler). On React Native
   * the function returns native nodes.
   */
  emptyState?: DataViewEmptyStateRender | undefined;
  /**
   * J9 (0.19.0): the host's own `filter` narrows the list. `filtered` (the model's, and
   * `ctx.filtered` of `emptyState`) is then true, and the built-in empty state shows its
   * "nothing matches" variant, without "Clear filters" unless the user filtered too: that button
   * clears only jsudc's filters, and the host's is the host's to clear (pass `emptyState` for a
   * button of your own). Default `false`: the host's `filter` is a scope, not a filter.
   */
  filtered?: boolean | undefined;
  /**
   * L7: while the list is filtered (`DataViewHostCount.filtered`), ask the source how many rows
   * there are without the user's search, chips and filter tree, for "7 of 23 rows match": one
   * more count-only list (`page.limit: 1`) with the host's `filter` (and the open folder and the
   * chart window) kept. Cached by the query client under the collection's lists, so a mutation
   * and the change feed refresh it with them. Its answer is `DataViewHostCount.unfiltered_total`
   * (`onCount`, `renderCount`), and the built-in count then reads `APP.SHOWING_MATCH`. Off by
   * default: nothing is asked and `unfiltered_total` is `null`.
   */
  countUnfiltered?: boolean | undefined;
}

/**
 * What `onCount` hears (J1), and the web's `renderCount` (L7): every matching row (`null`: the
 * source does not count), how many are loaded, whether the list is filtered and, with
 * `countUnfiltered`, every row without the user's filters.
 */
export interface DataViewHostCount {
  total: number | null;
  loaded: number;
  /**
   * L7: the list is narrowed: the user searched, picked a chip or built a filter tree, or the
   * host said so (`filtered` prop, J9).
   */
  filtered: boolean;
  /**
   * L7: the rows the list would have without the user's search, chips and filter tree (the
   * host's `filter`, the open folder and the chart window kept). Only with `countUnfiltered`
   * and while `filtered`; `null` otherwise, while it is on its way, and when the source does
   * not count.
   */
  unfiltered_total: number | null;
  /**
   * N6 (0.22.0): the paging mode the list is in: the user's choice (the toggle, `?mode=`, the
   * stored choice), else `pagingMode`, else the view's `pagination`. A switch is heard here too.
   */
  mode: PagingMode;
}

/**
 * The platform's words and drawing for the model.
 */
export interface DataViewModelPlatform {
  t: Translate;
  tMaybe: TranslateMaybe;
  /** The UI language (`useI18n().locale`): which README the Doc tab shows. */
  locale: string;
  /** The locale numbers are written in (`useI18n().intlLocale`). */
  intlLocale: string;
  /** Whether the platform draws an icon of this name. Keep it stable (a memo). */
  hasIcon: (name: string) => boolean;
  /** Asks before a row action whose def says `confirm`. */
  confirm: ActionConfirm;
  /** Reports a row action's outcome. */
  notify: ActionNotify;
}

export type UseDataViewModelOptions<E extends ModelEntry = RendererEntryBase> =
  DataViewModelProps<E> & DataViewModelPlatform;

/**
 * One tab of the view: a renderer (`entry` when this platform registered it) or the Doc /
 * Source page (`doc`).
 */
export interface DataViewTab<E> {
  name: string;
  entry: E | undefined;
  doc: boolean;
  /** The tab's words. */
  label: string;
  /** A renderer the view lists but this platform did not register: shown, not usable. */
  disabled: boolean;
  tooltip?: string | undefined;
}

/**
 * The row count: `text` is what it says, `null` while a skeleton shows (`pending`) or when
 * there is nothing to say (a failed first page).
 */
export interface DataViewCount {
  shown: number;
  total: number | null;
  /** No count yet and it is on its way: a placeholder. */
  pending: boolean;
  text: string | null;
}

/** `a AND b AND …` of the parts that are set; `undefined` when none is. */
function andAll(...parts: (FilterNode | undefined)[]): FilterNode | undefined {
  const set = parts.filter((p): p is FilterNode => p !== undefined);
  if (set.length <= 1) return set[0];
  return { and: set };
}

/** A host's page size when it is a whole number of rows, at least 1; `undefined` otherwise. */
function validPageSize(n: number | undefined): number | undefined {
  return n !== undefined && Number.isInteger(n) && n >= 1 ? n : undefined;
}

/**
 * Everything a data view computes before it draws: `UdcDataView`'s composition as data.
 */
export function useDataViewModel<E extends ModelEntry = RendererEntryBase>(
  opts: UseDataViewModelOptions<E>,
) {
  const {
    collection,
    renderers,
    filter: hostFilterProp,
    chrome: chromeProp,
    pagingMode,
    pageSize,
    pagesPageSize,
    defaultSort,
    onRowActivate,
    activeRowId: activeRowIdProp,
    onActiveRowChange: onActiveRowChangeProp,
    selectable,
    selection: selectedIds,
    onSelectionChange,
    onSelectionStateChange,
    actions,
    filterMatchCount = false,
    onCount: onHostCount,
    searchDebounceMs: searchDebounceProp,
    emptyState: emptyStateRender,
    filtered: hostFiltered = false,
    countUnfiltered = false,
    t,
    tMaybe,
    locale,
    intlLocale,
    hasIcon,
    confirm,
    notify,
  } = opts;
  const chrome = resolveChrome(chromeProp);
  // Row activation: off unless the host passed one of its props. Uncontrolled, the view keeps
  // the active row (across tab switches); the renderer always gets it controlled.
  const activationOn = rowActivationEnabled({
    onRowActivate,
    activeRowId: activeRowIdProp,
    onActiveRowChange: onActiveRowChangeProp,
  });
  const activeControlled = activeRowIdProp !== undefined;
  const [ownActiveRowId, setOwnActiveRowId] = useState<string | null>(null);
  const onActiveRowChange = useCallback(
    (row: Row | null) => {
      if (!activeControlled) setOwnActiveRowId(row ? row.__meta.id : null);
      onActiveRowChangeProp?.(row);
    },
    [activeControlled, onActiveRowChangeProp],
  );
  const activation: {
    onRowActivate?: ((row: Row) => void) | undefined;
    activeRowId?: string | null | undefined;
    onActiveRowChange?: (row: Row | null) => void;
  } = activationOn
    ? {
        onRowActivate,
        activeRowId: activeControlled ? activeRowIdProp : ownActiveRowId,
        onActiveRowChange,
      }
    : {};
  // A host passing a new but equal filter object each render keeps the same filter.
  const hostKey = JSON.stringify(hostFilterProp ?? null);
  const hostFilter = useMemo<FilterNode | undefined>(
    () => (hostKey === "null" ? undefined : (JSON.parse(hostKey) as FilterNode)),
    [hostKey],
  );
  const provided = useRendererRegistry<E>();
  const registry = renderers ?? provided;
  const describe = useUdcDescribe(collection);
  // Soft-deleted fields leave the chips, search, cards and any sort or filter in the URL.
  const live = useMemo(
    () => (describe.data ? liveDescribe(describe.data) : undefined),
    [describe.data],
  );
  const view = live?.view;
  const schema = live?.schema;
  // The README in the UI's language, else the English one.
  const docs: Partial<Record<string, string>> | undefined = live?.docs;
  const docText = docs?.[locale] ?? docs?.en;
  const hasSource = live?.capabilities.source_yaml === true;
  const docOn = Boolean(docText) && chrome.docTab;
  const sourceOn = hasSource && chrome.sourceTab;
  // A source that answers search itself (0.5.0) gets the text as `search`, not as `contains`.
  const bySource = sourceAnswersSearch(live?.capabilities);
  // A source that pages by cursor only cannot answer `page.offset`: it stays infinite, and
  // neither the view's `pagination`, `?mode=`, a stored choice nor `pagingMode` change that.
  const byOffset = live?.capabilities.paging?.includes("offset") ?? true;
  const state = useDataViewState(collection, view, {
    doc: docOn,
    source: sourceOn,
    renderers: registry,
    ...(byOffset
      ? {
          ...(pagingMode ? { mode: pagingMode } : {}),
          ...(chrome.pagingToggle ? {} : { fixedMode: true }),
        }
      : { mode: "infinite", fixedMode: true }),
    defaultSort,
    sourceSearch: bySource,
  });
  // The README and the source file are pages of their own: no rows, no toolbar.
  const onSource = state.tab === SOURCE_TAB;
  const onDoc = state.tab === DOC_TAB;
  const onPage = onDoc || onSource;
  // The collection's i18n section, as `tableSection` (i18n) names it: `companies` → `TBL_COMPANIES`.
  const section = `TBL_${collection.toUpperCase()}`;

  // A sort the source does not take (describe.sortable, 0.6.0) never goes out: from the URL, a
  // default or an old link, it would turn the whole list into an error.
  const sortable = useMemo(() => sourceSortable(live), [live]);
  const sort = useMemo(
    () => (schema ? liveSort(state.sort, schema, sortable) : state.sort),
    [state.sort, schema, sortable],
  );
  const tree = useMemo(
    () => (schema ? pruneTree(state.tree, schema) : state.tree),
    [state.tree, schema],
  );

  // A folder listing: the open folder is a condition of the tree, shown as the breadcrumb
  // instead of a filter pill; the builder and the pills edit the rest of the tree.
  const folderOpts = view?.folder_options;
  const { folder, rest: userTree } = useMemo(
    () => (folderOpts ? splitFolder(tree, folderOpts.path_field) : { folder: null, rest: tree }),
    [tree, folderOpts],
  );
  const { setTree } = state;
  const setUserTree = useCallback(
    (next: FilterNode | null) =>
      setTree(folderOpts ? joinFolder(next, folderOpts.path_field, folder) : next),
    [setTree, folderOpts, folder],
  );
  const [previewRow, setPreviewRow] = useState<Row | null>(null);
  const folderNav = useMemo<FolderNav | undefined>(
    () =>
      folderOpts
        ? {
            options: folderOpts,
            open: (path) => setTree(joinFolder(userTree, folderOpts.path_field, path || null)),
            openFile: folderOpts.preview ? setPreviewRow : undefined,
          }
        : undefined,
    [folderOpts, userTree, setTree],
  );

  const listSearch = bySource ? state.search.trim() || undefined : undefined;
  const composedSearch = bySource ? "" : state.search;
  const userFilter = useMemo(
    () =>
      composeFilter({
        search: composedSearch,
        searchConfig: view?.search,
        chips: state.chips,
        chipConfigs: view?.filters,
        tree,
      }),
    [composedSearch, state.chips, tree, view?.search, view?.filters],
  );
  const userBaseFilter = useMemo(
    () =>
      composeFilter({
        search: "",
        searchConfig: view?.search,
        chips: state.chips,
        chipConfigs: view?.filters,
        tree,
      }),
    [state.chips, tree, view?.search, view?.filters],
  );

  // A chart window applies on the chart tab (its default preset), and on every tab of the view
  // once the URL picked one, so the table shows the rows the chart draws.
  const win = useChartWindow(view);
  const onChart = state.tab === "chart";
  const chartWindow = win && !onPage && (onChart || win.explicit) ? win : undefined;
  const windowCond = chartWindow?.cond;
  // The host's filter is ANDed into every list, under whatever the user picked.
  const unwindowedFilter = useMemo(() => andAll(hostFilter, userFilter), [hostFilter, userFilter]);
  const filter = useMemo(
    () => andWindow(unwindowedFilter, windowCond),
    [unwindowedFilter, windowCond],
  );
  const baseFilter = useMemo(
    () => andWindow(andAll(hostFilter, userBaseFilter), windowCond),
    [hostFilter, userBaseFilter, windowCond],
  );

  // The builder's "4 of 12 rows match": the draft in place of the applied tree, composed as
  // `filter` is; "of" is the same without any tree. Only when the host turns it on.
  const client = useUdcClient();
  const countMatchesFn = useCallback<CountMatches>(
    async (draft: FilterNode | null, signal: AbortSignal): Promise<FilterMatchCount> => {
      const compose = (d: FilterNode | null) =>
        andWindow(
          andAll(
            hostFilter,
            composeFilter({
              search: composedSearch,
              searchConfig: view?.search,
              chips: state.chips,
              chipConfigs: view?.filters,
              tree: folderOpts ? joinFolder(d, folderOpts.path_field, folder) : d,
            }),
          ),
          windowCond,
        );
      const count = (f: FilterNode | undefined) =>
        client
          .list(
            {
              collection,
              ...(f ? { filter: f } : {}),
              ...(listSearch === undefined ? {} : { search: listSearch }),
              page: { limit: 1 },
            },
            { signal },
          )
          .then((r) => r.total ?? null);
      const [c, all] = await Promise.all([count(compose(draft)), count(compose(null))]);
      return { count: c, total: all };
    },
    [
      client,
      collection,
      hostFilter,
      composedSearch,
      view?.search,
      view?.filters,
      state.chips,
      windowCond,
      listSearch,
      folderOpts,
      folder,
    ],
  );
  const countMatches = filterMatchCount ? countMatchesFn : undefined;

  const entry = onPage ? undefined : rendererEntry(registry, state.tab);
  const paging = !onPage && (entry?.paging ?? true);
  // A renderer without paging loads its own rows; the count it reports replaces the list's.
  const [ownCount, setOwnCount] = useState<RendererCount | null>(null);

  // N6: the size in force follows the mode. Pages: the host's `pagesPageSize`, the view's
  // `page_size_pages`, then the size both modes share. Infinite: the shared size only. A cursor
  // source is always in infinite mode, so it never reads the pages size.
  const sharedLimit = validPageSize(pageSize) ?? view?.page_size_default ?? 50;
  const limit =
    state.mode === "pages"
      ? (validPageSize(pagesPageSize) ?? view?.page_size_pages ?? sharedLimit)
      : sharedLimit;
  // A new `pageSize` or `pagesPageSize` goes back to page 1: `?p=` is dropped, and until it is
  // gone page 1 is the page, so the old page number is never asked for at the new size. (A
  // switch of mode lands on page 1 by itself: `?p=` is gone in infinite mode.)
  const sizeKey = `${pageSize}|${pagesPageSize}`;
  const [pagedAt, setPagedAt] = useState(sizeKey);
  const resizing = pagedAt !== sizeKey;
  const { setPage } = state;
  useEffect(() => {
    if (!resizing) return;
    if (state.page !== 1) setPage(1);
    else setPagedAt(sizeKey);
  }, [resizing, state.page, setPage, sizeKey]);
  const page = resizing ? 1 : state.page;
  const data = useUdcCollection({
    collection,
    filter,
    sort,
    mode: state.mode,
    pageLimit: limit,
    page,
    enabled: describe.isSuccess && paging,
    capabilities: live?.capabilities,
    refetchInterval: view?.refresh_interval_ms,
    search: listSearch,
  });
  // The change feed's state for the indicator (the list hooks subscribe on their own).
  const feed = useUdcChanges(collection, undefined, {
    capabilities: live?.capabilities,
    enabled: describe.isSuccess,
  });

  // Selection (0.5.0): off unless the view or the host asks. Cleared by a new collection or
  // filter; kept across a sort, a refetch and more pages (the key holds neither). M9: the
  // host's ids (`selection`) instead are never cleared here.
  const bulkDefs: readonly ActionDef[] = view?.bulk_actions ?? [];
  const selectionOn =
    selectable ?? (view?.multiselect === true || (view?.bulk_actions?.length ?? 0) > 0);
  const selection = useRowSelection({
    rows: data.rows,
    total: data.total,
    // A new source search is a new set of rows, as a new filter is.
    resetKey: JSON.stringify(
      listSearch === undefined
        ? [collection, filter ?? null]
        : [collection, filter ?? null, listSearch],
    ),
    selection: selectedIds,
    onSelectionChange,
    onSelectionStateChange,
  });
  const selecting = selectionOn && paging && Boolean(view);
  const moreThanLoaded =
    data.hasNextPage ||
    (data.total !== null
      ? data.total > data.rows.length
      : state.mode === "pages" && data.rows.length >= limit);

  // Row actions (0.5.0): `row_action_defs`, else the kinds of `row_actions`; none, nothing new.
  const rowDefs = useMemo(() => (view ? rowActionDefs(view) : []), [view]);
  const rowActions = useRowActions({
    collection,
    section,
    defs: rowDefs,
    display: view ? rowActionsDisplay(view) : "inline",
    max: view ? rowActionsMax(view) : undefined,
    capabilities: live?.capabilities,
    handlers: actions,
    selection: selecting ? selection : undefined,
    t,
    tMaybe,
    intlLocale,
    hasIcon,
    confirm,
    notify,
  });

  const fieldLabel = useCallback((field: string) => t(section, field), [t, section]);
  const chipLabel = useCallback(
    (cfg: FilterChipConfig) => tMaybe(section, cfg.field) ?? cfg.label ?? humanize(cfg.field),
    [tMaybe, section],
  );
  const { setSearch, setSort } = state;
  const onSearch = useCallback((q: string) => setSearch(q), [setSearch]);
  const onSort = useCallback(
    (field: string, multi: boolean) =>
      setSort(cycleSort(sort, field, multi, view?.sort_cycle ?? SORT_CYCLE_DEFAULT)),
    [setSort, sort, view?.sort_cycle],
  );

  const title = t("COLLECTIONS", collection);
  const description = tMaybe(section, "__DESCRIPTION");

  // The window and the host's filter are not filters the user can clear: "clear filters" leaves them.
  const userFiltered = userFilter !== undefined || listSearch !== undefined;
  // J9: the host may say its own filter narrows the list (for the empty state's words).
  const filtered = userFiltered || hostFiltered === true;
  const { clearFilters } = state;
  const emptyContext = useMemo<DataViewEmptyValue>(
    () => ({ hostFiltered: hostFiltered === true, clear: clearFilters, render: emptyStateRender }),
    [hostFiltered, clearFilters, emptyStateRender],
  );
  // L7: the rows without the user's filters, for "7 of 23 rows match". What stays is the view's
  // scope: the host's filter, the open folder, the chart window.
  const unfilteredFilter = useMemo(
    () =>
      andWindow(
        andAll(
          hostFilter,
          (folderOpts ? joinFolder(null, folderOpts.path_field, folder) : null) ?? undefined,
        ),
        windowCond,
      ),
    [hostFilter, folderOpts, folder, windowCond],
  );
  const unfilteredWanted =
    countUnfiltered && filtered && !onPage && live?.capabilities.total_count !== false;
  // Only the host's `filtered` flag, or a folder: the scope is the list itself, its own total.
  const unfilteredIsList =
    listSearch === undefined &&
    JSON.stringify(unfilteredFilter ?? null) === JSON.stringify(filter ?? null);
  const unfilteredQuery = useQuery({
    queryKey: udcKeys.list(collection, {
      filter: unfilteredFilter,
      sort: [],
      limit: 1,
      mode: "count",
    }),
    queryFn: ({ signal }) =>
      client.list(
        {
          collection,
          ...(unfilteredFilter ? { filter: unfilteredFilter } : {}),
          page: { limit: 1 },
        },
        { signal },
      ),
    enabled: describe.isSuccess && unfilteredWanted && !unfilteredIsList,
  });
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const shown = paging ? data.rows.length : (ownCount?.shown ?? 0);
  const total = paging ? data.total : (ownCount?.total ?? null);
  // A skeleton only until the first answer. A source that does not count (`total_count: false`,
  // every list answers `total: null`) then shows what is loaded instead of a number it never gets.
  const countPending = paging
    ? data.isLoading
    : ownCount === null || (ownCount.total === null && live?.capabilities.total_count !== false);
  const unfilteredTotal = !unfilteredWanted
    ? null
    : unfilteredIsList
      ? total
      : (unfilteredQuery.data?.total ?? null);
  const pageFrom = (Math.max(1, page) - 1) * limit + 1;
  const count: DataViewCount = {
    shown,
    total,
    pending: total === null && countPending,
    text:
      total === null
        ? countPending
          ? null
          : paging && data.error && shown === 0
            ? null
            : paging && state.mode === "pages" && shown > 0
              ? t("APP", "SHOWING_RANGE_OPEN", {
                  from: fmt(pageFrom),
                  to: fmt(pageFrom + shown - 1),
                })
              : paging && moreThanLoaded
                ? t("APP", "SHOWING_MORE", { shown: fmt(shown) })
                : t("APP", "SHOWING_LOADED", { shown: fmt(shown) })
        : ownCount?.unit === "nodes" && !paging
          ? shown === total
            ? t("APP", "TREE_NODES", { count: fmt(total) })
            : t("APP", "TREE_NODES_OF", { shown: fmt(shown), total: fmt(total) })
          : ownCount?.unit === "map" && !paging
            ? t("APP", "MAP_ON_MAP", { shown: fmt(shown), total: fmt(total) })
            : ownCount?.unit === "chart" && !paging
              ? t("APP", "CHART_IN_WINDOW", { shown: fmt(shown), total: fmt(total) })
              : unfilteredTotal !== null
                ? t("APP", "SHOWING_MATCH", { shown: fmt(total), total: fmt(unfilteredTotal) })
                : t("APP", "SHOWING", { shown: fmt(shown), total: fmt(total) }),
  };
  // One object while the numbers stand: the web view hands it to the footer through a context.
  const hostCount = useMemo<DataViewHostCount>(
    () => ({ total, loaded: shown, filtered, unfiltered_total: unfilteredTotal, mode: state.mode }),
    [total, shown, filtered, unfilteredTotal, state.mode],
  );
  // J1: the host's count, once it settled. Not while the first answer is on its way, nor while
  // the previous filter's rows stand in for the new one's (`isPlaceholderData`), nor after a
  // failed first page; a Doc or Source page has no rows to count.
  const hostCountReady =
    Boolean(live) &&
    !onPage &&
    !count.pending &&
    (paging
      ? !data.isLoading && data.isPlaceholderData !== true && !(data.error && shown === 0)
      : ownCount !== null) &&
    // L7: one call with both numbers, not one before the unfiltered total and one after.
    !(unfilteredWanted && !unfilteredIsList && unfilteredQuery.isLoading);
  const onHostCountRef = useRef(onHostCount);
  onHostCountRef.current = onHostCount;
  const reportedCount = useRef<string | null>(null);
  useEffect(() => {
    if (!hostCountReady) return;
    const key = JSON.stringify([collection, total, shown, filtered, unfilteredTotal, state.mode]);
    if (key === reportedCount.current) return;
    reportedCount.current = key;
    onHostCountRef.current?.(hostCount);
  }, [hostCountReady, collection, total, shown, filtered, unfilteredTotal, state.mode, hostCount]);

  const searchDebounceMs = resolveSearchDebounceMs(searchDebounceProp, view?.search);
  // The search input's accessible name: the collection's own words, else the app's "Search".
  const searchLabel = tMaybe(section, "SEARCH_LABEL") ?? t("APP", "SEARCH");

  const fetchedAt = paging ? data.fetchedAt : (ownCount?.fetchedAt ?? null);
  const stale = paging ? data.stale : ownCount?.stale === true;
  // Without the renderer tabs, a Doc or Source tab still needs a way back: the renderer in use.
  const rendererNames = view
    ? chrome.tabs
      ? view.available_renderers
      : [
          onPage
            ? resolveTab(registry, "", view.available_renderers, view.default_renderer ?? "table")
            : state.tab,
        ]
    : [];
  const tabs: DataViewTab<E>[] = view
    ? [
        ...(docOn ? [pageTab<E>(DOC_TAB, t)] : []),
        ...rendererTabs(registry, rendererNames).map(
          ({ name, entry: e }): DataViewTab<E> => ({
            name,
            entry: e,
            doc: false,
            label: e ? t("APP", e.labelKey) : (tMaybe("APP", `TAB_${name}`) ?? humanize(name)),
            disabled: e === undefined,
            ...(e ? {} : { tooltip: t("APP", "TAB_UNAVAILABLE", { name }) }),
          }),
        ),
        ...(sourceOn ? [pageTab<E>(SOURCE_TAB, t)] : []),
      ]
    : [];
  const showToggle = Boolean(view) && paging && chrome.pagingToggle && byOffset;
  const showTabs = Boolean(view) && tabs.length > 1;
  // The renderer scrolls back to the top on it. In pages mode another page is other rows, so it
  // holds the page too; infinite mode keeps its place. Selection has a key of its own (above).
  const resetKey = JSON.stringify([
    filter ?? null,
    sort,
    state.mode,
    ...(listSearch === undefined ? [] : [listSearch]),
    ...(state.mode === "pages" ? [{ page }] : []),
  ]);

  return {
    collection,
    /** Every flag of `chrome`, resolved against its preset. */
    chrome,
    describe,
    /** The described collection with soft-deleted fields left out (`liveDescribe`). */
    live,
    view,
    schema,
    /** The collection's i18n section (`TBL_<COLLECTION>`). */
    section,
    title,
    description,
    /** The README in the UI's language, else the English one. */
    docText,
    state,
    onDoc,
    onSource,
    /** The Doc or the Source tab is open: no rows, no toolbar. */
    onPage,
    sort,
    onSort,
    onSearch,
    /** The filter tree the builder and the pills edit (the open folder taken out). */
    userTree,
    setUserTree,
    folder,
    folderNav,
    previewRow,
    setPreviewRow,
    /** The search text the source answers itself (`undefined` when it is composed instead). */
    listSearch,
    filter,
    baseFilter,
    unwindowedFilter,
    chartWindow,
    onChart,
    /** For the filter builder's match count; `undefined` unless `filterMatchCount`. */
    countMatches,
    /** The open tab's renderer, when this platform registered it. */
    entry,
    /** The open tab reads the paged list. */
    paging,
    /**
     * What a renderer without paging reports to the view (`RendererProps.onCount`): pass it as
     * the renderer's `onCount`. Not the host's `onCount` prop (J1), which the model calls itself.
     */
    onRendererCount: setOwnCount,
    /** @deprecated 0.19.0: `onRendererCount`, the same function under a name that is not the host's `onCount`. */
    onCount: setOwnCount,
    /** The search box's wait after the last keystroke, ms (`searchDebounceMs`, the view's `search.debounce_ms`, else 300). */
    searchDebounceMs,
    /** The search input's accessible name: `TBL_<X>.SEARCH_LABEL`, else `APP.SEARCH`. */
    searchLabel,
    limit,
    page,
    data,
    feed,
    bulkDefs,
    selection,
    /** The view selects now (and the open tab pages). */
    selecting,
    moreThanLoaded,
    rowActions,
    /** Row activation, as the renderer gets it (empty while off). */
    activation,
    fieldLabel,
    chipLabel,
    /**
     * The list is narrowed: the user filtered (`userFiltered`), or the host said its `filter`
     * does (the `filtered` prop, J9). What the empty state's words follow.
     */
    filtered,
    /**
     * The user filtered: a search, a chip or a tree (not the host's filter nor the window). What
     * "Clear filters" can clear; pass it as the renderer's `filtered` (`RendererProps.filtered`).
     */
    userFiltered,
    /**
     * J9: provide it as `DataViewEmptyContext` around the renderer, so its `EmptyState` draws the
     * host's `emptyState` and follows its `filtered`.
     */
    emptyContext,
    clearFilters: state.clearFilters,
    count,
    /** L7: the count as `onCount` hears it, for the web's `renderCount`. */
    hostCount,
    fetchedAt,
    stale,
    tabs,
    showTabs,
    /** The pages / infinite toggle shows. */
    showToggle,
    byOffset,
    resetKey,
    /** The open tab offers the schema editor (each platform draws its own). */
    schemaEditable: Boolean(entry?.editMode && live?.capabilities.schema_edit),
  };
}

/**
 * Everything `useDataViewModel` returns.
 */
export type DataViewModel<E extends ModelEntry = RendererEntryBase> = ReturnType<
  typeof useDataViewModel<E>
>;

function pageTab<E>(name: string, t: Translate): DataViewTab<E> {
  return {
    name,
    entry: undefined,
    doc: true,
    label: t("APP", name === SOURCE_TAB ? "TAB_SOURCE" : "TAB_DOC"),
    disabled: false,
  };
}
