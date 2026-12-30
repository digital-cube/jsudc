# Changelog

All notable changes to `@jsudc/core` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). `@jsudc/core`,
`@jsudc/server` and `@jsudc/react` share one version line and release together.

## [Unreleased]

## [0.26.0] - 2026-12-30

No change; released with react (the R series for vivex-crm-app, R1–R14: the planner's dock, drags
from and to a host's own elements, linked planners), which is `@jsudc/react`'s alone. No view key is
new. **No 0.25.0 host needs a change.**

## [0.25.0] - 2026-12-22

The Q series for vivex-crm-app (Q1–Q6): the view config of Q1 and Q5. Q2, Q3, Q4 and Q6 are in
`@jsudc/react` only (what React Native does for each is in its CHANGELOG; the answer to each
request is in `@jsudc/react`'s). **Additive: both new keys are optional, with no default written,
and a 0.24.0 view parses to the same object and means what it meant.**

### Added

- **Q1: `column_order: { enabled, persist }`** (TCKXH2XP9E), a block of the view beside
  `column_visibility`: the person may arrange the table's unpinned columns, and `@jsudc/react`
  keeps the order per collection (`persist: local`, the default, or `none`). `true` / `false`
  stand for `{ enabled }`. Absent: off, the columns in the view's order. New exports:
  `ColumnOrderConfigSchema` (`ColumnOrderConfig`, `ColumnOrderConfigInput`),
  `COLUMN_ORDER_PERSIST_MODES`, `ColumnOrderPersistSchema` (`ColumnOrderPersist`),
  `COLUMN_ORDER_DEFAULTS`, `resolveColumnOrder(view)` (`ColumnOrderSettings`). The web table only.
  Schema only; no server change.
  Usage: `column_order: { enabled: true, persist: local }` at the view's top level.
- **Q5: a column's `pin_above`** (TCKT3Y7XF6), px (a positive number): the column is pinned on its
  `pin` side only while the table's own pane is at least that wide; under it the column stands in
  the same place and scrolls with the rest. Without `pin` it does nothing; absent, `pin` holds at
  every width, as before. Read by `@jsudc/react` and `@jsudc/react-native`. Schema only; no server
  change.
  Usage: `columns: [{ field: model, pin: left, pin_above: 640, width: 235 }]`.

## [0.24.0] - 2026-12-20

The P series for vivex-crm-app (P1–P16): the view config of P10. The other items are in
`@jsudc/react` only (what React Native does for each is in its CHANGELOG; the answer to each
request is in `@jsudc/react`'s). **Additive: a 0.23.0 view parses to the same object and means
what it meant.**

### Added

- **P10: `sort_indicator: user`** (TCKDFPFFP5), a third value of `SORT_INDICATOR_MODES` /
  `SortIndicatorSchema`: `@jsudc/react`'s table then marks the sorted column at rest only while
  the sort is not the view's `default_sort`. Additive: `always` and `sorted` mean what they meant,
  an absent key is still `sorted`, and any other value is still refused. Schema only; no server
  change.
  Usage: `sort_indicator: user` beside `default_sort` in the view.

## [0.23.0] - 2026-12-20

The O series for vivex-crm-app (O1–O8): the view config of O6. O1–O5, O7 and O8 are in
`@jsudc/react` only (what React Native does for each is in its CHANGELOG; the answer to each
request is in `@jsudc/react`'s). **Additive: the new key is optional, with no default written, and
a 0.22.0 view parses to the same object and means what it meant.**

### Added

- **O6: `kanban_options.lanes.narrow: picker | grid`** (TCKTY6KKN7), optional: how `@jsudc/react`
  draws the lanes board in a container narrower than 640px — `picker` (not set; 0.22.0's) one lane
  at a time, `grid` the wide board's grid scrolling both ways. `@jsudc/react`'s
  `kanbanLanes.lanesNarrow` beats it. React Native ignores it. Schema only; no server change.
  Usage: `kanban_options: { lanes: { narrow: grid } }`.

## [0.22.0] - 2026-12-19

The N series for vivex-crm-app (N1–N13, the design of 18 Dec 2026): the view config of N6 and N10.
N1–N5, N7–N9, N11 and N12 are in `@jsudc/react` only (what React Native does for each is in its
CHANGELOG; the answer to each request is in `@jsudc/react`'s); N13 is not in this release. **Additive:
both new keys are optional, and a 0.21.0 view parses and means what it meant.** TypeScript that
writes a parsed column or view by hand may now carry `cell_color` and `page_size_pages`; neither is
required.

### Added

- **N6: `page_size_pages`** (TCKJ37NKWT): the rows on a page in `pages` mode (int, 1–1000,
  optional, no default). Absent, `page_size_default` sizes both modes as before; infinite mode
  always loads `page_size_default` rows at a time. `@jsudc/react`'s `pagesPageSize` beats it.
  Usage: `page_size_pages: 10` at the view's top level.
- **N10: a column's `cell_color`** (TCKWEWCDNM): one cell tinted by a rule on its row's data, the
  shape of the view's `row_color` (`RowColorConfigSchema` reused: `{ apply?, field, rules }`), its
  `field` any field of the row, the column's own included. Most specific wins: `cell_color` over
  the column's `color` / `bg`, over `row_color`. Optional; a config with no `field` is refused.
  `CellColorConfig` is `RowColorConfig` by another name.
  Usage: `columns: [{ field: normal, cell_color: { field: normal_own, rules: [{ value: true, bg: info, color: info }] } }]`.

## [0.21.0] - 2026-12-18

The M series for Vivex CRM (M1–M15, design round 3: the ticket page, the Support Kanban card, the
registry lists, QR labels, the Work orders planner): the view config of M2, M3, M6, M10 and M15.
M1, M5, M8, M9 and M11–M14 are in `@jsudc/react` only (what React Native does for each is in its
CHANGELOG; the answer to each request is in `@jsudc/react`'s). There are no M4 and M7. **Additive:
every new key is optional or has a default that keeps a 0.20.0 view as it was, and a 0.20.0 view
parses and means what it meant.** The one thing that can need a change is TypeScript code that
writes a parsed type by hand: `ChartOptions` has four more required keys (`orientation`, `sort`,
`value_labels`, `table_toggle`), the parsed kanban options carry `buckets.show_more`, the parsed
planner options `unplaced.sections`, `TableHeaderSettings` carries `required_markers`, and
`lanes.hide_empty` is `boolean | "no-value"` where it was `boolean`. Build such objects with the
schema's `parse(…)` and nothing changes.

### Added

- **M2: `kanban_options.buckets.show_more`** (Vivex CRM, TCKJ2X39EW): `"step"` (default, as
  before) or `"all"`: one click on a column's "Show more" shows the rest.
  Usage: `kanban_options: { buckets: { show_more: all } }`.
- **M3: `kanban_options.lanes.hide_empty: "no-value"`** (Vivex CRM, TCKJ2X39EW), besides `true` /
  `false`: only the no-value lane is left out, while no card is in it. `true` / `false` mean what
  they did.
  Usage: `kanban_options: { lanes: { hide_empty: no-value } }`.
- **M6: `required_markers`** on the view (Vivex CRM, TCKHXQ3DN5): default `true`; `false` leaves
  the `*` out of the table header of a required field's column. `TABLE_HEADER_DEFAULTS`,
  `TableHeaderSettings` and `resolveTableHeader` carry it.
  Usage: `required_markers: false` at the view's top level.
- **M10 (1/2): `planner_options.unplaced.sections`** (Vivex CRM, TCKQYP9UPK): default `true`;
  `false` draws the unplaced column's two lists as one, in the same order, with no section titles.
  Usage: `planner_options: { unplaced: { enabled: true, sections: false } }`.
- **M10 (2/2): `planner_options.empty_cell_label`** (Vivex CRM, TCK6Q65QUP): a text drawn in each
  empty day cell of the Day preset ("Free"); absent by default, never empty.
  Usage: `planner_options: { empty_cell_label: Free }`.
- **M15: bar charts lie down, write their values and sort** (Vivex CRM's "Faults by category",
  TCKYTXRCCW). `chart_options` takes four new keys, each with a default that leaves a 0.20.0
  view as it was. `orientation: "vertical" | "horizontal"` (bar only; horizontal refuses a
  series on `axis: "right"`, and `chartOptionsProblems` refuses it on a time x axis).
  `sort: "none" | "desc" | "asc"` (bar only; orders the categories by their total over the
  series; refused on a time x axis). `value_labels: boolean` (bar only; refused with a stacked
  series). `table_toggle: boolean` (any type). The parsed options now always carry these four
  keys. A non-default value on another chart type is a load error that names the key. New
  exports: `CHART_ORIENTATIONS` / `ChartOrientationSchema` / `ChartOrientation`, `CHART_SORTS`
  / `ChartSortSchema` / `ChartSort`, `CHART_VIEWS` / `ChartViewMode` (`"chart" | "table"`).
  Usage: `chart_options: { type: bar, orientation: horizontal, sort: desc, value_labels: true, table_toggle: true }`.

## [0.20.0] - 2026-12-16

The L series for Vivex CRM (L1–L10): the view config L1 added and the `distinct` action of L8.
L2–L7, L9 and L10 are in `@jsudc/react` only (what React Native does for each is in its
CHANGELOG; the answer to each request is in `@jsudc/react`'s). **Additive only: both keys are
optional, a 0.19.0 view parses and means what it meant, and no 0.19.0 host needs a change.**

### Added

- **L1: `kanban_options.buckets.width_px`** (Vivex CRM, TCK3JYPHY6): an optional fixed column
  width in px, an integer ≥ 160, for the plain board and the lanes board alike. Not set: as
  before (`min_width_px` on the plain board). `@jsudc/react` draws it; React Native accepts it
  and ignores it.
  Usage: `kanban_options: { buckets: { width_px: 330 } }`.
- **L8: the `distinct` action, the values found in a field** (Vivex CRM, TCK2DKK25M):
  `udc.distinct` `{ collection, field, filter?, search?, limit?, counts? }` →
  `{ values: [{ value, count? }], has_null, null_count?, truncated }` (`DistinctRequestSchema`,
  `DistinctResponseSchema`, in `ACTIONS`; `UdcClient.distinct`). `limit` default 200
  (`DEFAULT_DISTINCT_LIMIT`), at most 1000 (`MAX_DISTINCT_LIMIT`). `capabilities.distinct`
  (optional; absent is `false`, so an older server reads as "cannot"), `supportsDistinct(caps)`.
  `distinctOf(rows, { field, type, filter?, search?, limit?, counts? })` is the in-memory
  answer (values in `compareFieldValues` order, array fields by element, `null` apart);
  `distinctProblem` / `assertDistinctField` say which fields may be asked (not `json`, `text`,
  `image`; `search` only on `string`, `enum`, `relation`, `string_array`).
  `compareFieldValues` is the server's array order, now in core. Nothing to migrate.
  Usage: `await client.distinct({ collection: "deals", field: "stage", counts: true })`.

## [0.19.0] - 2026-12-15

The view config that J3–J7 added. J1, J2 and J8–J14 are in `@jsudc/react` only (what React
Native does for each is in its CHANGELOG).

### Added

- **J3: `search.debounce_ms`** (Vivex CRM, TCKYRKU2E3): how long the search box waits after the
  last keystroke before the view searches, in ms, a whole number ≥ 0 (a negative or fractional
  value fails the view's parse). `0` searches on every keystroke. Absent: 300 ms, as before, and a
  parsed `search` block carries no new key. `resolveSearchDebounceMs(host, search)` resolves it
  (the host's value, when it is a whole number ≥ 0, wins over the view's);
  `SEARCH_DEBOUNCE_DEFAULT_MS` is the 300. Nothing to migrate.
- **J4: `column_visibility`, column `hideable` and `hidden_by_default`** (Vivex CRM, TCKUDJ6R9T):
  hiding and showing a table's columns at run time. `column_visibility: { enabled, persist }`
  (`enabled` default `false`, `persist` `local` | `none`, default `local`; a boolean is short for
  `{ enabled }`), `COLUMN_VISIBILITY_DEFAULTS`, `ColumnVisibilityConfigSchema`,
  `resolveColumnVisibility(view)`. Per column `hideable: false` (never hidden) and
  `hidden_by_default: true` (hidden until shown; a stored choice wins); a column with both is
  refused at parse. A parsed view or column that does not set them carries no new key. Nothing to
  migrate.
- **J5: `column_resize.layout` and a column's `max_width`** (Vivex CRM, TCKEPKE36R):
  `layout: fixed | auto` in the `column_resize` block (`COLUMN_LAYOUT_MODES`, `ColumnLayoutSchema`,
  `ColumnLayout`, `COLUMN_LAYOUT_DEFAULT` = `fixed`): `auto` asks the web table to size its
  columns by their content until the first drag freezes them. Optional with no default, so a
  parsed block that does not set it carries no new key; `resolveColumnResize(...).layout` is
  always filled (`fixed`). A column's `max_width` (px, > 0) caps the column in both layouts; it is
  its drag ceiling (under the table's `max_width`) and lowers the table's `min_width` for that
  column when that is wider (`resolveColumnResize(view, column)`). A px `width` over it and a
  `fill` column's `min_width` over it are refused at parse. Nothing to migrate.
- **J6: `sort_cycle`** (Vivex CRM, TCKHUCNEMH): what a header click does to a column's sort.
  `cycle` (absent, `SORT_CYCLE_DEFAULT`): asc → desc → none, as before. `toggle`: the first click
  sorts ascending, further clicks alternate descending / ascending, and a sorted column never
  returns to unsorted by a click; Shift-click (multi sort) follows the same rule per field.
  `SORT_CYCLE_MODES`, `SortCycleSchema`, `SortCycle`. A parsed view that does not set it carries no
  new key. Nothing to migrate.
- **J7: a column's `row_height`** (Vivex CRM, TCKY3RKRFP): px, > 0, in the column config. The
  table's row height is the largest of the view's `row_height` (or the renderer's default) and the
  `row_height` of every column drawn now; a column left out by `hidden`, `hide_below` or the
  person's columns menu (J4) counts for nothing. `resolveTableRowHeight(base, drawn)` is the rule.
  A parsed column that does not set it carries no new key, and a view whose columns set none
  renders as in 0.18.0. Nothing to migrate.

## [0.18.0] - 2026-12-14

### Added

- **K4: `kanban_options.buckets.show_color_dot`** (Vivex CRM, TCK9KMKTNE), default `true`:
  `false` draws no colour dot before a column's name, on the plain board and the lanes board's
  column heads (and React Native's column heads). A parsed `buckets` block now always carries
  `show_color_dot: true` (a test that `toEqual`s a parsed `kanban_options` sees the key). Nothing
  to migrate.
- **K1: `kanban_options.board.buckets_foldable`** (Vivex CRM, TCKE7RRCJR): a column folds by a
  button in its head, on the plain board as on the lanes board. No default on purpose (as
  `buckets.add_ticket_visibility`): not set is `true` on the lanes board and `false` on the plain
  one, each board's 0.17.0 look; `true` / `false` set it for both. `bucketsFoldable(board,
  lanes)` resolves it. A parsed `board` block carries no new key unless the view sets it.

## [0.17.0] - 2026-12-12

### Read first: what a host gains, and what stays

- **`planner_options.unplaced.side`** (Vivex 4/5, TCKTWRXFT5) puts the planner's unplaced column
  on the layout's `start` (before the row heads) or `end` (after the grid). It defaults to
  `"end"`, so a parsed `unplaced` block now always carries `side: "end"` (a test that `toEqual`s
  a parsed `planner_options` sees the key, and a hand-built `PlannerUnplaced` value needs it). A
  view that does not set it draws the column where 0.16.0 did. Nothing to migrate.
- **The one visible change of 0.17.0 is in `@jsudc/react`** (TCKTWRXFT5): with the planner's
  unplaced column on and `unplaced.undated: true`, the toolbar's count and `onCount` now
  include the undated list's items in both `shown` and `total` (a Day with 1 dated order and 2
  undated ones says 3, not 1). Nothing in core changes for it; see `@jsudc/react`'s CHANGELOG.

### Added

- `planner_options.unplaced.side` (`"start"` | `"end"`, default `"end"`): `PLANNER_UNPLACED_SIDES`,
  `PlannerUnplacedSideSchema`, `PlannerUnplacedSide`. Another value is a parse error, so
  `@jsudc/server`'s registry names the `view.yaml` at startup.

## [0.16.0] - 2026-12-12

### Read first: what a host gains, and what stays

- **`planner_options.presets`**, **`default_preset: day`** and **`planner_options.unplaced`**
  (J8c, TCKXFHXM9R) add the planner's Day preset and its column of unplaced items. `unplaced`
  defaults to `{ enabled: false, undated: false }`, so a parsed `planner_options` now always
  carries it (a test that `toEqual`s a parsed block sees the key); `presets` stays absent unless
  set. A block that sets none draws J8b's Week planner. Nothing to migrate.
- **`planner`** is a renderer name and **`view.planner_options`** its block (J8b, TCK23T73UN).
  `RENDERER_NAMES` has one more entry; a view that lists `planner` in `available_renderers` must
  carry `planner_options` (a parse error otherwise). A view that does not list it parses as on
  0.15.0. Nothing to migrate.

- **`view.column_resize`** and a column's **`resizable`** (TCK6Y3UJTW) configure resizing a
  table's columns by hand. Both are optional and stay absent from a parsed view that does not set
  them; `@jsudc/react` then treats the table as resizable with the defaults (see its CHANGELOG).
  A `view.yaml` that sets neither parses exactly as on 0.15.0. Nothing to migrate.
- **`view.sort_indicator`** and **`view.column_dividers`** (J3, TCKUWD5Q3U) draw the table's
  header. Both optional and absent from a parsed view that does not set them, which keeps
  0.15.0's header. Nothing to migrate.
- **`kanban_options.card.tags_color`** and **`card.body_icon`** (J4, TCKUMW3YPU) colour a kanban
  card's tags and put an icon before its body. `tags_color` defaults to `"none"`, so a parsed
  `card` block now always carries `tags_color: "none"` (a test that `toEqual`s a parsed
  `kanban_options` sees the key); `body_icon` stays absent unless set. The look of a board that
  sets neither is 0.15.0's. Nothing to migrate.
- **`kanban_options.buckets.count_style`**, **`buckets.name_overflow`** and
  **`lanes.count_label`** (J5, TCKQJ9C35E) draw the kanban's headers. They default to `"pill"`,
  `"ellipsis"` and `false`, so a parsed `buckets` block now always carries `count_style` and
  `name_overflow`, and a parsed `lanes` block `count_label` (a test that `toEqual`s them sees the
  keys). A board that sets none looks as on 0.15.0. Nothing to migrate.

### Added

- `planner_options` J8c (TCKXFHXM9R): `PLANNER_PRESETS` is `["weeks", "day"]`;
  `default_preset: day`; `presets` (the presets a person may switch between; must hold
  `default_preset`; `plannerPresets(opts)` resolves its default, `[default_preset]`);
  `unplaced: { enabled (false), label, undated (false), undated_filter }`
  (`PlannerUnplacedSchema`, `PlannerUnplaced`); `isPlannerPreset`. `plannerOptionsProblems`
  also checks the fields `unplaced.undated_filter` names.

- `view.planner_options` (J8b, TCK23T73UN): `start_field`, `end_field`, `row_field`,
  `title_field`, `color_field`, `default_preset` (`"weeks"`), `weeks` (16), `weeks_before` (5),
  `today_offset_days` (2), `week_starts_on` (1; a number 0–6 or a weekday name), `day_width`
  (`"3.5rem"`), `empty_label`, `label_days` (3), `load_weeks` (4). `PlannerOptionsSchema`,
  `PlannerOptions`, `PLANNER_PRESETS`, `PLANNER_DAY_FIELD_TYPES`, `PLANNER_ROW_FIELD_TYPES`, and
  `plannerOptionsProblems(opts, schema)`, which `@jsudc/server`'s registry runs: the day fields
  must be `date` or `datetime`, the row field one a planner can draw rows of.

- `kanban_options.buckets.count_style` (`"pill"` | `"plain"`, default `"pill"`),
  `buckets.name_overflow` (`"ellipsis"` | `"wrap"`, default `"ellipsis"`) and
  `lanes.count_label` (boolean, default `false`) (J5, TCKQJ9C35E): the column count as muted text
  after the name, a long column name on two lines, "6 tickets" under a lane's name;
  `KanbanCountStyle`, `KanbanNameOverflow`.

- `kanban_options.card.tags_color` (`"none"` | `"field"`, default `"none"`) and
  `card.body_icon` (an icon name) (J4, TCKUMW3YPU); `KanbanTagsColor`. `card.tags_field` is
  documented to take a scalar field (a string, an enum, a lookup key) as one tag as well as an
  array.

- `view.sort_indicator` (`"always"` | `"sorted"`) and `view.column_dividers` (boolean) (J3,
  TCKUWD5Q3U): the ↕ of a sortable column visible at rest, and a short line between the header
  cells. `resolveTableHeader(view)` fills in `TABLE_HEADER_DEFAULTS` (`"sorted"`, `false`);
  `SORT_INDICATOR_MODES`, `SortIndicatorSchema`, `SortIndicator`, `TableHeaderSettings`.

- `view.column_resize` (TCK6Y3UJTW): `{ enabled, min_width, max_width, persist, keyboard_step,
  reset_on_double_click }`, every key with a default (`COLUMN_RESIZE_DEFAULTS`: `true`, 60, 800,
  `"local"`, 16, `true`); `false` parses as `{ enabled: false }`, `true` as the defaults.
  `max_width` takes `null` (no ceiling); one under `min_width` is refused at load.
  `ColumnResizeConfigSchema`, `ColumnResizePersistSchema`, `COLUMN_RESIZE_PERSIST_MODES` and the
  inferred types.
- Column `resizable: boolean` (TCK6Y3UJTW): wins over the table's `enabled` both ways.
- `resolveColumnResize(view, column?)`: the effective settings of a table or of one column (its
  `resizable`, its `min_width` as the floor, a ceiling never under the floor).

### Changed

- The JSDoc of a column's `transform` (J6, TCKXEY7M9N) links the tokens of `date_format:PATTERN`
  and says that it wins over the app's `dateFormat` / `dateTimeFormat`. Documentation only.

## [0.15.0] - 2026-12-10

### Read first: what a host gains, and what stays

- **`kanban_options.buckets.add_ticket_visibility`** (`"always"` | `"hover"`, optional, no
  default) decides when a column's or a lanes cell's "+ Add ticket" row is visible. A `view.yaml`
  without it parses as on 0.14.0 (the key stays absent); `@jsudc/react` then draws the lanes
  board's rows on hover only (see its CHANGELOG) and the plain board's as before. Nothing to
  migrate.

### Added

- `kanban_options.buckets.add_ticket_visibility` (TCK59FPQC5) and `addTicketVisibility(buckets,
  lanes)`, the effective value: the key when set, else `"hover"` for a lanes board and `"always"`
  for the plain one. No schema default, so "not set" stays distinguishable from a choice.

## [0.14.0] - 2026-12-10

### Read first: what a host gains, and what stays

- **Kanban lanes (swimlanes) are one optional `view.yaml` block.** `kanban_options.lanes` makes
  the web board split its cards by a field as well as by column; `board.buckets_editable: false`
  keeps a board's columns fixed. Both are opt-in: a `view.yaml` without them parses to the same
  options as on 0.13.0, and a board without them is exactly the 0.13.0 board. Nothing to migrate.

### Added

- `kanban_options.board.buckets_editable` (TCKCRNTQPD), a boolean, default `true` (as before).
  `false` turns off renaming and deleting a column; adding one (`extendable_with_buckets`) and
  reordering them (`buckets_sortable`) stay their own switches.
- `kanban_options.lanes` (TCK3FD7NKT), optional: `field` (the lane field the board opens with),
  `fields` (what a person may choose from), `empty_label`, `hide_empty` (default `false`). Absent,
  there are no lanes. `laneFieldType(def)` / `LANE_FIELD_TYPES` say which fields may hold lanes
  (`enum`, `lookup`, `relation`, `lookup_array`, `string_array`).

## [0.13.0] - 2026-12-09

### Added

- `calendar_options.zone_field` (TCKCHJM5X9): a field holding the IANA zone an event is kept in
  (a series kept in New York's zone, a meeting a guest set in Kathmandu). Optional, any type;
  `calendarOptionsProblems` refuses a field the schema does not have. The calendar renderers add
  the event's own wall time and the zone's city to its label and detail.

- `calendar_options.series_field` (TCK3JWFQ96): a field naming the series a row is an occurrence
  of; a non-empty value draws a repeat mark on the event. Optional, any type;
  `calendarOptionsProblems` refuses a field the schema does not have. jsudc knows no RRULE: the
  host's server expands a series in the window, one row per occurrence with an id of its own.

- All-day events as dates (TCKFCUF6WK): `calendar_options.all_day_field` (a `bool`),
  `start_date_field` and `end_date_field` (`date`, both inclusive). The three are optional and
  come together: `calendarOptionsProblems` refuses one without the others, and a field of another
  type. `calendarAllDay(opts)` returns the three when a block has them all, else `null`. A block
  without them parses as before.

- The calendar preset `agenda` (TCKFW2NY2Q) in `CALENDAR_PRESETS`, and
  `calendar_options.agenda_days` (an integer from 1 to 366, default 14): the days the agenda lists
  from the anchor, and how far its step moves. `available_presets: [week, agenda]` and
  `default_preset: agenda` parse; a view that names no `agenda` parses and draws as before.

- `calendar_options.group_field` (TCK2EEYK7J): an `enum` or `lookup` field whose values the
  calendar lists as a legend, one toggle per value. `calendarOptionsProblems` refuses a field that
  does not exist or is of another type (a legend names its entries; a bare id does not).

- A row's own look in `calendar_options` (TCKJ3WC5W9), all three optional:
  `color_value_field` (a field holding a CSS colour the row is drawn in; it wins over
  `color_map`), `style_field` (`solid`, `tentative`, `cancelled` or `busy`; an unknown or empty
  value is `solid`) and `editable_field` (a `bool` field; `false` makes the row read-only).
  `calendarOptionsProblems` checks that the fields exist and that `editable_field` is `bool`.
  New exports: `safeCssColor(value)` (a hex colour, `rgb()`, `rgba()`, `hsl()`, `hsla()` or a
  named colour, else `null`: a value from data can carry nothing but a colour into a `style`),
  `calendarEventStyle(value)`, `CALENDAR_EVENT_STYLES` and the type `CalendarEventStyle`. A view
  without the keys parses as before.

- `datetime_offset` on a column (TCKJP59Y9R): `ambiguous` (the default), `always` or `never` —
  whether a `datetime` value shows its zone's offset after the wall time. `DATETIME_OFFSET_MODES`,
  `DatetimeOffsetSchema` and the type `DatetimeOffset` are exported. A view without the key parses
  as before; the renderers read its absence as `ambiguous`.

### Fixed

- `evaluateFilter` (TCKJW2XD2P): `gt`, `gte`, `lt`, `lte`, `between` (and `eq`, `neq`, `in`)
  compare two ISO instants that carry a zone (`Z` or `±hh:mm`) by the instant, as `timestamptz`
  does on the server, down to the microsecond. An in-memory source (`array`, `http_api`) holds
  UTC instants while a chart window sends the viewer's offset: compared as text,
  `2026-10-27T23:43:51.480Z` passed `lte 2026-10-27T23:59:59.999+01:00`. Plain dates, instants
  without a zone and other text still compare as text, numbers as numbers.

## [0.12.0] - 2026-12-03

0.11.0 was prepared (2026-11-30) but never published; this release contains it, and its
entries are folded in below.

### Added

- `UdcClient.getRaw(url, { signal })` (TCKMUPDWPC): a GET of one of the server's plain routes
  (`GET /udc/files/blob`) through the client's `fetch`, with its `headers` (evaluated per call)
  and `credentials`; the `Response` as it is. React Native's file preview reads a file with it,
  so a host's auth header reaches the blob as it reaches every action.

- A filter as text and back (TCK2EEND37): `parseFilterText(text, fields)`
  gives the `FilterNode` a line such as
  `has_attachments and (subject contains "invoice" or from ~ bank) and not label in (Newsletter)`
  writes, or an error with its `code`, English `message`, `pos` / `end` and
  what was expected; `formatFilterText(tree, fields)` writes a tree so that
  `parse(format(tree))` is that tree. Keywords are English and
  case-insensitive; `not` binds before `and`, `and` before `or`. A field is
  written by its id (or a one-word label), an operator the field's `ops` lacks
  is refused by name, an enum value must be one of its options.
  `filterTextSuggestions(text, caret, fields)` lists the tokens valid at the
  caret. No React in them: a host, a CLI or a test can use them.
- `normalizeFilter(tree)`: the shape a filter builder sends. Empty groups are
  dropped, a one-member group is its member, a group inside one of the same
  connective is flattened, `not (not x)` is `x`; a lone condition at the top
  is `{ and: [it] }`. `NEGATABLE_OPS` lists the ops a builder offers negated.

## [0.10.0] - 2026-11-29

`@jsudc/core`, `@jsudc/server` and `@jsudc/react` now live in one repository,
the monorepo [`digital-cube/jsudc`](https://github.com/digital-cube/jsudc)
(`packages/core`, `packages/server`, `packages/react`), and from this release on
they share one version and are released together: 0.10.0 for all three. Core skips 0.9.0, which was a release of `@jsudc/server` alone.
Names, `exports` maps and published file lists are unchanged.

No change in the code: `dist` is byte for byte the one of 0.8.1, and so are
`dependencies` (`zod`) and `engines`.

### Changed

- `repository` (now with `directory: packages/core`), `homepage` and `bugs` point
  at `digital-cube/jsudc`. The package is published from that repository's
  `publish.yml`, with provenance.
- The README no longer offers `npm install github:digital-cube/jsudc-…#v…`: a
  package in a subdirectory of a monorepo cannot be installed from a GitHub
  tag. Install it from npm.
- The published `package.json` runs the build in `prepack` instead of
  `prepare`. Nothing changes for an install from npm, which runs neither.

## [0.8.1] - 2026-11-25

One addition, the `hover` display of the row actions; released together with
`@jsudc/react` 0.8.1, which draws it. `@jsudc/server` is not released: 0.9.0
keeps its `@jsudc/core` range `^0.8.0`, which takes 0.8.1, so a host on server
0.9.0 updates core and react alone. Opt-in: a 0.8.0 view parses and draws as
before.

### Added

- `row_actions_display: hover` on `ViewConfigSchema` (the enum is now
  `inline | menu | hover`): a table draws the row actions as a bar of icon
  buttons over the row's trailing cells while the row is hovered or focused,
  with no column of its own (`@jsudc/react` draws it). **A view may say `hover`
  only once the server and the client run this core**: an older core's strict
  enum refuses the view at load, with no fallback.
- `row_actions_max` on `ViewConfigSchema` (optional positive integer): the most
  buttons the `hover` bar shows; the renderer's default is 4.
- `placement` on `ActionDefSchema` (optional, `bar | menu`, absent means `bar`):
  a row action with `placement: menu` goes to the `hover` bar's ⋮ dropdown. Read
  for row actions in the `hover` display only; `inline`, `menu` and
  `bulk_actions` ignore it. `PreviewConfigSchema.placement` is unchanged.
- A 0.8.0 view parses to the same output as before; `row_actions_max` and
  `placement` pass an older core untouched (both objects are loose).

## [0.8.0] - 2026-11-23

One addition, the colour of a lookup chip; released together with
`@jsudc/server` 0.8.0 (several SQLite files, FTS5 search, checkpoint, other
processes' writes on the change feed, `reindex` on `postgres_table`) and
`@jsudc/react` 0.8.0 (which draws the coloured chip). Optional: a 0.7.0 schema
parses exactly as before.

### Added

- `color_field` on `LookupDefSchema` (optional): a field of the lookup's target
  whose value colours the chip of a key — a named palette value (a tone such as
  `danger`, or a name the host's theme maps, such as `red`), never a raw colour.
  `lookupProblems` / `lookupFieldProblems` report it like `extra_fields` when the
  target's schema has no such live field. A schema without it parses as before.

## [0.7.0] - 2026-11-23

The first SQLite set: a SQLite table as a collection kind and the error code a
client sees when another writer holds the file; released together with
`@jsudc/server` 0.7.0 (which also makes `pg` optional) and `@jsudc/react`
0.7.0. Every addition is optional: a 0.6.0 payload or `source.yaml` parses
exactly as before.

### Added

- `sqlite_table` in `SOURCE_KINDS` (group `database`): one table of a SQLite
  file with typed columns. `SqliteTableOptionsSchema` is
  `PostgresTableOptionsSchema` plus `database`, the name of the handle the host
  registered (default `DEFAULT_SQLITE_DATABASE`, `main`). Its options:
  `database`, `table` (default the collection name), `id_column` (default
  `id`), `id_type` (`uuid`, the default, `text` or `integer`; a `uuid` id is
  stored as lower-case TEXT), `version_column` (optional; without it every row
  is version 1), `columns` (field → column) and `total_count` (default
  `true`). The file's path is never in `source.yaml`: the host opens the file
  and registers the handle. `@jsudc/server` serves it with
  `SqliteTableSource` from `@jsudc/server/sqlite`.
- The error code `busy` (and the guard `isBusy`): the data was locked by another
  writer for longer than the server waits (`@jsudc/server`: 5 s by default),
  e.g. another process holding a SQLite file's write lock past its busy
  timeout. Nothing was written; the request may be retried. A client sees it as the error payload of any write (`create`,
  `update`, `delete`, `mutate_many`, `reindex`, a host action that writes) and,
  rarely, of a read that had to wait for a lock; `UdcClient` throws it as a
  `UdcError` whose `code` is `busy`. A client older than this code reads such a
  reply as a malformed error payload (`internal`).

## [0.6.0] - 2026-11-23

What a mail client's list views asked for after 0.5.0: a view's own default
order, columns kept out of the table, the fields a source sorts on, column
widths that follow the pane; released together with `@jsudc/server` 0.6.0 and
`@jsudc/react` 0.6.0. Every addition is optional: a 0.5.0 payload or view
parses exactly as before.

### Added

- `sortable` in `DescribeResponseSchema` (`SortableSchema`, `{ fields }`): the
  fields the source sorts on; any other in `ListRequest.sort` is refused with
  `validation_error`. Optional: absent (an older server), every field sorts.
  `sortableField(describe, field)` reads it. `@jsudc/server` fills it,
  `@jsudc/react` draws a plain header for a field not in it.
- `sortable: false` on a column config (`ColumnConfigSchema`): the header is not
  a sort button even when the source sorts on the field. Display only.
- `hidden: true` on a column config (`ColumnConfigSchema`): the field is not a
  table column, and `describe` adds no default column for it; it stays in the
  schema, the rows, the filter builder and search.
- `columns_mode` on a view (`ColumnsModeSchema`, `COLUMNS_MODES`): `all` (the
  behaviour so far, and the default) or `listed`, a table of the view's
  `columns` only.
- A column `width` of `fill` (`COLUMN_WIDTH_FILL`, `isFillColumn`): the column
  takes the rest of the table's width; `grow` (its share against other `fill`
  columns) and `min_width` (its floor) size it, and are refused on a column
  that does not fill. `hide_below` on any column: left out while the table is
  narrower than that many pixels. A numeric `width` parses exactly as before;
  `@jsudc/react` lays them out (see its changelog).
- `default_sort` in `ViewConfigSchema`: the order a view's rows come in until
  the user picks one, a list of `SortKey`s. Optional; a view without it parses
  exactly as before. `@jsudc/react` applies it (see its changelog).
- `defaultSortProblems(sort, schema)`: the keys of a `default_sort` whose field
  the schema lacks or has deleted, or that name a field twice. `@jsudc/server`
  refuses such a view when it loads the registry.

## [0.5.0] - 2026-11-22

What the next features of a multi-tenant host stand on: many rows changed in one
request, the host's own actions typed end to end, search answered by the source
and the change feed on the wire; released together with `@jsudc/server` 0.5.0
and `@jsudc/react` 0.5.0. Every addition is optional: a 0.4.0 payload parses
exactly as before.

### Added

- Action `mutate_many`: change (`update`, with the patch `row`) or delete many
  rows in one request, by `ids` (at most `MUTATE_MANY_MAX_IDS`, 10 000) or by
  `filter` minus `except_ids`, inside the caller's row scope; no
  `expected_version`. It answers `{ updated, failed: [{ id, code, message? }] }`.
  `MutateManyRequestSchema`, `MutateManyResponseSchema`,
  `MutateManyFailureSchema`, `MUTATE_MANY_OPS`; in `ACTIONS` (so in
  `ACTION_NAMES`), and `UdcClient.mutateMany(req)`.
- Capability `mutate_many` (optional; absent means `false`).
- Host actions typed end to end: `defineHostAction({ name, request, response })`
  returns a `HostAction` that `UdcClient.call(action, payload)` accepts (payload
  typed from the request schema, the answer parsed with the response schema)
  and `@jsudc/server`'s `Dispatcher.register` accepts. `isHostAction`,
  `HOST_ACTION_NAME_RE`, and the types `HostActionPayload`, `HostActionRequest`,
  `HostActionReply`, `HostActionResponse`. `UdcClient.call` also takes any
  other name with explicit types (`call<Res, Req>(name, payload)`); the
  built-in actions stay typed as before.
- Action eligibility: `isActionEligible(def, row)` and
  `isActionEligibleForAll(def, rows)` evaluate an `ActionDef`'s `when` (a
  boolean, or a filter over `row.__meta.state` when the row has one, else over
  its fields); `eligibilitySubject(row)` says which.
- `ActionDef` gains three optional, typed keys: `set` (the patch the action
  applies), `action` (the server action to call; `actionServerName(def)`
  defaults it to the `kind`) and `confirm` (`true` or the question to ask;
  `actionConfirms(def)` defaults it to on for `delete`).
- Search answered by the source: `ListRequest.search` (optional), the text of
  the search box for a source that matches it itself, and the capability
  `search` (optional; its only value is `"source"`, absent means the client
  composes `contains` as before). `SEARCH_CAPABILITIES`,
  `SearchCapabilitySchema`, the type `SearchCapability`, and
  `sourceAnswersSearch(capabilities)`.
- The change feed (wire side): the capability `changes` (optional; absent
  means poll, `subscribe` stays `false`), the event `ChangeEventSchema` /
  `ChangeEvent` (`{ collection, op, ids? }`, no row data), `CHANGE_OPS` /
  `ChangeOpSchema` (`insert`, `update`, `delete`), `CHANGES_ROUTE`
  (`/udc/changes`), the SSE event names `CHANGE_EVENT` and
  `CHANGES_READY_EVENT` with `ChangesReadySchema`, `sourcePushesChanges(capabilities)`
  and `SseParser`, an incremental Server-Sent Events parser.
  `UdcClient.changes({ collections, onChange, onOpen?, onError?, signal?,
  minDelayMs?, maxDelayMs?, idleTimeoutMs? })` reads the stream with `fetch`
  (so `headers` and `credentials` apply), reconnects with backoff, reports
  `reconnected` so the caller can refetch, and stops on abort or a refusal
  (401 unauthenticated, 403, 404, 400). The type `ChangesOptions` from
  `@jsudc/core/client`.

## [0.4.0] - 2026-11-22

What a multi-tenant host needs on the wire: "not signed in" inside the protocol,
a client for cookie sessions and CSRF, and the `postgres_table` source kind;
released together with `@jsudc/server` 0.4.0 and `@jsudc/react` 0.4.0.

### Added

- "Not signed in" as `forbidden` with `details.reason: "unauthenticated"` (no
  new error code, so a 0.3.x client still parses it): `unauthenticatedError()`
  builds it, `isUnauthenticated(err)` recognises it on a `UdcError` or an error
  payload, `UNAUTHENTICATED_REASON` is the reason string. The server's request
  context (`@jsudc/server` `context`) throws it to refuse an anonymous request.
- `UdcClient` for cookie sessions and CSRF: `headers` may be a function
  (`UdcHeaders`, `() => Record<string, string> | Promise<…>`) the client calls
  before every request; a plain object still works. New option `credentials`
  (`RequestCredentials`), passed to `fetch` when given.
- Source kind `postgres_table` (group `database`): `SOURCE_KINDS`, `sourceGroup`
  and `SourceConfigSchema` know it, with its options schema
  `PostgresTableOptionsSchema` / `PostgresTableOptions` (`table`, `id_column`,
  `id_type` of `TABLE_ID_TYPES` = `uuid | text | integer`, `version_column`,
  `columns` field → column name, `total_count`). Table and column names are
  validated as identifiers. `@jsudc/server`'s `PostgresTableSource` serves it.

### Changed

- `UdcClient`: an HTTP 401 in front of `/udc` now throws the same `UdcError` as
  the in-protocol "not signed in" (`forbidden`, `details.reason:
  "unauthenticated"`, plus `details.http_status: 401`), and an HTTP 403 throws
  `forbidden` with `details.http_status: 403`. Until now both were a plain
  `Error`, which `@jsudc/react` retried twice and then showed as a transport
  failure with Retry. This is the one deliberate change an unchanged host can
  see: a 401 / 403 never produced a working view, so the only difference is
  that the failure shows at once, as `forbidden`, instead of after two
  retries. Every other non-200 is still a plain `Error`.

## [0.3.0] - 2026-11-15

Lookups, level 1, and drill-down from a row (`row_link`), released together
with `@jsudc/server` 0.3.0 and `@jsudc/react` 0.3.0.

### Added

- Lookups, level 1: `LookupDefSchema` (`{ collection, key_field?, label_field,
  extra_fields? }`) as `FieldDef.lookup` of a `lookup` / `lookup_array` field;
  `LOOKUP_FIELD_TYPES`, `isLookupType`, `STORABLE_FIELD_TYPES`, `isStorableType`.
- The flat udc-py form (`ref` + `label_field`) of a lookup is normalised to
  `lookup: {collection, label_field}`.
- `lookupProblems` / `lookupFieldProblems` and `rowLinkProblems`, the
  cross-collection checks a server runs when it loads its registry.
- `ViewConfig.row_link` (`RowLinkSchema`): drill-down from a row to another
  collection filtered by one of its values (`value_from`, or `id`).
- `lookupOf`, `lookupKeyField`, `lookupKeyOf`, `lookupKeysFilter`,
  `rowLinkValue`, `rowLinkCondition`, `isRowIdField`, `ROW_ID`, `isLookupKey`.
- `LOOKUP_FILTER_OPS`, `LOOKUP_ARRAY_FILTER_OPS`.

### Changed

- A `lookup` value is a key: a string or an integer (was: a string). A
  `lookup_array` value is a list of keys (was: a list of strings).
- `filterableForType("lookup_array")` is `in not_in is_null is_not_null`,
  default `in` (was `contains is_null is_not_null`).

## [0.2.0] - 2026-10-30

No changes; released in lockstep with `@jsudc/react` 0.2.0, whose breaking
changes move the shared version line to 0.2. The code and the API are those of
0.1.1.

## [0.1.1] - 2026-10-29

First release on npmjs.org. No change to the code or the API.

### Added

- Published to npmjs.org as a public package; `npm install @jsudc/core`.
- Tags `v*` publish themselves from GitHub Actions with npm provenance
  (`.github/workflows/publish.yml`, OIDC trusted publishing, no token).
- `CHANGELOG.md`.

### Changed

- `package.json`: `publishConfig.access: "public"`, `repository` / `bugs` in
  object form, keywords `universal-data-collections` and `data-grid`.
- README: install from npm; the GitHub tag stays as an alternative.

## [0.1.0] - 2026-10-29

First tagged version, installed from the GitHub tag.

### Added

- The UDC protocol in TypeScript: the request / response envelope, the action
  payloads, the filter DSL with its evaluator, the schema, view and source
  documents (table, cards, kanban, calendar, tree, map and chart view options;
  postgres_jsonb, memory, filesystem, http_api and yaml_menu sources), and
  `validateRow`.
- `@jsudc/core/client`: `UdcClient`, the envelope RPC over `fetch`, and
  `UdcError`.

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
[0.12.0]: https://github.com/digital-cube/jsudc/compare/v0.10.0...v0.12.0
[0.10.0]: https://github.com/digital-cube/jsudc/compare/core-v0.8.1...v0.10.0
[0.8.1]: https://github.com/digital-cube/jsudc-core/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/digital-cube/jsudc-core/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/digital-cube/jsudc-core/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/digital-cube/jsudc-core/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/digital-cube/jsudc-core/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/digital-cube/jsudc-core/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/digital-cube/jsudc-core/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/digital-cube/jsudc-core/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/digital-cube/jsudc-core/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/digital-cube/jsudc-core/releases/tag/v0.1.0
