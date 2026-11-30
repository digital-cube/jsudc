// The data view's frame, part by part, resolved against its preset (React Native 2/19: out of
// UdcDataView.tsx, so the headless model and a native view resolve it alike).

/**
 * `full`: today's view, every part drawn. `embedded`: one pane of a host's screen, no part of
 * the frame drawn (the toolbar is not part of the frame: it stays unless `toolbar: false`).
 */
export type UdcDataViewChromePreset = "full" | "embedded";

/**
 * The view's frame, part by part: `true` draws the part. A frame flag left out takes
 * the preset's value (`full`: all `true`; `embedded`: all `false`). The toolbar flags
 * (`toolbar`, `search`, `chips`, `filterBuilder`, `freshness`, `count`) are `true` in
 * either preset, and every control is off when `toolbar` is.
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
  };
}
