// The data view's frame, part by part, resolved against its preset (React Native 2/19: out of
// UdcDataView.tsx, so the headless model and a native view resolve it alike).

/**
 * `full`: today's view, every part drawn. `embedded`: one pane of a host's screen, no part of
 * the frame drawn (the toolbar is not part of the frame: it stays unless `toolbar: false`).
 */
export type UdcDataViewChromePreset = "full" | "embedded";

/**
 * Where the toolbar stands. `inside` (default): the first row inside the frame, with a line
 * under it. `outside`: a row of its own on the page, before the frame, with no border or
 * background; the frame then holds only the renderer (header row, rows, footer), and the
 * filter pills, folder bar and bulk bar are rows between the toolbar and the frame.
 */
export type UdcDataViewToolbarPlacement = "inside" | "outside";

/**
 * Where the pages / infinite toggle stands. `above` (default): in the row above the toolbar,
 * beside the renderer tabs. `toolbar`: in the toolbar, after the row count and before
 * `toolbarEnd`; with no toolbar (`toolbar: false`) it is then not drawn at all.
 */
export type UdcDataViewPagingTogglePlacement = "above" | "toolbar";

/**
 * The view's frame, part by part: `true` draws the part. A frame flag left out takes
 * the preset's value (`full`: all `true`; `embedded`: all `false`). The toolbar flags
 * (`toolbar`, `search`, `chips`, `filterBuilder`, `freshness`, `count`, `columnsMenu`) are `true` in
 * either preset, and every control is off when `toolbar` is. The two placements
 * (`toolbarPlacement`, `pagingTogglePlacement`) move a part rather than draw it, and keep
 * today's look when left out. `bulkBar` (M9) is `true` in either preset.
 */
export interface UdcDataViewChrome {
  preset?: UdcDataViewChromePreset;
  /** The title and description above the toolbar. */
  header?: boolean;
  /** The renderer tabs (table, cards, kanban, …). */
  tabs?: boolean;
  /**
   * The pages / infinite toggle. Without it the mode is the `pagingMode` prop,
   * else the view's `pagination`, never a choice stored by an earlier session.
   */
  pagingToggle?: boolean;
  /** The Doc pseudo-tab (the collection's README). */
  docTab?: boolean;
  /** The Source pseudo-tab (the collection's source file). */
  sourceTab?: boolean;
  /** The card around the toolbar and rows: its border, shadow, rounding and outer margins. */
  frame?: boolean;
  /**
   * The toolbar row as a whole. `false` leaves no toolbar element at all: none of its
   * controls, the renderer's own toolbar controls, the live indicator, the chart window
   * control, nor `toolbarStart` / `toolbarEnd`. The filter pills and the bulk bar are
   * rows of their own and still show when in use. For a host with a toolbar of its own;
   * the renderer gets the loaded count, the total and `isFetching` in `data`.
   */
  toolbar?: boolean;
  /** The search box (drawn when the view has `search`). */
  search?: boolean;
  /** The filter chips (drawn when the view has `filters`). */
  chips?: boolean;
  /** The "Filter" button that opens the filter builder. */
  filterBuilder?: boolean;
  /** "Updated …" and the stale pill. */
  freshness?: boolean;
  /** The row count ("Showing 1–50 of 1,234"). */
  count?: boolean;
  /**
   * The "Table columns" menu (J4, 0.19.0), drawn while the view's `column_visibility` is on and
   * the table tab is shown. `false` for a host that places `<UdcColumnsMenu />` itself. The web
   * view only; a native view accepts and ignores it.
   */
  columnsMenu?: boolean;
  /**
   * M9: the bulk bar (the selected count, "select all that match", the view's bulk actions,
   * clear), drawn while anything is selected. Default `true` in either preset. `false` draws no
   * bulk bar whatever is selected: the view's `bulk_actions` are then the host's to offer, from
   * the ids it hears (`onSelectionChange`). The web view only; a native view accepts it and
   * keeps its selection bar (the only way out of its selection mode).
   */
  bulkBar?: boolean;
  /**
   * `inside` (default) or `outside` the frame: see `UdcDataViewToolbarPlacement`. Either preset
   * defaults to `inside`. The web view only; a native view accepts and ignores it.
   */
  toolbarPlacement?: UdcDataViewToolbarPlacement;
  /**
   * `above` (default) or in the `toolbar`: see `UdcDataViewPagingTogglePlacement`. Either preset
   * defaults to `above`. `pagingToggle: false` still removes the toggle wherever it would stand.
   * The web view only; a native view accepts and ignores it.
   */
  pagingTogglePlacement?: UdcDataViewPagingTogglePlacement;
}

/** Every flag of `chrome` resolved against its preset. */
export function resolveChrome(
  chrome: UdcDataViewChromePreset | UdcDataViewChrome | undefined,
): Required<Omit<UdcDataViewChrome, "preset">> {
  const flags: UdcDataViewChrome = typeof chrome === "string" ? { preset: chrome } : (chrome ?? {});
  const on = flags.preset !== "embedded";
  const toolbar = flags.toolbar ?? true;
  return {
    header: flags.header ?? on,
    tabs: flags.tabs ?? on,
    pagingToggle: flags.pagingToggle ?? on,
    docTab: flags.docTab ?? on,
    sourceTab: flags.sourceTab ?? on,
    frame: flags.frame ?? on,
    toolbar,
    search: toolbar && (flags.search ?? true),
    chips: toolbar && (flags.chips ?? true),
    filterBuilder: toolbar && (flags.filterBuilder ?? true),
    freshness: toolbar && (flags.freshness ?? true),
    count: toolbar && (flags.count ?? true),
    columnsMenu: toolbar && (flags.columnsMenu ?? true),
    bulkBar: flags.bulkBar ?? true,
    toolbarPlacement: flags.toolbarPlacement === "outside" ? "outside" : "inside",
    pagingTogglePlacement: flags.pagingTogglePlacement === "toolbar" ? "toolbar" : "above",
  };
}
