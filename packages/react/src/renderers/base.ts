// The platform-neutral renderer contract (React Native ticket 1): no DOM component, no icon set.
// The web's `RendererDefinition` / `RendererEntry` / `RendererRegistry` (types.ts) are these with
// the web's props and lucide-react's icon type filled in. Reached from `@jsudc/react/headless`.
import type {
  ChartViewMode,
  DescribeResponse,
  FilterNode,
  FolderOptions,
  Row,
  SortKey,
} from "@jsudc/core";
import type { ComponentType } from "react";
import type { RowActions } from "../actions/row.js";
import type { CalendarHostOptions } from "../calendar/host.js";
import type { ChartWindowState } from "../chart/useChartWindow.js";
import type { UdcDataViewFooterPlacement } from "../data-view/chrome.js";
import type { DataViewHeight } from "../data-view/height.js";
import type { KanbanColumnsProp, KanbanHostOptions, KanbanLanesProp } from "../kanban/host.js";
import type { PlannerHostOptions } from "../planner/host.js";
import type {
  RowSelectControl,
  RowSelection,
  RowSelectionLabels,
  RowSelectVisibility,
} from "../rows/useRowSelection.js";
import type { SchemaAction } from "../schema-editor/fieldForm.js";
import type { ColumnResizeProp } from "../table/columnResize.js";
import type { SortIndicatorMode } from "../table/tableHeader.js";
import type { TableVirtualizeProp } from "../table/useRowWindow.js";
import type { UdcCollectionResult } from "../udc/hooks.js";
import type { PagingMode } from "../udc/keys.js";

/** The row count a renderer that loads its own rows reports to the toolbar. */
export interface RendererCount {
  shown: number;
  total: number | null;
  /**
   * `nodes`: the toolbar reads "N nodes" (the tree), `map`: "N on map of M"
   * (rows without a position are not drawn), `chart`: "N points in window of
   * M" (M counts the filter without the window), instead of "Showing N of M".
   */
  unit?: "nodes" | "map" | "chart";
  /** A source serving a fetched copy (http_api): when it was fetched, and whether it is stale. */
  fetchedAt?: string | null;
  stale?: boolean;
}

/** A folder-shaped collection (`folder_options`): what a folder row or a file row does on click. */
export interface FolderNav {
  options: FolderOptions;
  /** Open a folder by its path (`""`: the root). */
  open: (path: string) => void;
  /** Preview a file row; absent when the view has no preview. */
  openFile?: ((row: Row) => void) | undefined;
}

/** Is `row` a folder of `nav`'s listing (the `..` row included)? */
export function isFolderRow(row: Row, nav: FolderNav): boolean {
  return row[nav.options.kind_field] === nav.options.dir_value;
}

/**
 * What a data view hands every renderer, on any platform: every member of the web's
 * `RendererProps` but `virtualize`. Each renderer takes the parts it uses.
 */
export interface RendererPropsBase {
  collection: string;
  /** `describe` with soft-deleted fields already gone. */
  describe: DescribeResponse;
  /** The data view's paged list; loaded only for a renderer with `paging`. */
  data: UdcCollectionResult;
  /** Search, chips and filter tree, composed (the search left out under `listSearch`). */
  filter: FilterNode | undefined;
  /** Chips and filter tree without the search: for a renderer that searches what it loaded. */
  baseFilter: FilterNode | undefined;
  /**
   * The chart window, when the view has one and it applies (on the chart tab,
   * or on any tab once the URL picked it): already ANDed into `filter` and
   * `baseFilter`.
   */
  chartWindow?: ChartWindowState | undefined;
  /** `filter` without the chart window: what "of M" counts. */
  unwindowedFilter?: FilterNode | undefined;
  /** The search box, as typed. */
  search: string;
  /**
   * The text to send as `ListRequest.search` with every list the renderer
   * makes, set only when the collection's source answers search itself
   * (`describe.capabilities.search === "source"`) and the box is not blank.
   * `filter` and `baseFilter` then hold no `contains` for it. Pass it as
   * `search` to `useUdcAllRows` / `useUdcCollection` (0.5.0).
   */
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
  /** Set when the schema may be edited and the renderer has `editMode`. */
  onSchemaAction?: ((a: SchemaAction) => void) | undefined;
  /** For a renderer without `paging`: the count the toolbar shows. */
  onCount: (count: RendererCount | null) => void;
  /** Set when the view has `folder_options`. */
  folder?: FolderNav | undefined;
  /**
   * Row activation (0.4.0; `useRowActivation` of `@jsudc/react/headless` does
   * all of it): Enter or a plain click on a row. Absent unless the host asked.
   */
  onRowActivate?: ((row: Row) => void) | undefined;
  /**
   * The row to draw as active; `null` for none. Set (kept by the view when the
   * host does not control it) whenever activation is on, else absent.
   */
  activeRowId?: string | null | undefined;
  /** Report the active row moving (keys, a click on another row); set whenever activation is on. */
  onActiveRowChange?: ((row: Row | null) => void) | undefined;
  /**
   * Row selection (0.5.0; `useRowSelection` of `@jsudc/react/headless`): set
   * when the view selects (`view.multiselect`, `view.bulk_actions`, or the
   * `selectable` prop) and the renderer reads the paged list; absent
   * otherwise. Draw a checkbox from `isSelected`, drive it with `toggle`,
   * `setPage`, `selectAllMatching` and `clear`; the view draws the bulk bar.
   */
  selection?: RowSelection | undefined;
  /**
   * Row actions (0.5.0; `RowActions` of `@jsudc/react/headless`): set when the
   * view declares `row_action_defs` or `row_actions`, absent otherwise. Draw
   * `eligible(row)` as `display` says, label each with `label`, run one with
   * `run(def, row)` (the host's handler, else the server, as the bulk bar).
   */
  rowActions?: RowActions | undefined;
  /**
   * The host's calendar functions (`UdcDataView`'s `calendar` prop): `beforeChange`.
   * Passed only when the host set it; the calendar renderer reads it, the others ignore it.
   */
  calendar?: CalendarHostOptions | undefined;
  /**
   * The host's kanban functions (`UdcDataView`'s `kanban` prop): `beforeMove`, `canDrop`,
   * `onCardOpen`. Passed only when the host set it; the kanban renderer reads it, the others
   * ignore it.
   */
  kanban?: KanbanHostOptions | undefined;
  /**
   * The web kanban's lanes as the host sets them (`UdcDataView`'s `kanbanLanes` prop): the
   * controlled lane field, the lanes, the no-value label. Passed only when the host set it.
   */
  kanbanLanes?: KanbanLanesProp | undefined;
  /**
   * The web kanban's folded columns as the host sets them (`UdcDataView`'s `kanbanColumns`
   * prop), on both boards. Passed only when the host set it.
   */
  kanbanColumns?: KanbanColumnsProp | undefined;
}

/** What `<UdcDataView>` hands every renderer; each takes the parts it uses. */
export interface RendererProps extends RendererPropsBase {
  /**
   * M15: the chart tab's view (`UdcDataView`'s `chartView`), passed only when the host set it:
   * the chart or its data as a table. The chart renderer reads it; other renderers ignore it.
   */
  chartView?: ChartViewMode | undefined;
  /** M15: the person flipped the chart tab's "Chart · Table" switch (`UdcDataView`'s prop). */
  onChartViewChange?: ((view: ChartViewMode) => void) | undefined;
  /**
   * M9: when the table draws its selection checkboxes (`UdcDataView`'s `selectVisibility`),
   * passed only when the host set it. The table reads it; other renderers ignore it.
   */
  selectVisibility?: RowSelectVisibility | undefined;
  /**
   * P5: what draws the selection checkboxes (`UdcDataView`'s `selectControl`), passed only when
   * the host set it. The table and the cards read it; other renderers ignore it.
   */
  selectControl?: RowSelectControl | undefined;
  /**
   * M9: the selection checkboxes' accessible names (`UdcDataView`'s `selectionLabels`), passed
   * only when the host set it. The table reads `all` and `row`, the cards `row`.
   */
  selectionLabels?: RowSelectionLabels | undefined;
  /**
   * Long lists (0.5.0): `UdcDataView`'s `virtualize`, passed only when the host set it. The
   * table windows its rows in infinite mode by it; other renderers ignore it.
   */
  virtualize?: TableVirtualizeProp | undefined;
  /**
   * Resizing the table's columns by hand: `UdcDataView`'s `columnResize`, passed only when the
   * host set it. The table lays it over the view's `column_resize`; other renderers ignore it.
   */
  columnResize?: ColumnResizeProp | undefined;
  /**
   * J4 (0.19.0): the table's hidden columns (ids), passed while `UdcDataView`'s column hiding is
   * on (the view's `column_visibility`, or the host's `hiddenColumns`). The table leaves them out;
   * other renderers ignore it.
   */
  hiddenColumns?: readonly string[] | undefined;
  /**
   * Q1 (0.25.0): the order of the table's unpinned columns (ids), passed while `UdcDataView`'s
   * column ordering is on (the view's `column_order`, or the host's `columnOrder`). The table
   * draws them in it; other renderers ignore it.
   */
  columnOrder?: readonly string[] | undefined;
  /**
   * The table's sort icon at rest: `UdcDataView`'s `sortIndicator`, passed only when the host
   * set it. The table lays it over the view's `sort_indicator`; other renderers ignore it.
   */
  sortIndicator?: SortIndicatorMode | undefined;
  /**
   * P10 (0.24.0): the order the rows come in until the user picks one, `UdcDataView`'s
   * `defaultSort` else the view's `default_sort`. The table reads it under
   * `sortIndicator: "user"`; other renderers ignore it.
   */
  defaultSort?: readonly SortKey[] | undefined;
  /**
   * The table's column dividers: `UdcDataView`'s `columnDividers`, passed only when the host
   * set it. The table lays it over the view's `column_dividers`; other renderers ignore it.
   */
  columnDividers?: boolean | undefined;
  /**
   * The table's `*` after a required field's header label (M6): `UdcDataView`'s
   * `requiredMarkers`, passed only when the host set it. The table lays it over the view's
   * `required_markers`; other renderers ignore it.
   */
  requiredMarkers?: boolean | undefined;
  /**
   * N11 (0.22.0): `UdcDataView`'s `height`, passed as `"content"` only to a renderer whose entry
   * says `contentHeight: true`: it then draws at its own height, takes none from its parent and
   * leaves no blank space under its last row. Left out: `"fill"`.
   */
  height?: DataViewHeight | undefined;
  /**
   * N11 (0.22.0): `UdcDataView`'s `maxRows`, passed with `height: "content"` only. The table
   * shows at most this many rows and scrolls inside past them; the cards ignore it.
   */
  maxRows?: number | undefined;
  /**
   * N12 (0.22.0): `false` draws no footer: no pager in `pages` mode, no last line in Infinite
   * ("All N rows loaded", "Loading more…"); Infinite still loads as the list scrolls. Left out:
   * `true`. `UdcDataView` passes `chrome.footer`.
   */
  footer?: boolean | undefined;
  /**
   * O2 (0.23.0): `"pinned"` draws Infinite's last line as a bar under the scrolling list, where
   * the pager stands, always in view; left out, `"inline"`: the last thing inside the list, as
   * before. P1 (0.24.0): `"after-rows"`, under `height="fill"` the bar (or the pager) right under
   * the last row while the rows leave room in the frame, `"pinned"` once they fill it.
   * `UdcDataView` passes `chrome.footerPlacement` when it is not `"inline"`. The table and the
   * cards read it; other renderers ignore it.
   */
  footerPlacement?: UdcDataViewFooterPlacement | undefined;
  /**
   * The host's planner (`UdcDataView`'s `planner` prop, J8b): its rows and groups, folds, the
   * drag's `canDrag` / `canDrop` / `beforeChange`, `onDayOpen`, `nonWorkingDay`, `renderBar`,
   * `renderRowHead`. Passed only when the host set it; the planner renderer reads it.
   */
  planner?: PlannerHostOptions | undefined;
}

/**
 * One renderer in a registry, on any platform: `P` is the props its component takes, `I` its
 * tab icon (the web: lucide-react's `LucideIcon`; React Native: a component of its own).
 */
export interface RendererEntryBase<P = RendererPropsBase, I = unknown> {
  component: ComponentType<P>;
  icon: I;
  /** `APP.<labelKey>` is the tab label. */
  labelKey: string;
  /** Reads the data view's paged list: the paging toggle shows, the list loads. */
  paging: boolean;
  /** Offers the schema editor (column menus, add column). */
  editMode: boolean;
  /**
   * N11 (0.22.0): draws at its own height under `UdcDataView height="content"` (the table, the
   * cards). Left out, the view gives this tab a box `--udc-data-view-fill-height` tall there
   * (30rem by default) and the renderer fills it as under `"fill"`.
   */
  contentHeight?: boolean | undefined;
  /** Extra controls in the toolbar while this tab is open. */
  toolbar?: ComponentType<{ collection: string; describe: DescribeResponse }>;
}

/**
 * One renderer as a platform's subpath exports it: an entry and its `name`.
 */
export interface RendererDefinitionBase<P = RendererPropsBase, I = unknown>
  extends RendererEntryBase<P, I> {
  /** The name a view lists in `available_renderers`. */
  name: string;
}

/**
 * Any registry of renderer names: what resolving a tab needs (only the names count), so a
 * platform's own registry type passes.
 */
export type RendererNames = Readonly<Record<string, unknown>>;
