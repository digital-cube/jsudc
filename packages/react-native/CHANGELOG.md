# Changelog

All notable changes to `@jsudc/react-native` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). It shares one version line with
`@jsudc/core`, `@jsudc/server` and `@jsudc/react`, and the four are released together.

## [Unreleased]

## [0.26.0] - 2026-12-30

The R series of `@jsudc/react` 0.26.0 (vivex-crm-app, R1–R14), item by item. All of it is the
planner's, which is web only. **No change here: a 0.25.0 app draws as before.**

### Not on React Native

- **R1** (TCKKJ75MTF): `planner.dock` is `@jsudc/react`'s (web only); there is no native planner.
- **R2–R4** (TCKKFEXYXE): the planner's carried card, `openMoveTo`, `moveToUnplaced` and the
  disabled drop target are `@jsudc/react`'s, for the same reason.
- **R5** (TCK62R6X99): so is the planner's `rowHeadDrop`.
- **R6** (TCKC59KRHD): and its `onOutsideDrop`, `dragPayload` and the payload form of
  `usePlannerDraggable`.
- **R7** (TCKXCHNXQX): and `<UdcPlannerLink>` with `planner.head`.
- **R8** (TCKMMM5YRU): and the planner's `rowHeadWidth` and `rowHeadResize`.
- **R9** (TCKUY9FREC): and its `renderCorner` and `rowHeadScroll`.
- **R10–R13** (TCKY77Q2DW): and its `cellProps`, `pan`, the view's `visible` and `atToday`, and the
  row tokens.
- **R14** (TCKY77Q2DW): a confirmation about the web's planner; nothing changed.

## [0.25.0] - 2026-12-22

The Q series of `@jsudc/core` / `@jsudc/react` 0.25.0 (vivex-crm-app, Q1–Q6), item by item.
**Additive: a 0.24.0 app needs no change, and a view without `pin_above` draws as before.**

### Added

- **Q5: `pin_above`** (TCKT3Y7XF6). `tableLayout` reads the column key against the table's measured
  pane, px read as dp: under it (and before the first measure) the column is not pinned and scrolls
  with the rest at its own width, first among them for a `pin: left`, last for a `pin: right`; from
  it on it is pinned, and the 60 % rule (`PIN_SHARE`) applies to it as to any pinned column. One
  difference from the web: a column still pinned on that side is held at the edge, so it is drawn
  before one that let go, also where the view lists it after. Columns that share one threshold are
  not affected.
  Usage: `columns: [{ field: model, pin: left, pin_above: 640, width: 235 }]` in the view.
- **Q1, Q2, Q3** (TCKXH2XP9E): a person's column order is the web's: there is no columns menu here
  to arrange them in. The view's `column_order` parses (core) and is not read, the native table
  keeps the view's order, `UdcDataView` takes no `columnOrdering` / `columnOrder` /
  `onColumnOrderChange`, and the web's stored order is not read.
- **Q4** (TCKHM9RY6K) and **Q6** (TCK23EY97D): the menu's drag handles and the content-sized
  table's pinned offsets are `@jsudc/react`'s (web only); nothing native changes.

## [0.24.0] - 2026-12-20

The P series of `@jsudc/core` / `@jsudc/react` 0.24.0 (vivex-crm-app, P1–P16), item by item.
**No change to a native view: a 0.23.0 app needs no change.** The series is the web's footer, kit,
table, planner, kanban and stepper measures; the new options and props that reach the shared model
are accepted and ignored, so one props object and one view serve both platforms.

### Added

- **P1** (TCK5TPFW2F): `chrome.footerPlacement: "after-rows"` and `chrome.pager.afterRows` reach
  the shared `resolveChrome` / pager options and are accepted and ignored, as `"pinned"` is: a
  native list scrolls itself, with its own footer.
- **P2, P3, P12** (TCK9T9HH2F): the kit's Dialog and Sheet tokens, `DialogFooter`'s `stack` and the
  ×'s tokens are `@jsudc/react/ui`'s (web only); nothing native changes.
- **P4, P5, P6** (TCKRDTQYYF): the Button, Checkbox, select-column and date-picker tokens and the
  pickers' `icon` are `@jsudc/react`'s (web only). `selectControl` is a prop of the shared model
  and is accepted and ignored: the native list keeps its own selection control.
- **P7 + P13** (TCKUYC2MJ5): the planner's `unplacedFoldButton: "end-overlay"`, `cardMenuRoom`
  and its card, Day cell and group head tokens are `@jsudc/react`'s (web only); a shared props
  object carrying them is accepted and ignored, and the native planner keeps the theme's look.
- **P8 + P9 + P10 + P11** (TCKDFPFFP5): `--udc-pager-nav-px`, `chrome.pagingToggleIcons` and
  `--udc-search-inset-end` are `@jsudc/react`'s (web only); a shared `chrome` carrying the icons is
  accepted and ignored. The view's `sort_indicator: user` parses (core) and is ignored like the
  other two modes: the native header keeps its sorted column's arrow, a phone having no hover.
- **P14 + P15** (TCKXU2XXFQ): the lane count, menu and FileDropzone tokens are `@jsudc/react`'s
  (web only); `kanban.cardMenuClassName`, an option of the shared model, is accepted and ignored.
- **P16** (TCK3QQ6353): `StepperStep.content` and the Stepper's label and content tokens are
  `@jsudc/react/ui`'s, a web-only part; nothing native changes.

## [0.23.0] - 2026-12-20

The O series of `@jsudc/core` / `@jsudc/react` 0.23.0 (vivex-crm-app, O1–O8), item by item.
**No change to a native view: a 0.22.0 app needs no change.** The series is the web's toolbar,
footer, tokens, kit, lanes board and planner; the new options and props that reach the shared
model are accepted and ignored, so one props object and one view serve both platforms.

### Added

- **O1** (the web toolbar at narrow widths, TCK35NTT3Q): web only; the native toolbar is its own.
- **O2** (TCK75MTN95): `chrome.footerPlacement` (`"inline"` | `"pinned"`) and `height="fit"`
  reach the shared `resolveChrome` / model and are accepted and ignored: a native list scrolls
  itself, with its own footer.
- **O3, O4, O5, O7, O8** (TCKEN53K5Q, TCK3YK7KTE, TCKJ2WMDM6): the web's pager, footer, blank-cell,
  Segmented, dialog, field, button, label and planner tokens, the kit's `Button size="lg"` and
  `Label`, and the planner's `barEdge`, `unplacedFoldButton`, `cornerToday` and `cornerFold` are
  `@jsudc/react`'s (web only); the native components keep the theme's look.
- **O6** (TCKTY6KKN7): `kanbanLanes.lanesNarrow` and the view's `kanban_options.lanes.narrow`
  are accepted and ignored, as lanes are.

## [0.22.0] - 2026-12-19

The N series of `@jsudc/core` / `@jsudc/react` 0.22.0 (vivex-crm-app, N1–N13; N13 is not in this
release), item by item. **Additive: a 0.21.0 app needs no change.** Most of the series is the web's
pager, page layout and tokens; the new options and props are accepted, so one props object and one
view serve both platforms. What `onCount` hears gains `mode` (N6), as on the web: a test that compares the whole object
adds it.

### Added

- **N1** (the web pager on a narrow box, TCKXT9DRJU): `chrome.pager.compactBelow` is accepted
  and ignored; the native pager is laid out for a phone already.
- **N2–N5** (`chrome.pager`, TCKTU3722T): the native pager honours `window` (`all`, `radius`,
  over the shared `pageWindow`), `ends: false` (no First / Last) and `status: false` (no "Page N
  of M"). `perPage` has nothing to hide (the native pager draws no "per page"); `current` and
  `navLabels` are web-only, accepted and ignored. Left out, the pager is the 0.21 one.
- **N6** (TCKJ37NKWT): `pagesPageSize` (the rows on a page in pages mode, over the view's
  `page_size_pages`) and `mode` in what `onCount` hears, from the shared model; a switch in the ⋯
  menu lands on page 1 at the new mode's size.
- **N7, N8, N9** (TCKMCX5R5X, TCKXMH52JD): the web's tooltip, floating panel and search icon
  tokens (`--udc-tooltip-*`, `--udc-float-*`, `--udc-menu-shadow`, `--udc-popover-shadow`,
  `--udc-search-icon-*`) and `Tip` / `TooltipProvider`'s `sideOffset` are `@jsudc/react`'s (web
  only); the native components keep the theme's look.
- **N10** (TCKWEWCDNM): the table draws a column's `cell_color`, as a column's `bg` is drawn: the
  matching row's cell filled with the rule's `bg`, its text in its `color`; `cell_color` over the
  column's `color` / `bg`, over `row_color` (`resolveCellTone` of headless). The cards and the
  other renderers do not draw it, as on the web.
- **N11** (TCKKMQ3RXY): `height` and `maxRows` reach the shared model (`DataViewModelProps`)
  and are accepted and ignored: a native list scrolls itself. One props object serves both
  platforms.
- **N12** (TCKH7PWMQ5): `chrome="bare"` (and `chrome={{ preset: "bare", … }}`) is accepted and
  resolved by the shared `resolveChrome`: a native view draws it as `embedded` with no toolbar
  (no header, tabs or toolbar; the list scrolls itself, with its pager or Infinite loading as
  before). The new `chrome.footer` flag is accepted and ignored.

## [0.21.0] - 2026-12-18

The M series of `@jsudc/core` / `@jsudc/react` 0.21.0 (Vivex CRM, M1–M15; there are no M4 and
M7), item by item. **Additive: a 0.20.0 app needs no change.** Most of the series is web styling
and web components with nothing to draw on a phone; the new options and props are accepted, so one
props object and one view serve both platforms. The one visible difference without a new option is
under Changed.

### Added

- **M1** (the web kanban's card menu, TCKMTP6H3W): React Native ignores `kanban.cardMenu`,
  `cardMenuMoveTo` and `cardMenuIcon`; its cards keep their own "Move to…" and "Details". The
  new `DropdownMenuSub*` / `DropdownMenuRadio*` parts are `@jsudc/react/ui`'s (web only).
- **M2** (TCKJ2X39EW): `kanban_options.buckets.show_more: "all"` is honoured — one press on
  "Show {n} more" shows the rest of the column. There is no "Show fewer" and no `data-part` hook
  (web only); `"step"` is as before.
  Usage: `kanban_options: { buckets: { show_more: all } }`.
- **M3** (TCKJ2X39EW): `kanban_options.lanes.hide_empty: "no-value"` is accepted and ignored, as
  all of `lanes`: this package draws the plain board.
- **M5** (TCKHXQ3DN5): the web's `--udc-segmented-*` tokens and `data-part` hooks do not apply
  here; the native segmented control keeps the theme's look.
- **M6** (TCKHXQ3DN5): the view's `required_markers: false` is honoured — the native table's
  header draws no `required-marker`; the record screen keeps its markers. No prop on native.
  Usage: `required_markers: false` on the view.
- **M8** (TCKHXQ3DN5, docs): as on the web, the view's or a column's `row_height` (0.19.0, J7)
  gives the native table's rows one height; nothing new.
- **M9** (the selection the host reads and sets, TCKRQRJJEQ): `selection`, `onSelectionChange`
  and `onSelectionStateChange` work here as on the web, through the shared model: a host holding
  the ids keeps them across a filter or a search, and the long-press selection mode follows them;
  with `selection` the selection bar's "All" never offers every row that matches (only the loaded
  rows). `selectVisibility` and `selectionLabels` are accepted and do nothing: this package has no
  checkbox column (rows are selected by a long-press). `chrome.bulkBar` is accepted and ignored:
  the selection bar is the only way out of selection mode, so it stays.
  Usage: `<UdcDataView collection="devices" selection={ids} onSelectionChange={setIds} />`.
- **M10** (TCKQYP9UPK, TCK6Q65QUP): web only; this package has no planner (a view that lists
  `planner` draws its table here, as before). `planner_options.unplaced.sections` and
  `empty_cell_label` parse.
- **M11, M12, M13, M14** (TCKD5T5WNY, TCKHEQPNRD, TCK3EKHK2U, TCKRQFT3T6): web only — `Command`'s
  new props, `Sheet`, `Stepper`, `Progress` and `FileDropzone` are `@jsudc/react/ui` parts.
- **M15** (TCKYTXRCCW): the chart's new keys parse here, so one view serves both platforms.
  `sort` is honoured, because the order comes from the shared series model: the bars stand in
  `desc` / `asc` order. `orientation: horizontal` is accepted and ignored, so the bars stay
  vertical. `value_labels` and `table_toggle` are accepted and ignored: there are no labels at
  the bars' ends and no "Chart · Table" switch, and the read-out and the view's table tab
  carry the values. `UdcDataView`'s `chartView` / `onChartViewChange` are accepted and ignored.
  The web's new `--chart-1-ink` … `--chart-8-ink` tokens are not in the native theme
  (`UdcThemeColors` is unchanged).
  Usage: `chart_options: { type: bar, sort: desc }`.

### Changed

- **M15** (TCKYTXRCCW): a category point's read-out now says "N rows in this category"
  (`APP.CHART_CATEGORY_ROWS`) where it said "at this instant", which only a time point means.

## [0.20.0] - 2026-12-16

The L series of `@jsudc/core` / `@jsudc/react` 0.20.0 (Vivex CRM, L1–L10), item by item.
**Additive only: a 0.19.0 app needs no change.** Most of the series is web styling and web
components with nothing to draw on a phone; the new options and props are accepted, so one
props object and one view serve both platforms.

### Added

- **L1** (TCK3JYPHY6): `kanban_options.buckets.width_px` (`@jsudc/core`) is accepted and
  ignored: the columns stay a phone's pages and a tablet's `min_width_px` grid. The web's
  `--udc-kanban-bucket-*` variables are CSS and do not apply.
- **L2** (TCK3JYPHY6): web only (the lane-names surface and its tokens); nothing changes here.
- **L3, L4, L5** (TCKY7KQ6DX): web only; this package has no planner (a view that lists
  `planner` draws its table here, as before).
- **L6** (TCKWW9RCHX): the web's `toolbarBeforePaging` is accepted and ignored.
- **L7** (TCKWW9RCHX): `countUnfiltered` works as on the web through the shared model: `onCount`
  hears `filtered` and `unfiltered_total`, and the count reads `APP.SHOWING_MATCH` ("12 of 120
  rows match") while filtered. The web's `renderCount` is accepted and ignored.
  Usage: `<UdcDataView collection="tickets" countUnfiltered onCount={(c) => setCount(c)} />`.
- **L8** (TCK2DKK25M): `useUdcFieldValues` is re-exported from `@jsudc/react/headless`, with its
  types, for a host's own filter chip; no UI.
  Usage: `import { useUdcFieldValues } from "@jsudc/react-native"`.
- **L9** (TCKKMJCFD2): web only (there is no columns menu here); `UdcStorage`'s new optional
  `remove(key)` needs nothing of a native storage.
- **L10** (TCK7YHRNQT): web only (`Calendar` is in `@jsudc/react/ui`).

## [0.19.0] - 2026-12-15

### Added

- **J1 + J2 + J3 from `@jsudc/react` 0.19.0** (Vivex CRM, TCKYRKU2E3), through the shared model:
  `UdcDataView onCount` (`{ total, loaded }`, also with `chrome.toolbar: false`), and
  `searchDebounceMs` / the view's `search.debounce_ms` for the search field (300 ms by default,
  `0` sends every keystroke at once); the field's `accessibilityLabel` is the collection's
  `SEARCH_LABEL`, else `APP.SEARCH`. `SearchField` takes `debounceMs`. The web's
  `toolbarAfterSearch` is accepted and ignored, and the toolbar `data-part`s are web only.
- **J4 from `@jsudc/react` 0.19.0, hidden table columns** (Vivex CRM, TCKUDJ6R9T): no columns
  menu on native. While the view's `column_visibility` is on, `tableLayout` leaves a
  `hidden_by_default` column out (`hideable: false` keeps it in); off, both keys are accepted and
  ignored. The web's `hiddenColumns` / `onHiddenColumnsChange` / `columnVisibility` props are not
  on the native `UdcDataView`.
- **J5** (TCKEPKE36R): the view's `column_resize.layout` and a column's `max_width` are accepted
  and ignored (web only); `tableLayout` drops `max_width` before laying out, so the native table
  keeps the widths it had.
- **J6 from `@jsudc/react` 0.19.0, `sort_cycle`** (Vivex CRM, TCKHUCNEMH), through the shared
  model: with the view's `sort_cycle: toggle` a header tap in the native table goes asc → desc →
  asc, and so do a field's tap and its "+" in the sort sheet (both cycle through `onSort`); the
  sheet's "Clear" still clears. Left out: asc → desc → none as before.
- **J7 from `@jsudc/react` 0.19.0, a column's `row_height`** (Vivex CRM, TCKY3RKRFP): honoured.
  `tableLayout`'s `rowHeight` is the largest of the view's `row_height` (44 dp by default) and the
  `row_height` of every column it shows (not `hidden`, not dropped by `hide_below`, not a
  `hidden_by_default` one while `column_visibility` is on).
- **J8 and J10** (TCKHUCNEMH): web only. The native table has no `data-part="table-scroll"`
  and no `data-row-activate="false"`; nothing changes on native.
- **J9 from `@jsudc/react` 0.19.0, the host's empty state** (Vivex CRM, TCKCQNC9K7), through the
  shared model: `UdcDataView emptyState` (`({ filtered, clear }) => ReactNode`, native nodes, in a
  `testID="empty-host"` view) replaces the built-in empty state in every renderer, and `filtered`
  says the host's `filter` narrows the list (`ctx.filtered` and the `empty-filtered` variant
  without a search). With a host-only filter the built-in has no `empty-clear-filters` button and
  the ⋯ menu's Clear filters stays disabled (both clear only the view's own filters). The web's
  in-table placement of the table's empty state is web only.
- **J11 + J12 from `@jsudc/react` 0.19.0** (Vivex CRM, TCKXK7QJJD): `kanban.pendingMove: "origin"`
  keeps a card in its column while `beforeMove` is pending — for "Move to…" and a drag alike —
  and moves it once the host answers a patch or `"handled"`; `false` leaves the board as it was.
  `canDrop` answering `"warn"` is treated as allowed (offered by "Move to…", a drop target while
  lifted), with no warning drawn. The drag overlay's `data-part="drag-overlay"` (J13) is web only.
- **J14 from `@jsudc/react` 0.19.0** (Vivex CRM, TCKDMYE9K9): `HoverCard` and `Command` are
  web only (`@jsudc/react/ui`, on Radix); nothing is added to `@jsudc/react-native`.

## [0.18.0] - 2026-12-14

### Added

- **K4** (TCK9KMKTNE): the column head draws its colour dot (`testID="kanban-column-dot"`), so
  `kanban_options.buckets.show_color_dot: false` now leaves it out. `kanbanLanes.cornerLabel`
  and the lanes board's sticky fix are web only (React Native has no lanes).
- **K2** (TCKKRR2UC7): the host's `kanban.bucketActions(bucket) => { rename?, move?, delete? }` is
  honoured in the column menu: an action answered `false` is drawn disabled (Rename, Move left /
  right, Delete; a disabled Delete says why in its label, `KANBAN_DELETE_NOT_ALLOWED`, as a phone
  has no hover), and a `move: false` column is not lifted by a long-press on its header. A missing
  key or no function keeps the board's rules. No Collapse item (K1 is web only).

### Changed

- **K2**: Move left / Move right read the shared `APP.KANBAN_MOVE_LEFT` / `APP.KANBAN_MOVE_RIGHT`
  (same words); the native-only `NATIVE.MOVE_LEFT` / `NATIVE.MOVE_RIGHT` are gone. A host that
  overrode those overrides the `APP` keys instead.

### Notes

- **K1** (TCKE7RRCJR): `kanban_options.board.buckets_foldable` and the web data view's
  `kanbanColumns` are ignored: React Native's columns snap one per screen, so a folded strip has
  no use. A view that sets the option parses and draws as before.

## [0.17.0] - 2026-12-12

No change in `@jsudc/react-native`; released with core and react.

## [0.16.0] - 2026-12-12

### Added

- **One date and one datetime pattern for the whole app** (J6, TCKXEY7M9N):
  `<UdcProvider i18n={{ dateFormat: "DD/MM/YYYY", dateTimeFormat: "DD/MM/YYYY, HH:mm" }}>`, the
  web's provider props with the same meaning: cells, the cards renderer, the record sheet, kanban
  cards (due date and a date field of the footer), the calendar's event rows, the chart's and the
  map's values, the filter pills' date operands, a source's modified time and the kit's
  `DatePicker` text (`dateFormat` in `date` mode, `dateTimeFormat` in `datetime`). Without them
  everything reads as on 0.15.0. The freshness text and the calendar's and the chart's headings
  keep `Intl`'s format.
- `kanban_options.buckets.name_overflow: wrap` (J5, TCKQJ9C35E): a column name takes up to two
  lines (`numberOfLines={2}`), else one as before. `buckets.count_style` is read by the web
  only: the phone's count is muted text already. `lanes.count_label` has no native counterpart
  (no lanes). The i18n layer is the web's (`@jsudc/react/i18n`), so plural messages work in the
  native kit's `t()` as well.

- The kanban card reads J4's options as the web does (TCKUMW3YPU): a scalar `card.tags_field`
  is one tag (it drew nothing before; a lookup's tags read as their labels), `card.tags_color:
  field` fills a tag as the native badge (the view column's `render_options.map`) or the lookup
  chip (`color_field`: a tone, else `theme.chips[name]`) draws it, and `card.body_icon` draws a
  14 px muted icon before the body (hidden from a screen reader; none for an empty body or an
  unknown name, which warns once in development). Tags are `kanban-card-tag:<value>`. Without the
  options every card looks as on 0.15.0. The web's `renderCardBody` has no native counterpart.

### Changed

- Nothing in the code: the view's `sort_indicator` and `column_dividers` (J3, TCKUWD5Q3U, the web
  table's header) parse and are ignored here; the native header keeps its dimmed ↕ at rest and
  draws no dividers. README "The table" says so.
- Nothing in the code: `chrome.toolbarPlacement` and `chrome.pagingTogglePlacement` (J1,
  TCKXN5KN6K, the web's data view layout) are accepted and resolved by the shared
  `resolveChrome`, and not drawn; the native toolbar and paging toggle stay where they are.
  README "Embedding" says so.
- Nothing in the code: there is no planner here (J8b, TCK23T73UN, the web's
  `@jsudc/react/planner`). A view that lists `planner` draws its tab disabled, as for any
  renderer not registered, and opens on its `default_renderer` or the first registered tab. The
  README says so.

## [0.15.0] - 2026-12-10

### Changed

- Nothing in the code: `kanban_options.buckets.add_ticket_visibility` (TCK59FPQC5, the web's
  "+ Add ticket" on hover) parses and is ignored here. A phone has no hover and no lanes, so the
  column's "+ Add ticket" stays always visible, as before.

## [0.14.0] - 2026-12-10

### Read first: what a host gains, and what stays

- **The kanban's host channel works on the phone too**: the same `kanban` prop as the web
  (`beforeMove`, `canDrop`, `onCardOpen`), asked for a drag and for "Move to…". Without it the
  board is the 0.13.0 board.
- **Lanes are web only.** A `view.yaml` with `kanban_options.lanes` parses and the phone draws the
  plain board from it, so one view serves both; `fromLane` / `toLane` are always `null` here.

### Added

- The kanban's host channel (TCKCRNTQPD), as on the web: `UdcDataView kanban`
  (`KanbanHostOptions` from `@jsudc/react/headless`). `beforeMove` is asked once before a dropped
  or "Move to…" card is written (a patch, `false`, `"handled"`; the card stays where it was dropped
  while pending; a rejection is the failed-move toast). `canDrop` is asked when a card is lifted
  and when "Move to…" opens: a refused column is dimmed and takes no drop, and "Move to…" does not
  offer it. `onCardOpen` replaces the read-only detail sheet, on a tap and on "Details".
- `kanban_options.board.buckets_editable: false`: no Rename and no Delete in the column menu, and
  no column menu when Move left / right are off too (`buckets_sortable: false`).

### Not supported

- The kanban ignores `kanban_options.lanes` and the data view's `kanbanLanes` (TCK3FD7NKT): the
  lanes mode (swimlanes) is the web's; the phone draws the plain board.

## [0.13.0] - 2026-12-09

### Read first: two changes in behaviour

- **The calendar's `list` filter is an overlap, not `between` on the start** (TCKY7TU6NT). Where a
  host's server saw `start_field between [window start, window end]`, it now sees
  `and(start_field lte <window end>, or(end_field gte <window start>, start_field gte <window
  start>))`, so an event begun before the window and still running is listed (yesterday's
  23:00–01:30 in today's day view, a three-day event begun last week in this week). Every
  `@jsudc/server` source applies it as it is; a server that reads the filter by hand (a proxy, an
  API mapping `between` to its own query parameters) must answer `and` / `or` / `lte` / `gte` on
  `start_field` and `end_field`, or the calendar stays empty or lists too little. With
  `all_day_field` (TCKFCUF6WK) the filter gains an `or` on the two dates, with `group_field`
  (TCK2EEYK7J) an `in` / `not_in` on the group.
- **A timed event across midnight is no longer in the all-day row** (TCKY7TU6NT). Only an event
  24 hours or longer is all-day (with `all_day_field`, only a row whose flag is `true`); 23:00–01:30
  is a segment in each day column of the time grid it touches.

### Added

- Working windows per day from the host (TCKXF2PC3J), as on the web: `UdcDataView calendar`'s
  `workingWindows(day, timeZone)` shades everything outside its minute ranges in each day column
  of the time grid (`cal-off-hours:<day>:<from>-<to>`), in place of `business_hours`; the grid
  still opens at `scroll_to_hour`, else at `business_hours`.

- The calendar across zones (TCKCHJM5X9), as on the web: the day the display zone changes its
  offset is marked in its header (`cal-clock-change:<day>`, an arrow and the new offset, the
  change in words in the header's accessibility label), the wall time the clocks skip is hatched
  and labelled "2:00 AM–3:00 AM does not exist" (`cal-clock-skipped:<day>`), the one they repeat
  labelled with both offsets (`cal-clock-repeated:<day>`), and a day column's lanes come from
  where the events are drawn (headless' `layoutDayLanes`), so two events an hour apart on the
  repeated hour sit side by side. With `calendar_options.zone_field` an event kept in another
  zone adds its own wall time and the zone's city to its block, its label and the detail sheet
  (`eventTimeLabel`, `eventWhenText`).

- The calendar's host channel and series (TCK3JWFQ96), as on the web: `UdcDataView calendar`
  (`CalendarHostOptions` of `@jsudc/react/headless`) reaches the calendar, whose `beforeChange`
  is asked before a drag or a handle (`move`, `resize`), "Move…" (`move`, or `resize` when the
  length changed), Save in the detail sheet (`edit`) and Delete writes; a patch is sent in place
  of the calendar's, `false` sends nothing (the event snaps back, the sheet drops its edits) and
  `"handled"` sends nothing and lists the window again (closing the sheet). With `series_field`
  an occurrence of a series has a repeat mark in its block's corner, its all-day bar and its
  agenda row (the month's selected day included), and ", Repeats" in its label.
  `useRecordEditor` takes an optional fourth argument, `RecordEditorOptions` (`beforeSave`),
  exported from the root.

- All-day events as dates (TCKFCUF6WK), over the web's model: with `all_day_field`,
  `start_date_field` and `end_date_field` a flagged row is a bar over its dates in the time grid's
  all-day row (laid out by headless' `allDayBars`) in every zone, a dot on every day it covers in
  the month and "All day" in the day's agenda and the `agenda` preset; a timed row of any length
  stays in the time grid. Its detail's "Move…" opens `MoveDaysSheet`: the first day (the length
  kept) and the last day, each a date picker or a day either way, written as the two dates and no
  timestamp. With the keys the all-day row is there even empty, and a tap on an empty day opens
  the new-event sheet for an all-day event of that day ("All day" in place of the time).

- The calendar's `agenda` preset (TCKFW2NY2Q), as on the web: `AgendaList` lists the
  `agenda_days` from the anchor, a header per day and its events in the month agenda's rows
  (`AgendaRow`, now exported, with an `allDay` prop that shows "All day" in place of the times),
  all-day ones first, days without events left out, "Nothing in this period" for an empty window.
  A row opens the detail sheet; nothing is dragged or created. The arrows (and the toolbar's
  swipe) step by `agenda_days`; the preset lives in the view's URL state.

- The calendar's legend (TCK2EEYK7J): with `calendar_options.group_field` the toolbar has a
  "Calendars" button (with the hidden count in its label) that opens a sheet of switches, one
  per value with its swatch, and "Show all". The state and the `list` condition are the web's
  (`useCalendarGroups`): the hidden values live in the view's URL state (`hide`).

- The calendar draws a row's own look (TCKJ3WC5W9), as on the web: `color_value_field`'s colour
  (only a CSS colour; else `color_map`, then the accent), `tentative` with a dashed outline,
  `cancelled` struck through, `busy` hatched (diagonal stripes) with "Busy" for its title, no
  detail sheet and no long-press, and `editable_field` `false`: no lift, no handles, and a
  detail without editors, Move… or Delete. A month dot is a dashed ring (tentative), faint
  (cancelled) or a ring (busy); an agenda row has a dashed bar, a struck title or stripes, and
  a busy row shows none of the detail's fields. Without the three keys, as before.

- `UdcProvider zone={…} onPick={…}`: a display zone the host owns (TCK5NQ69C6), passed through
  to headless's `TimezoneProvider`. Every date and time is drawn in it, nothing is read from or
  written to `udc-tz`, and a new `zone` re-renders without a remount; an invalid zone is the
  device's. The calendar's zone label calls `onPick` instead of opening the package's zone
  picker sheet, and is plain text (`accessibilityRole="text"`) without one. Default: the user's
  pick under `udc-tz`, as before.

- A `datetime` shows its zone's offset when its wall time is ambiguous (TCKJP59Y9R), as on the
  web: the cell, the record sheet and the cards through headless' `displayText`, the calendar's
  detail sheet through `eventWhenText` (`whenText` takes the optional `offsets` too). A column's
  `datetime_offset` (`ambiguous` by default, `always`, `never`) chooses.

- `UdcProvider now={() => epochMs}`: the host's clock (TCKHNYFX2M), through headless's
  `UdcClockProvider`. The calendar's today and now line, the freshness pill, overdue kanban
  cards, the date an empty date picker opens on, the zone picker's offsets and a new tree
  reply's timestamp read it instead of `Date.now()`; a moved clock is picked up without a
  remount. Default `Date.now()`, as before. A calendar day header's `dataSet.today` says
  whether it is today.

### Changed

- The zone picker sheet and `allZones()` list today's IANA names (TCKTYUPM2M), through
  headless' `allZones` / `browserZone` (see `@jsudc/react`'s entry): `Asia/Kathmandu`,
  `Europe/Kyiv`, not Hermes' `Asia/Katmandu`, `Europe/Kiev`. The device smoke test checks for
  `Asia/Kathmandu`.

- The native peers take what Expo SDK 58 installs (TCKK6993MW): `react-native-gesture-handler`
  `>=3.3.0 <4` (was `^3.5.0`), `react-native-reanimated` `>=4.7.1 <5` (was `^4.8.0`),
  `@react-native-async-storage/async-storage` `^2.2.0 || ^3.1.1` (was `^3.1.1`),
  `react-native-svg` `>=15.16.0 <16` (was `^15.16.1`), `@react-native-community/datetimepicker`
  `>=9.2.1 <10` (was `^9.3.0`) and `@react-native-community/slider` `>=5.2.1 <6` (was
  `^5.2.2`). An app on Expo Go, or held to the SDK by `npx expo install --check`, no longer has
  unmet peers. The tests and the mobile example now run on the SDK's versions. The preferences'
  storage reads AsyncStorage 2.x through `multiGet` (3.x's `getMany` is not there), and
  `AsyncKeyValueStore` takes either.

- The calendar asks for every event that overlaps its window, and a timed event across midnight
  stays in the time grid (TCKY7TU6NT), through headless' `windowFilter`, `isAllDay`,
  `eventsOnDay`, `verticalSpan` and the new `segmentOf` (see `@jsudc/react`'s entry). Such an
  event is a segment in each day column it touches, clipped at 00:00 / 24:00 (`dataSet`
  `continuesBefore` / `continuesAfter`); a long-press on any segment lifts the whole event and a
  move keeps its length, counted from the column pressed; selected, its start handle is on the
  first segment and its end handle on the last. The month and its agenda keep a timed event on
  its start day (`eventsStartingOn`).

## [0.12.0] - 2026-12-03

The first release of `@jsudc/react-native`: the same views as `@jsudc/react` on a phone, over its
headless layer. The README's parity table says, feature by feature, what is done as on the web
and what differs and how; no feature is missing.

### Added

The release preparation (React Native 19/19, TCKJD9X6MM).

- `@jsudc/react-native/all`: `RENDERERS` and every renderer definition, as the web's
  `@jsudc/react/all` (needs `@shopify/flash-list` and `@maplibre/maplibre-react-native`).
- `UdcTheme.chips`: a lookup chip's colours by a `lookup.color_field` name outside the palette's
  tones, one map per theme (the web's `--udc-chip-bg` / `--udc-chip-fg`); a name it does not map
  still draws the default chip.
- The README, shaped like the web package's: install and peers, quick start, the provider, the
  renderers and subpaths, the native `RendererProps` contract, the gesture rules, the record
  sheet, theming, the kit, storage, navigation and expo-router, live updates and the streaming
  `fetch`, i18n, the platform note, stability, and the audited parity table.
- `private: false` and `publishConfig.access: public`: the package is published with the other
  three from this release on.

The schema editor (React Native 17/19, TCKUDNKYH2).

- `@jsudc/react-native/schema-editor`: `FieldsScreen` (the collection's fields in order with their
  type and flags, required, indexed, pinned and system, a field soft-deleted in this session struck
  through; "Add" at the end, add before / after, edit and delete from a field's "⋯"), `FieldForm`
  (the add / edit form as a full-screen sheet over the web's `fieldForm` helpers: the name
  suggested from the EN label, name and type locked on edit, EN and SR labels, length, min / max,
  enum values as a `TagInput`, required, index; the inline problems before anything is sent, the
  server's refusal in the form, which stays open), `useFieldsEditor` (headless' `useUdcSchema` and
  the last schema an edit answered), and the model (`fieldRows`, `withDeletedFields`,
  `positionNote`). A soft delete asks first with the web's words. Results are the web's toasts.
- `UdcDataView`: "Fields" in the header's "⋯" menu when `capabilities.schema_edit` holds and the
  active renderer has `editMode`; each edit refetches `describe` and the lists, so a new field is
  in the table and the record sheet at once.
- Kit: `TextField` takes `autoCapitalize`, `autoCorrect` and `mono`, and its error text has the
  testID `<testID>-error`.
- Tests: `schemaEditor.test.tsx` (the phone's schema.cy.ts over a fake server that edits the schema
  as udc-ts does), `schemaEditorModel.test.ts`; the parity rows.

Folders, the file preview, the Doc and Source tabs (React Native 16/19, TCKMUPDWPC).

- Folders (`folder_options`): `FolderBar`, the breadcrumb row over the renderer (the root, then each
  folder down to the open one; it scrolls sideways and says the open folder to a screen reader,
  `folder-summary`), and `FolderLabel`, the folder, `..` or file icon on the table's label column
  and the card's title. Tap rule 2 in `useRowGestures` (`folderTap`): a tap on a folder row or card
  opens the folder, on a file its preview; other rows go on to rules 3 to 5. The open folder is the
  `path eq` condition of `f`, as on the web (headless' `splitFolder` / `joinFolder` /
  `folderCrumbs`), so search and chips apply inside it, and it is remembered per collection
  (`rememberFolder`, `folderStorageKey`): a screen opened again, after a restart too, opens it.
- `FilePreview`: a file of a `preview: true` view in a sheet. The file is read from
  `GET /udc/files/blob` through the client's `fetch` with its headers (`readPreview`, over
  `UdcClient.getRaw` of `@jsudc/core`); an image drawn in place from its bytes (`bytesToBase64`,
  a data URI; an SVG through react-native-svg), text in a monospaced scroll view; "too large"
  (HTTP 413) and "unavailable" told apart (`PreviewError`).
- `Markdown`: markdown drawn from `marked`'s lexer (GFM) as native text and views, no HTML and no
  WebView: headings, paragraphs and their inline marks, lists (ordered, tasks, nested), code
  blocks, quotes, rules, tables as simple rows, images; links through `Linking`. `marked` is the
  package's one dependency, as it is `@jsudc/react`'s.
- The Doc tab (`DocTab`: `describe.docs[locale]`, English when the locale has none) and the Source
  tab (`SourceTab`: `useUdcSource`'s path, modified time, line count, parse error and numbered lines
  that scroll both ways), in the segmented control and the header's "⋯" menu, under the `docTab`
  and `sourceTab` chrome flags (no longer forced off).
- Tests: `folders.test.tsx` (the phone's `files` and Doc titles of sources.cy.ts and the Source
  title of menu.cy.ts over a fake filesystem source), `markdown.test.tsx` (each block kind),
  `folderPreview.test.ts`; the parity rows.

The chart renderer, `@jsudc/react-native/chart`, and the chart window control (React Native 15/19,
TCKEUFNJWU).

- `chartRenderer` (`paging: false`, it loads its own rows, at most `max_rows`, and counts them
  against the filter without the window: "N points in window of M"), drawn with `react-native-svg`
  by the package: no chart library. Line, area and bar over a time or a category axis (`x_field`,
  `series[]` with `field`, `label`, `color`, `axis`, `stack`, `agg`); a pie (a donut) with "Other"
  (`category_field`, `value_field`, `max_slices`); two y axes with `baseline` and `format` from
  `y_axis`; stacks; down-sampling to the plot's width (`maxPointsFor`); `height_px` as dp, at most
  the space the screen leaves; `empty_label`. Colours through `resolveToken` (`var(--chart-7)`),
  else the theme's chart palette.
- The legend toggles a series. A press and a drag across the plot shows the read-out of the point
  under the finger (the web's hover tooltip); on a pie a tap on a slice or its legend row.
- The geometry is exported: `cartesianGeometry` (the plot, the scales, the ticks, the marks),
  `monotonePath` (d3's `curveMonotoneX`), `linePath`, `areaPath`, `stackSpans`, `barSlots`,
  `pieArcs`, `arcAt`, `nearestIndex`, `cartesianSummary`, `pieSummary`.
- The renderer root's accessible summary (`chart-summary`): per series its name, axis, points and
  last value, the x labels and the y axes; per slice its label and value (spec §7.8).
- `ChartWindowControl` in the package root: the data view draws it under the tabs once a window
  applies, as on the web: the presets as a segmented control, and with `allow_custom` from / to on
  the platform pickers, wall times in the header's zone; the state in `win` / `from` / `to`
  (`useChartWindow`); on the other tabs a button drops it. A picked window is remembered per
  collection (`rememberWindow`, `windowStorageKey`), so a screen opened again applies it. Its
  accessible summary (`chart-window-summary`) states the condition the lists carry.
- Tests: `chart.test.tsx` (the phone's chart.cy.ts over the fake server, whose filters now compare
  instants written with an offset as instants), `chartModel.test.ts`; the parity rows of every
  `chart_options` key.

The map renderer, `@jsudc/react-native/map` (React Native 14/19, TCK6DF3UF9).

- `mapRenderer` (`paging: false`, it loads its own rows, at most `max_rows`, and counts them in the
  map's unit: "N on map of M") on MapLibre, `@maplibre/maplibre-react-native` (an optional peer;
  the subpath fails at its import without it). `createMapRenderer({ tiles })` draws over another
  raster tile source; the default is OpenStreetMap's, with the attribution visible over the map
  (the README has the tile usage policy).
- The markers are layers over GeoJSON sources: a circle layer (`radius_field`, `radius_min`,
  `radius_scale`, `radius_max` and the `row_color` tone as data), a fill layer of aeroplanes
  for `icon: airplane` (headless' `AIRPLANE_PATH` as a polygon around each position, `icon_size`
  dp across at the view's zoom, turned by `rotate_field`, built again when the zoom settles;
  `planeCollection`), a line layer
  of trails (all up to 300 markers, then the selected one's). The model is headless' (`toMarkers`,
  `trailMarkers`, `boundsOf`, `initialView`, `regionById`, `regionAt`); `markerCollection`,
  `planeCollection`, `trailCollection`, `fitView`, `rasterStyle` and `mapSummary` are exported.
- A tap on a marker opens a card over the map (`popup_fields` by `CellValue`), a tap elsewhere
  closes it. The view's regions are chips that fly there, "Fit all" frames every marker,
  `fit_bounds` fits once on the first rows; a view's zooms are the web's (Leaflet's), converted
  for MapLibre's camera.
- A poll moves the markers in place; the camera and the selection stay.
- The renderer root's accessible summary (`map-summary`): markers, aeroplanes and how many are
  turned, trails, the smallest and largest circle, the zoom and region, the selected row and its
  trail, for a screen reader and a flow (spec §7.8).
- Tests: `map.test.tsx` (19, MapLibre mocked), `mapModel.test.ts` (22); the parity rows of every
  `map_options` key.

The tree renderer, `@jsudc/react-native/tree` (React Native 13/19, TCK3EPUMRN).

- `treeRenderer` (`paging: false`, it loads its own rows and counts them in nodes: "N nodes", "N of
  M nodes"). The model is headless' and the web's: `buildTree`, `lazyRootsQuery`,
  `lazyChildrenQuery`, `useTreeExpand`, `searchExpansion`, `highlightParts`, `canDrop`,
  `planTreeDrop`, `siblingsQuery`, `reparentRequest`, `replyRow`, `withMoves`.
- One virtualized `FlatList` of the visible lines: the indent, the chevron, the icon
  (`icon_field`) or the initials avatar (`avatar_field`), the orphan marker, the label (an i18n key
  with `label_i18n`) with the search term marked, the path, the child count, `row_color` as the
  line's edge, "⋮". A tap opens or closes a line with children and opens the record sheet on a leaf.
- Expand all (not on a lazy tree) and Collapse all; the state through the storage seam under
  `udc:tree:<key>` (`expand.persist`, `expand.key`, `expand.default_depth`).
- Lazy trees: the roots, then a node's level when it opens (a `LazyBranch` per open node, the
  web's queries and cache keys), a "Loading…" line under it meanwhile.
- Search per `on_search`: on a loaded tree the matches are marked and their branches opened
  (`collapse_others`), clearing restores the expansion; a lazy tree, `filter_only` and a source
  that answers search filter on the server, the matches listed flat with the orphan marker.
- The node menu (a bottom sheet, from "⋮" or a long-press let go without moving): Details (the
  record sheet), Rename (`interactive.rename`: the label as an inline field), Reply
  (`interactive.reply`: a composer under the node, Cancel and Send), "Move to…"
  (`interactive.reparent` with `capabilities.tree_reparent`): `MoveToNodeSheet`, a picker of the
  loaded nodes, what `canDrop` refuses greyed out, the current parent marked "Here now".
- Drag to reparent: a long-press lifts a node, the tree takes the touch (the responder system, as
  the kanban's board) and scrolls at the list's edges; onto a line it becomes the last child, in a
  line's top strip (`GAP_DP`) it goes into the gap above it; a refused line is tinted and a drop
  there sends nothing. The move is the web's: optimistic, a collision reindexes and plans again,
  a conflict is a toast.
- The tree's accessible summary, "N nodes shown, K open, M matches" (`tree-summary`), what a
  Maestro flow reads of a virtualized list (spec §7.8).
- The pure parts for a host renderer: `flattenVisible`, `dropTargetAt`, `moveChoices`,
  `sameTarget`, `useNodeLabel`.

The calendar renderer, `@jsudc/react-native/calendar` (React Native 12/19, TCKCPC7ETN).

- `calendarRenderer` (`paging: false`, it loads the window's rows) with the board switcher as its
  `toolbar` on a kanban collection (`tickets`: the calendar shows the board in `board`). The model
  is headless' and the web's: `useCalendarUrl`, `computeWindow`, `windowFilter`, `windowLabel`,
  `toEvents`, `eventsOnDay`, `verticalSpan`, `layoutLanes`, `dragResult`, `moveToDay`,
  `movePatch`, `newEventRow`, `canCreate`, `prefillFromFilter`, every instant in the display zone.
- The toolbar: the view's `available_presets` as a segmented control, Today, previous and next
  (also a sideways swipe), the range title, the zone label, which opens `ZonePicker` (the device's
  zone, the common zones, then all, with their offsets, named as they read so "new york" finds
  `America/New_York`; stored under `udc-tz`).
- `TimeGrid`: hour rows of `hour_height_px` dp, `business_hours` shaded, the now line, the all-day
  row, overlap lanes, `scroll_to_hour`. Day fills the pane; more days show as many columns of at
  least 96 dp as fit and scroll sideways (snapping) through the rest, the day headers and the
  all-day row moving with them; a day header opens that day.
- `MonthView`: the weeks of the month, a dot per event in its colour (up to three, then the
  count), the selected day's agenda under the grid (its times, its colour, the title and the
  detail's next fields); a tap selects a day, a second tap opens it.
- Move and resize: a long-press lifts an event and moves it, across days; the lifted event stays
  selected with a handle at each end that resizes it; both snap to `snap_minutes` and keep
  `min_event_minutes` (`gestureResult`: a finger's travel through `dragDelta` to `dragResult`). The
  grid takes the touch through the responder system, as the kanban's board. Optimistic; a conflict
  is the web's toast, and the event snaps back to the server's value.
- `EventDetailSheet`: the time, `detail.fields` drawn with the record sheet's `RecordFields`, the
  editable ones saved through `useRecordEditor`; "Move…" (`MoveSheet`, the no-drag path: the date,
  the start and the end, each the platform's picker or a step of `snap_minutes`, written with
  `movePatch` against the version the sheet opened on); Delete with a confirmation when
  `detail.delete`.
- `NewEventSheet`: a tap on empty time asks for the title at that time (snapped down), the active
  enum chip prefilling it (shown in the sheet); only when `canCreate`.
- What a flow cannot see: the calendar's accessible summary, "N events in K colours"; every event,
  day column, month day and agenda row has a `testID`.
- The arithmetic is exported for a host renderer: `gridColumns`, `laneFrame`, `blockFrame`,
  `dragDelta`, `gestureResult`, `tapMinutes`, `openingScroll`, `monthMarks`, `swipeStep`, and the
  "Move…" draft's `draftOnDay`, `draftStartAt`, `draftEndAt`, `draftShift`, `draftStretch`.

The kanban renderer, `@jsudc/react-native/kanban` (React Native 11/19, TCKF59QTKC).

- `kanbanRenderer` (`paging: false`, it loads its own rows) with `KanbanBoardSwitcher` as its
  `toolbar`: "Board: <name> ▾" under the tabs opens a picker of the boards and writes `board`
  into the view's URL state; a deep link's `board`, or a `row_link` drill-down's `f` naming one
  board (`boardFromFilter`), opens on that board. The model is headless' and the web's
  (`useKanbanBoard`, `bucketsOf`, `groupCards`, `cardsFilter`, `planDrop`, `persistOrder` with
  `replanDrop`, `quickAddRow`, `newBucketRow`); the data view's search, chips and filter tree
  narrow the cards and the footer counts them against the board's.
- Columns snap sideways at about 85 % of the width so the next one peeks; on a tablet as many
  columns of at least `min_width_px` (read as dp) as fit share the width (`boardLayout`). A page
  indicator under the board; the count (`show_count`); "Show N more" past `max_visible_tickets`;
  the bucket's colour as the header's dot.
- Cards (`KanbanCardBody`): the title and the body clamped to `title_lines` / `body_lines`, the
  priority's tone as the left border (`show_priority_left_border`) and as a pill, tags up to
  `tags_max_visible` then "+N", the due date (red when overdue), the assignees' initials (a
  `lookup_array` reads as its labels), the footer fields, `density`.
- Drag: a long-press lifts a card; the board takes the touch (the responder system, as the row
  swipe; the lists stop scrolling under the finger), draws the card under the finger and the drop
  slot where it would land, and turns one column when the finger rests at the screen's edge. The
  drop is optimistic; a collision reindexes the bucket and retries; a conflict is the web's toast;
  a drop on the card's own slot sends nothing. A long-press on a column's header lifts the column
  (`buckets_sortable`).
- "Move to…" in the card's "⋮" menu, also the card's accessibility action: a column, then a
  position (the top, before one of its cards, the bottom; the card's own slot reads "Here now").
  The same plan a drop makes (`planCardMove`, `slotOfPosition`).
- Quick-add at the foot of a column (`show_add_ticket_button`, the bottom: last + 100), "+ Add
  bucket" after the last column (`extendable_with_buckets`), the column menu (Rename, Move left /
  right with `buckets_sortable`, Delete when empty). `permissions.read_only`, or a source without
  `capabilities.mutate`, turns every write off.
- A card tap opens `CardDetailSheet`, read-only as the web's dialog: the title, the body, every
  live field as the table draws it, the board and the bucket by their names.
- `AllRowsStatus` (root): the web's loading bar and "Showing the first N of M" notice of a
  renderer over `useUdcAllRows`; the kanban draws it above the board.
- The arithmetic is exported for a host renderer: `boardLayout`, `columnAt`, `slotAt`, `slotY`,
  `edgeDirection`, `pageOf`, `pageCount`, `planCardMove`, `planBucketMove`, `idsAfterDrop`.

Selection and bulk actions, row actions, host actions and row activation (React Native 10/19,
TCKDRFUCTY).

- Selection mode: where the view selects (`multiselect`, declared `bulk_actions`, or
  `UdcDataView selectable`, the web's rule) a long-press starts it and a tap then toggles (tap
  rule 1). `SelectionHeader` stands in for the header: Done, the count, and "All N" (every row
  that matches, by filter; a source without a total shows no number; while the source answers the
  search, the loaded rows). "Select to here" in the row menu is the web's shift-click range;
  Android's back button leaves the mode. The table draws a pinned-left checkbox column, the card a
  checkbox in its corner.
- `BulkBar`: the declared `bulk_actions` above the footer with their icons and labels,
  `variant: destructive`, run by headless' executor (`useActionExecutor`): the host's handler by
  `kind`, the built-in delete, a `set` through `mutate_many`, or the server action; by ids, or by
  the list's filter with `except_ids`. `confirm` is the kit's `Dialog` (`useActionConfirm`); an
  action whose `when` does not hold for every selected row says so on a tap.
- Row actions (spec §5.2): the "⋮" button for `row_actions_display` `menu` and `hover`, icon
  buttons for `inline` (`RowEndActions`), and a swipe left as the phone's hover bar (`SwipeRow`:
  the eligible actions not `placement: menu`, at most `row_actions_max`, never more than three;
  an accessibility action "Show actions" opens it too). In the table the swipe works while the
  table does not scroll sideways. The row menu lists every eligible action (danger-toned when
  destructive; `confirm` asks), "Select" / "Select to here", and "Details"; the "⋮" turns into a
  spinner while an action runs on the row. Host icons come through the icon registry
  (`useActionIcon`, `actionIcon`): the host's registered icon, then the web's mailbox set
  (`ACTION_ICONS`: `mail`, `mail-open`, `archive`, `trash-2`, …), then the bundled `lucide:` one;
  a name none of them knows draws no icon rather than the fallback circle.
- Row activation: `onRowActivate` is tap rule 3 (`onActiveRowChange` first), `activeRowId`
  controls the active row, drawn in the `selected` tone with `accessibilityState.selected`.
- Host actions: `UdcProvider actions` and `UdcDataView actions` reach the bulk bar and the row
  actions; `useUdcAction`, `UdcActionsProvider`, `MATCH_ALL` and the handler types are exported
  from the root.

The record sheet and editing, the lookup picker, the row menu (React Native 9/19, TCKCC2UNMW).

- `RecordSheet`: the package's first write path. A bottom sheet over one row with the view's
  visible columns as label and value (`RecordFields`, every value by `CellValue`); a column with
  `editable: true` of a source with `capabilities.mutate` has the editor of its type
  (`FieldEditor`, by headless' `editorKind`): a numeric field (the number keyboard for integer and
  year, the decimal pad otherwise), a switch, the platform's date and date-and-time pickers (a
  datetime's wall time in the chosen zone: `wallDate`, `wallDateIso`), an enum's picker, the
  lookup picker, text. Save sends only the changed fields (`recordPatch`: `fromEditorValue`,
  `sameValue`) with `expected_version` through `useUdcMutate`, optimistic. A value that is not one
  ("must be a whole number") and a `validation_error` (`saveProblems`: `fieldProblem` per field)
  show under their fields and keep the sheet open; a `version_conflict` shows the web's toast and
  the row as it is now; `busy` and any other failure are toasts with the web's words.
  `useRecordEditor` is that state and those save paths for a surface with its own frame.
- `LookupPicker`: a lookup's editor, a searchable sheet over the target's rows (the first 50 by
  label, searched on the server past them), `extra_fields` as each option's second line,
  multi-select for `lookup_array` with the picked values kept at the top while a search hides
  them.
- The row gesture rules (`useRowGestures`, spec §5.2): a tap activates, drills down, or opens the
  record sheet (rule 5), on the tapped field when the table cell edits; a long-press opens the row
  menu, whose only entry is "Details" for now; the "⋮" button (a 44 dp pinned-right column in the
  table, the card's corner) opens it when activation or a `row_link` takes the tap. `UdcDataView`
  mounts the sheet and the menu (`RecordHost`, `useRowSurface`).
- A swipe is not a tap on a row (`useScrollTapGuard`): on Android a touch that halts a fling still
  delivers the row's press, and so does a fast swipe the list does not answer with a scroll (at
  the end of the rows loaded); with every row pressable a fast scroll opened the record sheet. The
  table (both directions) and the cards take a row's press as a tap only when the finger came up
  within 10 dp of where it went down (`TAP_SLOP`, read from the press event, which is the
  release) and not within 250 ms of the last scroll event (`SCROLL_TAP_GUARD_MS`).

The filter builder: groups, negated operators, the text mode, pills (React Native 8/19,
TCK5DT2H7H).

- `FilterBuilderScreen`: the web builder of 0.12.0 as a pushed screen, on headless' draft and words
  model and core's text functions, no second implementation. "Advanced" in the filter sheet opens
  it (the "Filters" chip does when a view has no quick filters). Groups with *match | do not
  match* and *all | any*, members led by their connective; nested groups step in while a
  condition keeps 216 dp (`groupPadding`), then only the border nests; `maxDepth`. Conditions
  stacked field / operator / value: pickers, *Yes | No*, multi-select pickers of an enum's values
  or a lookup's rows by label (searched on the server past 50), `between` as two inputs, the
  platform's date picker and number keyboard, the negated operators sent as `{ not: … }`, an
  unfinished input marked and left out. "⋯" actions: make a group, ungroup, remove. The footer:
  "Reads as" (a tap on a group lights its part), the unfinished count, the match count with
  `filterMatchCount`, Clear, Apply (`normalizeFilter` of the draft into `f`).
- The text mode: `formatFilterText` of the draft in a monospaced field, `filterTextSuggestions` as
  chips above the keyboard (`insertSuggestion`), a parse error with its message, position and the
  offending part marked; Apply and the switch to Builder are off until the text reads.
- `FilterPills` in the chips row: one per member of the root group, a group in its parentheses
  (its whole text on a long-press), a negated group or root starting with "not" and drawn apart,
  "or" between the pills of an *any* root, × removing that member (`withoutRootMember`). The
  "Filters" chip counts the quick filters and the root's members (`rootMemberCount`) and now
  leads the row.
- `react-native-safe-area-context` as an optional peer: the builder screen keeps clear of the
  status and gesture bars with the host's `SafeAreaProvider` (Android's status bar height
  without it).

Lookups and drill-down, live updates and freshness, time zones, the expo-router links (React
Native 7/19, TCKKUFYFW6).

- Lookups: `LookupValue` (and `lookupHref`) draws a `lookup` as its target's `label_field`, the key
  until the label arrives; a `lookup_array` as chips toned by `lookup.color_field`; `extra_fields`
  as a second line where asked (`CellValue lookupExtras`). The table and the cards resolve one
  batch per lookup field for the rows loaded (`useLookupBatch`); a card title or subtitle that is
  a lookup reads as its label.
- Links and tap rule 4: with `UdcProvider links` a lookup value opens its target filtered by the
  key, and a tap on a row or a card of a view with `row_link` drills down (`useRowTap`,
  `rowLinkHref`; a host's `onRowActivate` comes first, tap rule 3). Without `links` both are plain.
- The quick-filter sheet: a `select` on a lookup field lists the target's rows by label (their
  `extra_fields` under each) and stores keys; a target of more than 50 rows gets a search field
  that asks the server. The applied chip names its rows (`useLookupChipSummary`).
- `LiveDot` in the header: live, reconnecting, offline (refused); a tap says what it means.
  `FreshnessPill` in the chips row: "updated … ago" (every 5 s), the stale pill, and a sheet with
  when the copy was fetched (in the chosen zone), the upstream credential and the server's cache.
- `UdcProvider` mounts `TimezoneProvider` over the storage seam: every date and time is drawn in
  the chosen zone, kept under `udc-tz`.
- `@jsudc/react-native/expo-router`: `createExpoRouterLinks` (`href` `/udc/<collection>?<search>`,
  `navigate` a router push) and `UdcExpoRouterUrlState` (a screen's URL state in its route
  parameters). `expo-router` is a new optional peer, imported by that subpath only.
- `CellValue` no longer draws a lookup's raw key for good: the key shows until the label arrives
  (a lookup cell needs the client of a `UdcProvider`, as on the web).
- The kit's `Picker` opens with an empty search each time (it kept the last one's text).
- The device smoke test checks the relative time and unit words (`ageText`, `ttlText`).

The table (React Native 6/19, TCK2FD6NWP).

- `@jsudc/react-native/table`: `tableRenderer` (and `TableRenderer`). One recycling `FlashList`
  (`@shopify/flash-list` 2, a new optional peer the `/table` subpath imports) of fixed-height rows
  inside one horizontal scroll view: the header and the body
  scroll sideways together, and the pinned-left and pinned-right columns are held in place by the
  scroll offset on the native driver, with an edge shadow once something is scrolled under them.
  Cells through `CellValue` (a column's `bg` fills the cell, as on the web). A tap on a sortable
  header (`columnSortable`: the source sorts on it, not `json`, not `sortable: false`) cycles asc
  → desc → none; the arrow shows the direction, and the key's position when several are sorted.
  Both paging modes with pull-to-refresh, skeleton rows under the header, the shell's empty and
  error states.
- `tableLayout`: the view's columns against the measured pane: `width`, `fill`, `grow`,
  `min_width`, `hide_below`, `default_column_width`, `hidden`, soft-deleted fields, `row_height` (px
  read as dp; `DEFAULT_ROW_HEIGHT` 44). `fitPinned`: on a narrow pane the pinned columns take at
  most `PIN_SHARE` (60 %) of it, the widest giving way first down to `PIN_FLOOR` (88 dp); a pinned
  column that still does not fit scrolls with the rest.
- Long lists: the table started on React Native's `FlatList` as the spec asks, and moved to
  FlashList after the 5,000-row Newsletters folder blanked the whole list during fast flings on the
  Android emulator (one capture in four, in a production bundle too, also with a 21-screen window);
  with FlashList no capture of 24 was blank. Frame times stayed what the emulator's software GPU
  allows for any list (p50 about 35 ms, the cards' `FlatList` the same).

The data view and the cards (React Native 5/19, TCKYPTR7UQ).

- `UdcDataView`: the web's props over headless' `useDataViewModel`, plus `defaultRenderer` (the tab
  to open on when the state has none) and `initialParams` (the view's own URL state starts with
  them). Each view keeps a memory URL-state store of its own unless the host passes `urlState` or
  mounts a `UdcUrlStateProvider`. The header (title, description, the "⋯" menu with the paging mode
  and Clear filters), the renderer tabs as a segmented control (an unregistered renderer drawn
  disabled, its reason on a tap), the search with a 300 ms debounce (client-side and
  source-answered), the chips row, the quick-filter sheet (`FilterSheet`: `select` with listed
  options, `range` with two sliders and two number fields, `bool` Any / Yes / No; the apply button
  counts the draft when the source counts), the sort chip and `SortSheet` (a second key from the
  sheet), `infinite` paging with pull-to-refresh and `pages` with the `Pager`, the mode remembered
  per collection, cursor-only sources kept infinite, the count footer with the web's units, and the
  states (`EmptyState`, `ErrorState` with Retry or signed out, `NoRendererState`, skeletons). The
  `chrome` flags as on the web.
- `CellValue`: one native cell for every surface: `text`, `number_format`, `bool` (`badge`,
  `check_x`), `date`, `datetime`, `number`, `bytes`, `badge`, `icon`, `sparkline`, `heading_glyph`;
  blank as "—"; `string_array`; the transforms; a column's `color` / `bg` / `align` and the row's
  `row_color` (`rowTone`); a registered cell by the column's `render` (`createCellRegistry`,
  `UdcCellsProvider`, re-exported from headless). A lookup draws its raw key until the lookups.
  `Badges`, `Sparkline`, `HeadingGlyph`, `toneFill`, `cellTone`.
- `@jsudc/react-native/cards`: `cardsRenderer` (and `CardsRenderer`, `cardColumns`): one column
  under 600 dp, then as many as fit the web's minimum card widths; an image or initials avatar, the
  title, the subtitle, the meta fields, the metric, the sparkline and the `row_color` edge; both
  paging modes.
- The kit's `Segmented` takes `disabled` options with `onDisabledPress`, and `scrollable`.
- The kit's words gain the data view's (`MORE`, `FILTERS`, `SORT`, `SORT_TITLE`, …) in the four
  locales; `useKitT` fills `{placeholders}`.

The package (React Native 3/19, TCKCTRTYHR): the foundation the native renderers stand on.

- `UdcProvider`: the web provider's props with native types (`client`, `renderers`, `kit`,
  `links`, `cells`, `icons`, `actions`, `changes`) plus `theme`, `scheme`, `storage`, `i18n`,
  `queryClient` and `fallback`. Renders `fallback` until the storage is hydrated, then calls
  `setUdcStorage`; sets `setUdcCanHover(false)`.
- `createNativeUdcClient`: `UdcClient` with `expo/fetch`, so the change feed's body streams.
- `bindQueryManagers`: TanStack Query's `focusManager` on `AppState`, `onlineManager` on NetInfo
  when installed. `bindChangeFeedToAppState`: the feed closes in the background and reopens on
  return. `changes` defaults `fallbackPollMs` to 15 s (`NATIVE_FALLBACK_POLL_MS`).
- `createAsyncStorageUdcStorage` / `createHydratedUdcStorage`: the `udc*` keys read into memory
  once, writes going through.
- Theme: `lightTheme` and `darkTheme` generated from `@jsudc/react`'s `tokens.css`
  (`scripts/gen-theme.mjs`, `oklch()` → sRGB, with a drift test); `themesFromCss` and the script's
  `--overrides` turn a host's CSS overrides into a theme pair; `UdcThemeProvider`, `useUdcTheme`,
  `useUdcScheme` (`light` / `dark` / `system`, stored under `udc-theme`), `resolveToken` /
  `useResolveToken`.
- i18n: `@jsudc/react/i18n` mounted by the provider on the storage seam; the kit's words
  (`NATIVE_MESSAGES`) in en, sr, de and it.
- The native kit: `NativeUiKit`, `NativeUiKitProvider`, `useNativeUiKit` and the default kit
  (`Button`, `IconButton`, `TextField`, `Switch`, `Checkbox`, `Segmented`, `Chip`, `Sheet`,
  `Menu`, `Dialog`, `Picker`, `DatePicker`, `Slider`, `Spinner`, `Skeleton`, `Toaster`) with
  `useToast`; roles, labels, 44 dp touch targets.
- Icons: `resolveIcon`, `UdcIcon`, `UdcIconsProvider`, `LUCIDE_ICONS` (lucide-react-native, the
  web's names). `createRendererRegistry` with the native `RendererDefinition`.
- `runDeviceSmokeTest`: the web-platform globals headless relies on, checked on the device.
- Tests under Vitest (modules) and Jest with `jest-expo` (components); an import walk holds the
  package to `@jsudc/react/headless` and `@jsudc/react/i18n`, without `react-dom`.
- README with the parity table (every row `not yet`).

### Fixed

- A long-press that starts selection no longer remounts the rows (TCKTFNUT5Y): `SwipeRow` keeps
  one wrapper while the view has row actions, its tray empty when there is nothing to swipe. The
  row under the finger was remounted while it still held the touch, and on the device the next
  tap (the one meant to select a second row) went nowhere.
- `UdcDataView` registers the schema's field labels (`fielddef.label`, EN and SR) as i18n terms,
  as the web's does (`schemaLabelTerms`): a label typed in the field form, or set in a schema,
  now names the column, the record sheet's field and every other label on the phone.

### Changed

- A row of a view without `onRowActivate` or `row_link` (or without the host's `links`) is now
  pressable: it opens the record sheet (React Native 9/19; it was not pressable before).
- The kit's `Sheet` takes `scrollRef`, the scrolling body's ref (the record sheet scrolls the
  focused field into view). `tableLayout` takes the width the renderer keeps for itself.
- The kit's `Sheet` draws the app's toasts over itself (`UdcToastOutlet`, exported for a host's
  own modal screens): a `Modal` is a window over the app's, and a toast raised while a sheet was
  open (the record sheet's conflict) was drawn under it, unseen.
- The device smoke test, run on the Android emulator (React Native 4/19, TCK9C7M75T): Hermes has
  no `Intl.DateTimeFormat#formatRange` and no `Intl.supportedValuesOf`. Those two checks now
  exercise what the library draws, headless' `formatDateRange` and `allZones`, and a passing
  check notes when a fallback answered (`SmokeCheck.detail` on a pass). All ten pass on the
  emulator (Android 35, Hermes).

[Unreleased]: https://github.com/digital-cube/jsudc/compare/v0.26.0...HEAD
[0.26.0]: https://github.com/digital-cube/jsudc/compare/v0.25.0...v0.26.0
[0.25.0]: https://github.com/digital-cube/jsudc/compare/v0.24.0...v0.25.0
[0.24.0]: https://github.com/digital-cube/jsudc/compare/v0.23.0...v0.24.0
[0.23.0]: https://github.com/digital-cube/jsudc/compare/v0.22.0...v0.23.0
[0.22.0]: https://github.com/digital-cube/jsudc/compare/v0.21.0...v0.22.0
[0.21.0]: https://github.com/digital-cube/jsudc/compare/v0.20.0...v0.21.0
[0.20.0]: https://github.com/digital-cube/jsudc/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/digital-cube/jsudc/compare/v0.18.0...v0.19.0
[0.18.0]: https://github.com/digital-cube/jsudc/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/digital-cube/jsudc/compare/v0.16.0...v0.17.0
[0.16.0]: https://github.com/digital-cube/jsudc/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/digital-cube/jsudc/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/digital-cube/jsudc/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/digital-cube/jsudc/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/digital-cube/jsudc/releases/tag/v0.12.0
