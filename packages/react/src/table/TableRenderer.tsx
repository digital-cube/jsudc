import {
  type ColumnConfig,
  type DescribeResponse,
  type FieldDef,
  isUdcError,
  isVersionConflict,
  type Row,
  resolveTableRowHeight,
  rowLinkCondition,
  type SortKey,
} from "@jsudc/core";
import {
  type Column,
  type ColumnDef,
  getCoreRowModel,
  type Row as TableRow,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown, Plus } from "lucide-react";
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  RowActionsControls,
  rowActionsColumnWidth,
  rowMenuHandlers,
  useRowMenu,
} from "../actions/RowActionsMenu.js";
import type { RowActions } from "../actions/row.js";
import { effectiveRowActionsDisplay, useCanHover } from "../actions/useCanHover.js";
import { useCellRegistry } from "../cells/registry.js";
import type { UdcDataViewFooterPlacement } from "../data-view/chrome.js";
import { FolderEntry } from "../data-view/FolderEntry.js";
import {
  contentMaxHeight,
  contentSkeletonRows,
  type DataViewHeight,
  resolveMaxRows,
} from "../data-view/height.js";
import { columnSortable, sourceSortable } from "../data-view/liveView.js";
import { tableSection, useI18n } from "../i18n/i18n.js";
import { useIconRegistry } from "../icons/registry.js";
import { cn } from "../lib/utils.js";
import { UdcLookupBatch, useLookupBatch } from "../lookup/batch.js";
import { filterHref, followLink, useUdcLinks } from "../lookup/links.js";
import type { FolderNav } from "../renderers/types.js";
import {
  NO_ROW_ACTIVATE,
  type RowActivationProps,
  useRowActivation,
} from "../rows/useRowActivation.js";
import type {
  RowSelectControl,
  RowSelection,
  RowSelectionLabels,
  RowSelectVisibility,
} from "../rows/useRowSelection.js";
import { ColumnHeaderMenu } from "../schema-editor/ColumnHeaderMenu.js";
import type { SchemaAction } from "../schema-editor/fieldForm.js";
import { useTimezone } from "../time/timezone.js";
import { busyToast } from "../udc/busy.js";
import type { UdcCollectionResult } from "../udc/hooks.js";
import { useUdcMutate } from "../udc/hooks.js";
import type { PagingMode } from "../udc/keys.js";
import { useUiKit } from "../ui-kit/context.js";
import {
  CellEditor,
  type CommitReason,
  type EditorRaw,
  editorKind,
  fromEditorValue,
  sameValue,
} from "./CellEditor.js";
import { ColumnDivider, ColumnResizeHandle } from "./ColumnResizeHandle.js";
import { CellValue } from "./cells.js";
import {
  autoColumnFloor,
  type ColumnSizing,
  isFillWidth,
  layoutColumnWidths,
  pinFollowsPane,
  pinnedAtWidth,
  usePaneWidth,
  visibleColumns,
} from "./columnLayout.js";
import {
  appliedColumnWidths,
  type ColumnResizeBounds,
  type ColumnResizeKeys,
  type ColumnResizeProp,
  columnResizeBounds,
  freezeColumnWidths,
  resolveTableResize,
  useColumnWidths,
} from "./columnResize.js";
import { tableColumnOrder } from "./columnVisibility.js";
import { fieldProblem } from "./editing.js";
import { FooterRoom, footerPlacementOf, useFooterLayout } from "./footerRoom.js";
import { InfiniteFooter } from "./InfiniteFooter.js";
import { Pager } from "./Pager.js";
import { SelectCheckbox } from "./SelectCheckbox.js";
import { EmptyState, ErrorState } from "./states.js";
import { BG_COLOR, resolveCellTone, resolveRowColor, TEXT_COLOR } from "./style.js";
import {
  CELL_PX,
  HEADER_BG,
  HEADER_CELL,
  HEADER_TEXT,
  resolveTableHeader,
  SORT_COLOR,
  type SortIndicatorMode,
  sortedClass,
  sortMarked,
  sortRestClass,
} from "./tableHeader.js";
import { datePatternOf } from "./transforms.js";
import { useInfiniteSentinel } from "./useInfiniteSentinel.js";
import {
  bodySlices,
  resolveVirtualization,
  type TableVirtualizeProp,
  useRowWindow,
  virtualizationApplies,
} from "./useRowWindow.js";

interface ColMeta {
  config: ColumnConfig;
  def: FieldDef | undefined;
}

const meta = (c: Column<Row, unknown>) => c.columnDef.meta as ColMeta;

/** The same columns at the same widths, give or take half a pixel. */
function sameWidths(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => b[k] !== undefined && Math.abs((a[k] ?? 0) - (b[k] ?? 0)) <= 0.5);
}

const SKELETON_ROWS = 12;
/** The line under a body cell (the header's is `--udc-table-header-line`). */
const BODY_LINE = "udc:border-b udc:border-border";
/** A row's height when the view sets no `row_height`, px. */
const DEFAULT_ROW_HEIGHT = 40;
/** The trailing `+` header cell that adds a column at the end. */
const ADD_COLUMN_WIDTH = 44;
/** The checkbox column pinned at the start while the view selects, px while unset. */
const SELECT_COLUMN_WIDTH = 40;
/**
 * P5: the checkbox column's width as drawn, `--udc-table-select-width` (unset 40 px). The columns
 * pinned left after it stand at `calc(<this> + their offset)`, so they follow the drawn width.
 */
const SELECT_WIDTH_CSS = `var(--udc-table-select-width, ${SELECT_COLUMN_WIDTH}px)`;
/** A left offset after the checkbox column: `px` past its drawn width. */
const afterSelect = (px: number) => `calc(${SELECT_WIDTH_CSS} + ${px}px)`;

export { fieldProblem };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The view's `default_sort`, read loosely (a core older than 0.6.0 sends none): `[]` when none. */
function viewDefaultSortOf(view: object): readonly SortKey[] {
  const raw = (view as { default_sort?: unknown }).default_sort;
  return Array.isArray(raw)
    ? raw.filter(
        (k): k is SortKey => typeof k === "object" && k !== null && typeof k.field === "string",
      )
    : [];
}

export interface TableRendererProps extends RowActivationProps {
  collection: string;
  describe: DescribeResponse;
  data: UdcCollectionResult;
  mode: PagingMode;
  page: number;
  limit: number;
  onPage: (page: number) => void;
  sort: SortKey[];
  onSort: (field: string, multi: boolean) => void;
  filtered: boolean;
  onClearFilters: () => void;
  /** Changes whenever the rows are a different query; scrolls back to the top. */
  resetKey: string;
  /** Set when the schema may be edited: shows the column menus and the trailing `+`. */
  onSchemaAction?: ((a: SchemaAction) => void) | undefined;
  /** A folder listing: the label column opens folders and previews files. */
  folder?: FolderNav | undefined;
  /** Row selection (0.5.0): a checkbox column pinned at the start; Space toggles the active row. */
  selection?: RowSelection | undefined;
  /**
   * M9: when the checkboxes are drawn (`data-select-visibility` on the table): `always`
   * (default) or `hover` (see `RowSelectVisibility`).
   */
  selectVisibility?: RowSelectVisibility | undefined;
  /** M9: the checkboxes' accessible names: `all` the header's, `row(row)` a row's. */
  selectionLabels?: RowSelectionLabels | undefined;
  /** P5: the browser's checkbox (default) or the kit's `Checkbox` (`RowSelectControl`). */
  selectControl?: RowSelectControl | undefined;
  /** Row actions (0.5.0): a trailing column pinned at the end, inline buttons or a "more" menu. */
  rowActions?: RowActions | undefined;
  /**
   * N11 (0.22.0): `"content"`: the table takes no height from its parent and is as tall as its
   * header row, its rows and its footer; past `maxRows` rows they scroll inside. Left out, or
   * `"fill"`: it fills its parent and scrolls inside, as before. O2 (0.23.0): `"fit"`: as tall
   * as under `"content"` but at most as tall as `"fill"` makes it: past that the rows scroll
   * inside (the row window and Infinite loading as under `"fill"`); `maxRows` is ignored.
   */
  height?: DataViewHeight | undefined;
  /**
   * N11 (0.22.0): with `height="content"`, the rows shown at most (a whole number, at least 1):
   * the scroller is that many rows tall (the row height in force, as drawn) and scrolls inside
   * past them; the row window and Infinite loading work in it. Left out, every loaded row is in
   * the page's flow: the row window is off and Infinite loads as the page scrolls.
   */
  maxRows?: number | undefined;
  /**
   * N12 (0.22.0): `false` draws no footer: no pager in `pages` mode, no last line in Infinite
   * ("All N rows loaded", "Loading more…"); Infinite still loads as the list scrolls. Left out:
   * `true`. `UdcDataView` passes `chrome.footer`.
   */
  footer?: boolean | undefined;
  /**
   * O2 (0.23.0): `"pinned"`: Infinite's last line ("All N rows loaded", "Loading more…", the
   * host's `renderCount`) is a bar under the scroller, where the pager stands, with the pager's
   * top line and ground: always in view, the rows scroll above it. Left out, or `"inline"`: the
   * last thing inside the scroller, as before. P1 (0.24.0): `"after-rows"`: under `"fill"` the
   * bar (or the pager) right under the last row while the rows leave room in the frame, the room
   * under it empty; `"pinned"` once they fill it, and under `"fit"` / `"content"`. `UdcDataView`
   * passes `chrome.footerPlacement`.
   */
  footerPlacement?: UdcDataViewFooterPlacement | undefined;
  /**
   * Long lists (0.5.0): infinite mode mounts only the rows near the viewport. Left out, or
   * `{ enabled: "auto" }`: once more than `threshold` (200) rows are loaded. `true` / `false`
   * force it on or off. Pages mode is never windowed. See README "Long lists".
   */
  virtualize?: TableVirtualizeProp | undefined;
  /**
   * Resizing the columns by hand (TCK6Y3UJTW), laid over the view's `column_resize`: the host's
   * word wins. `false`: no column has a handle, whatever the view or a column says.
   */
  columnResize?: ColumnResizeProp | undefined;
  /**
   * The sort icon of a sortable column that is not sorted (J3), laid over the view's
   * `sort_indicator`: `always` keeps a dimmed ↕ at rest, `sorted` shows it on hover only.
   * `user` (P10): as `sorted`, and the sorted column's ↑ / ↓ shows at rest only while `sort`
   * is not `defaultSort`.
   */
  sortIndicator?: SortIndicatorMode | undefined;
  /**
   * The order the rows come in until the user picks one (P10): `UdcDataView`'s `defaultSort`
   * prop, else the view's `default_sort`. Read by `sortIndicator: "user"` only; left out, the
   * view's `default_sort`.
   */
  defaultSort?: readonly SortKey[] | undefined;
  /**
   * A short line at the right edge of each header cell but the last (J3), laid over the
   * view's `column_dividers`.
   */
  columnDividers?: boolean | undefined;
  /**
   * The red `*` after the label of a required field's column (M6), laid over the view's
   * `required_markers`; `false` draws none.
   */
  requiredMarkers?: boolean | undefined;
  /**
   * J4 (0.19.0): the columns a person hid (ids), left out of the header, the cells and the
   * layout; `hide_below` still applies on top. A column with `hideable: false` is never left
   * out. `UdcDataView` passes it while its column hiding is on.
   */
  hiddenColumns?: readonly string[] | undefined;
  /**
   * Q1 (0.25.0): the unpinned columns' order (ids), the hidden ones included. Pinned columns keep
   * their place; an unknown id is ignored and a column left out stands after its nearest named
   * neighbour before it in the view (`arrangeColumnIds`). Left out: the view's order.
   * `UdcDataView` passes it while its column ordering is on.
   */
  columnOrder?: readonly string[] | undefined;
}

type EditTarget = { rowId: string; colId: string };

export function TableRenderer(props: TableRendererProps) {
  const { Skeleton, useToast } = useUiKit();
  const { collection, describe, data, mode, sort } = props;
  const { view, schema, capabilities } = describe;
  const { t, locale, intlLocale } = useI18n();
  const { timeZone } = useTimezone();
  const { toast } = useToast();
  const mutate = useUdcMutate(collection);
  const section = tableSection(collection);
  const links = useUdcLinks();
  const cells = useCellRegistry();
  const rowLink = view.row_link;
  // The fields the source sorts on (describe.sortable, 0.6.0); the others get a plain header.
  const sourceSorts = useMemo(() => sourceSortable(describe), [describe]);
  // One lookup batch per lookup column for the rows on screen, not one call per cell.
  const lookupFields = useMemo(() => view.columns.map((c) => c.field), [view.columns]);
  const lookups = useLookupBatch(data.rows, schema, lookupFields);

  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [edit, setEdit] = useState<EditTarget | null>(null);
  const [editError, setEditError] = useState<{ message: string; seq: number } | null>(null);
  const [saving, setSaving] = useState(false);

  // The columns in the order they are drawn, the person's order (Q1) laid over the view's: the
  // one list the header, the cells, the widths and the editor's Tab order come from.
  const orderKey = props.columnOrder && JSON.stringify(props.columnOrder);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the ids by value (`orderKey`)
  const live = useMemo(
    () => tableColumnOrder(view.columns, schema.fields, props.columnOrder).map((c) => c.config),
    [view.columns, schema.fields, orderKey],
  );

  const columns = useMemo<ColumnDef<Row>[]>(
    () =>
      live.map((c) => ({
        id: c.id ?? c.field,
        accessorFn: (r: Row) => r[c.field],
        meta: { config: c, def: schema.fields[c.field] } satisfies ColMeta,
      })),
    [live, schema.fields],
  );

  // The groups the columns are drawn in: the view's `pin`, at every width. Whether a column of a
  // group is held at the pane's edge now is `pinnedAtWidth` (Q5), below.
  const columnPinning = useMemo(
    () => ({
      left: view.columns.filter((c) => c.pin === "left").map((c) => c.id ?? c.field),
      right: view.columns.filter((c) => c.pin === "right").map((c) => c.id ?? c.field),
    }),
    [view.columns],
  );

  const selection = props.selection;
  // P5: the checkbox column's drawn width (`--udc-table-select-width`), measured from its header
  // cell for the free width the fill columns share; the pinned offsets read the token directly.
  const selectHeadRef = useRef<HTMLTableCellElement>(null);
  const [selectDrawn, setSelectDrawn] = useState(SELECT_COLUMN_WIDTH);
  const selectWidth = selection ? selectDrawn : 0;
  const selectControl = props.selectControl ?? "native";
  const selecting = !!selection;
  useLayoutEffect(() => {
    const el = selectHeadRef.current;
    if (!selecting || !el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      // jsdom draws nothing: keep the 40 px there.
      if (w > 0) setSelectDrawn((prev) => (Math.abs(prev - w) > 0.5 ? w : prev));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [selecting]);
  // Row actions (0.5.0): a column pinned at the end, after any column pinned right. `hover`
  // (0.8.1): a zero-width column whose bar lies over the trailing cells (`menu` on touch).
  const rowActions = props.rowActions;
  const rowMenu = useRowMenu();
  const canHover = useCanHover();
  const icons = useIconRegistry();
  const actionsDisplay = effectiveRowActionsDisplay(rowActions?.display ?? "inline", canHover);
  const hoverBar = rowActions !== undefined && actionsDisplay === "hover";
  const actionsWidth = rowActions ? rowActionsColumnWidth(rowActions, actionsDisplay, icons) : 0;
  const schemaEdit = capabilities.schema_edit && props.onSchemaAction !== undefined;

  // Column sizing (0.6.0): `width: fill` shares the pane's free width, `hide_below` drops a
  // column on a narrow pane, `pin_above` (Q5) pins one on a wide pane only. The pane is measured
  // only when a column asks for one of them.
  const responsive = live.some((c) => {
    const s = c as ColumnSizing;
    return isFillWidth(s) || s.hide_below !== undefined || pinFollowsPane(s);
  });
  const paneWidth = usePaneWidth(scrollRef, responsive);
  // J4: the columns a person hid leave as a narrow pane's do; the layout below then shares
  // their width among the fill columns.
  const hiddenKey = props.hiddenColumns?.join("\u001f") ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: the ids by value (`hiddenKey`)
  const columnVisibility = useMemo(
    () =>
      visibleColumns(
        live.map((c) => ({ id: c.id ?? c.field, config: c })),
        paneWidth,
        props.hiddenColumns,
      ),
    [live, paneWidth, hiddenKey],
  );
  const reserved = selectWidth + actionsWidth + (schemaEdit ? ADD_COLUMN_WIDTH : 0);

  // Resizing by hand (TCK6Y3UJTW): the view's `column_resize` (read loosely: an older server
  // sends none, which is on) under the host's `columnResize`; a column's `resizable` wins over
  // the table's `enabled`. A dragged width is a fixed width in the layout below.
  const viewResize = (view as { column_resize?: unknown }).column_resize;
  const resizeProp = props.columnResize;
  const resizePropKey = JSON.stringify(resizeProp ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the prop by value (`resizePropKey`), so an inline object is not a change
  const resize = useMemo(
    () => resolveTableResize(viewResize, resizeProp),
    [viewResize, resizePropKey],
  );
  const resizeBounds = useMemo(() => {
    const out: Record<string, ColumnResizeBounds> = {};
    for (const c of live)
      out[c.id ?? c.field] = columnResizeBounds(
        resize,
        c as ColumnResizeKeys,
        resizeProp === false,
      );
    return out;
  }, [live, resize, resizeProp]);
  const columnWidths = useColumnWidths(collection, resize.persist);
  // The header's drawing options (J3): the view's, under the host's props.
  const headerOptions = resolveTableHeader(view as object, {
    sortIndicator: props.sortIndicator,
    columnDividers: props.columnDividers,
    requiredMarkers: props.requiredMarkers,
  });
  // P10: under `user`, a sort that is the default one marks no column at rest.
  const markSorted = sortMarked(
    headerOptions.sortIndicator,
    sort,
    props.defaultSort ?? viewDefaultSortOf(view),
  );
  const [resizeDraft, setResizeDraft] = useState<{ id: string; width: number } | null>(null);

  // Long lists (0.5.0): infinite mode past the threshold mounts the rows near the viewport.
  const showSkeleton = data.isLoading && data.rows.length === 0;
  // N11: `height="content"`. Without `maxRows` the rows are in the page's flow: the scroller
  // never scrolls, so there is no viewport to window against, and the row window is off.
  const contentMode = props.height === "content";
  const maxRows = contentMode ? resolveMaxRows(props.maxRows) : undefined;
  const pageFlow = contentMode && maxRows === undefined;
  // O2: `height="fit"`: as tall as the header row, the rows and the footer, at most what the
  // parent gives under `"fill"`: the root and the scroller take their content's height as their
  // basis and shrink (min-height 0) when the parent is shorter; the rows then scroll inside.
  const fitMode = props.height === "fit";
  // N12: no footer (`chrome.footer: false`, `chrome="bare"`): no pager, no Infinite last line.
  const footer = props.footer !== false;
  // O2: `chrome.footerPlacement`: Infinite's last line in the scroller, or a bar pinned under it;
  // P1: `after-rows`, the bar (or the pager) right under the rows while they leave room in the frame.
  const footerPlacement = footerPlacementOf(props.footerPlacement);
  const infiniteFooter = footer && mode === "infinite" && data.rows.length > 0;
  const virtual =
    !showSkeleton && !pageFlow && virtualizationApplies(props.virtualize, mode, data.rows.length);

  // J5 (0.19.0): `column_resize.layout: auto` lays the columns out by their content
  // (`contentLayout`) while no width is kept for any of them (`inAuto`); the first drag of a
  // handle measures every drawn column and keeps them all (`freeze`), and the table is fixed from
  // then on. With the row window on, the mounted rows change as the person scrolls, so the
  // widths are measured once, after the first rows are drawn, and held (not kept) until the data
  // set changes (`resetKey`): `held`.
  const autoMode = resize.layout === "auto";
  const inAuto = useMemo(
    () =>
      autoMode &&
      Object.keys(appliedColumnWidths(columnWidths.widths, resizeBounds, true)).length === 0,
    [autoMode, columnWidths.widths, resizeBounds],
  );
  const holdKey = `${collection}\u001f${props.resetKey}`;
  const [held, setHeld] = useState<{ key: string; widths: Record<string, number> } | null>(null);
  const heldWidths = inAuto && virtual && held?.key === holdKey ? held.widths : null;
  const contentLayout = inAuto && heldWidths === null;
  const manualWidths = useMemo(
    () =>
      appliedColumnWidths(
        {
          ...heldWidths,
          ...columnWidths.widths,
          ...(resizeDraft ? { [resizeDraft.id]: resizeDraft.width } : null),
        },
        resizeBounds,
        autoMode,
      ),
    [heldWidths, columnWidths.widths, resizeDraft, resizeBounds, autoMode],
  );

  const columnSizing = useMemo(
    () =>
      layoutColumnWidths(
        live
          .filter((c) => columnVisibility[c.id ?? c.field])
          .map((c) => ({ id: c.id ?? c.field, config: c as ColumnSizing })),
        {
          paneWidth,
          reserved,
          defaultWidth: view.default_column_width,
          manual: manualWidths,
          bounds: resizeBounds,
        },
      ),
    [
      live,
      columnVisibility,
      paneWidth,
      reserved,
      view.default_column_width,
      manualWidths,
      resizeBounds,
    ],
  );

  const table = useReactTable({
    data: data.rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r) => r.__meta.id,
    manualSorting: true,
    manualPagination: true,
    // A column's width is the layout's; the bounds would otherwise clamp it (20 .. MAX_SAFE).
    defaultColumn: { minSize: 1 },
    state: {
      columnPinning,
      columnVisibility,
      columnSizing,
      sorting: sort.map((k) => ({ id: k.field, desc: k.dir === "desc" })),
    },
  });

  const left = table.getLeftVisibleLeafColumns();
  const center = table.getCenterVisibleLeafColumns();
  const right = table.getRightVisibleLeafColumns();
  const ordered = [...left, ...center, ...right];
  const totalWidth = ordered.reduce((sum, c) => sum + c.getSize(), 0) + reserved;

  // J5: what a column is given while the table is sized by its content, a floor the content may
  // widen (the drag floor, raised to a px `width`), and its ceiling (the lower of the column's
  // `max_width` and the table's `column_resize.max_width`), which cuts the content with an
  // ellipsis, so the freeze never has to narrow a column.
  const autoWidth = (c: Column<Row, unknown>) => {
    const b = resizeBounds[c.id];
    return autoColumnFloor(
      meta(c).config as ColumnSizing,
      b?.min ?? resize.min_width,
      b?.max ?? Number.POSITIVE_INFINITY,
    );
  };
  const contentCap = (c: Column<Row, unknown>) => {
    const max = resizeBounds[c.id]?.max;
    return contentLayout && max !== undefined && Number.isFinite(max) ? max : undefined;
  };
  /** A body cell's content within the ceiling: the cell's padding is inside it. */
  const cellCapStyle = (c: Column<Row, unknown>): CSSProperties | undefined => {
    const cap = contentCap(c);
    return cap === undefined
      ? undefined
      : { maxWidth: `calc(${cap}px - 2 * var(--udc-table-cell-px, 0.75rem))` };
  };
  /** The drawn width of every view column's header, by column id (`th[data-col-id]`). */
  const measureDrawn = (): Record<string, number> => {
    const out: Record<string, number> = {};
    const ths = headerRef.current?.querySelectorAll<HTMLElement>("th[data-col-id]") ?? [];
    for (const th of ths) {
      const id = th.getAttribute("data-col-id");
      if (id !== null) out[id] = th.getBoundingClientRect().width;
    }
    return out;
  };
  /** The first drag of a `layout: auto` table: every drawn column keeps the width it has. */
  const freeze = () => columnWidths.setWidths(freezeColumnWidths(measureDrawn(), resizeBounds));
  // The content-sized columns' drawn widths: the pinned columns' offsets and the handles' widths.
  const [drawnWidths, setDrawnWidths] = useState<Record<string, number>>({});
  useLayoutEffect(() => {
    if (!contentLayout) return;
    const next = measureDrawn();
    setDrawnWidths((prev) => (sameWidths(prev, next) ? prev : next));
  });
  // Q6 (0.25.0): the content can change its width with no render of this component: a web font
  // that arrives after the rows, a host's cell with a state of its own, a token set at run time.
  // The header cells' sizes say so, and the pinned offsets follow before the next paint.
  const drawnIds = ordered.map((c) => c.id).join("\u001f");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `drawnIds` is the header cells' set
  useLayoutEffect(() => {
    const head = headerRef.current;
    if (!contentLayout || !head || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const next = measureDrawn();
      flushSync(() => setDrawnWidths((prev) => (sameWidths(prev, next) ? prev : next)));
    });
    for (const th of head.querySelectorAll("th[data-col-id]")) ro.observe(th);
    return () => ro.disconnect();
  }, [contentLayout, drawnIds]);
  // The row window on: measure once the first rows are drawn, then hold.
  useLayoutEffect(() => {
    if (!inAuto || !virtual || heldWidths !== null || data.rows.length === 0) return;
    setHeld({ key: holdKey, widths: freezeColumnWidths(measureDrawn(), resizeBounds) });
  });
  const drawnWidth = (c: Column<Row, unknown>) =>
    contentLayout ? (drawnWidths[c.id] ?? autoWidth(c)) : c.getSize();
  const drawnSum = (cols: Column<Row, unknown>[]) => cols.reduce((n, c) => n + drawnWidth(c), 0);

  // Q5: the columns held at the pane's edges at this width. One whose `pin_above` is over it
  // stays in its group, so crossing the threshold changes styles only: no cell is mounted again,
  // and the scroll position, the selection and an open editor stay.
  const isHeld = (c: Column<Row, unknown>) =>
    pinnedAtWidth(meta(c).config as ColumnSizing, paneWidth) !== null;
  const heldLeft = left.filter(isHeld);
  const heldRight = right.filter(isHeld);
  const pinOffsets = new Map<string, { side: "left" | "right"; offset: number; edge: boolean }>();
  heldLeft.forEach((c, i) => {
    const offset = drawnSum(heldLeft.slice(0, i));
    pinOffsets.set(c.id, { side: "left", offset, edge: i === heldLeft.length - 1 });
  });
  heldRight.forEach((c, i) => {
    const offset = drawnSum(heldRight.slice(i + 1));
    pinOffsets.set(c.id, { side: "right", offset, edge: i === 0 });
  });
  // The columns that scroll away before the innermost held one reaches its edge: until then
  // nothing is under it, so its shadow waits that long. 0 while a group is held whole.
  const innerLeft = heldLeft.at(-1);
  const innerRight = heldRight[0];
  const leftLead = innerLeft
    ? drawnSum(left.slice(0, left.indexOf(innerLeft)).filter((c) => !isHeld(c)))
    : 0;
  const rightLead = innerRight
    ? drawnSum(right.slice(right.indexOf(innerRight)).filter((c) => !isHeld(c)))
    : 0;
  // J7 (0.19.0): one height for every row, the largest of the view's and that of every column
  // drawn now; hiding a column with a `row_height` (hide_below, the person's menu) gives it back.
  const rowHeight = useMemo(
    () =>
      resolveTableRowHeight(
        view.row_height ?? DEFAULT_ROW_HEIGHT,
        live.filter((c) => columnVisibility[c.id ?? c.field]),
      ),
    [view.row_height, live, columnVisibility],
  );

  const virtualOpts = resolveVirtualization(props.virtualize);
  // The height a row really takes (a border, a tall custom cell); the spacers use it. Measured
  // at one row height (`at`): when the row height changes (J7) the old measure is dropped, so
  // the spacers and the rows change height in the same render.
  const [measured, setMeasured] = useState<{ at: number; h: number } | null>(null);
  const measuredHeight = measured?.at === rowHeight ? measured.h : null;
  const windowRowHeight = virtual && measuredHeight ? measuredHeight : rowHeight;
  const win = useRowWindow({
    on: virtual,
    count: data.rows.length,
    rowHeight: windowRowHeight,
    nominalHeight: rowHeight,
    measureRow: () =>
      bodyRef.current?.querySelector<HTMLElement>("tr[data-row-id]")?.getBoundingClientRect()
        .height ?? 0,
    overscan: virtualOpts.overscan,
    scrollRef,
    headerRef,
  });
  useLayoutEffect(() => {
    if (!virtual) return;
    const tr = bodyRef.current?.querySelector<HTMLElement>("tr[data-row-id]");
    const h = tr?.getBoundingClientRect().height ?? 0;
    if (h > 0 && Math.abs(h - (measuredHeight ?? rowHeight)) > 0.5)
      setMeasured({ at: rowHeight, h });
  });
  // N11: `maxRows`: the scroller's `max-height`, its header row and `maxRows` rows as drawn (the
  // row height in force before one is), plus a horizontal scrollbar that takes room.
  const [capPx, setCapPx] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const next =
      maxRows === undefined || !el
        ? undefined
        : contentMaxHeight(maxRows, {
            header: headerRef.current?.offsetHeight ?? 0,
            row:
              bodyRef.current
                ?.querySelector<HTMLElement>("tr[data-row-id], tr[data-testid='skeleton-row']")
                ?.getBoundingClientRect().height || rowHeight,
            scrollbar: el.offsetHeight - el.clientHeight,
          });
    setCapPx((prev) =>
      prev === next || (prev !== undefined && next !== undefined && Math.abs(prev - next) < 1)
        ? prev
        : next,
    );
  });
  // The row holding the focus is kept mounted when it scrolls out of the window.
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);

  const canEdit = (c: Column<Row, unknown>) =>
    capabilities.mutate && meta(c).config.editable === true && meta(c).def !== undefined;
  const editableIds = ordered.filter(canEdit).map((c) => c.id);

  // Pinned-edge shadows appear only once there is something scrolled under them.
  const measureEdges = () => {
    const el = scrollRef.current;
    if (!el) return;
    const next = {
      left: el.scrollLeft > leftLead,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 - rightLead,
    };
    setEdges((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
  };
  useEffect(() => {
    measureEdges();
    window.addEventListener("resize", measureEdges);
    return () => window.removeEventListener("resize", measureEdges);
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: `resetKey` is the trigger
  useEffect(() => {
    if (props.resetKey && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
      win.onScroll();
    }
  }, [props.resetKey]);

  // Infinite mode: the sentinel under the last row asks for the next page.
  const { hasNextPage, isFetchingNextPage } = data;
  // N11: in the page's flow the scroller does not scroll: the viewport is the sentinel's root.
  useInfiniteSentinel(mode === "infinite", pageFlow ? null : scrollRef, sentinelRef, data);

  // Row activation and the keys (off unless the host passed one of its props).
  const activation = useRowActivation({
    rows: data.rows,
    activeRowId: props.activeRowId,
    onRowActivate: props.onRowActivate,
    onActiveRowChange: props.onActiveRowChange,
    hasNextPage: mode === "infinite" && hasNextPage,
    isFetchingNextPage,
    fetchNextPage: data.fetchNextPage,
    ...(virtual ? { reveal: (_row: Row, index: number) => win.scrollToIndex(index) } : {}),
    ...(selection
      ? {
          isSelected: selection.isSelected,
          onToggleSelect: (row: Row, range: boolean) => selection.toggle(row.__meta.id, { range }),
        }
      : {}),
  });

  // `null`: the host has no view of the linked collection, and a click stays.
  const rowLinkHref = (row: Row) =>
    rowLink ? filterHref(links, rowLink.collection, rowLinkCondition(row, rowLink)) : null;
  /**
   * A click on a row of a view with `row_link` opens the linked collection;
   * Cmd / Ctrl / the middle button opens it in a new tab. A click in an
   * editable cell, on a link or a control, on a cell's own trigger
   * (`data-row-activate="false"`, J10), or while a cell is edited, stays
   * where it is (double-click still edits).
   */
  const onRowLinkClick = (e: MouseEvent<HTMLElement>, row: Row) => {
    if (!rowLink || edit || (e.type === "auxclick" && e.button !== 1)) return;
    const target = e.target as HTMLElement;
    if (target.closest(`a,button,input,select,textarea,label,[data-editable],${NO_ROW_ACTIVATE}`))
      return;
    const href = rowLinkHref(row);
    if (href !== null) followLink(e, href, links);
  };
  /**
   * With `onRowActivate` a plain click activates the row; Cmd / Ctrl-click and
   * the middle button (`onAuxClick`) still follow a `row_link`. Without it a
   * `row_link` view navigates as before.
   */
  const onRowClick = (e: MouseEvent<HTMLElement>, row: Row) => {
    if (rowLink && (!props.onRowActivate || e.metaKey || e.ctrlKey || e.shiftKey)) {
      onRowLinkClick(e, row);
      return;
    }
    activation.handleClick(e, row);
  };

  const focusCell = (target: EditTarget) =>
    requestAnimationFrame(() => {
      const sel = `[data-cell="${CSS.escape(`${target.rowId}:${target.colId}`)}"]`;
      scrollRef.current?.querySelector<HTMLElement>(sel)?.focus();
    });

  const startEdit = (target: EditTarget) => {
    setEditError(null);
    setEdit(target);
  };

  const commit = async (
    row: Row,
    col: Column<Row, unknown>,
    raw: EditorRaw,
    reason: CommitReason,
  ) => {
    const { config, def } = meta(col);
    const target = { rowId: row.__meta.id, colId: col.id };
    const parsed = fromEditorValue(raw, editorKind(def), def, timeZone);
    if ("error" in parsed) {
      setEditError((e) => ({ message: capitalize(parsed.error), seq: (e?.seq ?? 0) + 1 }));
      return;
    }
    const finish = () => {
      setEditError(null);
      if (reason === "tab" || reason === "shift-tab") {
        const i = editableIds.indexOf(col.id) + (reason === "tab" ? 1 : -1);
        const next = editableIds[i];
        if (next) return startEdit({ rowId: row.__meta.id, colId: next });
      }
      setEdit(null);
      if (reason !== "blur") focusCell(target);
    };

    if (sameValue(parsed.value, row[config.field])) return finish();

    setSaving(true);
    try {
      await mutate.mutateAsync({
        op: "update",
        id: row.__meta.id,
        row: { [config.field]: parsed.value },
        expected_version: row.__meta.version,
      });
      setSaving(false);
      finish();
    } catch (err) {
      setSaving(false);
      if (isUdcError(err) && err.code === "validation_error") {
        setEditError((e) => ({
          message: capitalize(fieldProblem(err, config.field)),
          seq: (e?.seq ?? 0) + 1,
        }));
        return;
      }
      setEdit(null);
      setEditError(null);
      const busy = busyToast(err, t);
      if (busy) {
        toast(busy);
      } else if (isVersionConflict(err)) {
        toast({
          variant: "warning",
          title: t("APP", "CONFLICT_TITLE"),
          description: t("APP", "CONFLICT_BODY"),
        });
      } else {
        toast({
          variant: "danger",
          title: t("APP", "SAVE_FAILED"),
          description: err instanceof Error ? err.message : String(err),
        });
      }
    }
  };

  const pinStyle = (c: Column<Row, unknown>): CSSProperties => {
    // J5: sized by its content, a column gets a floor, and the offsets are the widths as drawn.
    const width = contentLayout ? autoWidth(c) : c.getSize();
    const pin = pinOffsets.get(c.id);
    if (!pin) return { width };
    if (pin.side === "right") return { width, right: pin.offset + actionsWidth };
    return { width, left: selection ? afterSelect(pin.offset) : pin.offset };
  };

  const pinClass = (c: Column<Row, unknown>) => {
    const held = pinOffsets.get(c.id);
    if (!held) return "";
    const { side: pin, edge } = held;
    return cn(
      "udc:sticky udc:z-[5]",
      edge &&
        pin === "left" &&
        "udc:after:pointer-events-none udc:after:absolute udc:after:inset-y-0 udc:after:-right-3 udc:after:w-3 udc:after:bg-gradient-to-r udc:after:from-[var(--shadow-pin)] udc:after:to-transparent udc:after:opacity-0 udc:after:transition-opacity",
      edge && pin === "left" && edges.left && "udc:after:opacity-100",
      edge &&
        pin === "right" &&
        "udc:before:pointer-events-none udc:before:absolute udc:before:inset-y-0 udc:before:-left-3 udc:before:w-3 udc:before:bg-gradient-to-l udc:before:from-[var(--shadow-pin)] udc:before:to-transparent udc:before:opacity-0 udc:before:transition-opacity",
      edge && pin === "right" && edges.right && "udc:before:opacity-100",
    );
  };

  const alignClass = (c: Column<Row, unknown>) => {
    const a = meta(c).config.align;
    return a === "right"
      ? "udc:text-right udc:justify-end"
      : a === "center"
        ? "udc:text-center udc:justify-center"
        : "";
  };

  const showError = data.error !== null && data.rows.length === 0;
  // P1: the pager of `pages` mode is drawn (N12: not with `footer: false`).
  const pager =
    footer &&
    mode === "pages" &&
    !showError &&
    (data.total === null ? data.rows.length > 0 || props.page > 1 : data.total > 0);
  const { afterRows, centerPager } = useFooterLayout({
    placement: footerPlacement,
    fill: !contentMode && !fitMode,
    drawn: infiniteFooter || pager,
    pages: mode === "pages",
  });
  const showEmpty = !showSkeleton && !showError && data.rows.length === 0;
  // N11: under `"content"` no more skeleton rows than the page or `maxRows` will show.
  const skeletonRows = contentSkeletonRows(props.height, maxRows, props.limit, SKELETON_ROWS);
  const total = data.total ?? data.rows.length;

  const header = (c: Column<Row, unknown>) => {
    const { config, def } = meta(c);
    const label = t(section, config.field);
    const key = sort.find((k) => k.field === config.field);
    const sortable = columnSortable(config, def, sourceSorts);
    const dir = key ? (key.dir ?? "asc") : null;
    const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ChevronsUpDown;
    const menu = schemaEdit && def !== undefined && props.onSchemaAction;
    const bounds = resizeBounds[c.id];
    // J5: the header's content kept to the column's ceiling while the table sizes by content.
    const cap = contentCap(c);
    const capStyle: CSSProperties | undefined = cap === undefined ? undefined : { maxWidth: cap };
    // A divider at the right edge of every view column's header but the last one (J3).
    const divider = headerOptions.columnDividers && c.id !== ordered[ordered.length - 1]?.id;
    const text = (
      <span className="udc:flex udc:min-w-0 udc:items-baseline udc:gap-0.5">
        <span className="udc:truncate">{label}</span>
        {def?.required && headerOptions.requiredMarkers ? (
          // The star is CSS content, so the header's text stays the bare label.
          <span
            data-testid="required-marker"
            title={t("APP", "FORM_REQUIRED")}
            className="udc:text-sem-danger udc:after:content-['*']"
          />
        ) : null}
      </span>
    );
    return (
      <th
        key={c.id}
        scope="col"
        data-testid={`th-${config.field}`}
        data-required={def?.required || undefined}
        data-col-id={c.id}
        data-resized={
          (manualWidths[c.id] !== undefined &&
            (heldWidths === null ||
              columnWidths.widths[c.id] !== undefined ||
              resizeDraft?.id === c.id)) ||
          undefined
        }
        data-divider={divider || undefined}
        aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
        style={pinStyle(c)}
        className={cn(
          "udc:group/th udc:relative udc:p-0 udc:text-left",
          HEADER_CELL,
          HEADER_TEXT,
          pinClass(c),
          pinOffsets.has(c.id) ? "udc:z-[15]" : "",
        )}
      >
        {sortable ? (
          <button
            type="button"
            data-testid={`sort-${config.field}`}
            onClick={(e) => props.onSort(config.field, e.shiftKey)}
            title={dir ? t("APP", dir === "asc" ? "SORT_ASC" : "SORT_DESC") : undefined}
            style={capStyle}
            className={cn(
              "udc:flex udc:h-full udc:w-full udc:items-center udc:gap-1 udc:outline-none udc:transition-colors udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:ring-inset",
              CELL_PX,
              alignClass(c),
              dir && markSorted && "udc:text-foreground",
            )}
          >
            {text}
            <Icon
              aria-hidden
              data-testid={`sort-icon-${config.field}`}
              className={cn(
                "udc:size-3.5 udc:shrink-0 udc:transition-opacity",
                dir
                  ? cn(SORT_COLOR, sortedClass(markSorted))
                  : sortRestClass(headerOptions.sortIndicator),
              )}
            />
          </button>
        ) : (
          <div
            className={cn("udc:flex udc:h-full udc:items-center", CELL_PX, alignClass(c))}
            style={capStyle}
          >
            {text}
          </div>
        )}
        {menu ? (
          <ColumnHeaderMenu
            field={config.field}
            label={label}
            onAction={menu}
            className={cn(
              "udc:absolute udc:top-1/2 udc:-translate-y-1/2",
              HEADER_BG,
              "udc:shadow-[-10px_0_8px_-2px_var(--udc-table-header-bg,var(--muted))]",
              // Clear of the resize handle on the edge.
              bounds?.resizable ? "udc:right-2.5" : "udc:right-1.5",
            )}
          />
        ) : null}
        {bounds?.resizable ? (
          <ColumnResizeHandle
            field={config.field}
            label={t("APP", "COL_RESIZE", { label })}
            width={drawnWidth(c)}
            {...(inAuto
              ? {
                  measure: () =>
                    headerRef.current
                      ?.querySelector<HTMLElement>(
                        `th[data-col-id="${c.id.replace(/["\\]/g, "\\$&")}"]`,
                      )
                      ?.getBoundingClientRect().width ?? drawnWidth(c),
                }
              : {})}
            min={bounds.min}
            max={bounds.max}
            step={resize.keyboard_step}
            resettable={resize.reset_on_double_click}
            onDraft={(width) => {
              // J5: the first move of the first drag freezes the content-sized columns.
              if (width !== null && inAuto) freeze();
              setResizeDraft(width === null ? null : { id: c.id, width });
            }}
            onCommit={(width) => {
              if (inAuto) freeze();
              columnWidths.setWidth(c.id, width);
            }}
            onReset={() => columnWidths.setWidth(c.id, null)}
            divider={divider}
          />
        ) : divider ? (
          <ColumnDivider field={config.field} />
        ) : null}
      </th>
    );
  };

  const addColumnHeader = schemaEdit ? (
    <th
      key="__add"
      scope="col"
      className={cn("udc:border-r udc:border-r-border udc:p-0", HEADER_CELL)}
      style={{ width: ADD_COLUMN_WIDTH }}
    >
      <button
        type="button"
        data-testid="col-add-end"
        title={t("APP", "COL_ADD")}
        aria-label={t("APP", "COL_ADD")}
        onClick={() => props.onSchemaAction?.({ kind: "add", position: { where: "end" } })}
        className="udc:grid udc:h-full udc:w-full udc:place-items-center udc:text-muted-foreground udc:outline-none udc:transition-colors udc:hover:bg-hover udc:hover:text-primary udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:ring-inset"
      >
        <Plus className="udc:size-4" />
      </button>
    </th>
  ) : null;
  const addColumnCell = (key: string, className: string) =>
    schemaEdit ? (
      <td
        key={key}
        aria-hidden
        className={cn("udc:border-r udc:border-b udc:border-border udc:p-0", className)}
      />
    ) : null;

  const filler = (key: string, className?: string) => (
    <td key={key} aria-hidden className={cn("udc:p-0", className)} />
  );

  // The checkbox column: pinned at the start, before any column pinned left.
  const selectClass = cn(
    "udc:sticky udc:left-0 udc:z-[5] udc:p-0",
    heldLeft.length === 0 &&
      "udc:after:pointer-events-none udc:after:absolute udc:after:inset-y-0 udc:after:-right-3 udc:after:w-3 udc:after:bg-gradient-to-r udc:after:from-[var(--shadow-pin)] udc:after:to-transparent udc:after:opacity-0 udc:after:transition-opacity",
    heldLeft.length === 0 && edges.left && "udc:after:opacity-100",
  );
  const pageState = selection?.pageState ?? "none";
  const selectHeader = selection ? (
    <th
      key="__select"
      scope="col"
      ref={selectHeadRef}
      data-testid="th-select"
      style={{ width: SELECT_WIDTH_CSS }}
      className={cn(selectClass, "udc:z-[15]", HEADER_CELL)}
    >
      <SelectCheckbox
        data-testid="select-page"
        label={props.selectionLabels?.all ?? t("APP", "SELECT_PAGE")}
        control={selectControl}
        reveal
        checked={pageState === "all"}
        indeterminate={pageState === "some"}
        disabled={data.rows.length === 0}
        onToggle={() => selection.setPage(pageState !== "all")}
      />
    </th>
  ) : null;
  const selectCell = (row: Row, className: string) =>
    selection ? (
      <td
        key="__select"
        data-testid="cell-select"
        style={{ width: SELECT_WIDTH_CSS }}
        className={cn(selectClass, BODY_LINE, className)}
      >
        <SelectCheckbox
          data-testid="select-row"
          label={props.selectionLabels?.row?.(row) ?? t("APP", "SELECT_ROW")}
          checked={selection.isSelected(row.__meta.id)}
          control={selectControl}
          reveal
          onToggle={(range) => selection.toggle(row.__meta.id, { range })}
        />
      </td>
    ) : null;

  // The row actions column: pinned at the end, its shadow when rows scroll under it.
  const actionsClass = cn(
    "udc:sticky udc:right-0 udc:z-[5] udc:p-0",
    heldRight.length === 0 &&
      "udc:before:pointer-events-none udc:before:absolute udc:before:inset-y-0 udc:before:-left-3 udc:before:w-3 udc:before:bg-gradient-to-l udc:before:from-[var(--shadow-pin)] udc:before:to-transparent udc:before:opacity-0 udc:before:transition-opacity",
    heldRight.length === 0 && edges.right && "udc:before:opacity-100",
  );
  const actionsHeader = hoverBar ? (
    <th key="__actions" aria-hidden style={{ width: 0 }} className="udc:p-0" />
  ) : rowActions ? (
    <th
      key="__actions"
      scope="col"
      data-testid="th-actions"
      style={{ width: actionsWidth }}
      className={cn(actionsClass, "udc:z-[15]", HEADER_CELL)}
    >
      <span className="udc:sr-only">{t("APP", "ROW_ACTIONS")}</span>
    </th>
  ) : null;
  // `hover`: a zero-width cell stuck at the pane's right edge, above the cells the bar covers
  // (right-pinned ones too); the bar wears the row's background so the text under it hides.
  const hoverCell = (row: Row, rowBg: string) => (
    <td
      key="__actions"
      data-testid="cell-actions"
      data-display="hover"
      style={{ width: 0 }}
      className="udc:sticky udc:right-0 udc:z-[6] udc:p-0"
    >
      <RowActionsControls
        row={row}
        rowActions={rowActions as RowActions}
        menu={rowMenu}
        display="hover"
        className={cn("udc:absolute udc:top-0 udc:right-0 udc:bottom-px", rowBg)}
      />
    </td>
  );
  const actionsCell = (row: Row, className: string, barBg: string) =>
    hoverBar ? (
      hoverCell(row, barBg)
    ) : rowActions ? (
      <td
        key="__actions"
        data-testid="cell-actions"
        style={{ width: actionsWidth }}
        className={cn(actionsClass, BODY_LINE, "udc:px-1.5", className)}
      >
        <RowActionsControls
          row={row}
          rowActions={rowActions}
          menu={rowMenu}
          display={actionsDisplay}
        />
      </td>
    ) : null;

  const renderRow = (r: TableRow<Row>, index: number): ReactNode => {
    const row = r.original;
    const tone = resolveRowColor(row, view.row_color);
    const active = activation.activeRowId === row.__meta.id;
    const checked = selection?.isSelected(row.__meta.id) === true;
    const rowProps = activation.rowProps(row);
    const menuKeys = rowMenuHandlers(rowActions, rowMenu, row, {
      contextMenu: actionsDisplay !== "inline",
    });
    const cell = (c: Column<Row, unknown>) => {
      const { config, def } = meta(c);
      const editable = canEdit(c);
      const id = `${row.__meta.id}:${c.id}`;
      const editing = edit?.rowId === row.__meta.id && edit.colId === c.id;
      // Most specific wins: the column's `cell_color` for this row (N10), its `color` / `bg`,
      // the row's `row_color`. Worked out on every render from the row's data, so a recycled
      // row of the window or a saved edit never keeps a stale tint.
      const { color, bg, cell: cellTone } = resolveCellTone(row, config, tone);
      return (
        <td
          key={c.id}
          data-cell={id}
          data-testid={`cell-${config.field}`}
          data-cell-tone={cellTone ? (cellTone.bg ?? cellTone.color) : undefined}
          data-editable={editable || undefined}
          tabIndex={editable ? 0 : undefined}
          title={editable && !editing ? t("APP", "EDIT_HINT") : undefined}
          onDoubleClick={
            editable ? () => startEdit({ rowId: row.__meta.id, colId: c.id }) : undefined
          }
          onKeyDown={
            editable && !editing
              ? (e) => {
                  if (e.key === "Enter" || e.key === "F2") {
                    e.preventDefault();
                    startEdit({ rowId: row.__meta.id, colId: c.id });
                  }
                }
              : undefined
          }
          style={pinStyle(c)}
          className={cn(
            "udc-cell",
            "udc:relative udc:border-b udc:border-border udc:align-middle udc:outline-none",
            CELL_PX,
            active || checked
              ? "udc:bg-selected"
              : bg && bg !== "default"
                ? BG_COLOR[bg]
                : "udc:bg-surface udc:group-hover/row:bg-hover",
            color ? TEXT_COLOR[color] : "",
            color === "info" || color === "accent" ? "udc:font-medium" : "",
            editable &&
              "udc:cursor-text udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:ring-inset udc:hover:shadow-[inset_0_0_0_1px_var(--border-strong)]",
            pinClass(c),
            // Above the next rows, so the validation message under the cell shows.
            editing && "udc:z-[25]",
          )}
        >
          <div
            className={cn("udc:flex udc:min-w-0 udc:items-center", alignClass(c))}
            style={cellCapStyle(c)}
          >
            {props.folder && config.field === props.folder.options.label_field ? (
              <FolderEntry row={row} nav={props.folder}>
                <CellValue
                  value={row[config.field]}
                  column={config}
                  def={def}
                  locale={locale}
                  intlLocale={intlLocale}
                  cells={cells}
                  row={row}
                  collection={collection}
                />
              </FolderEntry>
            ) : (
              <CellValue
                value={row[config.field]}
                column={config}
                def={def}
                locale={locale}
                intlLocale={intlLocale}
                editable={editable}
                cells={cells}
                row={row}
                collection={collection}
              />
            )}
          </div>
          {editing ? (
            <CellEditor
              def={def}
              initial={row[config.field]}
              saving={saving}
              error={editError?.message ?? null}
              errorSeq={editError?.seq ?? 0}
              align={config.align}
              timeZone={timeZone}
              dateFormat={datePatternOf(config.transform)}
              onCommit={(raw, reason) => void commit(row, c, raw, reason)}
              onCancel={() => {
                setEdit(null);
                setEditError(null);
                focusCell({ rowId: row.__meta.id, colId: c.id });
              }}
            />
          ) : null}
        </td>
      );
    };
    return (
      <tr
        key={r.id}
        data-testid="row"
        data-row-id={row.__meta.id}
        aria-rowindex={virtual ? index + 1 : undefined}
        data-row-link={(rowLink && rowLinkHref(row)) || undefined}
        data-selected={checked ? "true" : undefined}
        {...rowProps}
        {...(rowActions
          ? {
              onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => {
                if (!menuKeys.keyDown(e)) rowProps.onKeyDown?.(e);
              },
              onContextMenu: menuKeys.contextMenu,
            }
          : {})}
        className={cn(
          "udc-row udc:group/row",
          (rowLink || activation.enabled) && "udc:cursor-pointer",
          activation.enabled &&
            "udc:outline-none udc:focus-visible:outline-2 udc:focus-visible:-outline-offset-2 udc:focus-visible:outline-ring",
        )}
        style={{ height: rowHeight }}
        onClick={rowLink || activation.enabled ? (e) => onRowClick(e, row) : undefined}
        onAuxClick={rowLink ? (e) => onRowLinkClick(e, row) : undefined}
      >
        {selectCell(
          row,
          active || checked ? "udc:bg-selected" : "udc:bg-surface udc:group-hover/row:bg-hover",
        )}
        {[...left, ...center].map(cell)}
        {addColumnCell(
          "a",
          active || checked ? "udc:bg-selected" : "udc:bg-surface udc:group-hover/row:bg-hover",
        )}
        {filler(
          "f",
          active || checked
            ? "udc:border-b udc:border-border udc:bg-selected"
            : "udc:border-b udc:border-border udc:bg-surface udc:group-hover/row:bg-hover",
        )}
        {right.map(cell)}
        {actionsCell(
          row,
          active || checked ? "udc:bg-selected" : "udc:bg-surface udc:group-hover/row:bg-hover",
          active || checked
            ? "udc:bg-selected"
            : tone?.bg && tone.bg !== "default"
              ? BG_COLOR[tone.bg]
              : "udc:bg-surface udc:group-hover/row:bg-hover",
        )}
      </tr>
    );
  };

  // Long lists: the mounted rows (the window, and the rows kept mounted wherever they are:
  // an open editor, an open row menu, the focus, the active row and the tab stop) between
  // spacers that stand for the rest. Off, every row as before.
  const modelRows = table.getRowModel().rows;
  const columnCount =
    (selection ? 1 : 0) +
    left.length +
    center.length +
    (schemaEdit ? 1 : 0) +
    1 +
    right.length +
    (rowActions ? 1 : 0);
  let bodyRows: ReactNode;
  if (!virtual) {
    bodyRows = modelRows.map((r, i) => renderRow(r, i));
  } else {
    const indexOf = new Map<string, number>();
    modelRows.forEach((r, i) => {
      indexOf.set(r.id, i);
    });
    const pinned = [
      edit?.rowId,
      rowMenu.openId,
      focusedRowId,
      activation.activeRowId,
      activation.tabStopId,
    ]
      .map((id) => (id == null ? -1 : (indexOf.get(id) ?? -1)))
      .filter((i) => i >= 0);
    // One flat list, so a row keeps its element (and an open editor) as spacers come and go.
    bodyRows = bodySlices(modelRows.length, win.range, pinned).flatMap((slice) =>
      slice.kind === "gap" ? (
        <tr
          key={`gap-${slice.from}`}
          aria-hidden
          data-testid="row-spacer"
          style={{ height: slice.rows * windowRowHeight }}
        >
          <td colSpan={columnCount} className="udc:p-0" />
        </tr>
      ) : (
        modelRows.slice(slice.from, slice.to).map((r, i) => renderRow(r, slice.from + i))
      ),
    );
  }

  return (
    <div
      // J7 (0.19.0): the table's root; `--udc-table-row-height` is the resolved row height, for
      // the host's own styling. Read only: the rows' height is the number above, not this.
      data-part="table"
      data-height={contentMode ? "content" : fitMode ? "fit" : undefined}
      className={cn(
        "udc:flex udc:flex-col",
        contentMode
          ? "udc:flex-none"
          : fitMode
            ? "udc:min-h-0 udc:flex-initial"
            : "udc:min-h-0 udc:flex-1",
      )}
      style={{ "--udc-table-row-height": `${rowHeight}px` } as CSSProperties}
    >
      <div
        ref={scrollRef}
        onScroll={() => {
          measureEdges();
          win.onScroll();
        }}
        data-testid="table-scroll"
        // J8 (0.19.0): a stable hook for the host's CSS (hiding the scrollbar, say).
        data-part="table-scroll"
        data-max-rows={maxRows}
        // N12: in the page's flow (`"content"` with no `maxRows`, `chrome="bare"`) there is no
        // vertical scroller: the page scrolls; a wide table still scrolls sideways in its box.
        data-flow={pageFlow ? "page" : undefined}
        className={cn(
          "udc-scroll-thin udc:relative",
          pageFlow ? "udc:overflow-x-auto udc:overflow-y-hidden" : "udc:overflow-auto",
          // P1: `after-rows`: as tall as its rows, as under `"fit"`; the room under the footer fills.
          !contentMode &&
            (fitMode || afterRows ? "udc:min-h-0 udc:flex-initial" : "udc:min-h-0 udc:flex-1"),
        )}
        {...(capPx === undefined ? {} : { style: { maxHeight: capPx } })}
      >
        {data.isFetching && !data.isLoading && !isFetchingNextPage ? (
          <div className="udc:pointer-events-none udc:sticky udc:top-0 udc:left-0 udc:z-30 udc:h-0">
            <div className="udc:h-0.5 udc:w-full udc:overflow-hidden udc:bg-primary/15">
              <div className="udc:h-full udc:w-1/3 udc:animate-[shimmer_1s_linear_infinite] udc:bg-primary/70 udc:[background-size:200%_100%]" />
            </div>
          </div>
        ) : null}
        {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-multiselectable is set only with role="grid" */}
        <table
          data-testid="udc-table"
          aria-busy={data.isFetching}
          aria-rowcount={virtual ? data.rows.length : total}
          role={activation.enabled ? "grid" : undefined}
          aria-multiselectable={activation.enabled && selection ? true : undefined}
          // M9: `hover` hides the checkboxes at rest (CSS in tokens.css), all shown while anything is selected.
          data-select-visibility={selection ? (props.selectVisibility ?? "always") : undefined}
          data-has-selection={selection && !selection.isEmpty ? true : undefined}
          className="udc-table udc:border-separate udc:border-spacing-0 udc:text-[13px]"
          // J5: `auto` while the columns are sized by their content; then fixed, as before.
          data-layout={contentLayout ? "auto" : "fixed"}
          style={
            contentLayout
              ? { width: "max-content", minWidth: "100%", tableLayout: "auto" }
              : { width: totalWidth, minWidth: "100%", tableLayout: "fixed" }
          }
        >
          <colgroup>
            {selection ? <col style={{ width: SELECT_WIDTH_CSS }} /> : null}
            {[...left, ...center].map((c) => (
              <col key={c.id} style={{ width: contentLayout ? autoWidth(c) : c.getSize() }} />
            ))}
            {schemaEdit ? <col style={{ width: ADD_COLUMN_WIDTH }} /> : null}
            <col />
            {right.map((c) => (
              <col key={c.id} style={{ width: contentLayout ? autoWidth(c) : c.getSize() }} />
            ))}
            {rowActions ? <col style={{ width: actionsWidth }} /> : null}
          </colgroup>
          {/* N12: in the page's flow there is no scroller to stick to: a plain first row. */}
          <thead
            ref={headerRef}
            className={pageFlow ? "udc:relative udc:z-30" : "udc:sticky udc:top-0 udc:z-30"}
          >
            <tr>
              {selectHeader}
              {[...left, ...center].map(header)}
              {addColumnHeader}
              <th aria-hidden className={cn("udc:p-0", HEADER_CELL)} />
              {right.map(header)}
              {actionsHeader}
            </tr>
          </thead>
          <UdcLookupBatch value={lookups}>
            <tbody
              ref={bodyRef}
              {...(virtual
                ? {
                    onFocus: (e: FocusEvent<HTMLTableSectionElement>) => {
                      const tr = (e.target as HTMLElement).closest?.("tr[data-row-id]");
                      setFocusedRowId(tr?.getAttribute("data-row-id") ?? null);
                    },
                    onBlur: (e: FocusEvent<HTMLTableSectionElement>) => {
                      const next = e.relatedTarget as Node | null;
                      if (!next || !e.currentTarget.contains(next)) setFocusedRowId(null);
                    },
                  }
                : {})}
            >
              {showSkeleton
                ? Array.from({ length: skeletonRows }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
                    <tr key={i} data-testid="skeleton-row" style={{ height: rowHeight }}>
                      {selection ? (
                        <td
                          aria-hidden
                          style={{ width: SELECT_WIDTH_CSS }}
                          className={cn(selectClass, BODY_LINE, "udc:bg-surface")}
                        />
                      ) : null}
                      {[...left, ...center].map((c, j) => (
                        <td
                          key={c.id}
                          style={pinStyle(c)}
                          className={cn(
                            "udc:border-b udc:border-border udc:bg-surface",
                            CELL_PX,
                            pinClass(c),
                          )}
                        >
                          <Skeleton
                            className="udc:h-3"
                            style={{ width: `${45 + ((i * 7 + j * 13) % 45)}%` }}
                          />
                        </td>
                      ))}
                      {addColumnCell("a", "udc:bg-surface")}
                      {filler("f", "udc:border-b udc:border-border udc:bg-surface")}
                      {right.map((c) => (
                        <td
                          key={c.id}
                          style={pinStyle(c)}
                          className={cn(
                            "udc:border-b udc:border-border udc:bg-surface",
                            CELL_PX,
                            pinClass(c),
                          )}
                        >
                          <Skeleton className="udc:h-3 udc:w-2/3" />
                        </td>
                      ))}
                      {hoverBar ? (
                        <td aria-hidden style={{ width: 0 }} className="udc:p-0" />
                      ) : rowActions ? (
                        <td
                          aria-hidden
                          style={{ width: actionsWidth }}
                          className={cn(actionsClass, BODY_LINE, "udc:bg-surface")}
                        />
                      ) : null}
                    </tr>
                  ))
                : null}
              {bodyRows}
              {showEmpty ? (
                // J9 (0.19.0): no row, the empty state as one, under the header and inside the
                // frame: a cell over every column (the checkbox and actions columns too), so the
                // header's fill and lines run on. Its content keeps to the visible pane.
                <tr data-testid="table-empty-row" data-part="empty-row">
                  <td colSpan={columnCount} className="udc:p-0">
                    <div
                      className="udc:sticky udc:left-0"
                      style={{ width: paneWidth ?? scrollRef.current?.clientWidth }}
                    >
                      <EmptyState
                        collection={collection}
                        filtered={props.filtered}
                        onClear={props.onClearFilters}
                      />
                    </div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </UdcLookupBatch>
        </table>

        {showError && data.error ? <ErrorState error={data.error} onRetry={data.refetch} /> : null}

        {infiniteFooter && footerPlacement === "inline" ? (
          <InfiniteFooter
            placement="inline"
            loading={isFetchingNextPage}
            more={hasNextPage}
            total={total}
            className="udc:sticky udc:left-0"
            style={{ width: scrollRef.current?.clientWidth }}
          />
        ) : null}
        {/* Under `"content"` and `"fit"` it takes no room: a short page does not scroll by 1px. */}
        <div
          ref={sentinelRef}
          data-testid="infinite-sentinel"
          className={cn("udc:h-px", (contentMode || fitMode || afterRows) && "udc:-mt-px")}
        />
      </div>

      {/* O2: pinned, Infinite's last line is a bar under the scroller, where the pager stands
          (P1: `after-rows` the same bar, the room left under it). */}
      {infiniteFooter && footerPlacement !== "inline" ? (
        <InfiniteFooter
          placement={footerPlacement}
          loading={isFetchingNextPage}
          more={hasNextPage}
          total={total}
        />
      ) : null}

      {centerPager ? <FooterRoom edge="above" /> : null}
      {pager ? (
        <Pager
          page={props.page}
          limit={props.limit}
          total={data.total}
          shown={data.rows.length}
          onPage={props.onPage}
        />
      ) : null}
      {afterRows ? <FooterRoom edge="below" /> : null}
    </div>
  );
}
