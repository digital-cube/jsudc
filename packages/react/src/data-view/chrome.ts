// The data view's frame, part by part, resolved against its preset (React Native 2/19: out of
// UdcDataView.tsx, so the headless model and a native view resolve it alike).
import type { ReactNode } from "react";
import type { PageWindowOptions } from "../table/pageWindow.js";

/**
 * `full`: today's view, every part drawn. `embedded`: one pane of a host's screen, no part of
 * the frame drawn (the toolbar is not part of the frame: it stays unless `toolbar: false`).
 * `bare` (N12, 0.22.0): a table in the page's flow, as on a record page: what `embedded` draws
 * minus the toolbar (`toolbar: false` by default) and the footer (`footer: false`); the web view
 * is then as tall as its rows whatever `height` says, loads one page and never more, and offers
 * no selection unless the host asks (`bulkBar: true`, `selectable`). React Native treats it as
 * `embedded` with no toolbar.
 */
export type UdcDataViewChromePreset = "full" | "embedded" | "bare";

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
 * O2 (0.23.0): where Infinite's last line stands. `inline` (default, as in 0.22): the last thing
 * inside the scrolling list, seen once the list is scrolled to its end. `pinned`: a bar under
 * the list, where the pager of `pages` mode stands and with its top line and ground: the rows
 * scroll above it and it is always in view. While a next page is still to come and none is
 * loading the bar stays empty at its height (it does not jump when "Loading more…" or
 * "All N rows loaded" comes). The pager of `pages` mode is a bar under the list either way.
 *
 * P1 (0.24.0): `after-rows`: the footer follows the rows. Under `height="fill"` the bar (Infinite's,
 * drawn as `pinned` draws it, and the pager of `pages` mode) stands right under the last row while
 * the rows are fewer than the frame holds, and the frame keeps its full height: its border and
 * ground run to the bottom, empty under the bar. Once the rows fill the frame it is `pinned`: the
 * rows scroll above the bar at the frame's foot. Under `"fit"` and `"content"` it is `pinned`.
 * `chrome.pager.afterRows: "center"` stands the pager in the middle of the room left instead.
 */
/**
 * P9 (0.24.0): the icons of the pages / infinite toggle, each beside its label. A key left out
 * (or `undefined`) keeps today's icon (`Rows3` for Pages, `Infinity` for Infinite); `null` draws
 * the label alone. Any `ReactNode`, typically a lucide icon such as `<Table />`.
 */
export interface UdcPagingToggleIcons {
  pages?: ReactNode;
  infinite?: ReactNode;
}

export type UdcDataViewFooterPlacement = "inline" | "pinned" | "after-rows";

/**
 * The pager of `pages` mode (0.22.0, N2–N5). Every option left out keeps the 0.21 pager.
 */
export interface UdcPagerOptions {
  /**
   * N2: how the current page number is drawn. `filled` (default): the primary colour, as in
   * 0.21. `outline`: an outline button, the other numbers ghost buttons.
   */
  current?: "filled" | "outline";
  /** N3: the First and Last buttons. Default `true`. */
  ends?: boolean;
  /**
   * N3: Previous / Next with their word beside the chevron ("‹ Previous", "Next ›") and no
   * tooltip. Default `false` (the chevron alone, the word in a tooltip). The word is marked
   * `data-part="pager-nav-label"`.
   */
  navLabels?: boolean;
  /** N4: "· N per page" after the range. Default `true`. */
  perPage?: boolean;
  /** N4: "Page N of M" at the right. Default `true`; `false` leaves the page numbers at the right. */
  status?: boolean;
  /**
   * N5: the page numbers shown. `all`: every page while there are at most this many (default
   * 0); `radius`: the pages on either side of the current one otherwise (default 1). The first
   * and last page always show, and a gap of one page shows that page.
   */
  window?: PageWindowOptions;
  /**
   * N1 (0.22.0): below this width of the pager's OWN box (not the window, so a list in a narrow
   * pane is narrow as on a phone) the pager is compact: the range on one line and the pages on
   * the next, Previous / Next as their chevron alone (the word in the tooltip and the accessible
   * name), no First / Last, no "Page N of M", and the window is the first, the last and the
   * current page's neighbours whatever `window.all` says. A number is pixels; a string is
   * `"<n>px"` or `"<n>rem"`. Default `"40rem"`; `false` or `0`: never compact. The web pager
   * only.
   */
  compactBelow?: string | number | false;
  /**
   * P1 (0.24.0): where the pager stands in the room left under the rows, under
   * `footerPlacement: "after-rows"` and `height="fill"`. `top` (default): right under the last
   * row. `center`: in the middle of the room between the last row and the frame's foot, with its
   * own height and tokens. Once the rows fill the frame there is no room and either is the
   * pinned pager. Any other placement ignores it. The web view only.
   */
  afterRows?: "top" | "center";
}

/** The default `chrome.pager.compactBelow`: under 40rem (640px) of its own width the pager is compact. */
export const PAGER_COMPACT_BELOW = "40rem";

/** `chrome.pager` with every option filled in. */
export interface ResolvedPagerOptions {
  current: "filled" | "outline";
  ends: boolean;
  navLabels: boolean;
  perPage: boolean;
  status: boolean;
  window: Required<PageWindowOptions>;
  compactBelow: string | number | false;
  /**
   * P1 (0.24.0): `resolvePagerOptions` always fills it; optional so options a host built for
   * `DataViewPagerContext` before 0.24.0 still type. Left out: `top`.
   */
  afterRows?: "top" | "center";
}

/** Every option of `chrome.pager` resolved; nothing given is the 0.21 pager. */
export function resolvePagerOptions(pager: UdcPagerOptions | undefined): ResolvedPagerOptions {
  const p = pager ?? {};
  return {
    current: p.current === "outline" ? "outline" : "filled",
    ends: p.ends ?? true,
    navLabels: p.navLabels ?? false,
    perPage: p.perPage ?? true,
    status: p.status ?? true,
    window: { all: p.window?.all ?? 0, radius: p.window?.radius ?? 1 },
    compactBelow: p.compactBelow ?? PAGER_COMPACT_BELOW,
    afterRows: p.afterRows === "center" ? "center" : "top",
  };
}

/**
 * The view's frame, part by part: `true` draws the part. A frame flag left out takes
 * the preset's value (`full`: all `true`; `embedded` and `bare`: all `false`). The toolbar flags
 * (`toolbar`, `search`, `chips`, `filterBuilder`, `freshness`, `count`, `columnsMenu`) are `true` in
 * `full` and `embedded`, and every control is off when `toolbar` is (`bare`: `toolbar: false`).
 * The two placements (`toolbarPlacement`, `pagingTogglePlacement`) move a part rather than draw
 * it, and keep today's look when left out. `bulkBar` (M9) and `footer` (N12) are `true` in
 * `full` and `embedded`, `false` in `bare`.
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
   * clear), drawn while anything is selected. Default `true` in `full` and `embedded`. N12: `false`
   * in `bare`, where the web view also offers no selection unless the host passes `selectable`
   * or sets `bulkBar: true` (the view's own selection and bulk bar then come back). `false` draws no
   * bulk bar whatever is selected: the view's `bulk_actions` are then the host's to offer, from
   * the ids it hears (`onSelectionChange`). The web view only; a native view accepts it and
   * keeps its selection bar (the only way out of its selection mode).
   */
  bulkBar?: boolean;
  /**
   * N12 (0.22.0): the renderer's footer: the pager of `pages` mode (its range, "Showing 1–50 of
   * N", the page numbers) and Infinite's last line ("All N rows loaded", "Loading more…"). Default
   * `true` in `full` and `embedded`, `false` in `bare`. `false` draws neither; Infinite still
   * loads as the list scrolls, and in `pages` mode the page is the host's to change (`?p=`).
   * The table and the cards; the web view only (a native view accepts and ignores it).
   */
  footer?: boolean;
  /**
   * O2 (0.23.0): `inline` (default) or `pinned`; P1 (0.24.0): `after-rows` (the bar follows the
   * rows under `height="fill"`): see `UdcDataViewFooterPlacement`. Either preset
   * defaults to `inline`; `footer: false` still draws no footer wherever it would stand. The
   * table and the cards; the web view only (a native view accepts and ignores it).
   */
  footerPlacement?: UdcDataViewFooterPlacement;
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
  /**
   * P9 (0.24.0): the toggle's icons: see `UdcPagingToggleIcons`. Unset, today's `Rows3` and
   * `Infinity`. The web view only; a native view accepts and ignores it.
   */
  pagingToggleIcons?: UdcPagingToggleIcons;
  /**
   * The pager of `pages` mode (0.22.0): see `UdcPagerOptions`. Either preset keeps the 0.21
   * pager. A native view honours `window`, `ends` and `status` (it draws no "per page"); it
   * accepts and ignores `current` and `navLabels`.
   */
  pager?: UdcPagerOptions;
}

/**
 * `resolveChrome`'s result: every flag of `chrome`, `pager` with its options filled in, and the
 * preset in force (`full` when none or an unknown one was named).
 */
export type ResolvedDataViewChrome = Required<Omit<UdcDataViewChrome, "preset" | "pager">> & {
  preset: UdcDataViewChromePreset;
  pager: ResolvedPagerOptions;
};

/**
 * The toggle's icons as given: only the keys a host set (`null` kept, it means "no icon"); `{}`
 * when none, which the view reads as today's two icons.
 */
function resolvePagingToggleIcons(icons: UdcPagingToggleIcons | undefined): UdcPagingToggleIcons {
  const out: UdcPagingToggleIcons = {};
  if (!icons || typeof icons !== "object") return out;
  if (icons.pages !== undefined) out.pages = icons.pages;
  if (icons.infinite !== undefined) out.infinite = icons.infinite;
  return out;
}

/** Every flag of `chrome` resolved against its preset. */
export function resolveChrome(
  chrome: UdcDataViewChromePreset | UdcDataViewChrome | undefined,
): ResolvedDataViewChrome {
  const flags: UdcDataViewChrome = typeof chrome === "string" ? { preset: chrome } : (chrome ?? {});
  const preset: UdcDataViewChromePreset =
    flags.preset === "embedded" || flags.preset === "bare" ? flags.preset : "full";
  const on = preset === "full";
  // N12: `bare` is `embedded` with the toolbar, the footer and the bulk bar off by default.
  const bare = preset === "bare";
  const toolbar = flags.toolbar ?? !bare;
  return {
    preset,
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
    bulkBar: flags.bulkBar ?? !bare,
    footer: flags.footer ?? !bare,
    footerPlacement:
      flags.footerPlacement === "pinned" || flags.footerPlacement === "after-rows"
        ? flags.footerPlacement
        : "inline",
    toolbarPlacement: flags.toolbarPlacement === "outside" ? "outside" : "inside",
    pagingTogglePlacement: flags.pagingTogglePlacement === "toolbar" ? "toolbar" : "above",
    pagingToggleIcons: resolvePagingToggleIcons(flags.pagingToggleIcons),
    pager: resolvePagerOptions(flags.pager),
  };
}
