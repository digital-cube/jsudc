# Changelog

All notable changes to `@jsudc/react` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). `@jsudc/core`,
`@jsudc/server` and `@jsudc/react` share one version line and release together.

## [Unreleased]

## [0.26.0] - 2026-12-30

The R series for vivex-crm-app (R1–R14), all of it the planner's: a panel of the host's under the
grid, drags from and to the host's own elements and from one planner into another, planners of
different collections on the same days, and row heads with columns and a width of their own.
**Additive: every option is off, or as in 0.25.0, until it is set, and no 0.25.0 host has to change
anything to keep working.** The few things a host can notice without opting in are under "Upgrading
from 0.25.0". Web only.

### Added

- **R1: a panel of the host's under the planner's grid — `planner.dock`** (TCKKJ75MTF).
  `dock: { render, size, defaultSize, onSizeChange, minGrid, minSize, folded, onFoldedChange }`
  (`PlannerDockOptions`; `render`'s `ctx`, `PlannerDockContext`: `{ folded, narrow }`). The grid
  and the dock share the planner's height; a size is the dock's share of it, 0–1. Between them a
  focusable `separator`, 12px to grab: a drag, Arrow Up / Down by 5%, Home the most room, End
  folds, a double click back to `defaultSize`. The grid keeps `minGrid` px; under `minSize` px the
  dock folds to the strip the host draws, and opens again at its last open size. With `size` /
  `folded` the host holds them; without, they are kept through `UdcStorage` per collection.
  Defaults: `PLANNER_DOCK_SIZE` (0.4), `PLANNER_DOCK_MIN_GRID` (224), `PLANNER_DOCK_MIN_SIZE` (88).
  In the narrow layout, and in a planner with no height of its own to share, there is no handle:
  the grid and the dock stand at their full heights. Tokens `--udc-planner-dock-handle-size`,
  `-line`, `-grip`, `-active`, `-bg`; i18n key `PLANNER_DOCK_RESIZE`. README "Planner"; example app
  `/planner/dock`, Cypress `planner-dock.cy.ts`. Web only.
  Usage: `planner={{ dock: { render: ({ folded }) => <Unplanned strip={folded} /> } }}`.
- **R2: "Move to…" takes everybody off with the unplaced column off —
  `planner.moveToUnplaced: { label }`** (TCKKFEXYXE). With no built-in column drawn
  (`unplaced: false`, or a view without one) the dialog's row select offers that label; choosing it
  is a drop on `usePlannerDropTarget`: `canDrop` asked with `{ rowValue: null, unplaced: true }`,
  `beforeChange` with `toRow: null`, `via: "move-to"`, the days kept. With the column on, its own
  entry stays and the option is ignored.
  Usage: `planner={{ unplaced: false, moveToUnplaced: { label: "Unassigned" } }}`.
- **R3: a card the drag carries — `usePlannerDraggable({ …, preview: () => ReactNode })`**
  (TCKKFEXYXE). The planner draws it in a box beside the pointer, over the whole page, from the
  start of the drag (a finger's: after the still press) until the drop or its cancel. Tokens, on
  `:root`: `--udc-planner-drag-card-max-width` (none), `-shadow`, `-radius`; test id
  `planner-drag-card`. Without `preview` nothing follows the pointer, as before. The source's
  `props` carry `data-drag-source` while it is dragged, for a CSS rule that fades it.
  Usage: `const source = usePlannerDraggable({ collection: "work_orders", row, preview: () => <Carried row={row} /> })`, then `<div {...source.props}>`.
- **R3: `PlannerHandle.openMoveTo(row)`** (TCKKFEXYXE): "Move to…" for a row of the collection the
  grid does not draw (the host's own list). It starts from the row's value or from none, asks
  `canDrag` / `canDrop` / `beforeChange` as any "Move to…", and gives the focus back to the element
  that had it. A hand-written `PlannerHandle` (a test's mock) needs the new method.
  Usage: `<button onClick={() => planner.current?.openMoveTo(row)}>`, with `planner={{ handle: planner }}`.
- **R4: `usePlannerDropTarget({ collection, disabled })`** (TCKKFEXYXE): `disabled`, no target — no
  attribute, `over` `false`. The two hooks, there since 0.16.0, are now tested with
  `unplaced: false`, and have a section of their own in the docs ("Drag from and to your own
  elements"). Example app `/planner/dock`, Cypress `planner-host-drag.cy.ts`.
  Usage: `const target = usePlannerDropTarget({ collection: "work_orders", disabled: readOnly })`, then `<div {...target.props}>`.
- **R5: a drop on a row's head — `planner.rowHeadDrop: boolean`** (TCK62R6X99, default `false`).
  "This row, on the item's own day": every row head of the Week and the Day, the no-value row's
  included, takes the planner's drag — a bar, a card, a card of the unplaced column, a host's
  `usePlannerDraggable` element; never a resize. Only the row field is written.
  `PlannerDropTarget.rowHead` and `PlannerChange.rowHead` (both optional, `true` only there) tell it
  from a drop on a day; `day` is the item's own first day, `""` when it has none (as for the
  unplaced column; not `null`, so a `canDrop` typed for a string stays right), and such an item
  still has none unless `beforeChange` answers with a patch that plans it. `PlannerDragOver` of a
  row gains `head?: true`. The head under the drag carries `data-drop="allowed"` / `"refused"`, a
  ring in `--udc-planner-row-head-drop-color` (`--ring`) / `-refused-color` (`--sem-danger`); the
  grid shows no preview. The strip rests under a pointer on the heads: a new option of
  `createEdgeAutoScroll`, `restOnInset` (default `false`). Without `rowHeadDrop` a head is its row at
  the pointer's day, as before. Example app `/planner/dock`, Cypress `planner-row-head-drop.cy.ts`.
  Usage: `planner={{ rowHeadDrop: true, canDrop: (row, { rowHead, day }) => !rowHead || day !== "" }}`.
- **R6: a drop of something that is no row of the planner's collection, from another planner or a
  host's element — `planner.onOutsideDrop(payload, target)`** (TCKC59KRHD). The planner writes
  nothing and asks neither `canDrop` nor `beforeChange`: the host does the work (a server action),
  and when its promise settles, rejected or not, the planner lists again, with every planner linked to
  it and the one the payload came from. A rejection shows as a failed write.
  `canDropOutside(payload, target)` refuses a place (default: everywhere). `target` is
  `PlannerDropTarget`: a row's day; a row's head with `rowHeadDrop` (`rowHead: true`); the unplaced
  column or a `usePlannerDropTarget` element (`unplaced: true`); the last two with `day: ""`. The day
  cell under the pointer carries `data-drop="allowed"` / `"refused"`, a ring in
  `--udc-planner-cell-drop-color` (`--ring`) / `-refused-color` (`--sem-danger`), then
  `data-pending`; in the Week that is a new element, `planner-drop-cell`.
  Sources: `usePlannerDraggable({ payload, to?, preview?, disabled? })`
  (`PlannerPayloadDraggableArgs`), the other form of the same hook;
  `planner.dragPayload(row)` for a planner's bars and cards, which are still moved within their own
  grid; `planner.rowDragPayload(plannerRow)` for a whole row by its head.
  `planner.renderDragPayload(payload)` draws the card under the pointer (default: the title or the
  row's label). `usePlannerDrag()` of a payload has `payload: true` and `to`, `id: ""`, and the
  collection of the planner it is over. Without a pointer: `PlannerHandle.openDropTo(payload,
  { title })` on the receiver, a dialog with the row and the day, and `planner.onPayloadMenu(payload)`
  on the source (`M` / Shift+F10 on a row head or on an item that cannot be moved, "Place in another
  planner…" in the menu of one that can). A hand-written `PlannerHandle` (a test's mock) needs the
  new method. i18n keys `PLANNER_PAYLOAD_MENU`, `PLANNER_DROP_TO`, `PLANNER_DROP_TO_TITLE`,
  `PLANNER_DROP_CHOOSE`, `PLANNER_DROP_CONFIRM`. Example app `/planner/linked`, Cypress
  `planner-outside.cy.ts`. Web only.
  Usage: `planner={{ onOutsideDrop: (visit, { rowValue, day }) => createOrders(visit, rowValue, day) }}`.
- **R7: planners of different collections on the same days — `<UdcPlannerLink>`** (TCKXCHNXQX), from
  `@jsudc/react/planner`. Every planner mounted under it is linked (no key; a provider in a provider
  is a group of its own): one strip of days, the weeks loaded at its ends included; one sideways
  scroll, in the same frame; one preset and one Day range, `?preset=&date=&to=` read and written
  once; `focusRange`'s marks and today in all; the row heads as wide as the widest
  (R8 below lets them be dragged). The handle of any
  moves all, `onViewChange` fires on each, and `onPresetChange` / `onDayRangeChange` of each hear what
  is asked for in any. The first planner in the document leads: its view's `weeks`, `weeks_before`,
  `week_starts_on`, `today_offset_days`, `load_weeks` and `day_width` hold for all, as do its
  controlled `preset`, `dayRange` and `focusRange` when several planners are given one. Unmounting any
  leaves the others where they were. The host keeps the same width and left edge for each grid and
  one time zone; a development build warns of what does not agree. A linked grid always has its
  vertical scrollbar. A drag from one into another is R6. Example app `/planner/linked`, Cypress
  `planner-link.cy.ts`.
  Usage: `<UdcPlannerLink><UdcDataView collection="work_orders" … /><UdcDataView collection="service_visits" … /></UdcPlannerLink>`.
- **R7: `planner.head: boolean`** (TCKXCHNXQX, default `true`). `false`: no head lines and no corner
  (its "Collapse all" and "Today"), for a planner right under another; the day cells keep their names.
  Usage: `planner={{ head: false, toolbar: false, unplaced: false }}` on the lower of two linked planners.
- **R8: the row heads' width set and dragged — `planner.rowHeadWidth`, `onRowHeadWidthChange` and
  `rowHeadResize: { min, max, minDays, above }`** (TCKMMM5YRU; `PlannerRowHeadResize`).
  `rowHeadWidth` alone is a width in px over the token `--udc-frame-row-head-width`. `rowHeadResize`
  draws a focusable `separator` on the line between the heads and the days, 12px to grab: a drag,
  Arrow Left / Right by 16px, Home / End to the narrowest and the widest, a double click back to the
  token's width. From `min` to `max`, the days keeping `minDays` px of the grid's visible width
  (where both do not fit the heads stand at `min`). Under `above` px of the planner's own width, and
  in the narrow layout, no handle and the token's (the narrow) width, with no handler called. The
  planner draws a drag itself, the Day's columns with it; `onRowHeadWidthChange` hears it once, at
  its end. Without `rowHeadWidth` the width is kept through `UdcStorage` per collection. Under
  `<UdcPlannerLink>` a drag in either moves both; the handler of the planner whose handle it was is
  called, and the others that are not controlled keep the width too; of different `rowHeadWidth`s
  that of the first planner shown holds, with a development warning. Tokens
  `--udc-planner-row-head-handle-size`, `-active`; i18n key `PLANNER_ROW_HEAD_RESIZE`. Example app
  `/planner?rowheads=resize` and `/planner/linked`, Cypress `planner-row-head.cy.ts`. Web only.
  Usage: `planner={{ rowHeadWidth: width, onRowHeadWidthChange: setWidth, rowHeadResize: { min: 140, max: 420, minDays: 480, above: 900 } }}`.
- **R9: row heads with columns — `planner.renderCorner` and `planner.rowHeadScroll`** (TCKUY9FREC).
  `renderCorner({ narrow, preset })` (`PlannerCornerContext`) draws the host's content in the corner
  over the row heads, as tall as the head and in no button; an element of it with
  `className="udc-planner-corner-names"` is the bottom line, the Week's line of days. The library's
  fold-all and "Today" stand at the corner's top end over it. `rowHeadScroll: true` (default `false`)
  scrolls the corner's content and every row head's sideways, all together, under the heads' width;
  the days stay, and their scroll does not move the heads. By a wheel, a drag or a swipe over the
  heads, by a scrollbar under them (on the planner's hover and focus) and its arrow keys, Home and
  End. The planner draws no columns itself: lay the same CSS grid, with a `min-width`, in
  `renderCorner` and in `renderRowHead`. Tokens `--udc-planner-corner-padding`,
  `--udc-planner-corner-names-height`, `-border`, `--udc-planner-row-head-scrollbar-size`, `-color`,
  `-active`; i18n key `ROW_HEADS_SCROLL`. Example app `/planner?rowheads=columns`, Cypress
  `planner-corner.cy.ts`. Web only.
  Usage: `planner={{ rowHeadScroll: true, renderCorner: () => <Names />, renderRowHead: (row) => <Cells row={row} /> }}`.
- `ScrollFrame` has `rowHeadScroll` and `cornerFixed` (over the corner, never scrolled), and its
  controller `setSide` (`ScrollFrameSide`) (TCKUY9FREC): the same for a host's own frame.
- `ScrollFrame` has `rowHeadSet` (TCKMMM5YRU): its row heads take the width written on it as
  `--udc-frame-row-head-set`, over the token.
- `ScrollFrame` has `linked`, and its controller `setSync` (`ScrollFrameSync`), `moveTo`, `stop` and
  `remeasure` (TCKXCHNXQX): what `<UdcPlannerLink>` is built on.
- **R10: a host's attributes on a day of one row — `planner.cellProps(day, row, ctx)`** (TCKY77Q2DW).
  `{ className?, style?, title?, "data-…"? }` (`PlannerCellProps`), or `undefined`; `ctx`
  (`PlannerCellContext`): `{ preset, today, weekend, off }`. Merged as `barProps`; a `data-*` the
  planner sets on a cell is dropped, with a development warning. In the Day it is the row's day cell.
  The Week has no element per day: a box (`planner-cell-box`) is drawn for the days it answers for
  and only those, over the shade and under the bars; a press on it still pans and a drop lands on its
  day. A `title` is the tooltip and the description of the day's cell for assistive technology;
  without one the Week's box is hidden from it. Called for every loaded day of every row drawn: keep
  it cheap, and the same function between renders. Example app `/planner/rows`. Web only.
  Usage: `planner={{ cellProps: (day, row) => isAway(row.value, day) ? { className: "day-away", title: "On leave" } : undefined }}`.
- **R11: the week in sight, and whether the strip stands on today — `PlannerView.visible` and
  `atToday`** (TCKY77Q2DW), in `onViewChange` and `handle.getView()`. `visible`
  (`PlannerVisibleDays`): `{ from, to, week, year }`, the first and last day wholly in sight and the
  ISO week that holds the first; the Day's days in the Day; `null` in a Week not laid out or too
  narrow for a whole day. `atToday`: the strip is where `today()` puts it, within 1px; the Day shows
  today alone. While the Week scrolls the host is told at most once a frame, and only when one of the
  two changes: with `onViewChange` set, a Week now calls it as it scrolls. A hand-written
  `PlannerView` (a test's mock) needs the two fields. `ScrollFrameController.subscribeLayout`: told
  when the frame or its content has another size. Web only.
  Usage: `planner={{ onViewChange: (view) => setWeek(view.visible?.week) }}`; `<button disabled={view.atToday}>`.
- **R12: `planner.pan`** (TCKY77Q2DW, default `true`, as before). Dragging the empty grid with a mouse
  already moved the strip; `false` turns it off. A press on a bar is its drag and touch scrolls
  natively, either way.
  Usage: `planner={{ pan: false }}`.
- **R13: `--udc-planner-row-padding-top` and `--udc-planner-row-padding-bottom`** (TCKY77Q2DW): a Week
  row's space over its first line of bars and under its last, each alone; unset,
  `--udc-planner-row-padding`. The guide has the measured recipe for rows of 52px and 40px.
  Usage: `--udc-planner-row-min-height: 52px; --udc-planner-line-height: 34px; --udc-planner-row-padding-bottom: 6px`.
- **R14: rows by a lookup field with no `groups`, confirmed** (TCKY77Q2DW). One panel with no group
  head, the empty rows included and in the host's order; no fold-all in the corner whatever
  `cornerFold` says; `hideEmptyRows` as documented. As in 0.25.0, now with tests.
  Usage: nothing to set; `planner={{ rows }}` with no `groups`.

### Changed

- The rules a planner's `data-narrow`, `data-bar-edge` and `data-card-menu` switch on stop at its
  own grid and unplaced column (`> :where(.udc-planner-layout)`, the same specificity), so a
  planner inside another's dock keeps its own look. A planner without a dock draws as before.
- "Move to…" confirmed onto the unplaced entry leaves the focus in the grid, on the day the item
  was on (it was dropped on `<body>`).
- "Move to…" for an item with no row value, where neither a no-value row nor an unplaced entry is
  offered, starts on no row and cannot be confirmed until one is chosen.
- A drag scrolls the strip only while the pointer is over the grid. Over a panel under it (a dock,
  a host's list) but near the grid's left or right edge, or beside it near its top or bottom, the
  strip scrolled too, so a row carried up from a dock landed on another day
  (`createEdgeAutoScroll`, when `update` is given both coordinates).
- A press on a drag source selects no text and starts no native drag of a link in it, which
  cancelled the planner's.

### Upgrading from 0.25.0

Nothing to change. What a 0.25.0 host can still notice without setting an option:

- **`onViewChange` is also called while the Week scrolls** (R11), at most once a frame and only when
  `visible` or `atToday` changes. A host that keeps the view in state renders again as days pass.
- **A drag scrolls the strip only while the pointer is over the grid** (R3), no longer beside or
  under it.
- **"Move to…"** (R2) keeps the focus in the grid after a choice of the unplaced entry, and for an
  item with nobody, where no "nobody" is offered, starts on no row and waits for a choice.
- **A press on a `usePlannerDraggable` element** (R3) selects no text and starts no native drag of a
  link in it; while dragged the element carries `data-drag-source`.
- **TypeScript that builds these objects by hand** (a test's mock): `PlannerHandle` has `openMoveTo`
  and `openDropTo`, `PlannerView` has `visible` and `atToday`. Reading them needs no change.

### The answer to vivex-crm-app (R1–R14)

Each request, what it became and where. All of it is web only.

| R | Answer | Version | Name as shipped |
|---|---|---|---|
| R1 | accepted, no member renamed. A size is the dock's share of the height the grid and the dock have together. The planner needs a height to share; without one, and in the narrow layout, the dock stands under the grid at its content's height with no handle. `onSizeChange` is called on every move of a drag | 0.26.0 | `planner.dock: { render, size, defaultSize, onSizeChange, minGrid, minSize, folded, onFoldedChange }`, `render`'s `ctx: { folded, narrow }`; defaults 0.4, 224px, 88px; `--udc-planner-dock-*` |
| R2 | accepted, as an option of its own; ignored while the built-in unplaced column is on | 0.26.0 | `planner.moveToUnplaced: { label }`; `canDrop` hears `{ rowValue: null, unplaced: true }`, `beforeChange` `toRow: null`, `via: "move-to"` |
| R3 | **the hook is there since 0.16.0, under another name than you proposed**: `usePlannerDraggable`, not `usePlannerDragSource`. It takes `collection`, so it need not stand under the planner's `UdcDataView`, and it works with `unplaced: false`. New: the carried card, the mark on the source, "Move to…" for a row the grid does not draw | 0.16.0; the additions 0.26.0 | `usePlannerDraggable({ collection, row, disabled, preview })` → `{ props, dragging }` from `@jsudc/react/planner`; `data-drag-source`; `--udc-planner-drag-card-max-width`, `-shadow`, `-radius` (on `:root`); `PlannerHandle.openMoveTo(row)` |
| R4 | **there since 0.16.0**, under the same rules. New: `disabled` | 0.16.0; `disabled` 0.26.0 | `usePlannerDropTarget({ collection, disabled })` → `{ props, dragging, over, allowed, refused }` from `@jsudc/react/planner` |
| R5 | accepted; for an item with no day `day` is `""`, not `null`, in `canDrop` and `beforeChange` alike. It still has none after the drop unless `beforeChange` plans it | 0.26.0 | `planner.rowHeadDrop: true`; `PlannerDropTarget.rowHead`, `PlannerChange.rowHead`; `--udc-planner-row-head-drop-color`, `-refused-color` |
| R6 | accepted; the source is the second form of `usePlannerDraggable`, not a `usePlannerDragSource`. The planner writes nothing and asks neither `canDrop` nor `beforeChange`; it lists again when your promise settles | 0.26.0 | receiver: `planner.onOutsideDrop(payload, target)`, `canDropOutside(payload, target)`, `handle.openDropTo(payload, { title })`; source: `usePlannerDraggable({ payload, to?, preview?, disabled? })`, or another planner's `dragPayload(row)`, `rowDragPayload(plannerRow)`, `renderDragPayload(payload)`, `onPayloadMenu(payload)` |
| R7 | accepted as a component, not `link?: string`. **The first planner in the document leads.** The host keeps one width, one left edge and one time zone | 0.26.0 | `<UdcPlannerLink>` from `@jsudc/react/planner`; `planner.head: false` for a planner right under another |
| R8 | accepted, no member renamed. The handler is called once, at the end of a drag; a double click goes back to the token's width. Linked: give both planners the same `rowHeadWidth`, or neither | 0.26.0 | `planner.rowHeadWidth`, `onRowHeadWidthChange(px)`, `rowHeadResize: { min, max, minDays, above }` |
| R9 | accepted as a slot; `rowHeadColumns` was not built: lay one CSS grid in the corner and in each row head | 0.26.0 | `planner.renderCorner({ narrow, preset })`, `planner.rowHeadScroll: true`, the class `udc-planner-corner-names` |
| R10 | accepted | 0.26.0 | `planner.cellProps(day, row, { preset, today, weekend, off })` → `{ className?, style?, title?, "data-…"? } \| undefined` |
| R11 | accepted, in `onViewChange` and `handle.getView()` | 0.26.0 | `PlannerView.visible: { from, to, week, year } \| null`, `PlannerView.atToday: boolean` |
| R12 | **the panning already worked in 0.25.0**; what is new is the switch. It is on by default, not off as you proposed: off would take away what every host has | 0.25.0; the switch 0.26.0 | `planner.pan`, default `true`; `false` turns the mouse's panning off |
| R13 | by tokens, two of them new. `--udc-planner-head-gap` was not added: the head's gap is `--udc-frame-gap`, as between group panels | `-top` / `-bottom` 0.26.0, the rest earlier | first planner `--udc-planner-row-min-height: 52px`, `--udc-planner-line-height: 34px`, `--udc-planner-row-padding-bottom: 6px`, `--udc-planner-day-cell-padding: 0px`, `--udc-frame-gap: 12px`, `--udc-frame-backdrop: <the page's ground>`; second `--udc-planner-row-min-height: 40px`, `--udc-planner-line-height: 34px`, `--udc-planner-row-padding-bottom: 0px` |
| R14 | **confirmed as in 0.25.0**: with `row_field` a lookup, `rows` given and no `groups`, one panel with no group head, the empty rows included, and no fold-all whatever `cornerFold` says; `hideEmptyRows` as documented | 0.25.0 | nothing to set |

Not planned: none. Built in another form than proposed: R7's `link?: string`, R9's `rowHeadColumns`.

## [0.25.0] - 2026-12-22

The Q series for vivex-crm-app (Q1–Q6): a person's own order of a table's columns, and pinned
columns that let go on a narrow pane, ordered by Q number. **Additive: a view without
`column_order` and a column without `pin_above` draw as in 0.24.0.** The one drawing that changes
without opting in is Q6's fix, for two adjacent pinned columns in a table sized by its content;
that and what TypeScript can notice are under "Upgrading from 0.24.0". What React Native does for
each item is in its CHANGELOG.

### Added

- **Q1: a person's column order, kept per collection — the view's `column_order`, the host's
  `columnOrdering`** (TCKXH2XP9E). With core's `column_order: { enabled, persist }` (or `true`) the
  table draws its unpinned columns in the person's order, between those pinned left and right,
  which keep their place and the view's order and are never moved. The header, the cells, the
  widths, the windowed rows, Tab in the inline editor and the "Table columns" menu follow one list.
  `persist: "local"` (the default) keeps the order through `UdcStorage` under
  `udc:table:order:<collection>`, a JSON array of every unpinned column's id, the hidden ones
  included, so a hidden column comes back where it was; `"none"` keeps it until the view unmounts.
  **When the view's columns change:** a stored id the table no longer has is ignored, and a column
  the order does not name stands right after the nearest column before it in the view's order that
  the order does name, or first among the unpinned columns when there is none.
  `UdcDataView` `columnOrdering` (`boolean | { enabled?, persist? }`, type `ColumnOrderingProp`)
  lays the settings over the view's block. The parts, in `/headless` and `/table`:
  `resolveTableColumnOrdering`, `arrangeColumnIds` (the rule), `useColumnOrder`,
  `loadColumnOrder` / `saveColumnOrder` / `clearColumnOrder`, `columnOrderStorageKey`,
  `columnMovable`, and `tableColumnOrder`'s third argument. README "Ordering columns"; example app
  `/column-order/companies`, Cypress `column-order.cy.ts`. Web only.
  Usage: `column_order: { enabled: true, persist: local }` in the view, or `<UdcDataView columnOrdering />`.
- **Q2: the order controlled by the host — `columnOrder` / `onColumnOrderChange`** (TCKXH2XP9E).
  Given `columnOrder` (ids of the unpinned columns), `UdcStorage` is neither read nor written: a
  move calls `onColumnOrderChange` once with every unpinned id in the new order, the hidden ones
  included, and the table waits for the next `columnOrder`. It turns ordering on where the view has
  no `column_order`, and Q1's rule for unknown and unnamed ids applies to it, so a list saved before
  the view changed is safe to pass. Without `columnOrder`, `onColumnOrderChange` still hears each
  change. `TableRenderer` takes `columnOrder` (the web-only renderer prop, passed while ordering is
  on) and no handler: nothing inside the table moves a column. Example app
  `/column-order/companies?control=industry,city`. Web only.
  Usage: `<UdcDataView collection="companies" columnOrder={order} onColumnOrderChange={(ids) => save(ids)} />`.
- **Q3: ordering on the columns hook** (TCKXH2XP9E). `useUdcTableColumns()` and `onTableColumns`
  give `columns` in the person's order (pinned left, the unpinned ones, pinned right), each with
  `pin: "left" | "right" | null` and `movable`; `move(id, toIndex)`, the index among the movable
  columns, hidden ones counted (a pinned or unknown id and an index out of range are ignored);
  `setOrder(ids)`; `orderEnabled`, and `hidingEnabled` beside it. `reset()` puts back the
  first-visit hidden set and the view's order (the stored entries removed, or the host's handlers
  called with the defaults), not the dragged widths; `isDefault` is true when both are the view's.
  The object is there while hiding or ordering is on. `enabled` still says only that the built-in
  "Table columns" menu is on, so with `column_order` alone it is `false`, `hidingEnabled` is
  `false`, every `hideable` is `false` and `<UdcColumnsMenu />` draws nothing. Web only.
  Usage: `const table = useUdcTableColumns(); table?.move("city", 0); table?.reset();`.
- **Q4: drag in the "Table columns" menu — `@jsudc/react/columns-menu-dnd`** (TCKHM9RY6K). With
  `column_visibility` and `column_order` both on, each movable row of `<UdcColumnsMenu>` has a grip
  right of its label: drag it by mouse, pen or touch, or press Arrow Up / Arrow Down on it to move
  the row one place, announced in an `aria-live` line. The row still ticks its column, the menu
  stays open, Escape during a drag puts the row back, the list scrolls near its edge. Pinned rows
  have no handle and stay first and last. With a controlled `columnOrder` a drop calls the host
  once and the row waits up to 0.8 s where it was dropped. The handles need the optional
  `@dnd-kit/*` peers, so the list is a subpath of its own that the host registers on its table, as
  it registers the kanban: `columnsMenuList` on `RendererEntry` / `RendererDefinition` (type
  `ColumnsMenuListProps`). `RENDERERS` of `@jsudc/react/all` has it already. Without it nothing asks
  for dnd-kit, and the menu lists the person's order, ticks and resets, with no handles. New words
  in every catalog: `APP.COLUMNS_MENU_MOVE`, `COLUMNS_MENU_MOVE_HINT`, `COLUMNS_MENU_MOVED`; test
  ids `columns-menu-row-<id>`, `columns-menu-handle-<id>`, `columns-menu-live`. Example app
  `/udc/companies`, Cypress `columns-menu-order.cy.ts`. Web only.
  Usage: `createRendererRegistry({ ...tableRenderer, columnsMenuList: ColumnsMenuDndList })`, `ColumnsMenuDndList` from `@jsudc/react/columns-menu-dnd`.
- **Q5: `pin_above`, a column pinned only on a wide enough pane** (TCKT3Y7XF6), core's column key.
  The column is pinned on its `pin` side while the table's pane (not the window) is at least that
  many px wide; under it, and before the pane is measured, it is an ordinary column with no pin
  shadow, still in the place its `pin` gives it. Crossing the threshold changes styles only: no cell
  is mounted again, and the scroll position on both axes, the selection and an open inline editor
  stay. Per column: a `pin` without it holds at every width. For a person's order the column is
  pinned at any width (`movable: false`, `pin` the view's), so an order does not depend on the
  device. New in `/table` and `/headless`: `pinnedAtWidth(column, paneWidth)`,
  `pinFollowsPane(column)`. Example app `/udc/work_orders?tab=table`, Cypress `pin-above.cy.ts`.
  Usage: `columns: [{ field: model, pin: left, pin_above: 640, width: 235 }, { field: serial_number, pin: left, pin_above: 640, width: 124 }]` in the view.

### Fixed

- **Q6: in a table sized by its content, the second of two adjacent pinned columns follows the
  first one's width when it changes without a render** (TCK23EY97D). Under
  `column_resize: { layout: auto }` the pinned offsets were measured only after a render of the
  table, so when the first column's width changed without one (seen with a token set at run time;
  a web font that arrives after the rows or a cell with a state of its own changes it the same way)
  the next pinned column kept its old offset and covered part of the first. The table now watches
  its header cells until the widths freeze and corrects the offsets before the next paint. The rest
  of Q6 held in 0.24.0 and is now proven by specs at 1440 and 390 px, light and dark: one pinned
  column and its shadow before and after the freeze; two adjacent ones as sized by content, dragged
  wider, reloaded with kept widths and with a page of wider rows, with and without the checkbox
  column; the pinned header cell over the pinned body cells and the other header cells, scrolled
  both ways, with the row window too. Example app `/pinned-columns/companies` and
  `/pinned-columns/repos?tab=table`; Cypress `pinned-one`, `pinned-pair` and `pinned-header.cy.ts`.
  Usage: nothing to set; `column_resize: { layout: auto }` with two adjacent `pin: left` columns.

### Upgrading from 0.24.0

Nothing to change. A view without `column_order` and a column without `pin_above` draw as in
0.24.0, and a view that only hides columns has 0.24.0's menu. What a 0.24.0 host can still notice:

- **Drawn, Q6's fix only**: under `column_resize: { layout: auto }` with two or more adjacent
  pinned columns, the later ones now follow a width that changes without a render of the table.
- **`UdcTableColumns` has more members** (Q3): `hidingEnabled`, `orderEnabled`, `move` and
  `setOrder`, and each `UdcTableColumnItem` has `pin` and `movable`. Reading the object needs no
  change; TypeScript that builds one by hand (a test's fake, a menu of the host's own fed without the
  hook) adds them, and a test that compares it whole sees them.
- **A new optional renderer prop and registry key**: `RendererProps.columnOrder`, passed only while
  ordering is on (a host's own table renderer may ignore it), and `columnsMenuList` on
  `RendererEntry` / `RendererDefinition`, set in `RENDERERS` of `@jsudc/react/all`. Both types are
  interfaces now, with the same members otherwise.

### The answer to vivex-crm-app (Q1–Q6)

Each request, what it became and where. "RN" is `@jsudc/react-native` 0.25.0.

| Q | Answer | Version | Name as shipped |
|---|---|---|---|
| Q1 | accepted, the block as proposed; the name you left open, the host's settings prop, is `columnOrdering`, because `columnOrder` is Q2's list of ids. **A column the stored order does not name** stands right after the nearest column before it in the view's order that the order does name, or first among the unpinned columns when there is none; an id the table no longer has is ignored | 0.25.0 | view `column_order: { enabled, persist: "local" \| "none" }` (or `true`; off when absent); `UdcDataView` `columnOrdering: boolean \| { enabled?, persist? }`; stored under `udc:table:order:<collection>`, hidden columns included. RN: not read, the view's order |
| Q2 | accepted; on `TableRenderer` only the list, no handler, since nothing inside the table moves a column. A given `columnOrder` turns ordering on without the view's block | 0.25.0 | `UdcDataView` `columnOrder?: readonly string[]`, `onColumnOrderChange?: (ids: string[]) => void` (every unpinned id, hidden ones included); `TableRenderer` `columnOrder`. Web only |
| Q3 | accepted, with one addition: `enabled` keeps its 0.24.0 meaning (the built-in menu is on), so it is `false` with ordering alone; `hidingEnabled` says whether hiding works, beside `orderEnabled` | 0.25.0 | `useUdcTableColumns()` / `onTableColumns`: `columns` in the person's order with `pin` and `movable`, `move(id, toIndex)`, `setOrder(ids)`, `orderEnabled`, `hidingEnabled`; `reset()` and `isDefault` cover the hidden set and the order. Web only |
| Q4 | accepted, as a list the host registers: the handles need dnd-kit, an optional peer, so a host with a registry of its own adds one line; `RENDERERS` of `/all` has it. Shown while `column_visibility` and `column_order` are both on; a menu of your own does not need it | 0.25.0 | `ColumnsMenuDndList` from `@jsudc/react/columns-menu-dnd`, registered as `columnsMenuList` on the table; `columns-menu-row-<id>`, `columns-menu-handle-<id>`, `columns-menu-live`. Web only |
| Q5 | accepted, under the proposed name; measured on the table's pane, not the window. The column keeps its place under the threshold and is never movable, at any width | 0.25.0 | column key `pin_above: <px>` beside `pin`; `pinnedAtWidth`, `pinFollowsPane`. RN: read against its own pane (px as dp) |
| Q6 (a) | **confirmed as in 0.24.0**: one pinned column in a content-sized table stays put, its shadow shows once the table is scrolled sideways, before and after the widths freeze | 0.24.0 | `column_resize: { layout: auto }` with `pin: left`; nothing to set. Web only |
| Q6 (b) | **fixed in 0.25.0**, one situation: when the first pinned column's width changed without a render of the table (a token set at run time, a late web font, a cell with its own state), the second kept its old offset and covered part of the first. Confirmed as in 0.24.0: sized by content, dragged wider, reloaded with kept widths, a page of wider rows, with and without the checkbox column | 0.25.0 | nothing to set. Web only |
| Q6 (c) | **confirmed as in 0.24.0**: the pinned column's header cell is over the pinned body cells and the other header cells while both scrolls are in play, with the row window too | 0.24.0 | nothing to set. Web only |

Not planned: none.

## [0.24.0] - 2026-12-20

The P series for vivex-crm-app (P1–P16, its design compared with the stage on 0.23.0), ordered by
P number. **Additive: every new option, prop, token and export is optional, and a 0.23.0 view
draws as before.** Each token falls back to exactly 0.23.0's value and each option's default is
0.23.0's drawing; what a 0.23.0 host can notice without opting in (no drawing, a few new hooks and
keys) is under "Upgrading from 0.23.0". What React Native does for each item is in its CHANGELOG.

### Added

- **P1: a footer that follows the rows — `chrome.footerPlacement: "after-rows"`,
  `chrome.pager.afterRows`** (TCK5TPFW2F). A third value of `UdcDataViewFooterPlacement`
  beside `"inline"` / `"pinned"`: under `height="fill"`, while the rows are fewer than the frame
  holds, the footer — Infinite's line, drawn as the pinned bar with `data-placement="after-rows"`,
  and the pager of `pages` mode — stands right under the last row and the frame keeps its full
  height, its border and ground running on to the bottom over an empty
  `[data-part="footer-room"]` (`data-edge="below" | "above"`). Once the rows fill the frame it is
  exactly `"pinned"`; under `height="fit"` and `"content"` it is `"pinned"`. The table and the
  cards alike. `chrome.pager.afterRows: "top" | "center"` (default `"top"`): `"center"` stands the
  pager in the middle of the room between the last row and the frame's foot, at its own height and
  tokens; any other placement ignores it. `"inline"` and `"pinned"` draw as in 0.23.0. README
  "The footer that follows the rows"; example app `/footer-fit/companies?footer=after-rows` (and
  `&pagerAt=center`), Cypress `footer-after-rows.cy.ts`. Web only.
  Usage: `<UdcDataView chrome={{ footerPlacement: "after-rows", pager: { afterRows: "center" } }} />` in a box of a set height.
- **P2: the kit's Dialog on a phone** (TCK9T9HH2F). `--udc-dialog-inset`, the panel's distance
  from the window's sides (unset 1rem; its width `calc(100vw - 2 * inset)` up to
  `--udc-dialog-width`), so a media query with the inset and `--udc-dialog-radius` at `0px` gives a
  phone the whole width with square corners (write zero as `0px`, on the same selector as the other
  dialog values). `DialogFooter` `stack="narrow" | "always"` (types `DialogFooterProps`,
  `DialogFooterStack`): under 640 px of the window / always, a column with the primary — the row's
  last child — on top and each button the footer's width, `data-stack` on the footer; unset, one
  row as before. Example app `/ui-kit` ("New user", the design look); Cypress
  `dialog-sheet-phone.cy.ts`. Web only.
  Usage: `@media (max-width: 40rem) { :root { --udc-dialog-inset: 0px; --udc-dialog-radius: 0px; } }` and `<DialogFooter stack="narrow">…</DialogFooter>`.
- **P3: the dialog's title line and header gap** (TCK9T9HH2F). `--udc-dialog-title-line-height`
  (unset: the inherited line) and `--udc-dialog-header-gap` (title ↔ description; unset 0.25rem,
  0.23.0's `mt-1`). Web only.
  Usage: `.design-dialog { --udc-dialog-title-line-height: 1; --udc-dialog-header-gap: 6px; }`.
- **P4: the kit's Button corners and border** (TCKRDTQYYF). `--udc-button-radius` (every size;
  unset `rounded-md`), `--udc-button-border` (the outline variant's border colour; unset
  `border-strong` at 80 %) and `--udc-button-border-hover` (unset `border-strong`). Example app
  `/ui-kit`'s shapes section; Cypress `shape-tokens.cy.ts`. Web only.
  Usage: `:root { --udc-button-radius: 8px; --udc-button-border: var(--border); }`.
- **P5: the kit's Checkbox corners and the table's select column** (TCKRDTQYYF).
  `--udc-checkbox-radius` (unset `rounded-sm`); the kit's `Checkbox` takes `indeterminate` (the
  mixed state over `checked`). `--udc-table-select-width` (unset 40px): the
  select column's `col`, header and cells, the columns pinned left after it standing at
  `calc(<width> + offset)`. `UdcDataView` `selectControl: "native" | "kit"` (type
  `RowSelectControl`, default `"native"`, 0.23.0's): `"kit"` draws the UI kit's `Checkbox`
  (`useUiKit().Checkbox`) in the table and the cards, keeping the mixed header, shift-click ranges,
  Space on the active row, the names, the hover reveal, `disabled` and the test ids
  (`select-page`, `select-row`). `UiCheckboxProps` gains the optional `indeterminate` (passed only
  while mixed) and `aria-label`, so a host kit keeps working. Example app
  `/select-control/:collection`; Cypress `shape-tokens.cy.ts`. Web only.
  Usage: `:root { --udc-checkbox-radius: 3px; --udc-table-select-width: 32px; }` and `<UdcDataView selectControl="kit" />`.
- **P6: the DatePicker / DateRangePicker trigger on the field tokens** (TCKRDTQYYF). The trigger
  reads `--udc-field-height`, `-font-size`, `-radius`, `-border`, `-shadow` and `-padding`, each
  with the trigger's own 0.23.0 value as its fallback (its border stays `border-strong` at 80 %); a
  `className` height still wins and the clear control keeps its room at 36 px. `icon?: ReactNode`
  on both pickers (default `CalendarDays`, `null` none). Web only.
  Usage: `.design-dialog { --udc-field-height: 2.25rem; --udc-field-font-size: 12px; --udc-field-radius: 8px; }` and `<DatePicker icon={<Calendar className="size-4" />} … />`.
- **P7: the Unassigned head's fold button out of the flow** (TCKUYC2MJ5).
  `planner.unplacedFoldButton: "end-overlay"`, a new value: `"end-on-hover"` with the button out of
  the flow, over the head's end and taking no room, so `renderUnplacedHead`'s content runs the
  head's full width less its padding, shown or not (`"end-on-hover"` itself is unchanged: making it
  overlay would reflow a 0.23.0 host's head). `--udc-planner-unplaced-fold-top` places it (unset:
  centred); the column carries `data-fold-overlay`. Folded and narrow as `"end-on-hover"`. Example
  app `/planner?design=p7`; Cypress `planner-p7.cy.ts`. Web only.
  Usage: `planner={{ unplacedFoldButton: "end-overlay" }}` and `:root { --udc-planner-unplaced-fold-top: 10px; }`.
- **P8: the pager's Previous / Next padding** (TCKDFPFFP5). `--udc-pager-nav-px`, the padding on
  both sides of the worded Previous / Next (unset: 0.23.0's 6 px on the chevron's side, 10 px on the
  word's). Example app `/pager/companies`; Cypress `p8-p11.cy.ts`. Web only.
  Usage: `:root { --udc-pager-nav-px: 10px; }`.
- **P9: the paging toggle's icons** (TCKDFPFFP5). `chrome.pagingToggleIcons: { pages?, infinite? }`
  (type `UdcPagingToggleIcons`), any `ReactNode` before each label of the Pages · Infinite toggle;
  a key left out keeps `Rows3` / `Infinity`, `null` draws the label alone. Example app
  `/pager/companies?icons=design | none`. Web only.
  Usage: `<UdcDataView chrome={{ pagingToggleIcons: { pages: <Table className="size-4" /> } }} />`.
- **P10: `sortIndicator: "user"`** (TCKDFPFFP5), with core's `sort_indicator: user`. The unsorted
  ↕ on hover as under `"sorted"`; the sorted column's ↑ / ↓ at rest only while the sort is not the
  default (the host's `defaultSort`, else the view's `default_sort`), so a list in its default
  order marks no column at rest and the arrow shows on that header's hover; after a click on
  another column, or one that reverses the default, the column is marked. `aria-sort` in every
  mode. The table gets the default as the new web-only renderer prop `defaultSort` (a table
  mounted without it reads the view's `default_sort`). Example app `/sort-user/:collection`;
  Cypress `p8-p11.cy.ts`.
  Usage: `<UdcDataView sortIndicator="user" />`, or `sort_indicator: user` in the view.
- **P11: the search box's end inset** (TCKDFPFFP5). `--udc-search-inset-end`, the search input's
  end padding (unset 2rem, 0.23.0's `pr-8`); while the clear button shows the input keeps at least
  its 2rem. Web only.
  Usage: `:root { --udc-search-inset-end: 10px; }`.
- **P12: the kit's Sheet on a phone, its parts and the × of both** (TCK9T9HH2F). **Sheet:**
  `--udc-sheet-width-narrow` (the width under 640 px; unset 100%, 0.23.0's; `--udc-sheet-width`
  keeps its meaning and is still ignored there), `--udc-sheet-header-padding` (16 / 48 / 16 /
  20 px, mirrored under `dir="rtl"`), `--udc-sheet-header-border` (`none` drops the line),
  `--udc-sheet-header-gap` (0.25rem), `--udc-sheet-body-padding` (`1rem 1.25rem`),
  `--udc-sheet-title-size` (15px), `--udc-sheet-title-line-height`, `--udc-sheet-close-inset` (the
  × from the top and end, 18 px); hooks `data-part="sheet-title"` / `"sheet-description"`. **The ×
  of the Dialog and the Sheet:** `--udc-close-size` (1rem), `--udc-close-padding` (0.25rem; `0px`
  a bare icon), `--udc-close-opacity` (1; always 1 on hover and keyboard focus),
  `--udc-close-hover-bg` (`var(--hover)`; `transparent` for none); the focus ring stays. Cypress
  `dialog-sheet-phone.cy.ts`. Web only.
  Usage: `:root { --udc-sheet-width-narrow: 75%; --udc-sheet-header-padding: 24px; --udc-sheet-header-border: none; --udc-sheet-header-gap: 16px; --udc-sheet-body-padding: 0 24px 24px; --udc-sheet-title-size: 18px; --udc-sheet-title-line-height: 1; --udc-sheet-close-inset: 16px; --udc-close-padding: 0px; --udc-close-opacity: 0.7; --udc-close-hover-bg: transparent; }`.
- **P13: the planner's card, Day cell and group head** (TCKUYC2MJ5). **Card:**
  `--udc-planner-card-padding` (unset `.25rem 1.75rem .25rem .5rem`); `planner.cardMenuRoom:
  "full-height" | "title-line"` (default `"full-height"`, 0.23.0's): `"title-line"` puts the ⋯ at
  the card's top end (`--udc-planner-card-menu-top`, 0.25rem) and its room
  (`--udc-planner-card-menu-room`, 1.5rem) on the title's line only — the library's title or
  `renderCard`'s `udc-planner-card-title-line` — so the lines under it run the card's full width;
  root `data-card-menu`. **Day cell:** `--udc-planner-day-cell-padding` (`0.375rem 0.5rem`),
  `--udc-planner-day-cell-gap` (0.375rem). **Group head:** `--udc-planner-group-head-border` (the
  line under an open group's band; unset `none`), `--udc-planner-group-toggle-icon-size`
  (0.875rem). Example app `/planner?design=p7`; Cypress `planner-p7.cy.ts`. Web only.
  Usage: `planner={{ cardMenuRoom: "title-line" }}` and `:root { --udc-planner-card-padding: 6px 8px; --udc-planner-day-cell-padding: 8px; --udc-planner-day-cell-gap: 8px; --udc-planner-group-head-border: 1px solid var(--border); --udc-planner-group-toggle-icon-size: 1rem; }`.
- **P14: the kanban lane count's indent and the card menu** (TCKXU2XXFQ).
  `--udc-kanban-lane-count-indent`, an unfolded lane's count under its name (unset 2.125rem). The
  kit's `DropdownMenuContent` and `DropdownMenuSubContent` read `--udc-menu-min-width` (unset
  12rem, a sub menu 10rem) and `--udc-menu-radius` (unset `var(--radius)`, `rounded-lg`); their
  items' and sub triggers' corners are three quarters of the menu's (unset `rounded-md`), so every
  menu of the library — the card, row, column-header, planner and tree menus — follows. The panel
  is portalled to `<body>`, so a token on an ancestor of the trigger does not reach it: the kanban
  card menu's panel carries the class `udc-kanban-card-menu` and takes the new web-only host option
  `kanban.cardMenuClassName`, to scope the tokens to it. Example app
  `/udc/tickets?menuClass=…`; Cypress `p14-p15.cy.ts`. Web only.
  Usage: `kanban={{ cardMenuClassName: "design-card-menu" }}` with `.design-card-menu { --udc-menu-min-width: 128px; --udc-menu-radius: 8px; }` and `:root { --udc-kanban-lane-count-indent: 22px; }`.
- **P15: the FileDropzone's border width, gap and font size** (TCKXU2XXFQ).
  `--udc-file-dropzone-border-width` (unset 1.5px), `--udc-file-dropzone-gap` (the trigger's,
  0.25rem) and `--udc-file-dropzone-font-size` (13px). Cypress `p14-p15.cy.ts`. Web only.
  Usage: `:root { --udc-file-dropzone-border-width: 1px; --udc-file-dropzone-gap: 6px; --udc-file-dropzone-font-size: 12px; }`.
- **P16: a vertical Stepper step that holds its content** (TCK3QQ6353). `StepperStep.content?:
  ReactNode`: in a vertical stepper, drawn in the step's `<li>` after the trigger
  (`data-part="stepper-content"`), under the label and the description, its inline start the
  label's and as wide as the room beside the marker (`min-width: 0`), the rail running past it to
  the next marker; outside the trigger, so a done step that is a button (`onStepSelect`) does not
  wrap the content's own buttons and inputs. A horizontal stepper does not draw it (the host holds
  the step's content under the row, as before; the narrow container is unchanged). Tokens:
  `--udc-stepper-content-gap` (the content under the text, 0.5rem), `--udc-stepper-label-font-size`
  (13px), `--udc-stepper-done-label-weight` / `-current-label-weight` / `-upcoming-label-weight`
  (500 / 600 / 500), `--udc-stepper-step-gap` (the room under a vertical step, 1.25rem). Without
  `content` a stepper's markup and measures are 0.23.0's. Example app `/ui-kit`'s "Stepper: a step
  that holds its content"; Cypress `stepper-content.cy.ts`. Web only.
  Usage: `<Stepper orientation="vertical" current="upload" steps={[{ id: "upload", label: "Upload", content: <FileDropzone … /> }, …]} />` and `:root { --udc-stepper-label-font-size: 14px; --udc-stepper-done-label-weight: 600; }`.

### Upgrading from 0.23.0

Nothing to change, and nothing draws differently: with no new token, option or prop set, every
measure is 0.23.0's (the P tickets' Cypress specs and unit tests check the defaults). What a
0.23.0 host can still notice, none of it drawn:

- **New markup hooks**: the kit's `SheetTitle` / `SheetDescription` carry `data-part="sheet-title"`
  / `"sheet-description"` (P12), and the kanban card menu's panel the class `udc-kanban-card-menu`
  (P14). A host stylesheet that styles every `[data-part]` or a test that snapshots the markup sees
  them.
- **New keys in resolved objects**: `resolveChrome()` returns `pagingToggleIcons` (`{}` unset, P9)
  and `resolvePagerOptions()` `afterRows` (`"top"` unset, P1). A test that compares them whole
  sees the key.
- **Two new optional renderer props**, `defaultSort` (P10) and `selectControl` (P5): a host's own
  table or cards renderer receives them and may ignore them.
- **The kit's checkbox contract**: `UiCheckboxProps` gains the optional `indeterminate` and
  `aria-label` (P5). A host kit's `Checkbox` is handed `indeterminate` only under
  `selectControl="kit"`, while the box is mixed.

### The answer to vivex-crm-app (P1–P16)

Each request, what it became and where. "RN" is `@jsudc/react-native` 0.24.0.

| P | Answer | Version | Name as shipped |
|---|---|---|---|
| P1 | accepted: a third footer placement, for Infinite's line and the pager alike; the pager centred in the room left is an option of the pager | 0.24.0 | `chrome.footerPlacement: "after-rows"` (beside `"inline"` / `"pinned"`), `chrome.pager.afterRows: "top" \| "center"` (default `"top"`); `data-placement="after-rows"`, `[data-part="footer-room"]`. RN: accepted and ignored |
| P2 | different shape: not a "phone" option of the dialog but a token for the panel's distance from the window's sides, set to `0px` with the radius in the host's own media query; the stacked footer as asked, a prop of `DialogFooter` | 0.24.0 | `--udc-dialog-inset` (1rem); `DialogFooter` `stack="narrow" \| "always"` (unset: one row), `data-stack`. Web only |
| P3 | accepted | 0.24.0 | `--udc-dialog-title-line-height`, `--udc-dialog-header-gap` (0.25rem). Web only |
| P4 | accepted | 0.24.0 | `--udc-button-radius`, `--udc-button-border`, `--udc-button-border-hover`. Web only |
| P5 | accepted; the kit's Checkbox in the select column is an option, the browser's checkbox stays the default | 0.24.0 | `--udc-checkbox-radius`, the kit `Checkbox`'s `indeterminate`; `--udc-table-select-width` (40px); `UdcDataView` `selectControl: "native" \| "kit"` (default `"native"`). RN: `selectControl` accepted and ignored |
| P6 | accepted | 0.24.0 | the `DatePicker` / `DateRangePicker` trigger on `--udc-field-height`, `-font-size`, `-radius`, `-border`, `-shadow`, `-padding`; `icon?: ReactNode` (default `CalendarDays`, `null` none). Web only |
| P7 | different shape: a new value rather than a change to `"end-on-hover"`, whose 0.23.0 hosts would see their head reflow | 0.24.0 | `planner.unplacedFoldButton: "end-overlay"`, `--udc-planner-unplaced-fold-top` (unset: centred), `data-fold-overlay`. RN: accepted and ignored |
| P8 | accepted | 0.24.0 | `--udc-pager-nav-px` (unset: 6 px chevron side, 10 px word side). Web only |
| P9 | accepted | 0.24.0 | `chrome.pagingToggleIcons: { pages?, infinite? }` (`UdcPagingToggleIcons`; a key left out keeps `Rows3` / `Infinity`, `null` the label alone). RN: accepted and ignored |
| P10 | different name: not `"none"`, which reads as "never"; `"user"` marks a sort the user chose and not the view's default | 0.24.0 | `sortIndicator: "user"`, view `sort_indicator: user` (core `SORT_INDICATOR_MODES`); the renderer prop `defaultSort`. RN: parses, the native header keeps its arrow |
| P11 | accepted | 0.24.0 | `--udc-search-inset-end` (2rem; at least 2rem while the clear button shows). Web only |
| P12 | accepted, the sheet's phone width in a different shape: `--udc-sheet-width` keeps its 0.23.0 meaning (ignored under 640 px) and a new token sets the width there, so a host that sets the width today does not get a narrow sheet on a phone | 0.24.0 | `--udc-sheet-width-narrow` (100%), `--udc-sheet-header-padding`, `-header-border`, `-header-gap`, `-body-padding`, `-title-size`, `-title-line-height`, `-close-inset`; the × of the dialog and the sheet `--udc-close-size`, `-padding`, `-opacity`, `-hover-bg`; `data-part="sheet-title"` / `"sheet-description"`. Web only |
| P13 | accepted, and the ⋯'s room on the title's line only as an option, so the lines under the title run the card's full width | 0.24.0 | `--udc-planner-card-padding`; `planner.cardMenuRoom: "full-height" \| "title-line"` (default `"full-height"`), `--udc-planner-card-menu-top`, `--udc-planner-card-menu-room`, `udc-planner-card-title-line`; `--udc-planner-day-cell-padding`, `--udc-planner-day-cell-gap`; `--udc-planner-group-head-border`, `--udc-planner-group-toggle-icon-size`. RN: accepted and ignored |
| P14 | accepted, the card menu through the kit's menu tokens: the menu is portalled to `<body>`, so they are scoped with a class on the card menu's panel, not on the board | 0.24.0 | `--udc-kanban-lane-count-indent` (2.125rem); `--udc-menu-min-width` (12rem), `--udc-menu-radius` (every menu of the library); `kanban.cardMenuClassName`, the class `udc-kanban-card-menu`. RN: `kanban.cardMenuClassName` accepted and ignored |
| P15 | accepted | 0.24.0 | `--udc-file-dropzone-border-width` (1.5px), `--udc-file-dropzone-gap` (0.25rem), `--udc-file-dropzone-font-size` (13px). Web only |
| P16 | accepted for a vertical stepper; a horizontal stepper does not draw the content (the host holds it under the row, as before) | 0.24.0 | `StepperStep.content`, `data-part="stepper-content"`; `--udc-stepper-content-gap`, `--udc-stepper-label-font-size`, `--udc-stepper-done-label-weight`, `--udc-stepper-current-label-weight`, `--udc-stepper-upcoming-label-weight`, `--udc-stepper-step-gap`. Web only |
| N13 | withdrawn by vivex-crm-app: no client-side `matrix` renderer. Vivex pivots on the server (one row per device type, a field per column) and draws it with `chrome="bare"` (N12) and `cell_color` (N10), both in since 0.22.0 | — | — |

Not planned: none.

## [0.23.0] - 2026-12-20

The O series for vivex-crm-app (O1–O8, its design prototype compared with the stage on 0.22.0),
ordered by O number. **Additive: every new option, prop, token and export is optional, and a
0.22.0 view draws as before** — each token falls back to exactly 0.22.0's value and each option's
default is 0.22.0's behaviour — with one difference under Changed (O1: the toolbar's empty filter
group is no longer drawn, and the host slots are never wider than the row). What React Native
does for each item is in its CHANGELOG.

### Added

- **O2: `chrome.footerPlacement` and `height="fit"`** (TCK75MTN95). `chrome.footerPlacement:
  "inline" | "pinned"` (default `"inline"`, 0.22.0's): `"pinned"` draws Infinite's last line
  ("All N rows loaded", "Loading more…", the host's `renderCount`) as a bar under the scroller,
  where the pager of `pages` mode stands, with the pager's box (its top line, `bg-surface`, its
  2.75rem row): the rows scroll above it and it is in view without scrolling. While a next page is
  to come and none loads, the bar is empty at its height, so it never jumps. The table and the
  cards share it; the sentinel stays in the scroller; `footer: false` still draws none. The line
  carries `data-part="infinite-footer"` and `data-placement="inline" | "pinned"`. `height="fit"`
  (`DataViewHeight` gains `"fit"`): the view is as tall as what it shows and at most as tall as
  `"fill"` would make it — few rows, the card ends under its footer; many, the same frame as
  `"fill"`, the rows scrolling inside with the row window and Infinite loading in that scroller.
  `maxRows` is ignored; the renderers that need a height (kanban, calendar, planner, map, chart,
  tree, Doc / Source) keep `"fill"`. Neither set: the markup and classes are 0.22.0's. Example app
  `/footer-fit/companies`, Cypress `footer-fit.cy.ts`.
  Usage: `<UdcDataView chrome={{ footerPlacement: "pinned" }} height="fit" />` in a flex column or a box of a set height.
- **O3 + O5: the pager's, the footer bar's and the blank cell's tokens** (TCKEN53K5Q). The pager
  reads `--udc-pager-fg` (range and status; unset `--muted-foreground`), `--udc-pager-nav-fg`
  (Previous / Next and First / Last; unset the ghost button's colour), `--udc-pager-icon-size`
  (their chevrons; 1rem), `--udc-pager-nav-gap` (chevron ↔ word; 0.25rem), `--udc-pager-gap`
  (between page buttons; 0.125rem), `--udc-pager-radius` (its buttons' corners; the kit's
  `rounded-md`), `--udc-pager-current-border` and `--udc-pager-current-shadow` (the outlined
  current page; the outline button's line and `shadow-xs`). The footer bar — the pager and
  Infinite's last line, inline or pinned (O2) — reads `--udc-footer-height`, `--udc-footer-padding`
  and `--udc-footer-fg` (Infinite's line). A blank cell's "—" reads `--udc-cell-empty-color`
  (unset `--muted-foreground` at 50%), in every table cell, sparkline, heading glyph and a card's
  metric. The kit's `Segmented` reads `--udc-segmented-gap` (between options; 0.125rem) and
  `--udc-segmented-item-gap` (icon ↔ label; 0.375rem). Each falls back to 0.22.0's value and is
  applied as a class on the kit's `Button`, so a host kit follows; nothing changes until one is
  set. README "Pager and footer tokens"; Cypress `pager-tokens.cy.ts`. Web only.
  Usage: `:root { --udc-pager-fg: var(--foreground); --udc-pager-icon-size: 0.75rem; --udc-pager-nav-gap: 0.375rem; --udc-pager-gap: 0.25rem; --udc-pager-radius: 0.5rem; --udc-pager-current-shadow: 0 1px 2px rgb(0 0 0 / 5%); --udc-footer-height: 45px; --udc-footer-padding: 0.5rem 0.75rem; --udc-footer-fg: var(--foreground); --udc-cell-empty-color: #6a7282; }`.
- **O4: a design's form dialog through the kit's tokens** (TCK3YK7KTE). `DialogContent`,
  `DialogBody` and `DialogFooter` of `@jsudc/react/ui` read `--udc-dialog-width` (unset 28rem),
  `-radius`, `-padding`, `-gap`, `-shadow`, `-overlay`, `-title-size`, `-title-weight`,
  `-description-size`, `-footer-bg`, `-footer-border`, `-footer-inset` and `-close-inset`; the
  fields (`Input`, `NativeSelect`, `inputClass`, the `Select` trigger) read `--udc-field-height`,
  `-font-size`, `-radius`, `-border`, `-shadow` and `-padding`; every `Button` size with text
  reads `--udc-button-font-size`. Each falls back to 0.22.0's value, so nothing changes until one
  is set: the schema editor's field form measures as before to the pixel. New: `Button`
  `size="lg"` (36 px, padding 8 / 16), a `Label` (12 px, `--udc-label-weight`, `required` draws a
  `*` in `--udc-required-color`), `DialogContent`'s `overlayClassName`, and `data-part` hooks on
  the dialog's parts. The schema editor's field labels are the kit's `Label` (same measures). The
  toolbar's search keeps its own tokens over the field ones. Example app `/ui-kit` ("New user"),
  Cypress `dialog-tokens.cy.ts`. Web only.
  Usage: `.design-dialog { --udc-dialog-width: 512px; --udc-dialog-radius: 10px; --udc-dialog-padding: 24px; --udc-field-height: 36px; --udc-field-radius: 8px; }` and `<DialogContent className="design-dialog" title="New user" description="…">…<Label htmlFor="name" required>Name</Label><Input id="name" />…<Button size="lg">Create</Button></DialogContent>`.
- **O6: the lanes board at phone width as a grid** (TCKTY6KKN7). `kanbanLanes.lanesNarrow:
  "grid" | "picker"` (YAML twin `kanban_options.lanes.narrow`; the host's prop goes first; default
  `"picker"`, 0.22.0's). With `"grid"` a container narrower than 640px draws the wide board's grid
  of lanes × columns — every lane, no lane picker, no `data-layout="phone"` — scrolling sideways
  and down inside `kanban-scroll`, the column heads on top and the lane heads at the left;
  `--udc-kanban-lane-head-w` (136px) and the bucket track (`width_px`,
  `--udc-kanban-bucket-track`, else `minmax(14rem, 1fr)` at its minimum) as on the desktop, and
  the folds, the fold-all corner, "+ Add bucket" and "Move to…" with them. `"picker"` or not set:
  0.22.0's phone layout, unchanged. Example app `/udc/tickets?lanesNarrow=grid`, Cypress
  `kanban-lanes-narrow.cy.ts`. React Native ignores it, as it ignores lanes.
  Usage: `<UdcDataView kanbanLanes={{ lanesNarrow: "grid" }} />`, or `kanban_options: { lanes: { narrow: grid } }` in the view.
- **O7: the planner's Week as a design measures it** (TCKJ2WMDM6). Tokens, each unset by default
  (0.22.0's look): `--udc-planner-row-min-height` (a Week row's least height, its 1px line
  included; unset its lines') and `--udc-planner-row-padding` (above the first line of bars and
  under the last; 0) — the lines stay `--udc-planner-line-height` each and start at the top, so
  one line of 28px bars sits at the top of a 72px row and more lines grow the row;
  `--udc-planner-row-head-align` (`center`, or `start` for the name block at the top) and
  `--udc-planner-row-head-padding` (`0 0.75rem`); `--udc-planner-bar-inset` (0.125rem: a bar's
  free space on either side within its days); `--udc-planner-unplaced-head-height` (2.5rem) and
  `--udc-planner-unplaced-head-border` (`1px solid var(--border)`; `none` removes it);
  `--udc-planner-head-day-height` (a Week day head's height; its content's, at least 1.5rem).
  Options of `planner`: `barEdge: "border" | "inside"` (default `"border"`; `"inside"` draws the
  priority edge as a 3px stripe inside the bar's border, `data-bar-edge="inside"` on the root);
  `unplacedFoldButton: "start" | "end-on-hover"` (default `"start"`; `"end-on-hover"` puts the
  fold button at the head's end, shown on hover and focus, always on a device that does not hover
  and while folded); `cornerToday` (default `true`; `false` draws no "Today", `handle.today()`
  stays); `cornerFold: "always" | "on-hover"` (default `"always"`). The Unassigned label's type
  and the sentence under it are the host's through `renderUnplacedHead`. Drag, the resize handles
  and keyboard moves work with the inset and the inner edge. Example app `/planner?design=o7`,
  Cypress `planner-o7.cy.ts`. Web only.
  Usage: `:root { --udc-planner-row-min-height: 72px; --udc-planner-row-padding: 8px; --udc-planner-row-head-align: start; --udc-planner-row-head-padding: 12px; --udc-planner-bar-inset: 5px; --udc-planner-unplaced-head-height: 60px; --udc-planner-unplaced-head-border: none; --udc-planner-head-day-height: 32px; }` and `planner={{ barEdge: "inside", unplacedFoldButton: "end-on-hover", cornerToday: false, cornerFold: "on-hover" }}`.
- **O8: the Day's column on a phone** (TCKJ2WMDM6). The Day's one column is
  `max(--udc-planner-day-column-min, the visible width less the row heads)`;
  `--udc-planner-day-column-min` is 16rem unset (0.22.0's), and `0px` makes the column exactly the
  width beside the row heads, so a 390px screen scrolls nothing sideways. Give it a unit (`0px`,
  not `0`: a bare `0` is no length inside `max()` and the declaration is dropped). A Day range
  keeps `--udc-planner-day-column-width`. Web only.
  Usage: `@media (max-width: 40rem) { :root { --udc-planner-day-column-min: 0px; } }`.

### Changed

- **O1: the toolbar at narrow widths** (TCK35NTT3Q). The groups after the search share one
  wrapping row, a group going to the next row only when it does not fit beside the previous one.
  Two changes from 0.22.0. First, `[data-part="toolbar-filters"]` is not drawn when it would hold
  nothing (chips and filter builder off, or a view with neither); the empty group cost the row
  one gap, 8 px. A host stylesheet or test that queries it then finds no element. Second, the
  host slots (`toolbar-start`, `toolbar-after-search`, `toolbar-before-paging`, `toolbar-end`) are
  `flex: 0 1 auto`, `min-width: 0` and `max-width: 100%`: as wide as their content and never wider
  than the row, so a long label no longer pushes the toolbar past the page's edge. At 1440 px,
  and for a toolbar inside the frame, every group stands where it did in 0.22.0. The README's
  "How the toolbar wraps" says which slot contents make a slot wide: content whose max-content
  width is more than it draws, such as an `<input>` with no width or a truncating label. With a
  plain button, 0.22.0 already gave two rows at 390 px and one in a 720 px pane. Example app
  `/toolbar-wrap/companies`, Cypress `toolbar-wrap.cy.ts`. Web only; React Native's toolbar is
  its own.

### The answer to vivex-crm-app (O1–O8)

Each request, what it became and where. "RN" is `@jsudc/react-native` 0.23.0.

| O | Answer | Version | Name as shipped |
|---|---|---|---|
| O1 | accepted, as reproduced: jsudc gives `toolbar-after-search` no fixed share of the row — a slot is as wide as its content's max-content width. With Vivex's setup a plain 70 px Filter button after the search already gave one row in a 720 px pane on 0.22.0; the slot took the rest of the row (416 = 720 − 288 − 2 × 8) only because its content was wider at max-content than it drew (an `<input>` with no width, a truncating label, a box laid out but hidden). What jsudc changed: no empty `toolbar-filters` group (8 px back: a 620 px pane holds one row), and host slots never wider than the row | 0.23.0 | `toolbar-start`, `toolbar-after-search`, `toolbar-before-paging`, `toolbar-end`: `flex: 0 1 auto; min-width: 0; max-width: 100%`; `toolbar-filters` drawn only with chips or the Filter button; README "How the toolbar wraps". RN: its own toolbar |
| O2 | different shape: Infinite's line as a bar under the list is `chrome.footerPlacement: "pinned"`; a frame that ends under its rows is `height="fit"`, not `chrome.pagesHeight` (it works in both paging modes) | 0.23.0 | `chrome.footerPlacement: "inline" \| "pinned"` (default `"inline"`), `height: "fill" \| "content" \| "fit"` (default `"fill"`); `data-placement`, `data-height="fit"`. RN: accepted and ignored |
| O3 | accepted | 0.23.0 | `--udc-pager-fg`, `--udc-pager-nav-fg`, `--udc-pager-icon-size`, `--udc-pager-nav-gap`, `--udc-pager-gap`, `--udc-pager-radius`, `--udc-pager-current-border`, `--udc-pager-current-shadow`, `--udc-footer-height`, `--udc-footer-padding`, `--udc-footer-fg`. Web only |
| O4 | different shape: `@jsudc/react` has no collection form dialog; the measured dialog is the kit of `@jsudc/react/ui` composed by the app. The kit's `Dialog`, fields and `Button` read tokens; `description` already existed on `DialogContent`; `Checkbox` was already exported; the width is the app's `className` or `--udc-dialog-width`; the label and its `*` are the app's markup, now with the kit's `Label` (`required`) if it wants one | 0.23.0 | `--udc-dialog-*` (13), `--udc-field-*` (6), `--udc-button-font-size`, `--udc-label-weight`, `--udc-required-color`; `Button size="lg"`, `Label`, `DialogContent` `overlayClassName`. Web only |
| O5 | accepted | 0.23.0 | `--udc-cell-empty-color` (unset `--muted-foreground` at 50%). Web only |
| O6 | accepted | 0.23.0 | `kanbanLanes.lanesNarrow: "grid" \| "picker"` (default `"picker"`), view `kanban_options.lanes.narrow` (core). RN: ignored |
| O7 | accepted | 0.23.0 | `--udc-planner-row-min-height`, `--udc-planner-row-padding`, `--udc-planner-row-head-align`, `--udc-planner-row-head-padding`, `--udc-planner-bar-inset`, `--udc-planner-unplaced-head-height`, `--udc-planner-unplaced-head-border`, `--udc-planner-head-day-height`; `planner.barEdge`, `planner.unplacedFoldButton`, `planner.cornerToday`, `planner.cornerFold`. Web only |
| O8 | accepted | 0.23.0 | `--udc-planner-day-column-min` (16rem; `0px` = the width beside the row heads). Web only |

The five confirmations asked with the O series:

1. **The Segmented's tokens** — true: the `--udc-segmented-*` tokens exist since 0.21.0 (`-bg`,
   `-border`, `-border-width`, `-radius`, `-fg`, `-weight`, `-item-height`, `-item-px`,
   `-item-radius`, `-on-bg`, `-on-fg`, `-on-shadow`, `-on-weight`). The icon–label gap and the gap
   between options were fixed in 0.22.0; they are tokens from 0.23.0 (O3's ticket):
   `--udc-segmented-item-gap` and `--udc-segmented-gap`.
2. **`chrome.count: false` switches off only the toolbar's count**, the footer keeps its line —
   true (the footer is `chrome.footer`).
3. **The planner's "no unplaced items" sentence** is `APP.PLANNER_UNPLACED_EMPTY`, overridden
   through `<UdcI18nProvider messages>` — true.
4. **A planner group head's ground** is `--udc-planner-group-head-bg` — true.
5. **`height="content"` without `maxRows`** puts every loaded row in the page's flow — true.

Not planned: none.

## [0.22.0] - 2026-12-19

The N series for vivex-crm-app (N1–N13, the design of 18 Dec 2026: the list pages' pager, the
client and location pages, the floating panels), ordered by N number. N1–N12 are in; N13 (a
`matrix` renderer) is not in this release: its design is chosen first (the answer at the end of
this entry says how the same table is drawn with 0.22.0 alone). **Additive: every new option,
prop, token and export is optional, and a 0.21.0 view draws as before**, with the differences
under Changed (the pager's numbers are the kit's `Button` and the current page takes no click, the
footer wraps rather than run off the edge, a floating panel's shadow is one `box-shadow`) and one
type-level case (`DataViewHostCount.mode`). What React Native does for each item is in its
CHANGELOG.

### Added

- **N1: the pager on a narrow box** (TCKXT9DRJU). The pager measures its own width (a
  `ResizeObserver` on the `nav`, as `hide_below` measures the pane) and below
  `chrome.pager.compactBelow` (default `"40rem"`; px, `"<n>px"`, `"<n>rem"`, `false` / `0` for
  never) it is compact, `data-compact` on the `nav`: the footer wraps, the range on the first line
  and the pages on the second; Previous / Next are the chevron alone with their tooltip back;
  First / Last and "Page N of M" are left out; the window is first, last and the current page's
  neighbours whatever `window.all` says. `PAGER_COMPACT_BELOW` (headless) is the default.
  Usage: `chrome={{ pager: { compactBelow: "40rem" } }}` (the default: nothing to write; `false` never compacts).
- **N2–N5: `chrome.pager`, the pager's options** (vivex-crm-app's design of 18 Dec 2026,
  TCKTU3722T). One object on `UdcDataViewChrome` (`UdcPagerOptions`), resolved by
  `resolveChrome` (`.pager`, `resolvePagerOptions`) and handed to the pager of the table and the
  cards through `DataViewPagerContext` (`useDataViewPagerOptions`, also in headless); `Pager`
  takes the same object as its `options` prop. Every option left out keeps the 0.21 pager.
  `current: "outline"` draws the current page as the kit's outline `Button`, the others ghost
  (N2); `ends: false` leaves First / Last out and `navLabels: true` draws "‹ Previous" /
  "Next ›" with no tooltip, the word in `data-part="pager-nav-label"` (N3); `perPage: false`
  drops the "·" and "N per page", also after a host's `renderCount`, and `status: false` drops
  "Page N of M", the page numbers then standing at the right (N4); `window: { all, radius }`
  shows every page while there are at most `all` (N5). New strings `APP.PAGE_PREV_SHORT` /
  `APP.PAGE_NEXT_SHORT` ("Previous" / "Next"; the accessible names stay "Previous page" / "Next
  page"). The kit contract's `UiButtonProps` gains `aria-current` and `aria-disabled`: a host kit
  should pass them to its button. Every test id is unchanged.
  Usage: `chrome={{ pager: { current: "outline", ends: false, navLabels: true, perPage: false, status: false, window: { all: 7 } } }}`. There is no `size` option: the kit's `sm` button is 28 px, which is the design's `xs` and 0.21's pager, so `sm` and `xs` would draw the same.
- `pageWindow(page, pages, radius | { all, radius })`: the old `(page, pages, radius)` call is
  unchanged.
- **N6: a page size for pages mode** (TCKJ37NKWT). `pagesPageSize` on `UdcDataView` and on the
  headless model (`DataViewModelProps`): the rows on a page in pages mode only. Pages:
  `pagesPageSize` → the view's `page_size_pages` → `pageSize` → `page_size_default` → 50;
  infinite: `pageSize` → `page_size_default` → 50, unchanged, so `pageSize` alone keeps its 0.21
  meaning for both modes. A switch of mode lands on page 1 and loads at the new mode's size (the
  list's query key carries `limit`); a new `pagesPageSize` goes back to page 1 as a new
  `pageSize` does. A cursor-only source (always infinite) never reads it.
  Usage: `<UdcDataView pagesPageSize={10} pageSize={50} />`, or `page_size_pages: 10` in the view.
- `DataViewHostCount.mode` (`"pages" | "infinite"`): what `onCount` and `renderCount` hear now
  carries the paging mode in force, and `onCount` is called again on a switch. A host that kept
  its own copy of the mode (reading the stored `udc:paging:<collection>` choice) can drop it.
- **N7: the tooltip's tokens** (vivex-crm-app's design of 18 Dec 2026, TCKMCX5R5X). The default
  kit's `Tip` reads `--udc-tooltip-bg` / `-fg` / `-border` / `-shadow` / `-padding` /
  `-font-size` / `-line-height` / `-font-weight` / `-radius`, each with 0.21's inverted chip as
  the fallback, and carries `data-part="tooltip"`. The line is a 1 px outline drawn inside the
  box, so the box keeps its size. No sheet of the library declares them (`styles.scoped.css`
  included), so a host's `:root` / `.dark` reach the portalled tooltip. `Tip` takes
  `sideOffset` (px from the trigger) and `TooltipProvider` takes `sideOffset` for every `Tip`
  under it, the library's own included; unset, 6 as before.
  Usage: `:root { --udc-tooltip-bg: var(--surface-raised); --udc-tooltip-fg: var(--foreground); --udc-tooltip-border: var(--border); --udc-tooltip-padding: 0.375rem 0.75rem; }` and `<TooltipProvider sideOffset={4}>`.
- **N8: the floating panels' tokens** (vivex-crm-app's design of 18 Dec 2026, TCKXMH52JD).
  `--udc-float-border` (the panel's edge, every separator and inner line in it),
  `--udc-float-hover` (a highlighted item, an open sub trigger), `--udc-float-selected` (a picked
  fill), `--udc-menu-shadow` (the dropdown menu and its sub menus) and `--udc-popover-shadow`
  (popover, hover card, select, the lookup combobox's list), each falling back to the page's
  token or the component's 0.21 shadow. Every floating content element carries the class
  `udc-float` beside `udc-scope`; tokens.css re-points `--border` / `--hover` / `--selected`
  for its subtree, so a `Command` in a `Popover`, the kit's buttons and inputs in the filter
  builder and a host's own content follow the panel, while a table row, the toolbar, the cards
  and a `Command` on the page keep the page's. No sheet declares the tokens (`styles.scoped.css`
  included): a host's `:root` / `.dark` reach the portalled panel. The workaround on Radix's
  `[data-radix-popper-content-wrapper]` is no longer needed.
  Usage: `.dark { --udc-float-border: #374151; --udc-float-hover: #374151; --udc-menu-shadow: 0 8px 20px -6px rgb(0 0 0 / 48%), 0 0 16px -4px rgb(0 0 0 / 32%); }`.
- **N9: the search box's icon tokens** (TCKMCX5R5X). `--udc-search-icon-size` (the magnifier's
  width and height, unset `1rem`) and `--udc-search-icon-inset` (its left offset, unset
  `0.625rem`), with `--udc-search-inset` for the text after it; the icon carries
  `data-part="toolbar-search-icon"`. The clear button does not move.
  Usage: `:root { --udc-search-icon-size: 0.75rem; --udc-search-icon-inset: 0.5rem; --udc-search-inset: 1.625rem; }`.
- **N10: a column's `cell_color` in the table** (vivex-crm-app's design, TCKWEWCDNM). The first
  matching rule's tone goes on the `<td>` itself, edge to edge (its padding included), drawn with
  the classes of a column's `bg` / `color` (`color: info` / `accent` bring the medium weight, as
  on a column). Most specific wins, `color` and `bg` each on its own: `cell_color` over the
  column's `color` / `bg`, over `row_color`. A selected or active row draws the selection over
  it, as over a column's `bg`; on hover it keeps its tint, as a column's `bg` does. The tinted
  `<td>` carries `data-cell-tone` (the `bg` tone, else the `color` tone). Resolved from the row's
  data on every render (pinned columns, the editing cell, windowed rows). New in headless:
  `resolveTone` (the matching `resolveRowColor` now calls) and `resolveCellTone`. `liveView`
  drops a `cell_color` on a deleted field. The cards and the other renderers do not draw it.
  Usage: `columns: [{ field: normal, cell_color: { field: normal_own, rules: [{ value: true, bg: info, color: info }] } }]` in the view.
- **N11: a list as tall as its rows** (TCKKMQ3RXY). `height?: "fill" | "content"` and
  `maxRows?: number` on `UdcDataView` and the headless model (`DataViewModelProps`). `"fill"`
  (default) is the 0.21 layout. `"content"`: the view takes no height from its parent — its
  header, toolbar (wrapping makes it taller), pills and bulk bar, then the table's header row,
  rows and footer, no blank space under the last row — for a list inside a page that scrolls as
  a whole. `maxRows` caps the table's scroller at its header row plus that many rows as drawn
  (`max-height`, a horizontal scrollbar that takes room included); past it the rows scroll
  inside, and the row window and Infinite's sentinel work in that box. Without `maxRows` every
  loaded row is in the page's flow: the row window is off and Infinite loads as the page scrolls
  (the sentinel's root is the viewport). The skeleton is `min(maxRows, page size, 12)` rows. The
  cards flow at their natural height; the kanban, calendar, planner, map, chart, tree and the
  Doc / Source pages get a box of `--udc-data-view-fill-height` (default `30rem`). New on the
  renderer contract: `RendererEntry.contentHeight` (the table's and the cards' entries say
  `true`) and `RendererProps.height` / `maxRows`, passed only to such a renderer.
  `TableRenderer` and `CardRenderer` take `height` (the table also `maxRows`) directly; the
  root carries `data-height`, the table's scroller `data-max-rows`. Headless:
  `DataViewHeight`, `resolveMaxRows`, `contentMaxHeight`, `contentSkeletonRows`.
  `useInfiniteSentinel` takes `null` for its root (the viewport).
  Usage: `<UdcDataView height="content" maxRows={10} />`.
- **N12: `chrome="bare"`, a collection's table flowing in the page** (TCKH7PWMQ5). A third
  preset, `chrome="bare"` / `chrome={{ preset: "bare", … }}`: everything `embedded` switches off,
  plus the toolbar (`toolbar: false`), the bulk bar (`bulkBar: false`) and the new
  **`footer`** flag (`false`). `footer?: boolean` is a flag of its own (`true` in `full` and
  `embedded`): `false` draws no pager in `pages` mode and no Infinite last line ("All N rows
  loaded", "Loading more…") in the table and the cards, in any preset; Infinite still loads as the
  list scrolls. Under `bare` the web view is as tall as its rows whatever `height` / `maxRows` say
  (`"content"`, no cap), loads one page in Infinite mode (`pageSize`, else `page_size_default`;
  `pagingMode` and `pagesPageSize` are not read) and never asks for another: its renderer sees
  `hasNextPage: false`. `onCount` still hears the list's `total` and `loaded`. Selection is off
  unless the host passes `selectable` or `bulkBar: true` (the view's selection and bulk bar then
  come back). Columns, host cells, `onRowActivate`, `row_link`, row actions, live updates and the
  empty / loading / error states are unchanged. `resolveChrome` returns `preset` (`"full"` for
  none or an unknown one) and `footer`; `RendererProps.footer`, `TableRendererProps.footer` and
  `CardRendererProps.footer` are new (passed only as `false`). React Native treats `bare` as
  `embedded` with no toolbar.
  Usage: `<UdcDataView chrome="bare" pageSize={10} onRowActivate={open} />`.

### Changed

- The pager's page numbers are the kit's `Button` (`size="sm"`, 28 px as before; the current
  page `primary`, the others `ghost` with the foreground colour), and a gap is lucide's
  `Ellipsis` icon (`aria-hidden`, `data-part="pager-gap"`) in a 28 px box rather than the text
  "…". A host kit's `Button` now draws them.
- **The current page no longer fires `onPage`.** It keeps `aria-current="page"` and its place in
  the reading order, but is `aria-disabled` and takes no click (0.21 called `onPage` with the
  page already shown).
- **N6: `DataViewHostCount` has a required `mode`.** Code that reads the object's fields is not
  affected; a test that compares a whole `onCount` object with `toEqual`, or TypeScript that
  builds one by hand, adds `mode: "pages" | "infinite"`.
- **N7: `TooltipProvider` is a jsudc component** (Radix's provider inside a context that carries
  `sideOffset`), no longer Radix's `Provider` re-exported. It takes every prop it took; the kit
  contract's type is unchanged.
- **N8: a floating panel's shadow is a plain `box-shadow`** reading `--udc-menu-shadow` /
  `--udc-popover-shadow`, where 0.21 composed Tailwind's `shadow-lg` + `shadow-black/5`. Unset, it
  paints what 0.21 painted, in light and dark; a `ring-*` class a host passes in a panel's
  `className` no longer combines with the shadow.
- **N12: a table in the page's flow** (`height="content"` with no `maxRows`, and `chrome="bare"`)
  has no vertical scroller: its scroller is `overflow-x: auto; overflow-y: hidden` (a wide table
  still scrolls sideways in its own box) and carries `data-flow="page"`, and its header row is no
  longer `position: sticky` (there was nothing to stick to: the scroller never scrolled
  vertically). With `maxRows` or under `"fill"` nothing changes.

### Fixed

- **The pager ran off the right edge on a phone** (0.21.0; vivex-crm-app at 390 px: the range
  squeezed into four lines, the last page, Next, Last and "Page 4 of 8" out of reach). Besides
  the compact layout, the footer is no longer a fixed `h-11` row: it is at least 2.75rem high and
  wraps (`flex-wrap`, the page numbers too) rather than overflow at any width, so one row as
  before wherever it fits.

### The answer to vivex-crm-app (N1–N13)

Each request of 19 Dec 2026, what it became and where. "RN" is `@jsudc/react-native` 0.22.0.

| N | Answer | Version | Name as shipped |
|---|---|---|---|
| N1 | accepted; measured on the pager's own box, not the window; below it First / Last and "Page N of M" are left out | 0.22.0 | `chrome.pager.compactBelow` (default `"40rem"`; px, `"<n>px"`, `"<n>rem"`; `false` / `0` never), `data-compact` on the `nav`, `PAGER_COMPACT_BELOW`. RN: ignored |
| N2 | accepted; different shape for the size: there is no `size` option (the kit's `sm` is already the design's 28 px) | 0.22.0 | `chrome.pager.current: "filled" \| "outline"` (default `"filled"`); the numbers are the kit's `Button`; the gap `data-part="pager-gap"`; the current page takes no click. RN: ignored |
| N3 | accepted; the word is "Previous" / "Next" (`APP.PAGE_PREV_SHORT` / `APP.PAGE_NEXT_SHORT`), the accessible names stay "Previous page" / "Next page" | 0.22.0 | `chrome.pager.ends` (default `true`), `navLabels` (default `false`), `data-part="pager-nav-label"`. RN: `ends` honoured |
| N4 | accepted | 0.22.0 | `chrome.pager.perPage`, `status` (default `true` both). RN: `status` honoured, `perPage` nothing to hide |
| N5 | accepted; a gap of exactly one page still shows that page (page 4 of 8 reads `1 2 3 4 5 … 8`) | 0.22.0 | `chrome.pager.window: { all, radius }` (defaults `0`, `1`); `pageWindow(page, pages, radius \| { all, radius })`. RN: honoured |
| N6 | accepted | 0.22.0 | `pagesPageSize` (prop), `page_size_pages` (view, core); `DataViewHostCount.mode`. RN: honoured |
| N7 | accepted; the offset is a prop of `TooltipProvider` and `Tip`, not a CSS variable | 0.22.0 | `--udc-tooltip-bg`, `-fg`, `-border`, `-shadow`, `-padding`, `-font-size`, `-line-height`, `-font-weight`, `-radius`; `Tip` / `TooltipProvider` `sideOffset` (default 6); `data-part="tooltip"`. Web only |
| N8 | accepted | 0.22.0 | `--udc-float-border`, `--udc-float-hover`, `--udc-float-selected`, `--udc-menu-shadow`, `--udc-popover-shadow`; the class `udc-float`. Web only |
| N9 | accepted | 0.22.0 | `--udc-search-icon-size` (`1rem`), `--udc-search-icon-inset` (`0.625rem`); `data-part="toolbar-search-icon"`. Web only |
| N10 | accepted as `cell_color` on a column (the shape of `row_color`), not a `cellAttrs` callback | 0.22.0 | column `cell_color: { apply?, field, rules }` (core, `CellColorConfig`); `data-cell-tone`; `resolveTone`, `resolveCellTone`. RN: drawn in the table |
| N11 | accepted; without `maxRows` the row window is off (past about 200 rows, give a `maxRows`) | 0.22.0 | `height: "fill" \| "content"` (default `"fill"`), `maxRows`; `--udc-data-view-fill-height` (`30rem`) for the renderers that need a height. RN: ignored |
| N12 | accepted; plus a `footer` flag of its own in every preset | 0.22.0 | `chrome="bare"`, `chrome.footer`. One load of `pageSize`, no pager, no selection unless asked. RN: `embedded` with no toolbar |
| N13 | not in 0.22.0: the design is chosen first (TCKWQM2YQU). Already possible from 0.22.0 if the server pivots: one row per device type with `critical`, `high`, `normal` and `critical_own`, … fields, drawn with `chrome="bare"` (N12) and `cell_color` (N10) | — | — |

Not planned: none.

## [0.21.0] - 2026-12-18

The M series for Vivex CRM (M1–M15, design round 3: the ticket page, the Support Kanban card, the
registry lists, QR labels, the Work orders planner), all of it in, ordered by M number; the request
has no M4 and no M7. **Everything in this release is additive: every new option, prop, token,
component and export is optional, and no 0.20.0 host needs a change.** Without them the views draw
as in 0.20.0, with the few differences under Changed (a planner narrower than 768 px, touch drag on
the planner, one chart read-out, Ctrl+Home / Ctrl+End in `Command`). TypeScript code that writes
core's parsed types by hand is named in `@jsudc/core`'s entry. What React Native does for each
item is in its CHANGELOG; the answer to each request is at the end of this entry.

### Added

- **M1: a kanban card menu supplied by the host, on both boards** (Vivex CRM, TCKMTP6H3W):
  `kanban.cardMenu(row, ctx)` returns the content of a menu on every card — the host's
  `DropdownMenuItem`s, submenus and radio groups — on the plain board and the lanes board. The
  kanban keeps the trigger (`kanban-card-menu`, `data-part="card-menu-trigger"`, revealed on the
  card's hover or focus like the lanes board's, its box kept), the menu's root, the focus (Tab
  from the card, back to the trigger on close) and the drag: a press on the trigger or in its menu
  never drags or opens the card. `ctx` is `KanbanCardMenuContext`: `{ opts, schema, board,
  bucketId, lane, readOnly, moveTo? }`, `moveTo` opening the lanes board's "Move to…" dialog. That
  built-in item stays after the host's items, behind a separator; `cardMenuMoveTo: false` leaves
  it out (the `M` shortcut stays). `cardMenuIcon` replaces the dots. `renderCardBody`'s context
  gains `menu`, the trigger: rendered in the host's body (its first row), the corner one is not
  drawn. Without `cardMenu` both boards are as in 0.20.0. React Native ignores it.
  Usage: `kanban={{ cardMenu: (row, ctx) => <TicketMenu row={row} ctx={ctx} />, cardMenuMoveTo: false }}`.
- **M1: submenus and radio items in `@jsudc/react/ui`'s DropdownMenu** (TCKMTP6H3W): `DropdownMenuSub`,
  `DropdownMenuSubTrigger` (a chevron at its end), `DropdownMenuSubContent`,
  `DropdownMenuRadioGroup` (`value`, `onValueChange`) and `DropdownMenuRadioItem` (a dot marks the
  chosen one), styled like the other items. They are OPTIONAL slots of the UI kit (types
  `UiDropdownMenuSubProps` … `UiDropdownMenuRadioItemProps`): a kit written for 0.20.0 still
  type-checks, and `resolveUiKit` fills them with the default parts.
  Usage: `<DropdownMenuSub><DropdownMenuSubTrigger>Priority</DropdownMenuSubTrigger><DropdownMenuSubContent><DropdownMenuRadioGroup value={p} onValueChange={setP}><DropdownMenuRadioItem value="high">High</DropdownMenuRadioItem></DropdownMenuRadioGroup></DropdownMenuSubContent></DropdownMenuSub>`.
- **M2: "Show more" all at once, "Show fewer", a styleable row** (Vivex CRM, TCKJ2X39EW), on the
  plain board and the lanes board. `kanban_options.buckets.show_more: "all"` shows the rest of a
  column (cell) in one click (`"step"`, the default, adds `max_visible_tickets` as before). Once
  more than the first step is shown the row offers "Show fewer" (`kanban-show-fewer`,
  `APP.KANBAN_SHOW_FEWER`, all four languages), in both modes; it returns to the first step and
  the row stays under the pointer (the nearest scroller moves by as much as the row did), the
  focus in the row. New stable hooks: the row `data-part="show-more"` with `data-state="more" |
  "fewer"` (one button's height in both states), `data-part="kanban-column"` on the plain column
  and `data-part="kanban-cell"` on the lanes cell; the board root's `data-dragging` is now in
  the hooks list. The library still draws the row always; the README has the three host CSS
  rules that show it only on hover / focus and hide it while a card is dragged.
  Usage: `kanban_options: { buckets: { show_more: all } }`.
- **M3: hide only the empty no-value lane** (Vivex CRM, TCKJ2X39EW): `kanban_options.lanes.
  hide_empty` and `kanbanLanes.hideEmpty` take `"no-value"`: the "No value" lane is left out while
  no card is in it, the empty lanes of real values stay as drop targets. It is not brought back
  during a drag, so a card cannot then be dropped to "no value" from the board.
  Usage: `kanbanLanes={{ hideEmpty: "no-value" }}`.
- **M5: stable hooks and tokens on `Segmented`** (Vivex CRM, TCKHXQ3DN5): the default kit's
  segmented control (the "Pages · Infinite" toggle, the renderer tabs, the presets) carries
  `data-part="segmented"` on the group and `data-part="segmented-item"` (with Radix's
  `data-state`) on each option, and reads `--udc-segmented-bg`, `-border-width`, `-border`,
  `-radius`, `-item-height`, `-item-px`, `-item-radius`, `-fg`, `-weight`, `-on-bg`, `-on-fg`,
  `-on-weight` and `-on-shadow`, each with 0.20.0's value as the fallback (README "Segmented
  tokens"). The toolbar's toggle gives a border's width back so it stays
  `--udc-toolbar-control-height` high.
  Usage: `[data-testid="paging-toggle"] { --udc-segmented-border-width: 1px; --udc-segmented-on-bg: var(--selected); --udc-segmented-on-weight: 600; }`.
- **M6: no required marker in the table header on request** (Vivex CRM, TCKHXQ3DN5): the view's
  `required_markers` (default `true`) and `UdcDataView`'s / `TableRenderer`'s `requiredMarkers`
  over it; `false` draws no `required-marker` after a required field's header label. Forms and
  the inline cell editor are unchanged. `resolveTableHeader` / `DEFAULT_TABLE_HEADER` gain
  `requiredMarkers`.
  Usage: `<UdcDataView collection="companies" requiredMarkers={false} />`.
- **M8 (docs): rows with a two-line cell** (Vivex CRM, TCKHXQ3DN5), already possible since 0.19.0 (J7): README "Row height that follows the columns" and the website's table page say
  in one place that a row has one height, not its content's, with the two-line `row_height: 52`
  example.
  Usage: `row_height: 52` on the view, or on the column with the two-line cell.
- **M9: row selection the host reads and sets** (Vivex CRM, TCKRQRJJEQ), for a page that acts on
  the selected rows itself (a "Generate QR labels" button in the page header, outside the view).
  `UdcDataView` (and `useDataViewModel`, `useRowSelection` of the headless layer) take:
  - `selection?: readonly string[]` with `onSelectionChange?: (ids) => void`: controlled by id.
    The view shows exactly these ids and never clears them itself (not on a filter, a search, a
    sort, a page or a refetch); an id whose row is not loaded stays. That is what "the selection
    survives the filter" is: there is no separate switch. Ids only: "Select all N that match" is
    not offered (`RowSelection.canSelectAllMatching` is `false`); the header checkbox selects or
    clears the loaded rows, leaves the other ids alone, and reads checked / mixed / empty over the
    loaded rows. Shift-range and the keys as before.
  - `onSelectionChange` without `selection`: the host only listens. Called with the ids on every
    change while the selection is ids, `[]` when a new filter clears it; not called while it is
    "every row that matches". `onSelectionStateChange?: (state: RowSelectionState) => void`
    carries the whole state in either mode.
  - `chrome.bulkBar?: boolean` (default `true` in either preset): `false` draws no bulk bar
    whatever is selected.
  - `selectVisibility?: "always" | "hover"` (default `"always"`), `data-select-visibility` on the
    table: `hover` shows a row's checkbox while the row is hovered, holds the focus or is selected,
    the header's while the head is hovered or focused, all of them while anything is selected,
    and always under `@media (hover: none)`. Opacity only: the column keeps its width and every
    checkbox its tab stop (shown when focused). `data-has-selection` on the table and
    `data-checked` on a checked checkbox's label (`udc-select-reveal`) carry the state.
  - `selectionLabels?: { all?: string; row?: (row) => string }`: the header checkbox's accessible
    name ("Select every device shown") and each row's or card's; default `APP.SELECT_PAGE` /
    `APP.SELECT_ROW`.
  New types `RowSelectionLabels`, `RowSelectVisibility`; `RendererProps` gains `selectVisibility`
  and `selectionLabels` (passed only when the host set them). Without the new props everything is
  as in 0.20.0. See README "The host holds the selection".
  Usage: `<UdcDataView collection="devices" selection={ids} onSelectionChange={setIds} chrome={{ bulkBar: false }} selectVisibility="hover" selectionLabels={{ all: "Select every device shown" }} />`.
- **M10 (1/2): the planner on narrow screens, without its toolbar, with its column's look the
  host's, and the focus a host hears** (Vivex CRM, TCKQYP9UPK). Without the new options the
  planner at 768px and wider is as in 0.20.0.
  - **Narrow** (A): under `planner.narrowBelow` (default `PLANNER_NARROW_BELOW`, 768) px of the
    planner's OWN width — measured on its root, so an embedded planner in a narrow panel too —
    the root carries `data-narrow`: the unplaced column stacks above the grid (either side), full
    width, at most `--udc-planner-unplaced-max-height` (12rem) with its list scrolling inside,
    folding to one line, giving way before the grid goes under
    `--udc-planner-grid-min-height-narrow` (10rem); the row heads are
    `--udc-planner-row-head-width-narrow` (6rem) and
    `renderRowHead`'s context gains `narrow: boolean`; the corner's "Today" is its icon.
    `narrowBelow: false` turns it off.
  - **Touch**: a finger held still 300ms on a bar or a card picks it up and drags it (into the
    grid from the stacked column too); a swipe scrolls as before. `PlannerDragPointer` gains
    `pointerType`.
  - **A host's toolbar** (D): `planner.toolbar: false` (no presets' switch, Day "Today", ‹ ›,
    label); `planner.handle` (`PlannerHandle`: `setPreset`, `today`, `step`, `getView`),
    `planner.onViewChange(view)` (`PlannerView`: `preset`, `presets`, `days`, `label`,
    `navLocked`), and a controlled `planner.preset` with `onPresetChange` (the URL's `?preset=`
    then untouched). `--udc-planner-padding` (0.5rem) is the space around the grid and column, for
    a planner flat in a host's panel with `chrome.frame: false` and the frame's panel tokens.
  - **The unplaced column** (E): `--udc-planner-unplaced-bg` (else `--udc-frame-panel-bg`),
    `--udc-planner-unplaced-border`, `--udc-planner-unplaced-radius`;
    `planner.renderUnplacedHead(ctx)` (`PlannerUnplacedHeadContext`: `count`, `folded`, `label`,
    `narrow`) beside the library's fold button; `unplaced.sections: false` (core) or
    `planner.unplacedSections` draws one list with no section titles (`planner-unplaced-list`).
  - **Keyboard** (H): `PlannerBoxProps` gains `onFocus` / `onBlur`, on a bar's box and a card's
    (its frame with `renderCardActions`): the arrows move the DOM focus onto the bar or card they
    reach, so a host's preview opens from the keyboard.
  Usage: `planner={{ toolbar: false, handle: plannerRef, onViewChange: setPlannerView, renderUnplacedHead: ({ count }) => <Head count={count} />, unplacedSections: false }}`, and on a flat planner `chrome={{ frame: false }}` with `--udc-planner-padding: 0`.
- **M10 (2/2): the planner's heads, an empty day's text, a group's head and the bar's look the
  host's** (Vivex CRM, TCK6Q65QUP). Without the new options the markup is M10 1/2's (the DOM of
  the Week, the Day and a Day range compared, identical).
  - **Day heads** (B): `planner.renderDayHead(day, ctx)` draws the content of the Week's day
    heads, the Day's and a Day range's (`PlannerDayHeadContext`: `preset`, `today`, `weekend`,
    `off`, `count` — the grid rows' items that day —, `focused` — a day of `focusRange`). The
    cell stays the library's: its role, the roving tab stop, `onDayOpen`'s button (the content
    inside it), `data-day` / `-today` / `-weekend` / `-off` / `-focus`, its name (the full date;
    the Day's head gains it as `aria-label` when the host draws the content), the shade and
    today's mark. `planner.renderWeekHead(week, ctx)` ("Week 50"; `PlannerWeekHead`: `week`,
    `year`, `first`, `last`; `ctx`: `label` — the library's "W50" — and `current`).
  - **An empty day cell's text** (C): `planner_options.empty_cell_label` (core) and / or
    `planner.renderEmptyCell(day, row, ctx)` (`PlannerEmptyCellContext`: `preset`, `today`,
    `weekend`, `off`, `label`) in each empty cell of the Day (one day or a range), muted
    (`--udc-planner-empty-cell-fg`, `planner-empty-cell`). Not while the window loads, not in a
    cell the drag's drop preview is in, and `aria-hidden`: the cell's own name says the row and
    the day, so a screen reader does not hear "Free" once per cell.
  - **Group heads** (F): `planner.renderGroupHead(group, ctx)` (`PlannerGroupHeadContext`:
    `folded`, `rowCount`, `itemCount`, `rowsLabel`) beside the library's fold button, which keeps
    its chevron, name, `aria-expanded` and keyboard stop (`planner-group-head-host`); the head's
    ground is `--udc-planner-group-head-bg` (transparent: the panel's, as before).
  - **Tokens** (G): `--udc-planner-bar-border` (an outer border, default none; the left edge
    stays over it), `--udc-planner-bar-radius` (`calc(var(--radius) * 0.75)`),
    `--udc-planner-bar-height` (a Week bar's height, `100%` of its line — `--udc-planner-line-height`,
    2.25rem — less the cell's 0.1875rem above and below; 28px in a 34px line is the design's), and
    `--udc-planner-week-shade` (the Week's weekends and days off, else `--udc-planner-shade`; the
    Day keeps `--udc-planner-shade`). The row heads' width was already
    `--udc-frame-row-head-width` (12rem).
  Usage: `planner={{ renderDayHead: (day, { count }) => <DayHead day={day} count={count} />, renderGroupHead: (group, { itemCount }) => <TeamHead team={group} count={itemCount} /> }}`, `planner_options: { empty_cell_label: Free }`, and in CSS `--udc-planner-bar-height: 28px; --udc-planner-line-height: 34px`.
- **M11: `Command`'s check mark side, Home / End, a status line and tokens** (Vivex CRM,
  TCKD5T5WNY), in `@jsudc/react/ui`. `checkPosition: "start" | "end"` (default `"start"`) puts
  the mark before the label or at the row's end, the unchosen items keeping its box; the root
  carries `data-check-position`, the mark `data-part="command-check"`. `homeEnd: "list" |
  "input"` (default `"list"`): with `"input"` Home / End move the caret in the search row. In
  both, Ctrl+Home / Ctrl+End (Cmd on a Mac) go to the first / last item. `CommandStatus`, a
  polite `role="status"` line after the list for a server search's state, outside the keys and
  the filter (`data-part="command-status"`). The measures read `--udc-command-input-px`,
  `-list-padding`, `-list-gutter`, `-scrollbar-width`, `-group-padding` and `-item-height`,
  each with 0.20.0's value as the fallback (README "Command tokens").
  Usage: `<Command checkPosition="end" homeEnd="input">…<CommandList>…</CommandList><CommandStatus>Searching…</CommandStatus></Command>`.
- **M12: `Sheet` in `@jsudc/react/ui`** (Vivex CRM, TCKHEQPNRD): a modal panel at the side of
  the window, on Radix `Dialog`. `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`,
  `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetBody`, `SheetFooter` (`SheetContentProps`,
  `SheetSide`): focus trapped and given back to the trigger (opened by state: to what had it before), Escape and the overlay close, scroll
  locked, `aria-labelledby` the title (described only when a `SheetDescription` is there),
  controlled or not as `Dialog`. `SheetContent`: `side?: "right" | "left"` (default `"right"`, the
  logical end / start under `dir="rtl"`), `showCloseButton` (default `true`), `closeLabel`,
  `overlayClassName`, Radix's content props passed through. The window's height (`100dvh`), the
  body scrolling between a fixed header and footer; `--udc-sheet-width` wide (`min(44rem, 100vw)`,
  704 px), the whole width under 640 px. Tokens with the dialog's look as the fallback:
  `--udc-sheet-bg`, `-border`, `-shadow`, `-overlay`, `-duration` (200 ms slide, none under
  `prefers-reduced-motion`). A standalone export, not a `UiKit` member; one module, so a host that
  does not import it does not ship it. Web only.
  Usage: `<Sheet open={open} onOpenChange={setOpen}><SheetContent><SheetHeader><SheetTitle>Part</SheetTitle></SheetHeader><SheetBody>…</SheetBody></SheetContent></Sheet>`.
- **M13: `Stepper` and `Progress` in `@jsudc/react/ui`** (Vivex CRM, TCK3EKHK2U), for a host's
  multi-step page (an import of parts from Excel, a diagnostic); the wizard stays the host's.
  `Stepper` (`StepperProps`, `StepperStep`, `StepperStepState`, `StepperOrientation`):
  `steps` (`{ id, label, description?, disabled?, state?: "error" }`), `current` (an id),
  `orientation` (`"horizontal"` default, `"vertical"`), `onStepSelect` (given, a done step is a
  button back to it), `aria-label`, `doneLabel` / `errorLabel` (read, visually hidden). An
  ordered list; each item `data-state="done" | "current" | "upcoming"` (a check / its number,
  `aria-current="step"` on the current one), `data-error` for a failed step (a cross), and
  `data-part`s for the marker, label, description, trigger and connector. A horizontal stepper is
  a size container: under 32rem (512 px) only the current step keeps its label on the screen.
  `Progress` (`ProgressProps`, `ProgressState`): `value` 0..`max` (default 100, clamped),
  `role="progressbar"` with `aria-valuenow` / `-min` / `-max`; no value is indeterminate (none
  of the three, a running stripe that stands still under `prefers-reduced-motion`); fills from
  the right in a right-to-left document. Tokens `--udc-progress-height` / `-track` / `-fill` /
  `-radius` and `--udc-stepper-*` (marker size, each state's colours, the connector). Standalone
  exports, not `UiKit` members, one module each; the types also from `@jsudc/react`. Web only.
  Usage: `<Stepper steps={steps} current={id} onStepSelect={setId} aria-label="Import" />`,
  `<Progress value={done} max={total} aria-label="Import" />`.
- **M14: `FileDropzone` in `@jsudc/react/ui`** (Vivex CRM, TCKRQFT3T6), for a host's import of a
  file (parts from Excel): drag a file onto it or click to pick. Controlled, with no upload of
  its own. `FileDropzoneProps`: `value` (`readonly File[]`, always an array; at most one file
  without `multiple`, and a new pick replaces it), `onChange`, `accept` (the `<input accept>`
  syntax, checked again on a drop), `multiple`, `maxSize` (bytes), `maxFiles`, `disabled`,
  `error` (the host's, replacing the zone's own message), `onReject` (`FileRejection[]`, `{ file,
  reason: "type" | "size" | "count" }`), `children` (a node or a render prop of `{ dragOver,
  disabled, multiple, hasFile, hint }`), `preventDocumentDrop` (default true: while mounted, a
  file dropped beside the zone does not open in the browser). A hidden `<input type="file">`
  behind one button (the tab stop; Enter / Space open the picker); each file listed with its name,
  its size in the locale and a remove button; the error in a `role="alert"` paragraph tied by
  `aria-describedby`, `aria-invalid` on the button. `data-state="idle" | "drag-over" | "has-file"
  | "error"`, `data-drag-over`, `data-disabled`, `data-part`s; tokens `--udc-file-dropzone-*`
  (border, its style, drag-over and error colours, ground, radius, padding). Strings
  `APP.FILE_DROP_*` in en / sr / de / it. `fileMatchesAccept(file, accept)` exported too. The
  byte formatter of the `bytes` format moved to a module of its own (same output), so the zone
  does not pull in the table's formatting. Standalone export, not a `UiKit` member; the types
  also from `@jsudc/react`. Web only.
  Usage: `<FileDropzone value={files} onChange={setFiles} accept=".xlsx,.xls" maxSize={5 * 1024 * 1024} error={serverError} />`.
- **M15: horizontal bars, values at the bars' ends, and the chart as a table** (Vivex CRM's
  "Faults by category", TCKYTXRCCW).
  - The chart renderer draws `chart_options.orientation: horizontal`: categories down the left,
    cut with an ellipsis and kept whole in the tick's `<title>` (column `--udc-chart-category-width`,
    default 7.5rem), and the value axis along the bottom (`y_axis.left`). Bars are at most
    24 px thick, and the chart grows past `height_px` so that every category gets 28 px.
  - `sort` orders the categories by their total. Ties keep the order of first appearance.
  - `value_labels` writes each value at its bar's end, in the axis format and the locale. It
    goes inside the end, in the slot's new `--chart-N-ink` token (white or near-black, both
    themes), when outside would leave the plot, and is left out when it fits neither place.
    Vertical bars get it above the bar when it fits the bar's width.
  - `table_toggle` draws "Chart · Table" (the kit's `Segmented`) above the plot. The table is a
    plain semantic `<table>` of the same aggregated values, in the same order and format.
  - `UdcDataView` takes `chartView` / `onChartViewChange` (passed to the renderer as props of
    the same names; a host renderer's `RendererProps` grows two optional props).
  - New exports from `@jsudc/react/chart`: `ChartTable`, `useChartTable` (`{ columns, rows,
    caption }`), `ChartView`, and the `ChartTable*` types. New in `@jsudc/react/headless`:
    `sortPoints`, `pointTotal`, `isHorizontal`, `horizontalHeight`, `valueLabelPlacement`,
    `insideInk`, `truncateLabel`, `textWidth`, `parseCssLength`, `cartesianTable`, `pieTable`.
  - Strings `APP.CHART_VIEW`, `APP.CHART_SHARE` and `APP.CHART_TABLE_CAPTION` in en / sr / de / it.
  - Example: the `faults` collection (`/udc/faults`), with Cypress `faults-chart.cy.ts`.
  Usage: `chart_options: { type: bar, orientation: horizontal, sort: desc, value_labels: true, table_toggle: true }`, and `<UdcDataView collection="faults" chartView={view} onChartViewChange={setView} />` to hold the switch.

### Changed

- **M10 (1/2), a narrow planner** (TCKQYP9UPK): a planner whose own width is under 768 px now
  draws the narrow layout by default (the unplaced column stacked above the grid, narrower row
  heads, the corner's "Today" as its icon). `planner={{ narrowBelow: false }}` keeps 0.20.0's
  layout. At 768 px and wider nothing changes (the 1280 px screenshots are pixel-identical).
- **M10 (1/2), touch** (TCKQYP9UPK): a finger held still 300 ms on a bar or a card picks it up and
  drags it; in 0.20.0 a finger only scrolled. A swipe still scrolls.
- **M10 (1/2), `onFocus` / `onBlur`** (TCKQYP9UPK): returned by `barProps` / `cardProps`, they now
  reach the box; in 0.20.0 they were dropped.
- **M10 (2/2)** (TCK6Q65QUP): a card inside a card frame (`renderCardActions`) has `border: 0`,
  where it had `border-left: 0`.
- **M11** (TCKD5T5WNY): Ctrl+Home / Ctrl+End (Cmd on a Mac) in `Command` go to the first / last
  item, in the default `homeEnd: "list"` too.
- **M15** (TCKYTXRCCW): a category point's read-out says "N rows in this category"
  (`APP.CHART_CATEGORY_ROWS`) where it said "N rows at this instant", which only a time point
  means. A host's own renderer's `RendererProps` gains the optional `chartView` /
  `onChartViewChange`.

### The answer to Vivex CRM (M1–M15)

Each request of 17 Dec 2026, what it became and where. Everything ships in 0.21.0; nothing is
deferred. "RN" is `@jsudc/react-native` 0.21.0.

| M | Answer | Version | Name as shipped |
|---|---|---|---|
| M1 | accepted | 0.21.0 | `kanban.cardMenu(row, ctx)` (`KanbanCardMenuContext`: `opts`, `schema`, `board`, `bucketId`, `lane`, `readOnly`, `moveTo?` — the last on the lanes board only), `cardMenuMoveTo`, `cardMenuIcon`, `renderCardBody`'s `ctx.menu`; `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem` in `@jsudc/react/ui` (optional kit slots). RN: ignored |
| M2 | accepted; the hover-only reveal is three lines of host CSS (README), the library always draws the row | 0.21.0 | `kanban_options.buckets.show_more: "all"` (core), "Show fewer" (`kanban-show-fewer`, `APP.KANBAN_SHOW_FEWER`), `data-part="show-more"` + `data-state="more" \| "fewer"`, `data-part="kanban-column"` / `"kanban-cell"`; the board's existing `data-dragging`. RN: `"all"` honoured, no "Show fewer" |
| M3 | accepted | 0.21.0 | `kanban_options.lanes.hide_empty: "no-value"` (core), `kanbanLanes.hideEmpty: "no-value"`. While it is hidden a card cannot be moved to "no value" from the board. RN: ignored (no lanes board) |
| M4 | — | — | no such item: the request has no M4 |
| M5 | different shape: the border is two tokens, width and colour, not one `--udc-segmented-border` | 0.21.0 | `data-part="segmented"` / `"segmented-item"`; `--udc-segmented-bg`, `-border-width`, `-border`, `-radius`, `-item-height`, `-item-px`, `-item-radius`, `-fg`, `-weight`, `-on-bg`, `-on-fg`, `-on-weight`, `-on-shadow`. Web only |
| M6 | different shape: a top-level view key next to `sort_indicator` / `column_dividers`, not in `render_options` (that one is per column) | 0.21.0 | view `required_markers: false` (core), `UdcDataView` / `TableRenderer` `requiredMarkers` (the prop wins). RN: the view key honoured |
| M7 | — | — | no such item: the request has no M7 |
| M8 | already possible since 0.19.0 (J7): a table row has ONE height and does not follow its content (the virtualisation counts on it); a two-line cell sets `row_height: 52` on the view or on the column | 0.19.0 (documented in 0.21.0) | `row_height` (view or column); README "Row height that follows the columns", the website's table page |
| M9 | accepted; "survives the filter" is the controlled selection itself, not a switch of its own | 0.21.0 | `selection` + `onSelectionChange`, `onSelectionStateChange`, `chrome.bulkBar`, `selectVisibility: "always" \| "hover"`, `selectionLabels: { all, row }` (`UdcDataView`, `useDataViewModel`, `useRowSelection`). A controlled selection offers no "select all N that match". RN: the selection props work; the drawing props accepted |
| M10 A | accepted; on by default under 768 px (see Changed) | 0.21.0 | `planner.narrowBelow` (768; `false` off), `data-narrow`, `renderRowHead`'s `ctx.narrow`, `--udc-planner-unplaced-max-height`, `--udc-planner-row-head-width-narrow`, `--udc-planner-grid-min-height-narrow`; touch drag (a 300 ms hold) |
| M10 B | accepted; `ctx.preset` is `"weeks" \| "day"`, the library's preset names | 0.21.0 | `planner.renderDayHead(day, ctx)` (`PlannerDayHeadContext`), `planner.renderWeekHead(week, ctx)` |
| M10 C | accepted (the Day, one day or a range) | 0.21.0 | `planner_options.empty_cell_label` (core), `planner.renderEmptyCell(day, row, ctx)`, `--udc-planner-empty-cell-fg` |
| M10 D | accepted; the flat frame was already possible (`chrome={{ frame: false }}`, every group already a panel, `--udc-frame-gap`) | 0.21.0 | `planner.toolbar: false`, `planner.handle` (`PlannerHandle`: `setPreset`, `today`, `step`, `getView`), `planner.onViewChange` (`PlannerView`), `planner.preset` + `onPresetChange`, `--udc-planner-padding` |
| M10 E | accepted | 0.21.0 | `--udc-planner-unplaced-bg`, `-border`, `-radius`; `planner.renderUnplacedHead(ctx)`; `planner_options.unplaced.sections: false` (core) / `planner.unplacedSections` |
| M10 F | accepted; the host's content stands beside the library's fold button, not inside it | 0.21.0 | `planner.renderGroupHead(group, ctx)` (`PlannerGroupHeadContext`), `--udc-planner-group-head-bg` |
| M10 G | accepted; the row heads' width was already the token `--udc-frame-row-head-width`; a Week bar's line is `--udc-planner-line-height`, not `--udc-frame-row-height` (the design's 28 px bar: `--udc-planner-bar-height: 28px` and `--udc-planner-line-height: 34px`); one shade token for weekends and days off | 0.21.0 | `--udc-planner-bar-border`, `--udc-planner-bar-height`, `--udc-planner-bar-radius`, `--udc-planner-week-shade` |
| M10 H | already possible for the focus (the arrows move the DOM focus onto bars and cards); accepted for the hook | 0.21.0 | `PlannerBoxProps.onFocus` / `onBlur` from `barProps` / `cardProps` |
| M11 | accepted, with two differences: `CommandStatus` is exported from `@jsudc/react/ui` only (with its siblings), and the stable 6 px scrollbar is not a token (`thin` measures about 10 px; exactly 6 px is the host's own `::-webkit-scrollbar` rule) | 0.21.0 | `Command` `checkPosition: "start" \| "end"`, `homeEnd: "list" \| "input"`, `CommandStatus`; `--udc-command-input-px`, `-list-padding`, `-list-gutter`, `-scrollbar-width`, `-group-padding`, `-item-height` |
| M12 | accepted; the close switch is `showCloseButton` (`DialogContent` has none to copy) | 0.21.0 | `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent` (`side`, `showCloseButton`, `closeLabel`, `overlayClassName`), `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetBody`, `SheetFooter`; `--udc-sheet-width`, `-bg`, `-border`, `-shadow`, `-overlay`, `-duration`. Web only |
| M13 | accepted; the stepper folds at a fixed 32rem (512 px) of its own width | 0.21.0 | `Stepper` (`steps`, `current`, `orientation`, `onStepSelect`, `doneLabel`, `errorLabel`), `Progress` (`value`, `max`; none = indeterminate); `--udc-stepper-*`, `--udc-progress-height`, `-track`, `-fill`, `-radius`. Web only |
| M14 | accepted; `value` is always `readonly File[]` | 0.21.0 | `FileDropzone` (`value`, `onChange`, `accept`, `multiple`, `maxSize`, `maxFiles`, `disabled`, `error`, `onReject`, `children`, `preventDocumentDrop`), `fileMatchesAccept`, `--udc-file-dropzone-*`, `APP.FILE_DROP_*`. Web only |
| M15 | accepted | 0.21.0 | `chart_options.orientation`, `sort`, `value_labels`, `table_toggle` (core); `UdcDataView` `chartView` / `onChartViewChange`; `ChartTable`, `useChartTable` (`@jsudc/react/chart`); `--udc-chart-category-width`, `--chart-1-ink` … `--chart-8-ink`. RN: `sort` honoured, the rest accepted and ignored |

Not planned: none.

## [0.20.0] - 2026-12-16

The L series for Vivex CRM (L1–L10, design round 2: the Support Kanban, the list pages, the Work
orders planner), all ten in, ordered by L number. **Everything in this release is additive:
every new option, prop, token and export is optional, and a 0.19.0 host needs no change.**
Without them the views draw and behave as in 0.19.0; the three items under Changed keep the
default look. What React Native does for each item is in its CHANGELOG; the answer to each
request is at the end of this entry.

### Added

- **L1: a fixed column width, the widths as CSS variables** (Vivex CRM, TCK3JYPHY6):
  `kanban_options.buckets.width_px` draws every column that wide on both boards; columns never
  stretch, the board scrolls sideways, a wide screen leaves free space at the right. The widths
  are CSS variables with the options as fallbacks, so a host's media query changes them with no
  `!important`: `--udc-kanban-bucket-width` and `--udc-kanban-bucket-grow` (the plain board, and
  a phone-width lanes board's column as `min(<width>, 85%)`), `--udc-kanban-bucket-track` and
  `--udc-kanban-lane-head-w` (the lanes grid's tracks). Without the option or a variable every
  width is 0.19.0's. A folded column keeps its `8.5rem` whatever they say. The lanes grid is
  `justify-content: start`.
  Usage: `kanban_options: { buckets: { width_px: 330 } }`, and in the host's CSS
  `@media (max-width: 767px) { .board { --udc-kanban-bucket-width: 280px } }`.
- **L2: the lane-names column as one surface** (TCK3JYPHY6): `[data-part="lane-head-surface"]`
  behind every lane head (one element over all the lanes, from the scroller's edge through the
  12 px gap) and one behind the corner, painted by `--udc-kanban-lane-head-bg` (default
  `var(--background)`) and `--udc-kanban-lane-head-backdrop` (`backdrop-filter`, default `none`):
  a host's frosted glass reads as one pane, cards under the column and the gap blurred.
  Usage: `.board { --udc-kanban-lane-head-bg: rgb(255 255 255 / 0.6);
  --udc-kanban-lane-head-backdrop: blur(12px) }`.
- **L3: the host's attributes on a planner bar's and card's box** (Vivex CRM, TCKY7KQ6DX):
  `planner.barProps(row, ctx)` / `planner.cardProps(row, ctx)` return `PlannerBoxProps`
  (`{ className?, style?, "data-…"? }`), merged onto the bar's / the card's own element — the
  drop preview's and the unplaced column's cards too; with `renderCardActions` the card's frame.
  `className` is appended, `style` goes under the planner's layout, and a `data-*` the planner
  owns (`data-tone`, `data-color`, `data-active`, `data-pending`, `data-drag-source`,
  `data-draggable`, `data-clipped-*`, `data-undated`, `data-id`, `data-row`, `data-first`,
  `data-last`, `data-nav-*`, `data-testid`) is not overwritten (a development build warns once).
  Usage: `planner={{ barProps: (row) => ({ "data-priority": row.data.priority }) }}`.
- **L3: bar tokens a host rule sets over any tone**: `--udc-planner-bar-edge` (the 3px left
  edge; falls back to `--udc-planner-bar-fg`, then the tone's colour), `--udc-planner-bar-bg`,
  `--udc-planner-bar-fg` (the text), `--udc-planner-bar-padding` (`0 0.5rem`; a card keeps its
  own) and `--udc-planner-bar-gap` (`0.25rem`). The tone's values are private
  (`--udc-planner-tone-fg` / `-bg`), so `.udc-planner-bar[data-priority="high"] { … }` or an
  ancestor's value wins with no `!important`. Unset, a bar per tone computes as in 0.19.0.
  Usage: `.udc-planner-bar[data-priority="high"] { --udc-planner-bar-edge: var(--destructive) }`.
- **L4: the Day's grounds**: `--udc-planner-day-cell-bg` (every Day cell, one day or a range,
  empty ones too) and `--udc-planner-day-head-bg` (the Day's day heads, not the corner), both
  transparent by default; the scroll frame's `--udc-frame-corner-bg` (the head's corner; falls
  back to `--udc-frame-head-bg`). The weekend's / day off's `--udc-planner-shade` is a layer over
  them, on the heads and the cells. A one-day Day's cell now carries `data-day`, `data-today`,
  `data-weekend` and `data-off`, and a weekend or a day off shades it as the range's columns.
  Usage: `.planner { --udc-planner-day-cell-bg: var(--muted); --udc-frame-corner-bg: var(--card) }`.
- **L5: `label_days: 0` proven**: it already worked in 0.19.0 (no day is kept free after a bar);
  now a test proves it (`plannerBoxProps.test.tsx` › "label_days: 0 (L5)": a bar ending on day N
  and one starting on N+1 share a line, side by side; `planner-box.cy.ts` › "L5: label_days: 0"
  on the example's data). New: the frame carries `data-label-days`, and at `0` a bar's content
  is clipped to the bar (it no longer runs on over the next one).
  Usage: `planner_options: { label_days: 0 }` in the view.
- **L6: `toolbarBeforePaging`, a slot before the paging toggle** (Vivex CRM, TCKWW9RCHX): host
  content in the toolbar's info group after the row count and before the "Table columns" menu and
  the paging toggle, in a wrapper `data-testid` / `data-part="toolbar-before-paging"` (a new
  stable part). Drawn also when the toggle is absent or stands above; not with
  `chrome.toolbar: false`.
  Usage: `<UdcDataView collection="tickets" toolbarBeforePaging={<OverviewButton />} />`.
- **L7: the count with the unfiltered total** (TCKWW9RCHX): `DataViewHostCount` (what `onCount`
  hears) gains `filtered` and `unfiltered_total`. `countUnfiltered` asks, while the list is
  filtered, one more count-only list with the host's `filter` (and the open folder, the chart
  window) kept and the user's search, chips and filter tree left out; cached under the
  collection's lists (`udcKeys.list(…, { mode: "count" })`), refreshed by a mutation and the change
  feed; `null` while it loads, for a source that does not count and without the opt-in.
  `renderCount(count)` on `UdcDataView` replaces the built-in count text in the toolbar, the
  pager's range and the infinite list's "All N rows loaded" (table, cards);
  `DataViewCountContext` / `useDataViewCountNode()` for a renderer of the host's. New i18n key
  `APP.SHOWING_MATCH` ("{shown} of {total} rows match", every built-in language), the built-in
  count while filtered with a known unfiltered total. `APP.FILTER_MATCH`, the name the request
  used, was already the filter builder's "match".
  Usage: `<UdcDataView countUnfiltered renderCount={(c) => <MyCount {...c} />} />`; `c.filtered`,
  `c.total`, `c.unfiltered_total` give "7 of 23 clients".
- **L8: `useUdcFieldValues`** (Vivex CRM, TCK2DKK25M): the values found in a column for a
  host's filter chip, from the server's `udc.distinct` instead of reading every row:
  `useUdcFieldValues({ collection, field, filter?, search?, limit?, counts?, enabled? })` →
  `{ values, truncated, hasNull, nullCount, isLoading, isFetching, error, supported, refetch }`.
  A lookup field's values carry `label`, `color` and `row`, resolved as its cells are.
  `supported: false` (and no request) when `describe` lacks `capabilities.distinct`. Cached
  under the new `udcKeys.fieldValues(collection)` / `fieldValuesOf(collection, params)`,
  invalidated wherever the collection's lists are (mutate, mutate_many, schema edits,
  `useUdcAction` `invalidates`, the bulk actions, the change feed). Also in
  `@jsudc/react/headless`. Needs a server on `@jsudc/server` 0.20.0 (or a source with
  `distinct`); an older one reads as `supported: false`.
  Usage: `const stages = useUdcFieldValues({ collection: "deals", field: "stage", counts: true })`.
- **L9: table columns back to their default** (Vivex CRM, TCKKMJCFD2): `useUdcTableColumns()`
  (and `onTableColumns`) gains `reset()` and `isDefault`, each item `hiddenByDefault`;
  `useHiddenColumns` / `HiddenColumnsState` the same `reset()` and `isDefault`. Uncontrolled,
  `reset()` removes the stored choices of the collection (`udc:table:hidden:<collection>`), so
  every column follows its `hidden_by_default` again; controlled, it calls
  `onHiddenColumnsChange` with the default set. The built-in `<UdcColumnsMenu />` gets a
  "Reset to default" item after "Show every column" (`data-testid="columns-menu-reset"`, disabled
  while the default set is shown) and the new i18n key `APP.COLUMNS_RESET` in every built-in
  language. Column widths (`column_resize`) are not reset. `UdcStorage` gains an optional
  `remove(key)` (a storage without it gets an empty value, read as nothing stored);
  `clearColumnChoices` and `defaultHiddenColumnIds` are exported from `@jsudc/react/headless` and
  `@jsudc/react/table`.
  Usage: `const cols = useUdcTableColumns(); <button disabled={cols.isDefault}
  onClick={cols.reset}>Reset</button>`.
- **L10: `Calendar`, the month grid inline** (Vivex CRM, TCK7YHRNQT): the grid the date pickers
  draw, exported from `@jsudc/react/ui` and `@jsudc/react`, with no trigger and no popover, for a
  popover of the host's (a filter chip's "Custom dates") or a page. `mode: "single" | "range"`,
  controlled `value` / `onChange` in the pickers' value types (a range in progress is
  `{ from, to: null }`), `months` 1 (default) or 2, `weekStartsOn`, `min` / `max`,
  `isDayDisabled`, an optional controlled `month` / `onMonthChange` (`"YYYY-MM"`), a `footer`
  under the grid (`[data-calendar-footer]`), `autoFocus`, `aria-label`. Today ringed from the
  host's clock; the pickers' keys, roles and `data-*` parts. A slot of the kit, `Calendar?`
  (`UiCalendarProps`, `UiCalendarSingleProps`, `UiCalendarRangeProps`), filled by
  `resolveUiKit` like the pickers'. `DatePicker` and `DateRangePicker` are rebuilt on it: one
  implementation, the same behaviour and markup hooks.
  Usage: `import { Calendar } from "@jsudc/react/ui"; <Calendar mode="range" value={range}
  onChange={setRange} months={2} />`.

### Changed

None of these needs a change in a 0.19.0 host; the default look is the same.

- **L3:** a planner bar no longer declares `--udc-planner-bar-fg` / `-bg` itself (the tone's
  values moved to `--udc-planner-tone-fg` / `-bg`): a value a host sets for them, on the bar or an
  ancestor, now wins over every tone. `--udc-planner-bar-fg` is the text and, unless
  `--udc-planner-bar-edge` is set, still the edge.
- **L2:** the lane heads and the corner no longer paint `bg-background` nor their `::before` /
  `::after` strips: the surface does (same look by default).
- **L1:** the plain board's drag overlay takes the width of the card it lifts (0.19.0:
  `min_width_px - 16` px).

### The answer to Vivex CRM (L1–L10)

Each request of 16 Dec 2026, what it became and where. All ten ship in 0.20.0; nothing is
deferred. "RN" is `@jsudc/react-native` 0.20.0.

| L | Answer | Version | Name as shipped |
|---|---|---|---|
| L1 | accepted | 0.20.0 | `kanban_options.buckets.width_px` (core; integer ≥ 160, both boards); CSS variables `--udc-kanban-bucket-width`, `--udc-kanban-bucket-grow`, `--udc-kanban-bucket-track`, `--udc-kanban-lane-head-w`. RN: accepted and ignored |
| L2 | accepted | 0.20.0 | `[data-part="lane-head-surface"]`, `--udc-kanban-lane-head-bg`, `--udc-kanban-lane-head-backdrop`. Web only |
| L3 | accepted | 0.20.0 | `planner.barProps(row, ctx)` / `planner.cardProps(row, ctx)` → `PlannerBoxProps`; `--udc-planner-bar-edge`, `--udc-planner-bar-bg`, `--udc-planner-bar-fg`, `--udc-planner-bar-padding`, `--udc-planner-bar-gap`. Web only (RN has no planner) |
| L4 | accepted | 0.20.0 | `--udc-planner-day-cell-bg`, `--udc-planner-day-head-bg`, `--udc-frame-corner-bg`; a one-day Day's cell carries `data-day` / `data-today` / `data-weekend` / `data-off`. Web only |
| L5 | works since 0.19.0 | 0.19.0 (proven in 0.20.0) | `label_days: 0` reserves no day: a bar ending on day N and one starting on N+1 share a line. Proven by `packages/react/test/plannerBoxProps.test.tsx` › "label_days: 0 (L5)" and `examples/app/frontend/cypress/e2e/planner-box.cy.ts` › "L5: label_days: 0". New in 0.20.0: `data-label-days` on the frame, the bar's content clipped at `0` |
| L6 | accepted | 0.20.0 | `UdcDataView toolbarBeforePaging` (`data-part="toolbar-before-paging"`). RN: accepted and ignored |
| L7 | different shape: the new string is `APP.SHOWING_MATCH`, not `APP.FILTER_MATCH`, which is already the filter builder's "match" | 0.20.0 | `DataViewHostCount.filtered` / `.unfiltered_total`, `UdcDataView countUnfiltered`, `renderCount(count)`, `useDataViewCountNode()`, i18n `APP.SHOWING_MATCH`. RN: `countUnfiltered` and `APP.SHOWING_MATCH` as on the web; `renderCount` accepted and ignored |
| L8 | accepted (a new `distinct` action, not an option of `list`) | 0.20.0 | `udc.distinct` (core, server; `capabilities.distinct`, `UdcClient.distinct`), `useUdcFieldValues({ collection, field, filter?, search?, limit?, counts? })`. RN: re-exported, no UI |
| L9 | accepted | 0.20.0 | `useUdcTableColumns().reset()` / `.isDefault`, each item's `hiddenByDefault`; "Reset to default" in `UdcColumnsMenu` (`data-testid="columns-menu-reset"`, `APP.COLUMNS_RESET`). Column widths are not reset. Web only (RN has no columns menu) |
| L10 | accepted | 0.20.0 | `Calendar` in `@jsudc/react/ui` (`mode`, `value` / `onChange`, `months`, `footer`, …), kit slot `Calendar?` (`UiCalendarProps`). Web only |

Not planned: none.

## [0.19.0] - 2026-12-15

### Added

- **J1: `UdcDataView onCount`** (Vivex CRM, TCKYRKU2E3): `onCount?: ({ total, loaded }) => void`
  (`DataViewHostCount`) hears the count of rows that match the search, the chips, the filter
  builder and the host's `filter`, once it settles and again whenever it changes, also with
  `chrome.toolbar: false` and `chrome.count: false`. `total` is `null` for a source that does not
  count (`total_count: false`); `loaded` is the rows the view has (the page, or all loaded in
  infinite mode). Never called while a new count is on its way (the first page, or the previous
  filter's rows standing in for the new one's), so never a stale number; a change that leaves
  both numbers alike calls nothing. Not `RendererProps.onCount` (a renderer's report to the view):
  the headless model returns that one as `onRendererCount` now, with `onCount` kept as a deprecated
  alias. `UdcCollectionResult` gains an optional `isPlaceholderData` (TanStack's, both modes).
- **J2: `UdcDataView toolbarAfterSearch`** and stable toolbar parts (TCKYRKU2E3): host content
  right after the search box and before the chips / Filter button, in a wrapper
  `data-testid="toolbar-after-search"`; not drawn without the prop nor with `chrome.toolbar:
  false`. The toolbar and its groups carry `data-part`: `toolbar`, `toolbar-start`,
  `toolbar-search` (the search box's `udc-search` wrapper), `toolbar-after-search`,
  `toolbar-filters`, `toolbar-info`, `toolbar-end`, stable beside the kanban's K4 hooks. A host
  rule on `[data-part="toolbar-search"]` (`flex-basis: 100%` under 640 px) wins over the
  utilities (`@layer utilities`); README "The toolbar for a host". Without the prop the DOM is
  0.18.0's plus the `data-part` attributes.
- **J3: the search box's debounce and accessible name** (TCKYRKU2E3): `UdcDataView
  searchDebounceMs` (over the view's `search.debounce_ms`, else `SEARCH_DEBOUNCE_MS`, 300) sets
  the wait after the last keystroke; `0` reports every keystroke at once. The input's
  `aria-label` is `TBL_<COLLECTION>.SEARCH_LABEL` when the messages have it, else `APP.SEARCH` as
  before. The model returns both (`searchDebounceMs`, `searchLabel`) for a native view.
- **J4: table columns hidden and shown at run time** (Vivex CRM, TCKUDJ6R9T): with the view's
  `column_visibility.enabled` the toolbar's right-hand group draws a "Columns" button and the
  "Table columns" menu (`UdcColumnsMenu`): a checkbox per column in table order with its label, a
  `hideable: false` column ticked and disabled, "Show every column" at the end; it stays open while
  ticking. A hidden column leaves the header, the cells and the frozen widths (the `fill` columns
  share the freed width), `hide_below` applies on top, and every `colSpan` counts the visible
  columns; the sort stays. `persist: local` keeps the choice in `UdcStorage` under
  `udc:table:hidden:<collection>` (column id → hidden, so a stored choice wins over
  `hidden_by_default`). `UdcDataView` gains `columnVisibility` (over the view's block),
  `hiddenColumns` + `onHiddenColumnsChange` (controlled, as `kanbanColumns`) and `onTableColumns`
  (the menu's state for a host whose toolbar stands outside the view); `useUdcTableColumns()`
  reads it inside the view; `chrome.columnsMenu: false` drops the built-in menu.
  `RendererProps.hiddenColumns` / `TableRendererProps.hiddenColumns`; headless: `visibleColumns`,
  `resolveTableColumnVisibility`, `hiddenColumnIds`, `useHiddenColumns`, the storage helpers. The
  kit's `UiCheckboxProps` gains an optional `disabled`. New strings `APP.COLUMNS_MENU`,
  `COLUMNS_MENU_TITLE`, `COLUMNS_SHOW_ALL`, `COLUMNS_NOT_HIDEABLE` in every locale. A view
  without `column_visibility` is as before. README "Hiding columns".
- **J5: content-sized columns until the first resize, and a column's `max_width`** (Vivex CRM,
  TCKEPKE36R): with `column_resize.layout: auto` (or `columnResize={{ layout: "auto" }}`) the
  table is `table-layout: auto`, `width: max-content` (at least its pane), each column as wide as
  its content and the table scrolling sideways in a narrow frame. The first drag of a handle (its
  first move) or arrow key measures every drawn column, keeps them all (`freezeColumnWidths`:
  whole px, never under the floor, also the columns without a handle) and switches to the fixed
  layout; stored widths start a reload fixed, and dropping the last stored width returns to
  `auto`. While content-sized a px `width` is a minimum, `fill` is sized by content, and each
  column is held to the lower of its `max_width` and the table's `column_resize.max_width`. With
  the row window on the widths are measured once after the first rows are drawn and held until
  the data set changes (`resetKey`). A column shown after the freeze gets the view's width. A
  column's `max_width` caps it in both layouts (the layout, a drag, a stored width), the content
  cut with an ellipsis. `table[data-layout]` (`auto` | `fixed`), `th[data-col-id]`;
  `ColumnResizeHandle measure` (the drawn width a drag starts from); `autoColumnFloor`,
  `columnCap`, `freezeColumnWidths`, `useColumnWidths().setWidths`. A view without `layout` and
  `max_width` renders as in 0.18.0.
- **J6: the view's `sort_cycle`** (Vivex CRM, TCKHUCNEMH): with `sort_cycle: toggle` three clicks
  on a header give asc, desc, asc (`aria-sort` and `?sort=` follow), never back to unsorted;
  Shift-click flips the clicked key in place by the same rule. Left out: asc → desc → none as
  before. `cycleSort(sort, field, multi, mode)` (headless) takes the mode as a fourth argument,
  default `"cycle"`; the view model passes the view's. README "What a header click does".
- **J7: the row height follows the visible columns** (Vivex CRM, TCKY3RKRFP): the table's rows
  are as high as the largest of the view's `row_height` (default 40 px) and the `row_height` of
  every column drawn now (not `hidden`, not dropped by `hide_below`, not hidden by the person in
  J4's menu), the skeleton rows too. Showing or hiding such a column changes every row at once;
  in infinite mode with windowed rows the window is placed again in the same frame and the scroll
  position is scaled by the change (by the rows' measured heights), so the row at the top of the
  viewport stays there and no spacer band shows. The resolved height is also set, read only, as
  `--udc-table-row-height` on the table's root, which now carries `data-part="table"`.
  `useRowWindow` takes `nominalHeight` and `measureRow` (both optional) for that anchoring. A view
  whose columns set no `row_height` renders as in 0.18.0.
- **J8: `[data-part="table-scroll"]`** (TCKHUCNEMH): the table's scroller (`data-testid=
  "table-scroll"`, class `udc-scroll-thin`) carries a stable `data-part`, listed with the
  toolbar's and the kanban's. No view option for its scrollbar: README "The table's scroller"
  shows the host rule that hides the vertical bar on hover devices (`scrollbar-width` /
  `::-webkit-scrollbar:vertical`).
- **J9: an empty state the host decides** (Vivex CRM, TCKCQNC9K7): `UdcDataView emptyState?:
  ({ filtered, clear }) => ReactNode` is drawn in place of the built-in empty state by every
  renderer that draws one (table, cards, tree, map, chart, and the kanban, calendar and planner's
  "nothing matches"), in a wrapper `data-testid="table-empty"`, `data-part="empty-state"`,
  `data-host`. `clear()` clears the view's own search, chips and filter tree (the built-in "Clear
  all filters"), never the host's `filter`. `UdcDataView filtered?: boolean` says the host's
  `filter` narrows the list: `ctx.filtered`, the model's `filtered` and the built-in's "nothing
  matches" variant are then true without a search. With a host-only filter the built-in shows
  **no** Clear all filters button (it cannot clear the host's filter; a host that wants one draws
  it in `emptyState`). The headless model returns `filtered` (the user's or the host's),
  `userFiltered` (the user's; what renderers get as `RendererProps.filtered`, unchanged) and
  `emptyContext`, which a view provides as `DataViewEmptyContext` (exported with
  `useDataViewEmpty`, `resolveEmptyState` and the types `DataViewEmptyStateContext`,
  `DataViewEmptyStateRender`, `DataViewEmptyValue`). A host renderer drawing the exported
  `EmptyState` honours both props. README "The empty state for a host".
- **J10: a cell's own trigger, `data-row-activate="false"`** (TCKHUCNEMH): a click on such an
  element or inside it, and Enter / Space while the focus is inside it, neither activate the row
  (`onRowActivate`), nor toggle its selection, nor follow the view's `row_link` (plain click,
  Cmd / Ctrl-click and the middle button). A click elsewhere in the same cell still does; the
  arrows still move the active row. In the table (`useRowActivation`'s click and key rules and
  the table's `row_link` click), the cards, a kanban card (the host's `renderCardBody`: click and
  Enter do not open it) and any host renderer on `useRowActivation`. The selector is exported as
  `NO_ROW_ACTIVATE`. Without the attribute nothing changes.
- **J11 + J12 + J13: the kanban while the host decides** (Vivex CRM, TCKXK7QJJD).
  `kanban.pendingMove?: "origin" | "target"` (`KanbanPendingMove`, default `"target"`): with
  `"origin"` a dropped card stays drawn in its old place while `beforeMove` is pending; a patch or
  `"handled"` then moves it (with `data-landed`), `false` leaves the board as it was — for a
  pointer drop, a keyboard move and "Move to…", on the plain board and the lanes board; no effect
  without `beforeMove`. The `kanban` prop was "functions only": it now also holds this one option,
  which only shapes how `beforeMove` is waited on. `canDrop` may answer `"warn"`
  (`KanbanDropAnswer = boolean | "warn"`): the drop is allowed (a target in the collision
  detection, `refused()` leaves it out) and the column (`kanban-column`) or lanes cell
  (`kanban-cell`) carries `data-drop-warning=""` for the whole drag, drawn by default with a
  warning outline and, hovered, a warning ring and fill (`--sem-warning`, `--sem-warning-bg`). The
  plain board's hovered column now carries `data-drop-target` like a lanes cell (no drawing of
  its own), so `[data-drop-warning][data-drop-target]` is the hovered warning on both boards. The
  drag overlay's root has `data-part="drag-overlay"` on both boards. `data-drop-refused`,
  `data-drop-warning`, `data-drop-target` and `data-part="drag-overlay"` are documented together
  as stable selectors. Headless: `dropBuckets`, `dropState`, `NO_DROPS`, `KanbanDrops`,
  `KanbanHost.drops` / `.pendingMove`; lanes' `dropCells`. A host that sets neither option draws
  and behaves as in 0.18.0.
- **J14: `HoverCard` and `Command` in `@jsudc/react/ui`** (Vivex CRM, TCKDMYE9K9). Standalone
  exports, not `UiKit` members (a host's own kit compiles as before), one module each, so a host
  that imports neither does not ship them. `HoverCard` / `HoverCardTrigger` / `HoverCardContent`
  on Radix `HoverCard`: opens after `openDelay` (default 200 ms) of the pointer on the trigger and
  at once on `:focus-visible`, stays while the pointer is on the trigger or the card, closes
  `closeDelay` (default 300 ms) after it left both, on blur and on Escape; the trigger is any
  focusable element (`asChild`), a `tabindex="0"` span without it, `aria-describedby` the open
  card. `Command` / `CommandInput` / `CommandList` / `CommandEmpty` / `CommandGroup` /
  `CommandItem` / `CommandSeparator`: a search row over a filtered list (`commandFilter`: every
  word in the item's text or `keywords`; `filter`, `shouldFilter={false}`), ArrowUp / ArrowDown /
  Home / End / Enter with `aria-activedescendant` on the `combobox` input, single or `multiple`
  choice with a check mark (`checkmarks`), `keepOpen` (default with `multiple`), `onClose`, `loop`;
  no new dependency. In the kit's `Popover` it is a combobox: a choice closes the popover. The
  kit's `Popover` is now a thin wrapper around Radix `Popover.Root` (same props) that lets what it
  holds close it, `usePopoverClose()`. Web only.

### Changed

- **J9: the table's empty state sits inside the table, under its header** (TCKCQNC9K7), a
  visible change with or without the new props: it is one row (`data-testid="table-empty-row"`,
  `data-part="empty-row"`) whose single cell spans every column, the checkbox and row actions
  columns included, so the header row stays drawn and its fill and lines run on across the
  frame. Its content is centred in the visible width, as before. Before, it was a block under the
  `<table>`. The panel itself (`data-testid="table-empty"`, its icon, words and button) is as it
  was; the other renderers' empty states are unchanged.

## [0.18.0] - 2026-12-14

### Added

- **K4: stable kanban hooks** (Vivex CRM, TCK9KMKTNE), for a host's stylesheet that today reaches
  in by utility class names (which are not stable and change in any refactor):
  `[data-part="column-dot"]` on a column head's colour dot (both boards), `[data-part="lane-dot"]`
  on a lane head's, `data-testid="kanban-lanes-corner"` on the lanes board's corner and
  `[data-part="corner-label"]` on its text. `kanban_options.buckets.show_color_dot: false` (core)
  draws no column dot; `kanbanLanes.cornerLabel` (`KanbanLanesProp`) is the corner's text instead
  of the lane field's name, `""` none. Without them the board draws as before.
- **K3: `data-landed` on a kanban card that has just landed** (Vivex CRM, TCK3UWFQRW). After a
  card move went through (`persistOrder` resolved and was not skipped with `"cancel"`: the
  kanban's update, a patch `beforeMove` answered, or `"handled"`), the card's
  `[data-testid="kanban-card"]` element carries a bare `data-landed=""` for `LANDED_MS` (1500 ms),
  then loses it — a hook for a host's one-time pulse. `Board.moveCard` sets it after the lists
  were invalidated and refetched (when they were stale) and the pending move is cleared, so it
  lands on the element that stays drawn; a second move of the same card restarts the time, each
  card has its own timer, all are cleared on unmount (`useLanded`, `kanban/landed.ts`). Both
  boards, for a pointer drop, a keyboard move and "Move to…"; on the lanes board only the copy in
  the lane it landed in (`LaneMove.toKey`). Not set for `beforeMove` `false`, a rejection, a
  failed update, a refused / cancelled drop or a no-op drop. No animation or style of its own;
  web only, `@jsudc/react-native` is unchanged.
- **K2: the column menu grows to six entries** (Vivex CRM, TCKKRR2UC7), on the plain board and the
  lanes board's column heads: Rename (`kanban-rename`), Move left (`kanban-move-left`), Move right
  (`kanban-move-right`), Collapse column (`kanban-menu-fold`), a separator, Delete column
  (`kanban-delete-bucket`), each with its icon. Move left / right (with `buckets_sortable`, not
  read-only) call the board's `moveBucket` with the neighbour's index, so they write what a head
  drag writes; they are disabled on the first / last column. Collapse column (when the columns
  fold, `bucketsFoldable`) is the head's fold button's action. Delete is always labelled
  `KANBAN_DELETE`; disabled, its `title` gives the reason (`KANBAN_DELETE_NOT_EMPTY`, or the new
  `KANBAN_DELETE_NOT_ALLOWED`), and the disabled item keeps the pointer so the hint shows. The
  separator is drawn only with items on both sides; the button only with at least one item.
- **K2: `kanban.bucketActions(bucket) => { rename?, move?, delete? }`** (`KanbanBucketActions`,
  `KanbanHostOptions`), read through `useKanbanHost` like the other host functions
  (`host.bucketActions`, `bucketActionsOf`). `false` switches that action off for the bucket: its
  menu item is drawn disabled; `rename: false` also takes the double click on the name, `move:
  false` the head's drag (`useSortable`'s `draggable`; other columns may still move past it). A
  missing key or no function keeps today's rules; it never offers what the options or read-only
  do not allow.
- **K2: strings** `KANBAN_MOVE_LEFT`, `KANBAN_MOVE_RIGHT`, `KANBAN_COLLAPSE_COLUMN`,
  `KANBAN_EXPAND_COLUMN`, `KANBAN_DELETE_NOT_ALLOWED` (en, sr, de, it), overridable like the
  others. The UI kit's `DropdownMenuItem` takes an optional `title`.
- **K1: fold a column on the plain board** (Vivex CRM, TCKE7RRCJR). With
  `kanban_options.board.buckets_foldable: true` the plain board's column head has the lanes
  board's fold button (`kanban-column-fold`: its icons, labels, `aria-expanded`, `data-folded`,
  hover reveal, and no column drag from it). A folded column (`kanban-column` with
  `data-folded`, `data-count` still its count) is an 8.5rem strip with its head and its whole
  name written down it (`kanban-column-folded`); no cards, quick-add rows or column menu. It
  takes no card (left out of the collision detection like a `canDrop`-refused column, ignored by
  `onDragOver` / `onDragEnd`, so skipped by the keyboard move) and still reorders by its head.
  Read-only boards fold too.
- **K1: `<UdcDataView kanbanColumns={{ folded, onFoldedChange }}>`** (`KanbanColumnsProp`): the
  folded columns (bucket ids), controlled, on both boards. Which are folded, first given first:
  `kanbanColumns.folded`, `kanbanLanes.folded.columns` (when `kanbanLanes.folded` is given), the
  stored state. `onFoldedChange(columns)` hears every column change on either board, controlled
  or not.
- **K1: one fold state for both boards.** Uncontrolled, the plain board reads and writes the
  `columns` of the lanes board's stored state (`udc:kanban:lanes:<collection>:<boardId>`; its
  `lanes` and `phoneLane` kept): a column folded on one board is folded on the other. No new
  key, nothing to migrate. The state now lives in the renderer (`kanban/folds.ts`,
  `useBoardFolds`), so switching lanes on and off keeps it; `useLaneFolds` builds on it.

### Changed

- **K2: a board with `buckets_editable: false` and `buckets_sortable: true` now has a column menu**
  with Move left / Move right (it had none: nothing was left in it), as React Native already
  draws it. A board with the columns folding also gets one on a read-only board (Collapse column
  only). With all three off, or read-only without folding, there is still no menu button.
- **K2: Delete in the column menu is always labelled "Delete bucket"**; the reason it is disabled
  (a column with cards) moved from the label to its `title`.
- **K1: `board.buckets_foldable: false` takes the lanes board's column fold button away** (lanes
  still fold). Not set, the lanes board is unchanged; `kanbanLanes.folded` /
  `kanbanLanes.onFoldedChange` behave as in 0.17.0. A host that sets nothing sees the 0.17.0 DOM
  on both boards.

### Fixed

- **K4: the lanes board's lane heads and corner no longer slide 16 px before they stick**
  (TCK9KMKTNE). They were `sticky left-0` inside the grid's 16 px left padding, so a sideways
  scroll moved them by up to 16 px (x 332 → 316 on 0.17.0) before they held. They now stick at
  `left-4`, where they rest, and hold from the first pixel; two strips of their surface
  (pseudo-elements, which replace the `0.75rem` box shadow) cover what scrolls under them, to
  their left and in the gap to the first column, so a pointer there meets the head and not a
  card. At scroll 0 every element keeps its 0.17.0 place and size; the sticky header row and the
  phone layout are unchanged.


## [0.17.0] - 2026-12-12

### Read first: what a host sees without setting anything

- **The planner's Day over a range of days** (Vivex 1/5, TCKT392DE3): a view, a URL and a host
  that set no range — no `&to=`, no `planner.dayRange` — draw and behave exactly as on 0.16.0:
  the Day is one day, ‹ › step a day, a drop in it changes only the row. `PlannerCardContext`
  has one more field, `day` (`{ day, index, of } | null`): a test that builds a
  `PlannerCardContext` literal needs it. Nothing to migrate.
- **The planner's `hideEmptyRows`** (Vivex 2/5, TCKWXRURP5): off by default — a host that does
  not set it sees every row of its `rows` as on 0.16.0. `plannerPanels` takes an optional third
  argument; a call with two is unchanged. Nothing to migrate.
- **The planner's `renderCardActions`** (Vivex 3/5, TCKKPHRCTE): a host that does not set it,
  and a card for which it returns `null` / `undefined` / `false`, get a card whose DOM and pixels
  are 0.16.0's. Nothing to migrate.
- **The planner's unplaced column** (Vivex 4/5, TCKTWRXFT5) — **the one visible change**: with
  the column on and `unplaced.undated: true`, the toolbar's count and `onCount` now include the
  undated list's items (its query's total) in both `shown` and `total`, in the Week and in the
  Day, a folded column included (a Day with 1 dated order and 2 undated ones says 3, not 1). A
  view without the undated list counts as on 0.16.0. Everything else is opt-in: a view that does
  not set `unplaced.side` and a host that does not set `planner.unplaced` draw the column where
  and as 0.16.0 did. Nothing to migrate.
- **The planner's `focusRange`** (Vivex 5/5, TCKNT7X6NX): a host that does not set it sees the
  Week as on 0.16.0 — it opens at today, nothing is marked, the window grows only as the strip
  is scrolled to an end. Nothing to migrate.
- **The row count's noun per collection** (Vivex 5/5, TCKNT7X6NX): an app without
  `TBL_<COLLECTION>.PLANNER_ROWS` counts a group's rows with its `APP.PLANNER_ROWS` or the
  library's as on 0.16.0. Nothing to migrate.

### Added

- **The Day preset over a range of days, one column per day, up to 31.**
  `?preset=day&date=<first>&to=<last>` (`PLANNER_TO_PARAM`) through `usePlannerUrl`; `to`
  absent, unparsable or before `date` is one day; more than `PLANNER_DAY_RANGE_MAX` (31) days
  is cut to 31. `plannerDayWindow(first, today, days = 1)` covers the range — one `list`, the
  same overlap filter. Each person's row holds a column per day under a head with the day's
  weekday and date (today marked, weekends and `nonWorkingDay` shaded as in the Week); an item
  over several days is a card in each column it covers, and `renderCard`'s new `ctx.day` says
  which (`{ day, index, of }`: "day 2 of 3"; `null` in the unplaced column). The columns are
  `--udc-planner-day-column-width` (10rem) at least, wider while they fit, and scroll sideways
  on the scroll frame with the row heads fixed. The title is the range
  (`formatPlannerDayRange`: the i18n provider's `dateFormat` with the year once, else the
  locale's range). ‹ › move by the range's length; *Today* goes back to one day; a day of the
  Week's head opens the Day on that single day.
- **Writes and keyboard in a range.** A drop on a day column targets that row and that day:
  `canDrop` is asked `{ rowValue, day }` of the column, `beforeChange` hears the resulting
  `day` / `lastDay`; a multi-day item dragged by one of its cards moves by the distance between
  the two columns, keeping its length. "Move to…" offers the range's days. The grid's arrows
  move between a row's day cells as well as between rows; PageUp / PageDown move by the range.
  The unplaced column stays one column, listing the range's items once each.
- **`planner.dayRange`** (`{ from, to }`, `PlannerDayRange`): the range from the host's own
  filter; it wins over the URL, which the planner then does not write. **`onDayRangeChange`**
  hears ‹ ›, *Today* and a day opened from the Week's head; with `dayRange` and no handler
  those controls are disabled.
- **`planner.hideEmptyRows`**: only the rows of the host's `rows` that hold an item in the
  loaded window are drawn — Vivex's "Show free people" off. In the Week that is the window with
  the weeks the strip has loaded at either end, in the Day its day or range of days; the data
  view's filter and search count (a row whose items are all filtered out is empty). A group with
  no row left is not drawn, head included, and its row count (`PLANNER_ROWS`) counts the rows
  drawn. The no-value row and the unplaced column are not affected. An item of a hidden person
  that arrives as the strip loads more weeks brings the row back in its place, the strip keeping
  its days. During a drag the set of rows is frozen (a row does not vanish under the pointer when
  its last bar is picked up, none appears) until the drop's write settles. "Move to…" still
  offers every row — how an item gets to a free person while they are hidden. Folds are kept
  while their group comes and goes. Without `rows` it does nothing. Not built: the handoff's
  alternative `onItems(rows, window)` callback — one option that needs no host code is enough.
  Headless: `plannerFilledRows(rows, placed, frozen?)` and `plannerPanels(rows, groups,
  { hideEmptyGroups })`.
- **`planner.renderCardActions(row, ctx)`**: real buttons on a card. A card's box is a
  `<button>`, so `renderCard` could not hold one (Vivex drew a `span role="button"` no keyboard
  reached). What it returns is drawn inside the card's frame but outside its button, under the
  content and a divider (`data-testid="planner-card-actions"`, a `group` named by the card's
  title); the frame then carries the card's border, tone and background. For the cards of the
  Day preset and of the unplaced column (`ctx.placement`, `ctx.day`), not for the Week's bars.
  A press there never starts the planner's drag and a click there never activates the item.
  The grid keeps one tab stop: Tab from the focused card reaches its controls (only that card's
  are in the tab order), then leaves the grid; Shift+Tab goes back to the card; arrows, Enter
  and Space there are the host's, `M` and Shift+F10 the card's only. Called for a pending or
  dragged card too; the drop preview draws none. Not built: the handoff's alternative of the
  host's items in the item's ⋯ menu (`cardActions: [...]`) — the design asks for a visible
  button on the card.
- **`planner.unplaced: false`**: no unplaced column for this render — Vivex's technician, who
  reads only their own row. The column is not drawn in any state (no folded strip, no toggle),
  its undated query is not sent, it is no drop target and "Move to…" does not offer it. The
  window's items with no row value are then **drawn nowhere** and not counted: they do **not**
  fall back to the grid's no-value row, which is what the view's `unplaced.enabled: false` does
  (for every reader). `undefined` keeps the view's setting; the type has no `true` (a host cannot
  turn on a column the view does not configure).
- **`planner_options.unplaced.side: start`** (core): the column is the layout's first child,
  before the row heads (the right in a right-to-left document, the flex row following the
  direction). Its fold arrow points to the edge it folds to (left, folded right), and the folded
  strip stays on that side. The drag works both ways as on the end side, the strip's edge
  auto-scroll included; the keyboard reaches the column in DOM order, before the grid. In a
  right-to-left document the fold arrow of either side is mirrored (`[dir="rtl"]`), so it points
  to its edge there too. Test ids: `planner-layout` (`data-unplaced-side`), `planner-unplaced`'s
  `data-side`.
- **The count** follows what is drawn: the window's items, less the no-value ones the host's
  `unplaced: false` hides, plus the undated list's when the column has one. An item in both
  lists (an undated list not yet listed again after a write) is counted once.
- **`planner.focusRange`** (`{ from, to }`, `PlannerDayRange`): the Week's days from the host's
  own filter (Vivex's "Planned day"). When it is set and whenever its days change, the strip
  scrolls its first day to near its start (a day before it at the left edge; a range wider than
  the strip shows its start). A range outside the loaded window first grows the window by the
  whole weeks that hold it — the `extent` that scrolling to an end grows, so the listing stays
  one query per window — then scrolls; the scroll stays pending while the content is too narrow,
  until the person scrolls. The day heads (`planner-day`) and the rows' day cells of the range
  carry `data-focus`: a cell per day under each row (`planner-focus-cell`, `data-day`,
  `data-focus-start` / `data-focus-end` at the edges) and the keyboard's own cell
  (`planner-cell`) when it is on one of them. Drawn with the new tokens
  `--udc-planner-focus-bg` and `--udc-planner-focus-border` (a wash and the edges of the theme's
  `--primary`, in both themes), over a weekend's or a `nonWorkingDay`'s shade and under today's
  line. A marked day head's accessible name, and the keyboard cell's, say "in the selected
  range" (`PLANNER_DAY_FOCUS`, en, sr, de, it). A change is a change of its days — an inline
  object with the same days is none, so a person's own scrolling is not fought; `undefined`
  again removes the marks and leaves the strip where it is. A range that starts more than
  `PLANNER_FOCUS_MAX_WEEKS` (52) weeks before or after the window is not followed (nothing
  scrolls, nothing loads) and a development build warns once per planner; `to` before `from` is
  the single day `from`. The Day preset ignores it (`dayRange` is its days). Headless:
  `plannerFocusDays`, `plannerFocusExtent`, `inFocus`, the type `PlannerFocusDays`.
- **`TBL_<COLLECTION>.PLANNER_ROWS`**: a group head's row count ("2 people") asks the
  collection's own section first and falls back to `APP.PLANNER_ROWS`, then the library's, as
  the kanban's `KANBAN_LANE_COUNT_LABEL` does. A plural message works there as it does app-wide;
  two planners in one app can count "people" and "machines".
- Headless: `PLANNER_DAY_RANGE_MAX`, `plannerDayRangeDays`, `windowCards`, `dayCardPlace`,
  `formatPlannerDayRange`, the types `PlannerDayRange`, `PlannerCardDay`, `PlannerUrlDays`.
  Strings `PLANNER_PREV_DAYS` / `PLANNER_NEXT_DAYS` (en, sr, de, it).

## [0.16.0] - 2026-12-12

### Read first: what a host gains, and what stays

- **The planner's Day preset, unplaced column and keyboard** (J8c, TCKXFHXM9R): a view whose
  `planner_options` sets none of `presets`, `default_preset: day` or `unplaced` draws J8b's
  Week planner as before, with two differences a host may see. (1) The grid has one tab stop
  (a roving focus the arrows move) instead of a tab stop per bar, and the frame itself
  (`role="grid"`) is no longer one (`tabIndex=-1`). (2) `PlannerChange` has a new field `via`
  (`"drag"` | `"move-to"`): a test that builds a `PlannerChange` literal needs it. A one-day
  item without an end whose START is dragged earlier now gets its end written (it collapsed to
  its new first day before). The day of `PlannerChange` is `""` for an item that still has no
  day. Nothing to migrate.

- **The planner renderer** (J8b, TCK23T73UN): a new renderer, `planner`, in
  `@jsudc/react/planner` next to the scroll frame. A host that does not register it, and a view
  that does not list it, see nothing new. `RENDERERS` of `@jsudc/react/all` now holds eight, so a
  view listing `planner` gets a working tab there. `UdcDataView` takes one more optional prop,
  `planner` (web only). The `/planner` subpath now reaches the data layer (as every renderer's
  subpath does); the frame's own module still does not.

- **App-wide date patterns** (J6, TCKXEY7M9N): without `dateFormat` / `dateTimeFormat` on
  `UdcI18nProvider` every date and datetime reads byte for byte as on 0.15.0. The headless
  formatters keep their signatures; each takes one more optional argument at the end.

- **A kanban card whose `tags_field` is a scalar now draws it as one tag** (J4, TCKUMW3YPU). A
  string, an enum or a lookup key drew nothing before (only an array of strings did); a board that
  pointed `tags_field` at one now shows that tag, in today's grey. A board whose `tags_field` is an
  array of strings looks exactly as on 0.15.0.
- **A lookup's tags read as their labels** (J4): a `lookup` / `lookup_array` `tags_field` drew
  the raw keys (ids) before; it now draws the target's `label_field`, the key until it arrives.
- Without `card.tags_color` / `card.body_icon` / `renderCardBody` every card renders as on 0.15.0:
  grey tags, a text-only body. Each tag is now a `data-testid="kanban-card-tag"` element with
  `data-tag` (and `data-tone` / `data-color` when coloured), its text in an inner span that
  truncates; the "+N" is `kanban-card-tags-more`.

- **Every table column gets a resize handle with no option set** (TCK6Y3UJTW): an 8 px area on
  the right edge of each view column's header (`data-testid="col-resize-<field>"`,
  `role="separator"`), invisible until hovered or focused. The widths the view gives are
  unchanged until somebody drags; then the dragged width is kept in the browser per collection
  (`UdcStorage`, key `udc:table:widths:<collection>`). The handle is one more tab stop per
  header. A host Cypress test that asserts a header's `have.text` is unaffected (the handle has no
  text); one that counts the focusable elements of the header or compares screenshots sees it.
  To keep 0.15.0's table: `column_resize: false` in the view, or `columnResize={false}` on
  `UdcDataView` / `TableRenderer`.
- The column menu's `⋮` button sits 4 px further left on a column with a handle, clear of it.
- **A host's own UI kit gets the toolbar's sizes as classes** (J2, TCKFEJ7FN5): the data view
  now passes the toolbar tokens below as `className` to the kit's search `Input`, the Filter
  `Button` and the toolbar's `Segmented`, each with the default look's value as the fallback. With
  the default kit nothing changes. A kit that forwards `className` sees its search box take 32 px /
  13 px, `--surface`, `--input` and `rounded-md` unless the tokens are set; set them to the kit's
  own values to keep its look.
- The search box's shadow is drawn by its `udc-search` wrapper (now `display: flex`, exactly the
  input's box) instead of the input; the input carries `udc:shadow-none`. Same pixels; a test that
  reads the input's computed `box-shadow` sees the change.

- **The table header's cells read CSS tokens** (J3, TCKUWD5Q3U), each with 0.15.0's value as the
  fallback, so the pixels are the same. A test that reads class names sees the change: the header
  cells no longer carry `udc:h-9`, `udc:bg-muted`, `udc:font-medium`, `udc:border-b`; the header
  labels and body cells no longer `udc:px-3`. Every header cell now has an explicit
  `box-shadow: var(--udc-table-header-shadow, none)`, which overrides a host rule that put a
  box shadow on `.udc-table th` with lower specificity. The sort icon is `aria-hidden`.

- **jsudc's own date fields are the kit's new `DatePicker` / `DateRangePicker`** (J7,
  TCKCNPD7TT), not the browser's `<input type="date">` / `datetime-local`: the table's inline
  `date` and `datetime` editors, the filter builder's date values and the chart's custom window.
  The value shown no longer follows the browser's locale (an en-US browser showed `12/11/2026` for
  11 December): the inline editor shows the column's `date_format` pattern, elsewhere the UI
  locale's medium date (`Dec 11, 2026`). The values written are the same: a `date` is ISO
  `YYYY-MM-DD`, a `datetime` is the same instant for the same wall time and display zone as on
  0.15.0. A host Cypress test that typed into those inputs (`cy.get('[data-testid="cell-editor"]
  input').type("2026-12-11")`, `fb-value-N` / `fb-value2-N` of a date, `chart-from` / `chart-to`)
  has to pick in the calendar now (see "Changed").

- **Kanban headers** (J5, TCKQJ9C35E): without `buckets.count_style`, `buckets.name_overflow`
  and `lanes.count_label` a board looks as on 0.15.0 (a pill count, a name on one cut line, the
  bare lane number) and every string reads as before. The column count now carries
  `data-count-style`, the name `data-overflow`. The lanes board's corner over the lane heads is
  `min-h-11` instead of `h-11` (same 44 px unless a column name wraps).
- **`Term`'s locales may hold a plural message** (J5): `Term`, `Translations` and `Messages`
  take `string | PluralMessage` per locale. A host that only writes dictionaries is unaffected;
  one that reads `TRANSLATIONS.APP.X.en` as a `string` narrows it first (`typeof … ===
  "string"`), and `KANBAN_LANE_COUNT_LABEL` is a plural message. `lookup()` still answers a
  string.

### Added

- **The planner's Day preset** (J8c, TCKXFHXM9R): `default_preset: day` / `presets: [weeks, day]`
  (a Weeks / Day control). One day; each row's items as cards side by side, wrapping; rows,
  groups, folds, search and counts as the Week's. Previous / next / today; the preset and the
  day in `?preset=&date=` through the data view's URL state (`usePlannerUrl`), as the calendar's.
  A day of the Week's head opens the Day on it when the host has no `onDayOpen`.
  `planner.renderCard(row, ctx)` (`PlannerCardContext`), else `renderBar`, else the title.
- **The unplaced column** (J8c): `unplaced.enabled` — the window's items with no row value and
  (`undated`) the items with no day, read with their own query (`undated_filter`); folds to a
  strip with its count (`UdcStorage`, or `planner.unplacedFolded` / `onUnplacedFoldedChange`);
  a source and a target of the drag (a drop on it: `canDrop` `{ rowValue: null, unplaced: true }`,
  `beforeChange` `toRow: null`, the row field emptied). `"handled"` lists both again.
- `usePlannerDraggable`, `usePlannerDropTarget` and `usePlannerDrag` in `@jsudc/react/planner`
  (J8c): a host's own elements as a source and a target of the planner's drag.
- **"Move to…"** (J8c): `M` on a focused bar or card, or the item's ⋯ menu (Shift+F10 from the
  keyboard; shown on touch): a row or the unplaced column and the days, through `canDrag`,
  `canDrop` and `beforeChange` (`via: "move-to"`).
- **The planner grid's keyboard** (J8c): one tab stop; arrows between day cells and bars, Home /
  End, Ctrl+Home / Ctrl+End, PageUp / PageDown (a week; the Day: a day), the strip scrolled to
  keep the focus in view; a focused empty day cell is a `gridcell` named "person, date"; row
  heads take the focus. `ScrollFrameRow` takes `headProps` (its `rowheader`'s attributes).
- The ui kit's `DialogContent` takes an optional `onCloseAutoFocus` (J8c), as
  `DropdownMenuContent` does: "Move to…" gives the focus to the moved bar there. A host kit that
  does not pass it on still works; the planner then moves the focus a moment after the close.
- In `@jsudc/react/headless` (J8c): `plannerDayWindow`, `dayCards`, `plannerUndatedFilter`,
  `looseItemOf`, `plannerPlacePatch`, `dayFieldValue`, `plannerNavMove`, `plannerCursorAt` and
  their types. Strings in en / sr / de / it; the column, cards and menu on the `--udc-planner-*`
  and theme tokens, light and dark.

- **The planner renderer** (J8b, TCK23T73UN): `plannerRenderer` / `PlannerRenderer` in
  `@jsudc/react/planner`, read from the view's `planner_options` — a row per value of
  `row_field` (or exactly the host's rows, the empty ones too), the host's groups as panels that
  fold (the corner folds or opens all; kept per collection in `UdcStorage` unless controlled), a
  head of months, ISO weeks and days, today marked with a line two days in, weekends and the
  host's non-working days shaded, bars packed onto lines with `label_days` of room for their
  title, toned by `color_field`. Whole days: a `date` is a civil day, a `datetime` is drawn on its
  day in the display zone; one `list` per window with the calendar's overlap filter; scrolled to
  an end, the strip loads `load_weeks` more without moving. A drag (a real pointer drag, no
  dnd-kit) to another row and / or day, or of a bar's end, asks `canDrag`, `canDrop`, then
  `beforeChange` (a patch, `false`, or `"handled"`), else writes the row field (the dragged-from
  value replaced) and the moved day fields; the strip scrolls near its edges. A bar is a
  focusable button with a label; a click is `onRowActivate`; `onCount` counts items. Strings in
  en / sr / de / it, tokens `--udc-planner-*` in both themes.
- `UdcDataView planner={{ rows, groups, folded, onFoldedChange, canDrag, canDrop,
  beforeChange, onDayOpen, nonWorkingDay, renderBar, renderRowHead }}` (`PlannerHostOptions`).
- In `@jsudc/react/headless`: the planner's model — `plannerWindow`, `plannerWindowFilter`,
  `monthRuns`, `weekRuns`, `isoWeek`, `plannerWeekStart`, `plannerRowsOf`, `placeItems`,
  `plannerPanels`, `packBars`, `plannerPatch`, `draggedDays`, `dayOfValue`, `shiftDayValue` —
  and the host channel (`askPlannerChange`, `PlannerChange`, `PlannerChangeAnswer`).
- The scroll frame writes `--udc-frame-visible-width` a frame after a resize, and only when it
  changed (J8c): content sized by it (the planner's Day column) no longer raises "ResizeObserver
  loop completed with undelivered notifications" when the window is resized.
- The scroll frame no longer spins when its column width measures 0 (a hidden container, jsdom)
  with an `initialColumn` pending: the length probe it appends and removes started its own
  mutation observer again, forever (J8a, not released).

- **One date and one datetime pattern for the whole app** (J6, TCKXEY7M9N):
  `<UdcI18nProvider dateFormat="DD/MM/YYYY" dateTimeFormat="DD/MM/YYYY, HH:mm">`, in the
  `date_format` transform's tokens. A column's own `date_format` wins, then the provider's
  pattern, then `Intl`'s medium format. A `date` never moves; a `datetime` is read on the display
  zone's clock, its `datetime_offset` suffix after the pattern. Applies to table cells, the cards
  renderer, kanban cards (the due date; a `date` / `datetime` field of `footer_fields`, which
  printed the raw value), the card detail dialog, the calendar's event detail, map popups, chart
  tooltips, the filter pills' date operands (which printed the stored `2022-04-13`), a source's
  modified time, and `DatePicker` / `DateRangePicker` without `format`. Not the calendar's and the
  chart's headings and axes, nor the freshness text. New: `useI18n().dateFormat` /
  `.dateTimeFormat` / `.datePatterns`, `useDatePatterns()` and the type `I18nDatePatterns` (root
  and `@jsudc/react/i18n`); `useDateFormat()` → `{ date, dateTime, patterns }` (root); in
  headless, the type `DatePatterns`, `formatPatternParts` (a pattern filled from parts already
  read) and `fieldValueText` (a footer's value); a trailing optional `pattern` on `formatDate` /
  `formatDateTime`, `patterns` on `displayText` and `dates` on `filterWordTokens`'s options.
- **Kanban headers** (J5, TCKQJ9C35E): `buckets.count_style: plain` draws a column's count as
  muted text after its name (plain board and lanes board column heads; a folded cell keeps its
  pill); `buckets.name_overflow: wrap` gives a long name two lines, then "…", and makes every
  column head of the row as tall as the tallest (the lanes board's grid row does it by itself;
  the plain board and the lanes board on a phone set `--udc-kanban-head-h` on `kanban-scroll`
  from the heads' measured heights), the rename input unchanged; `lanes.count_label` shows
  "6 cards" under a lane's name (a folded lane: on its one line), the count's `title` still
  "6 in this lane". The noun is the plural message `KANBAN_LANE_COUNT_LABEL` from
  `TBL_<COLLECTION>`, else `APP` ("{n} card(s)", "{n} kartica / kartice", "{n} Karte(n)",
  "{n} scheda / schede").
- **Plural messages in the i18n layer** (J5): a term's text in a locale may be
  `{ zero?, one?, two?, few?, many?, other }` (`PluralMessage`); `t()` / `tMaybe()` pick the form
  `Intl.PluralRules(intlLocale)` gives for the number `vars.n` (falling back to `other`) and fill
  `{n}` with it formatted in the locale. Plain strings are filled as before. New exports (root and
  `@jsudc/react/i18n`): `formatMessage`, `pluralCategory`, `lookupMessage`, and the types
  `Message`, `PluralMessage`, `PluralCategory`; `makeT` takes an optional `intlLocale`, `lookup`
  an optional `n`.

### Added

- **The scroll frame, `@jsudc/react/planner`** (J8a, TCKJHMW22M): `ScrollFrame`,
  `ScrollFrameHeadLine`, `ScrollFrameHeadCell`, `ScrollFramePanel`, `ScrollFrameRow` and
  `ScrollFrameCell` — a head and panels of rows over columns of equal width on ONE sideways
  scroll (one scroll container, so the head and every panel cannot be at two positions, however
  late the rows come). Sticky head, row heads, panel heads and span labels; `initialColumn` (once
  per mount, also when the content arrives later), `resetKey`, mouse panning on an empty part of
  the grid (`data-no-pan` opts out), an edge auto-scroll for a drag, floating rounded panels with
  a transparent gap, an ARIA `grid`. Tokens `--udc-frame-*` (README, "Scroll frame"). No data
  layer, no optional peer. A new subpath only: nothing existing changes.
- In `@jsudc/react/headless`: `useScrollFrame`, `useScrollFrameColumn`, `ScrollFrameController`,
  `createEdgeAutoScroll`, `resolveLength`, `NO_PAN_SELECTOR`, `PAN_THRESHOLD`, `VISIBLE_WIDTH_VAR`.
- `DatePicker` and `DateRangePicker` (J7, TCKCNPD7TT), exported from `@jsudc/react` and
  `@jsudc/react/ui`, and two new **optional** slots of `UiKit` (`DatePicker?`,
  `DateRangePicker?`): a kit that does not define them gets the default ones, drawn with that
  kit's `Popover` and `Button`, so an existing custom kit keeps compiling and working.
  `useUiKit()` returns `ResolvedUiKit` (the kit with both filled); `resolveUiKit(kit)` does the
  same for a host. Props: `value` (ISO `YYYY-MM-DD` or `null`; `{ from, to }` for the range),
  `onChange`, `placeholder`, `weekStartsOn` (0–6; default the locale's first day where `Intl`
  tells it, else Monday), `format` (the `date_format` transform's tokens; default the locale's
  medium date), `min`, `max`, `clearable`, `disabled`, `aria-label`, `aria-invalid`,
  `defaultOpen`, `autoFocus`, `onOpenChange`, `className`, `data-testid` (`<id>-calendar` is the
  popover, `<id>-clear` the clear control). An outline trigger (32 px, a calendar icon, the
  placeholder when empty), a month grid in the kit's popover — today and the selected day marked,
  month and year buttons ("Go to the previous month" …), two months side by side and the span
  shaded for a range (a second click completes it, one before the start moves the start). Keys:
  arrows by a day / a week, PageUp / PageDown by a month (Shift: a year), Home / End to the
  week's ends, Enter / Space pick, Esc closes and gives the focus back to the trigger; ArrowDown
  on the trigger opens it. The grid is `role="grid"` labelled by the month's live heading
  (`aria-live="polite"`), each day labelled with its full date in the UI locale (", today",
  ", selected"). No new dependency: the grid is drawn by hand.
- Headless (J7): the picker's month model in `@jsudc/react/headless` — `monthWeeks`,
  `startOfWeek`, `weekdayOrder`, `weekdayNames`, `daysInMonth`, `addMonthsTo`, `moveDay`,
  `clampDay`, `isOutOfBounds`, `canShowMonth`, `pickRange`, `rangeMark`, `localeWeekStart`,
  `formatPickerDate`, `formatPickerRange`, `dayLabel`, `monthLabel`, `parseIsoDay`, `isoDay`,
  `splitWall`, `joinWall` and the types `DateRange`, `Weekday`, `YearMonth`; `datePatternOf`
  (the date part of a column's `date_format`).
- `CellEditor dateFormat`: the pattern a date editor shows its day in; the table passes its
  column's `date_format`. `UiPopoverContentProps["aria-label"]` (optional).
- Terms (en / sr / de / it): `APP.DATE_PICK`, `DATE_PICK_RANGE`, `DATE_DIALOG`,
  `DATE_PREV_MONTH`, `DATE_NEXT_MONTH`, `DATE_PREV_YEAR`, `DATE_NEXT_YEAR`, `DATE_CLEAR`,
  `DATE_TODAY`, `DATE_SELECTED`, `DATE_TIME`.

- `kanban_options.card.tags_color: field` (J4, TCKUMW3YPU): a kanban tag takes the colour its
  value has elsewhere in jsudc — a `lookup` / `lookup_array` field's `color_field` (drawn as the
  lookup chip: a tone as its badge, another name with `data-color` and the host's `--udc-chip-bg` /
  `--udc-chip-fg`, class `udc-lookup-chip`), else the `render_options.map` of the view's column
  for the field (the badge's `BADGE_TONE`; a hidden column works too), else today's grey. A
  coloured tag has no border.
- `kanban_options.card.body_icon` (J4): an icon name (a bundled lucide name such as `building-2`,
  with or without `lucide:`, or a name registered with `UdcProvider icons`) drawn before the
  body's first line, 14 px, `--muted-foreground`, `aria-hidden` (`kanban-card-body-icon`). Not
  drawn when the body is empty; an unknown name draws nothing and warns once per name in
  development.
- `KanbanHostOptions.renderCardBody(row, { opts, schema })` (J4, web only): the host's content
  inside the card, in its column, in the drag overlay and on the lanes board; the frame, drag, the
  keyboard move, the focus ring and open stay the kanban's. `undefined` draws the kanban's own
  body for that card. `KanbanCardBodyContext`.
- `--udc-chip-height` (J4, default `1.25rem`): the height of a kanban tag, of its "+N" and of a
  lookup chip. With `--udc-chip-font-size` (now also read by the tags, default `11px`) a host
  reaches `22px` / `12px` without touching markup.
- Headless (J4): `useCardTags`, `cardTagValues`, `tagColumnOptions`, `CardTag`,
  `warnUnknownCardIcon`; web: `cardBodyIcon`, `KanbanCardLookProvider`.

- Table tokens and header options (J3, TCKUWD5Q3U): `--udc-table-header-height`,
  `--udc-table-header-weight`, `--udc-table-header-bg` (every header cell, pinned, checkbox,
  row-actions, add-column and filler cells, the column menu's fade), `--udc-table-header-color`,
  `--udc-table-header-line`, `--udc-table-header-shadow`, `--udc-table-cell-px` (header and body
  alike), `--udc-table-sort-color`, `--udc-table-sort-rest-opacity`,
  `--udc-table-divider-color`; README "Table tokens", `tokens.css`. The view's `sort_indicator`
  and `column_dividers` with the props `sortIndicator` (`"always"` | `"sorted"`) and
  `columnDividers` on `UdcDataView` / `TableRenderer` (and `RendererProps`), laid over them:
  the ↕ of an unsorted sortable column at rest (14 px, 0.4), and a 1 px × 16 px divider at the
  right edge of each header but the last — on a resizable column the resize handle's line at
  rest, which turns into the full-height `--primary` line on hover, focus and drag; a
  `ColumnDivider` without a handle elsewhere. `resolveTableHeader`, `DEFAULT_TABLE_HEADER`,
  `SortIndicatorMode`, `TableHeaderOptions`. The example app has `/header/companies` and
  `/header/boards`, linked from `/examples`.
- Toolbar density tokens (J2, TCKFEJ7FN5): CSS variables for the data view's toolbar, read with
  today's values as fallbacks so nothing changes until a host sets one —
  `--udc-toolbar-control-height` (search box, Filter button, filter chips, the paging toggle in
  the toolbar), `--udc-toolbar-font-size`, `--udc-toolbar-line-height`, `--udc-toolbar-gap`,
  `--udc-search-bg`, `--udc-search-border`, `--udc-search-shadow` (`none` keeps the focus ring),
  `--udc-search-radius`, `--udc-search-inset`, `--udc-search-width`, `--udc-count-color`,
  `--udc-count-font-size`. Listed with defaults in `tokens.css` and the README ("Toolbar
  tokens"). The example app has `/density/companies`, linked from `/examples`.
- `chrome.toolbarPlacement` and `chrome.pagingTogglePlacement` (J1, TCKXN5KN6K): where the data
  view's toolbar and its pages / infinite toggle stand. `toolbarPlacement: "outside"` draws the
  toolbar as a row of its own on the page, the sibling before `data-view-frame`, with no border or
  background, the frame's side inset and an 8 px gap (`--udc-data-view-toolbar-gap`); the frame
  then encloses only the renderer, and the filter pills, folder bar and bulk bar are rows between
  the two. `pagingTogglePlacement: "toolbar"` draws the toggle in the toolbar after the row count
  and before `toolbarEnd`; the row above is not rendered when it is left with neither title nor
  tabs. `toolbar: false` with the toggle in the toolbar draws no toggle. Both default to today's
  placement (`"inside"`, `"above"`) in either preset, so the markup and classes of a view that
  does not set them are unchanged; `resolveChrome` returns the two new keys (a test that compares
  its whole result with `toEqual` needs them). New types `UdcDataViewToolbarPlacement` and
  `UdcDataViewPagingTogglePlacement`. `BulkBar` and `FolderBar` take an optional `className`.
  The example app has `/layout/<collection>` with both set (`/layout/companies`,
  `/layout/tickets`), linked from `/examples`.
- Resizing table columns by hand (TCK6Y3UJTW): drag the handle (pointer events with pointer
  capture, mouse and touch; the column follows live, clamped to the floor and the ceiling;
  Escape puts the width back), or focus it and press Left / Right (`keyboard_step`), Home (the
  floor), End (the ceiling); a double click or Enter drops the dragged width
  (`reset_on_double_click`). A press does not sort. The handle's name is the new term
  `APP.COL_RESIZE` ("Resize column {label}", in en / sr / de / it).
- A dragged width goes first in `layoutColumnWidths` (`LayoutOptions.manual`, held within
  `LayoutOptions.bounds`): the column is fixed at it, also a `fill` one, and the other `fill`
  columns share what is left. `hide_below` is unchanged; virtualised and infinite lists keep
  working during and after a drag. `th[data-resized]` marks a column with a dragged width.
- `columnResize?: false | Partial<ColumnResizeOptions>` on `UdcDataView` (passed to the renderer
  as `RendererProps.columnResize`, web only) and `TableRenderer`, laid over the view's
  `column_resize`: the host's word wins. `false` turns every handle off, also a column's
  `resizable: true`. The view's block and a column's `resizable` are read loosely, so a server
  on an older `@jsudc/core` that sends neither gets the defaults: on.
- `persist: local` keeps the widths through `UdcStorage` and restores them on the next mount (a
  width of a column that is gone or no longer resizable is ignored, one out of bounds clamped);
  `persist: none` keeps them in component state only.
- Exports: `ColumnResizeOptions`, `ColumnResizeProp`, `DEFAULT_COLUMN_RESIZE`,
  `resolveTableResize` from the root; those and `columnResizeBounds`, `clampColumnWidth`,
  `appliedColumnWidths`, `loadColumnWidths`, `saveColumnWidths`, `columnWidthsStorageKey`,
  `useColumnWidths` from `@jsudc/react/headless` and `@jsudc/react/table`; `ColumnResizeHandle`
  from `@jsudc/react/table`.

### Changed

- jsudc's date editors use the kit's pickers (J7, TCKCNPD7TT); this replaces the native inputs
  by design and is the one visible change. The table's inline `date` editor opens with its
  calendar out, the focus on the value's day: a pick commits, Esc cancels, Tab commits and moves
  on, Enter on the trigger commits, leaving the editor commits (as before). The `datetime` editor
  is the picker and a plain time field (`cell-date`, `cell-time`), still the wall time in the
  display zone (TCKYRE3WMJ): Tab goes from the day to the time, Shift+Tab back, Esc in its
  calendar closes the calendar only. The filter builder's date value is a `DatePicker`
  (`fb-value-N`), its `between` one `DateRangePicker` (`fb-value-N`; there is no `fb-value2-N`
  for a date any more); a list operator (`in`) keeps its text field. The chart's custom window is
  a picker and a time field per end (`chart-from`, `chart-from-time`, `chart-to`,
  `chart-to-time`). `useUiKit()`'s return type is `ResolvedUiKit`, a subtype of `UiKit`.

## [0.15.0] - 2026-12-10

### Read first: what a host gains, and what stays

- **The lanes board changes its look with no option set** (TCK59FPQC5): a cell's "+ Add ticket"
  row is drawn only while the pointer is over that cell or the keyboard focus is in it, on a
  device that hovers (on touch every row is still shown). The rows are still in the DOM, in the
  tab order and in the accessibility tree; they only fade (opacity), so nothing moves. A host
  Cypress test that clicks a cell's `kanban-add-bottom` with a real pointer is unaffected; one
  that asserts it `be.visible` by opacity, or a screenshot test, sees the change. To keep 0.14.0's
  look: `kanban_options.buckets.add_ticket_visibility: always`.
- **The plain kanban is unchanged**: same DOM, classes and test ids as 0.14.0 (one attribute more
  only while something is dragged: `data-dragging` on the board's root), unless the view sets
  `add_ticket_visibility: hover`, which gives each column's top and bottom rows the same rule per
  column.

### Added

- `kanban_options.buckets.add_ticket_visibility: always | hover` (TCK59FPQC5). Not set: `hover`
  on the lanes board, `always` on the plain one; set: that value on both. Under `hover` the row
  (its container: `data-add-visibility="hover"`, `data-open` while the inline form is open) shows
  while the pointer or the focus is in its cell or column (`:hover` / `:focus-within` on
  `udc-add-reveal-host`), and stays while its form is open; a 100 ms opacity fade, none under
  `prefers-reduced-motion: reduce`; always visible under `@media (hover: none)`. The rule is in
  both `styles.css` and `styles.scoped.css`. `show_add_ticket_button: false` and read-only still
  draw no row at all.
- While a card or a column is dragged the board's root carries `data-dragging="card"` /
  `"bucket"` (`kanban` on the plain board, `kanban-lanes` on the lanes board); no "+ Add ticket"
  row shows under the pointer during a drag.

## [0.14.0] - 2026-12-10

### Read first: what a host gains, and what stays

- **The kanban board gets a host channel and a lanes mode, both opt-in.** A host on 0.13.0 that
  changes nothing gets the same board: the same DOM, test ids, requests and writes (the plain
  kanban's tests run unmodified, ours and the example's `kanban.cy.ts`).
- **One change every host gets, in a narrow window only** (TCKPFXRCM6): when the data view's pane
  is narrower than its header, the header's tab group scrolls inside itself and the toolbar's
  right-hand group wraps onto a second line, so a 360px page no longer scrolls sideways. At
  desktop widths nothing moves. A host test that measures the toolbar on a phone-sized viewport
  may see it one line taller (see Fixed, below).
- **`<UdcDataView kanban={{ beforeMove, canDrop, onCardOpen }}>`** lets the host confirm, rewrite,
  refuse or take over a card move, refuse a column (or a cell) per card, and open its own card
  page — the calendar's `calendar` prop, for the board.
- **`kanban_options.lanes`** (YAML) and **`kanbanLanes`** (a data prop) split the board by a field:
  buckets across, one lane per value down (an enum, a lookup, or an array field where a card with
  two values shows in both lanes). A drop is ONE `update` of the order, the bucket and the lane
  field, through the same `beforeMove` (now with `fromLane` / `toLane`). Lanes and columns fold
  (kept per board), "Move to…" (`M`) moves a card without a pointer, and below 640px of the
  board's width one lane is shown at a time under a lane picker.
- **Not there:** editing lanes on the board, lanes inside lanes, WIP limits. React Native ignores
  lanes.
- **To try it:** add `lanes: { fields: [<an enum or lookup field>] }` under `kanban_options`; the
  board opens plain and a "Lanes:" select appears. The example app's tickets board does exactly
  that, with a `beforeMove` asking before a ticket enters Done (`examples/app/frontend/src/
  ticketsKanban.tsx`) and the Cypress spec `kanban-lanes.cy.ts`.

### Added

- The kanban's host channel (TCKCRNTQPD): `UdcDataView kanban` takes `KanbanHostOptions`, functions
  only, read anew on each call (`useKanbanHost`), as the calendar's `calendar` prop. Types from the
  root, the types and helpers from `@jsudc/react/headless` (`kanban/host.ts`).
  - `beforeMove({ row, fromBucket, toBucket, fromLane, toLane, order, patch })` is asked once per
    card drop (a reorder inside a column included) before anything is written, with the order and
    patch the kanban would send (after a reindex, the final ones). A patch is sent in its place in
    one `update` with the row's id and version; `false` sends nothing and the card goes back;
    `"handled"` sends nothing and lists the cards again. While pending the card stays where it was
    dropped; a rejection or any other answer is the failed-move toast. `askBeforeMove` is the pure
    part. Quick-add, column reorder, rename and delete are not asked about.
  - `canDrop(row, { bucket, lane })` is asked at drag start for every other column; a refused one
    is no drop target (left out of the collision detection, no placeholder shift) and is drawn
    dimmed with `data-drop-refused` on `kanban-column` (`refusedBuckets`).
  - `onCardOpen(row)` replaces `CardDetailDialog`: a click and Enter call it.
  - `lane` / `fromLane` / `toLane` are `null` on the plain board; the lanes board (below) sets
    them.
- `persistOrder` takes an optional `confirm(order, row)`, asked once after any reindex with the
  final update row; it answers `{ send }` or `{ skip: "cancel" | "handled" }`, reported back as
  `skipped`.
- `kanban_options.board.buckets_editable: false` hides rename (double click and menu item) and
  delete; the column menu is not drawn when it would be empty.

- The kanban's lanes mode (swimlanes, TCK3FD7NKT): with `kanban_options.lanes.field` (or the host's
  `kanbanLanes.field`) the board draws the buckets across and one lane per value of that field down,
  each card in its bucket × lane cell — one CSS grid with subgrid rows, column heads sticky on top,
  lane heads sticky at the left, the board's own scroll container. Its own component tree
  (`kanban/lanes/`), sharing the card list, the lookup batch, `persistOrder`, the card body and the
  host channel.
  - Lanes: the host's list, else an enum's values in order (the priority's tones when it is
    `card.priority_field`), else the values the cards hold, by label (lookup batch); a no-value lane
    last; `hide_empty` drops lanes without a card.
  - A drop writes ONE `update` (order, the bucket when it changed, the lane field when it changed)
    through `beforeMove`, now with real `fromLane` / `toLane`; `canDrop(row, { bucket, lane })` is
    asked per cell; a host lane with `droppable: false` refuses cards from other lanes. The order
    is the bucket's: a drop in a cell lands between its cell neighbours (`planCellDrop`).
  - A card with several lane values (`lookup_array` / `string_array`) is drawn in each lane; a drop
    replaces the value of the lane it was dragged from (`laneValueAfter`, see the README).
  - Lane heads count the cards drawn in them, column heads each card once; a "+ Add" per cell
    inserts with the lane's value; `max_visible_tickets` counts per cell.
  - `UdcDataView kanbanLanes` (`KanbanLanesProp`, data: `field`, `onFieldChange`, `lanes`,
    `emptyLabel`, `hideEmpty`); without `field` a "Lanes:" select offers `lanes.fields`. A switch
    of the lane field (to none and back) keeps the queries and the scroll container.
  - The model is in `@jsudc/react/headless` (`lanesOf`, `groupCells`, `planCellDrop`,
    `laneValueAfter`, `laneQuickAddRow`, `refusedCells`). `useKanbanHost` gains `canDrop`;
    `PendingMove` an optional `patch`; `KanbanCardBody` an optional `hidePriority`; the column
    header's content is `BucketHeadParts` (the plain column draws the same DOM).

- The lanes board's second half (TCK672TUCJ): folding, "Move to…", grid roles, a phone layout.
  The plain kanban (no lane field) gets none of it — no fold button, no new DOM or test id.
  - Folding: a lane folds to one line (chevron, label, total) whose cells show only their count
    (`kanban-cell-count`, "–" for none); a column folds to an 8.5rem track whose cells show a count
    pill; folded cells are no drop target. "Fold / unfold every lane" in the corner cell. Buttons
    `kanban-lane-fold`, `kanban-column-fold`, `kanban-fold-all` with `aria-expanded` and
    "Collapse / Expand <name>" labels (APP `KANBAN_FOLD`, `KANBAN_UNFOLD`, `KANBAN_FOLD_ALL`,
    `KANBAN_UNFOLD_ALL`); `data-folded` on `kanban-lane`, `kanban-column-header` and `kanban-cell`.
    The column and corner buttons show on hover / focus where the device hovers, always on touch.
  - The folds are kept per board and per lane field through `UdcStorage` under
    `udc:kanban:lanes:<collection>:<boardId>` (`{ columns, lanes: { <field>: [...] }, phoneLane }`,
    the no-value lane as `""`; ids the board no longer has are ignored), or controlled by the host:
    `kanbanLanes.folded` (`KanbanFolded`: `{ lanes?, columns? }`) + `onFoldedChange(next)`; with
    `folded` given nothing is stored. Store and hook in `@jsudc/react/headless` (`lanes/fold.ts`).
  - "Move to…" on a lanes card (its new "…" menu, `kanban-card-menu` / `kanban-move-to`, or `M`
    while it has focus): a dialog with a column, a lane and top / bottom of the cell
    (`kanban-move-to-bucket`, `kanban-move-to-lane`, `kanban-move-to-position`,
    `kanban-move-to-confirm`), offering only the cells a drag may reach (`canDrop`, lanes with
    `droppable: false`). Confirming is a drop: one `beforeMove`, one `update`, the multi-value rule
    replacing the lane it was opened from. The target lane / column unfolds and the focus returns
    to the card in its new cell. Space + arrows stay as they are.
  - The lanes board is an ARIA grid: `role="grid"` with `aria-rowcount` / `aria-colcount`, the
    header row and each lane `role="row"`, column heads `columnheader`, lane heads `rowheader`,
    cells `gridcell` labelled by their column's and lane's names; cards stay buttons.
  - Below a container width of 640px (a `ResizeObserver` on the board's scroll box, not the
    viewport) one lane at a time: a lane picker (`kanban-lane-picker`, each lane with its count)
    above that lane's columns, which scroll sideways; no lane heads, no folding. The picked lane is
    kept with the folds. The page does not scroll sideways at 360px.
  - `BucketHeadParts` takes optional `nameId`, `folded` (no menu) and `children`.

Without the `kanban` / `kanbanLanes` props, `buckets_editable` and `lanes`, the board's DOM, test
ids and requests are as in 0.13.0.

### Fixed

- The lanes board crashed with "Maximum update depth exceeded" when a card was dragged near a
  lane's lower edge while the board was scrolled down (found by the lanes e2e, TCKPFXRCM6): the
  hovered cell grew its lane, the browser's scroll anchoring shifted the board so the pointer
  was over the next lane, the card moved there, the lane shrank back, and so on. The lanes
  board's scroll box (`kanban-scroll`) now has `overflow-anchor: none`; the plain board is
  unchanged.
- The data view no longer makes the page scroll sideways in a 360px window (found by the lanes
  e2e, TCKPFXRCM6): the header's tab group (`tab-switch`, and the paging toggle beside it)
  scrolls inside itself when it is wider than the pane, and the toolbar's right-hand group (a
  renderer's toolbar entry such as the board switcher, the live pill, the freshness and the row
  count) wraps. At desktop widths nothing moves.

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
  is drawn in the time grid as a segment in each day column it touches. `isAllDay` is the length
  alone, `eventsOnDay` returns the events that overlap the day: a host that called it for a
  month list switches to `eventsStartingOn`.

### Added

- Working windows per day from the host (TCKXF2PC3J). `CalendarHostOptions.workingWindows(day,
  timeZone)` returns `[from, to)` ranges in minutes of the display zone's wall clock for one day
  column of the time grid; everything outside them is shaded (`cal-off-hours`, `data-from` /
  `data-to`), in place of `business_hours`. Ranges are clamped to 0–1440, sorted and merged, one
  with `from >= to` is ignored, an empty array shades the whole day. The host converts the
  owner's hours into the display zone. The grid still opens at `scroll_to_hour`, else at
  `business_hours`. Headless: `normalizeWindows`, `outsideWindows`, `shadedMinutes` and the type
  `MinuteRange` (also from the root). Without the key the shading is `business_hours`, as before.

- The calendar across zones (TCKCHJM5X9). The day the display zone changes its offset keeps its
  24 equal hour rows (drag, resize and the now line count on them), and is marked: its day
  header carries an arrow and the new offset (`cal-clock-change`, `data-direction`
  `forward` / `back`; "Clocks go forward 2:00 → 3:00, now UTC+2" as its tooltip and for a screen
  reader); the wall time the clocks skip is hatched and labelled "2:00–3:00 does not exist"
  (`cal-clock-skipped`); the one they repeat is labelled with both offsets, "2:00 UTC+2 / UTC+1"
  (`cal-clock-repeated`, "happens twice" in its tooltip). The lanes of a day column are laid out
  from where the events are drawn, so two events an hour apart on the repeated hour sit side by
  side. With `calendar_options.zone_field`, an event kept in a zone whose clock reads otherwise
  than the display zone's adds its own wall time and the zone's city: `15:00 – 16:00 (9:00 New
  York)` in the block (and its label), `Mon 29 Mar, 15:00 – 16:00 (9:00 – 10:00 New York)` in
  the detail, dated when that clock is on another day; an empty or unknown zone, or one keeping
  the display zone's time, adds nothing. Headless: `clockChangeOn`, `clockChangeSpan`,
  `ClockChange`, `wallTimeText`, `layoutDayLanes`, `eventZoneOf`, `ownZone`, `eventTimeLabel` and
  `CalendarEvent.zone`; `eventWhenText` adds the own zone. New i18n keys `APP.CAL_CLOCK_FORWARD`,
  `CAL_CLOCK_BACK`, `CAL_CLOCK_SKIPPED`, `CAL_CLOCK_TWICE`, in every locale.

- The calendar's host channel and series (TCK3JWFQ96). `UdcDataView` takes a `calendar` prop
  (`CalendarHostOptions`, functions only), handed to the renderer as `RendererProps.calendar`
  (optional, so a host renderer keeps compiling). Its `beforeChange({ row, kind, patch })` is
  asked before a move, a resize, an edit in the detail or a Delete writes (`kind` `move`,
  `resize`, `edit`, `delete`; `patch` `null` for a delete; creating is not asked about) and
  answers a patch (sent in place of the calendar's, with the row's id and version; for a delete
  any object goes on), `false` (nothing sent, the event snaps back) or `"handled"` (nothing sent,
  the window is listed again); a rejection is a failed move. While it is pending a dragged event
  stays where it was dropped; the prop is read anew on each call. With `series_field` an
  occurrence of a series gets a repeat mark (`cal-series`, "Repeats", `data-series`) on its
  block, all-day bar, month chip and agenda row, and ", Repeats" in its block's label.
  Headless: `CalendarHostOptions`, `CalendarChange`, `CalendarChangeKind`, `CalendarChangeAnswer`,
  `CalendarChangeOutcome`, `askBeforeChange`, `useCalendarHost`, `moveKind`, `moveDaysKind`,
  `isSeriesRow` and `CalendarEvent.series`; the four types also from the root. New i18n key
  `CAL_SERIES` in every locale. Without the prop and the key nothing changes.

- All-day events as dates (TCKFCUF6WK). With `all_day_field`, `start_date_field` and
  `end_date_field`, a row whose flag is `true` is an all-day event over its two dates in every
  display zone: a 1 May holiday is on 1 May at UTC+14 and in Los Angeles, and an all-day
  28 March 2027 is all-day on Belgrade's 23-hour Sunday. Its timestamps are not read. The flag
  alone decides the all-day row: a timed row of any length stays in the time grid, a segment per
  day. The window lists, next to the timed overlap, the flagged rows whose dates overlap its days
  (one `or`), so a three-day event begun before the window is listed and drawn from its first
  day. An all-day bar drags sideways and resizes by its ends a day at a time, writing the two
  dates and no timestamp; a click on an empty day of the all-day row (shown even empty) adds an
  all-day row of that day. In the month an all-day event is a chip at the top of every cell it
  covers, and a drag moves it by days; the agenda lists it as "All day" on each of its days; the
  detail names its dates. Headless: `CalendarEvent.allDay` and `days` (`EventDays`, two
  `CivilDay`s), `toEvents(rows, opts, labels, timeZone)`, `civilDayOf`, `daysSpan`, `withDays`,
  `monthCellEvents`, `coversDay`, `allDayBars` (`AllDayBar`), `allDayPatch`, `dragDays`,
  `sameDays`, `canCreateAllDay`, `daysText`, and `newEventRow({ allDay })`. Without the three keys
  nothing changes: an event 24 hours or longer is all-day, as before.

- The calendar's `agenda` preset (TCKFW2NY2Q): the `agenda_days` from the anchor as a list, a
  day per section with its events, all-day ones first ("All day") and then the timed ones by
  start; a day without events is left out, and an empty window shows "Nothing in this period"
  (`CAL_AGENDA_EMPTY`). An event across several days is listed on each. A row opens the detail
  popover as a block does (a busy row opens nothing); nothing is dragged and nothing is created
  in an agenda. Previous / next move the window by `agenda_days`; the preset is kept in the URL
  (`?preset=agenda`) like the others. Headless: `agendaDays(events, days, timeZone)`, the type
  `AgendaDay`, `WindowOptions`, `AGENDA_DAYS_DEFAULT`; `presetDays` and `computeWindow` read
  `agenda_days` (optional in their options type), and `stepAnchor` takes the options as an
  optional fourth argument (without it an agenda steps 14 days). New i18n keys
  `CAL_PRESET_AGENDA` and `CAL_AGENDA_EMPTY` in every locale.

- The calendar's legend (TCK2EEYK7J): with `calendar_options.group_field` a strip under the
  toolbar lists one toggle per value, an enum's value or a lookup target's `label_field`, with a
  swatch (`color_map`'s when the group is the `color_field`, else the colour of the value's first
  event, kept while it is hidden). A hidden value is in the view's URL state (`?hide=`, once per
  value), so a reload keeps it, and is not asked from the server: the window's `list` gains `in`
  on the field with the values still shown (`not_in` the hidden ones for a lookup with more
  targets than one page of options). With every value hidden nothing is asked. Headless:
  `useCalendarGroups`, `useLegendEntries`, `groupCondition`, `withGroupCondition`,
  `groupFieldDef`, `HIDE_PARAM`. New i18n keys `CAL_LEGEND`, `CAL_LEGEND_HIDE`,
  `CAL_LEGEND_SHOW`, `CAL_LEGEND_ALL` in every locale.

- The calendar draws a row's own look (TCKJ3WC5W9). `color_value_field`: the row's colour when
  it is a CSS colour (`safeCssColor`), else the `color_map` entry, else the accent, so labels
  and colleagues' calendars can be coloured at run time; `red; background:url(x)` is drawn in
  the fallback. `style_field`: `tentative` is lighter with a dashed outline, `cancelled` fainter
  and struck through, `busy` hatched with the translated "Busy" (`CAL_BUSY`, every locale) in
  place of the title; a busy block, chip or all-day bar is not a button: it opens no detail and
  never drags. jsudc renders a busy row's title nowhere, but that is not privacy: the host's
  server must not send it. `editable_field`: `false` removes the drag, the resize handles, the
  month chip's drag and the detail's editors and Delete for that row; a collection that cannot
  `mutate` stays read-only for every row. Blocks and chips carry `data-look`. Headless:
  `CalendarEvent` gains `look` and `editable`; `toEvents(rows, opts, labels?)` takes the busy
  label; `eventLook(row, opts)` and `rowEditable(row, opts)` are new; `eventTint(color,
  strength, look?)` and `titleLook(look)` draw a look. Without the three keys the calendar
  draws exactly as before.

- A display zone the host owns (TCK5NQ69C6): `TimezoneProvider zone={…} onPick={…}`, the way
  `UdcI18nProvider locale` is controlled. With `zone`, `useTimezone().timeZone` is that zone (an
  old IANA name under today's, an invalid one the browser's), `followsBrowser` is `false`,
  nothing is read from or written to `udc-tz`, and `setTimeZone` / `setPickerOpen` do nothing; a
  new `zone` re-renders without a remount. The calendar header's zone chip calls `onPick`, and
  is plain text, not a button, for a host-owned zone without one. `TimezoneState` gains
  `controlled` and `onPick`; `TimezoneProviderProps` is exported. Without `zone`, as before.

- A `datetime` shows its zone's offset when its wall time is ambiguous (TCKJP59Y9R). On the
  night the clocks go back, `2027-10-31T00:30Z` and `2027-10-31T01:30Z` both read `02:30` in
  `Europe/Belgrade`; they now read `31 Oct 2027, 02:30 UTC+2` and `… 02:30 UTC+1`, while
  `2027-10-30T08:00Z` stays `30 Oct 2027, 10:00`. A column's `datetime_offset` chooses:
  `ambiguous` (the default: only a wall time that occurs twice in the display zone), `always`,
  `never`. `formatDateTime(value, intlLocale, timeZone?, offset?)` takes the mode and
  `displayText` passes the column's, so the table cell, the record and card detail and the
  cards write it; a `date_format` transform still writes only what its pattern says. The
  calendar's event detail adds it to each end by the `start_field` / `end_field` column's mode,
  through the new headless `eventWhenText(ev, intlLocale, zone, offsets?)` and
  `eventOffsets(opts, columns)`. Also new in `@jsudc/react/headless`: `wallTimeRepeats(instant,
  zone)` (whether the clocks repeat that instant's wall time, decided from the offsets an hour
  either side) and `offsetSuffix(instant, zone, mode)`. The offset is `offsetLabel`'s, as the
  calendar's zone label writes it (`UTC+2`).

- The host's clock (TCKHNYFX2M): `UdcClockProvider now={() => epochMs}`, and `UdcProvider
  now={…}` which mounts it, exported from the root and `@jsudc/react/headless` with
  `useUdcNow(everyMs)` and `useUdcClock()`. The calendar's today and now line, the freshness
  pill's age, the end of a chart's window, a kanban card's overdue and a new tree reply's
  timestamp read it instead of `Date.now()`. A new `now` whose clock moved is picked up at
  once, without a remount; a new function on a clock that did not move is not a move (so
  an inline `now` does not refetch a chart every render). Without a provider nothing
  changes. The calendar's day headers carry `data-today` on today's.

### Changed

- `allZones()` and `browserZone()` answer today's IANA names (TCKTYUPM2M). ICU, so `Intl` in
  Node 24, Chromium and Hermes, still answers 19 old names (`Asia/Katmandu`, `Asia/Calcutta`,
  `Europe/Kiev`, `America/Godthab`, …): `allZones()` lists `Asia/Kathmandu`, `Asia/Kolkata`,
  `Europe/Kyiv`, `America/Nuuk` instead, each once and sorted, on the `Intl.supportedValuesOf`
  path and on the bundled `IANA_ZONES` path (Hermes), whose list now holds the current names; a
  runtime browsing from Kyiv gets `browserZone() === "Europe/Kyiv"`. The table is
  `ZONE_RENAMES`; a runtime that cannot format a new name keeps the old one. `isValidZone` still
  accepts the old names, and a stored `udc-tz` with one keeps working: the provider reads it,
  and `setTimeZone` stores it, under today's name.

- The calendar lists every event that overlaps its window, and a timed event across midnight
  stays in the time grid (TCKY7TU6NT). `windowFilter` no longer sends `between` on the start: it
  asks for `start <= window end AND (end >= window start OR start >= window start)` with `and` /
  `or` / `lte` / `gte`, so yesterday's 23:00–01:30 is in today's day view and a three-day event
  begun last week is in this week; a row with an empty end is listed when its start is in the
  window, as before. `windowFilter` now reads `end_field` too (its `opts` is
  `Pick<CalendarOptions, "start_field" | "end_field">`). `isAllDay` is the length alone: 24 h or
  longer goes to the all-day row, crossing midnight no longer does (its `timeZone` argument is
  optional and unused). `eventsOnDay` returns the events that overlap the day, and
  `verticalSpan` clips the top at 00:00 for a segment that began on an earlier day; the new
  `segmentOf(ev, day, zone)` says whether a day's segment continues `before` / `after`. The time
  grid draws such an event as a segment in each column it touches (`data-continues-before` /
  `data-continues-after`, the cut corners square); dragging any segment moves the whole event and
  keeps its length; resize-start is on the first segment only, resize-end on the last. The month
  grid keeps a timed event on its start day through the new `eventsStartingOn` (what
  `eventsOnDay` did until now — a host calling `eventsOnDay` for a month list switches to it).

- The optional peer `react-router` accepts version 8: `^7 || ^8` (TCKM53WUD6). A host on
  react-router 8 installs without a peer warning. `@jsudc/react/react-router` uses only
  `useNavigate` and `useSearchParams`, which version 8 kept as they were; the package's
  tests and typecheck pass against 7.18 and 8.5.

### Fixed

- The web's `datetime` editor reads and writes in the display zone (TCKYRE3WMJ). It opened at the
  first 16 characters of the stored text (the UTC wall time of a `…Z` value) and read what was
  typed in the browser's zone, so a browser in New York with Belgrade on display saved 09:00 as
  `14:00Z` instead of `08:00Z`. Now the inline cell editor and the calendar's event detail open at
  the instant's wall time in `useTimezone().timeZone` and resolve what is typed there: a wall time
  the clocks skip lands past the gap (`02:30` on 28 Mar 2027 in Belgrade is `01:30Z`), one they
  repeat is the first of the two (`02:30` on 31 Oct 2027 is `00:30Z`). `toEditorValue(v, kind,
  timeZone?)` and `fromEditorValue(raw, kind, def, timeZone?)` take the zone (default the
  browser's, now the same both ways); `CellEditor` takes an optional `timeZone` (default the
  display zone); `wallInputValue` / `wallInputIso` are the conversions on their own. Text that is
  not a date and time is a field error ("must be a date and time") instead of a thrown
  `RangeError`. The chart's custom window was already zoned and is unchanged.

- `verticalSpan` on the day the clocks go back: an event that starts before the change and ends
  after it inside the repeated hour (02:30 → 03:00 UTC+2, which the new clock reads 02:00) was
  drawn with no height; its end is now read on the old clock while that is inside the repeated
  stretch (TCKCHJM5X9).

## [0.12.0] - 2026-12-03

0.11.0 was prepared (2026-11-30) but never published; this release contains it, and its
entries are folded in below.

### Added

- The filter builder edits any `FilterNode` (TCK2EEND37). A group is a pair of
  parentheses with one connective for all its members (*all* = `and`, *any* =
  `or`) and a *match / do not match* switch (`{ not: … }`); the root is a group
  too, and groups nest without a depth limit (`maxDepth` caps it). A condition
  is negated through its operator: *does not contain*, *does not start with*,
  *does not end with*, *is not between* are sent as `{ not: <condition> }`. A
  row can *make a group* (the row in parentheses with the other connective)
  and a group can *ungroup*. What Apply sends is in the normal form of
  `normalizeFilter` (`@jsudc/core`): a flat and-ed list is still
  `{ and: [...] }`, so 0.8.0 links open unchanged. The "Custom filter" pill is
  gone: a tree from a link or a saved view opens as groups.
- The builder's rows: a field is named by its label, never by an icon alone; a
  yes/no field is one *Yes | No* switch with no operator; an enum or lookup
  field is a multi-select of its labelled options (a search box when there are
  many) instead of comma-separated text; a date or number field gets its own
  input; an unfinished condition is marked, counted in the footer ("1
  unfinished condition is left out") and left out of Apply. "Reads as" writes
  the whole draft as one sentence with its parentheses and AND / OR / NOT;
  pointing at a group lights its part.
- The builder's text mode: a *Builder | Text* switch edits the same draft as
  text (`parseFilterText` / `formatFilterText` of `@jsudc/core`), with what may
  come next at the caret (Tab takes the first), errors with their position and
  the offending part marked, and Ctrl/⌘+Enter to apply. While the text does not
  read, Apply and Builder are disabled. `textMode={false}` hides it.
- `FilterBuilder` takes `schema` (an enum's values, a lookup's target),
  `maxDepth`, `countMatches` and `textMode`; all optional. `UdcDataView
  filterMatchCount` turns on the footer's "4 of 12 rows match".
- Pills: one per member of the root group; a group is one pill in its
  parentheses (the whole text in the tooltip); a negated group or root is
  styled apart and starts with "not"; an *any* root joins its pills with "or".

Fallbacks for Hermes, React Native's engine (React Native 4/19, TCK9C7M75T): the device smoke
test on the Android emulator found two `Intl` members missing there. Where the runtime has them
(every browser, Node) they answer as before, so the web's output does not change.

- `formatDateRange(fmt, start, end)` (and `formatRangeFallback`, `RANGE_SEPARATOR`) in
  `@jsudc/react/headless`: `Intl.DateTimeFormat#formatRange` when present, otherwise the range
  built from the two dates' `formatToParts` (the shared fields once: `Oct 26 – 30, 2026`). The
  calendar's window title (`windowLabel`) uses it.
- `allZones()` without `Intl.supportedValuesOf`: the built-in IANA list (418 zones, kept to
  those the runtime can format).

Platform seams for a host without a DOM (React Native ticket 1, TCKTRWUCJH): each place the
headless layer assumed a browser is now injectable, with the browser as the default, so
nothing changes for a web host.

- `setUdcStorage({ get, set })` (and `getUdcStorage`, the `UdcStorage` type), on the root and
  `@jsudc/react/headless`: replaces the `localStorage` behind every preference (paging mode,
  tree expand, time zone, theme, locale). `null` restores `localStorage`. A storage that
  throws reads as empty.
- `defaultUrlStateAdapter`: what a data view uses without a `UdcUrlStateProvider`. In a
  browser it is `windowLocationAdapter`, as before; where there is no `window.location`
  (React Native, a worker, a server render) it is one in-memory query string instead of an
  adapter that throws. `windowLocationAdapter.get()` reads `""` there.
- `setUdcCanHover(false | true | null)`: answers `useCanHover` for the whole app (`false` on a
  touch platform without `matchMedia`, so the `hover` row actions display becomes `menu`);
  `null` asks the media query again.
- `RendererPropsBase` (every member of `RendererProps` but `virtualize`),
  `RendererEntryBase<P, I>`, `RendererDefinitionBase<P, I>` (generic in the props and the
  icon type) and `RendererNames` (any registry of names). The web's `RendererProps`,
  `RendererEntry`, `RendererDefinition` and `RendererRegistry` are these with the web's props
  and lucide-react's `LucideIcon` filled in, unchanged for web hosts. `useDataViewState`'s
  `renderers` option and `resolveTab` take any registry of names.
- `@jsudc/react/i18n`: a subpath with `UdcI18nProvider`, `useI18n`, `makeT`, `mergeMessages`,
  `schemaLabelTerms`, `tableSection`, `intlLocaleOf`, `LOCALES`, `TRANSLATIONS` and the rest
  of the root's i18n exports; it needs only `react`. The same modules as the root's, so one
  provider serves both. The provider's `<html lang>` write is skipped without a `document`.
- `UdcTone` and `UDC_TONES`: the tone names (`"success"`, `"danger"`, …) the models answer
  (`badgeTone`, `resolveRowColor`, `markerTone`), beside the class maps `BADGE_TONE`,
  `TEXT_COLOR`, `BG_COLOR` that draw them on the web. `airplaneGlyph(rotation, size)` returns
  `airplaneHtml`'s glyph as data (`path`, `viewBox`, `rotation`, `size`). Token references
  (`var(--chart-7)`, `var(--primary)`) stay as they are.
- `useDataViewState(…, { defaultRenderer })`: the tab to open while the parameters name none,
  instead of the view's `default_renderer`.
- `UdcProvider changes={{ fallbackPollMs }}` (`UdcChangeFeedOptions.fallbackPollMs`, off by
  default): while the change feed is not live, the lists of every subscribed collection
  (`capabilities.changes`) refetch on that timer, even without `refresh_interval_ms` (the
  shorter of the two wins). For a `fetch` that cannot stream, where the feed never becomes
  live. `useUdcChanges` reports it as `fallbackPollMs`; `listPollInterval` (headless) is the
  rule.

The logic the web components held, lifted into `@jsudc/react/headless` (React Native ticket 2,
TCKHXQX3K3), so a native package reuses it instead of copying it. The web components import
it back: nothing changes for a web host:

- Cell editing: `editorKind`, `toEditorValue`, `fromEditorValue`, `sameValue` (and the
  `EditorKind` / `EditorRaw` types), `fieldProblem`; the pager's `pageWindow`;
  `sparkValues`, `sparkGeometry`, `headingDegrees`; the column arithmetic
  `layoutColumnWidths`, `hiddenAtWidth`, `isFillWidth` (not `usePaneWidth`).
- The filter builder: `filterDraft.ts` as it is (`treeToDraft`, `draftToTree`, `opChoices`,
  `wrapInGroup`, `ungroup`, `unfinishedCount`, …); the words of a draft as data,
  `filterWordTokens(node, { words, t, intlLocale, top, all })`: the "Reads as" sentence and
  the pills as tokens of a kind (`field`, `operator`, `value`, `connective`, `paren`, `not`)
  with the group each is in and where a space goes, a lookup value with its keys; with
  `opLabel`, `saysSomething`, `filterWordsText`; `filterTextMessage`;
  `useFilterMatchCount` (the debounced "4 of 12 rows match" request) and `defaultChipLabel`.
  The web's sentence and pills draw these tokens.
- `ageText`, `ttlText`, `blobUrl`, `prefillFromFilter`, `presetLabel`, `busyMessage` (what
  `busyToast` shows), the tree's `withMoves` and `Moved`; every helper of the schema
  editor's `fieldForm.ts`.
- Lookups without their JSX: `useLookupBatch`, `batchCovers`, `useLookupBatchContext`,
  `LookupBatchContext`, `useLookupRows`, `useLookupLabels`, `filterHref` and the `UdcLinks`
  type.
- Icon names: `iconNameOf` (`lucide:<name>` and the legacy bare names to a name),
  `bareIconName`, `registeredByName`; each platform maps the name to its own component.
- `useDataViewModel(props)`: everything `UdcDataView` computes before it draws (describe and
  the live view, the URL state, the composed `filter` / `baseFilter` / `unwindowedFilter`,
  `listSearch`, the paged `data`, the count as `{ shown, total, pending, text }`, `resetKey`,
  `filtered` and `clearFilters`, the folder navigation, the selection, the row actions, the
  resolved `chrome`, the tabs with which are registered, `countMatches`). It takes `t`,
  `tMaybe`, the locale, `hasIcon(name)`, `confirm` and `notify` as arguments; the schema
  editor stays on the web (`schemaEditable` says whether the open tab offers it).
  `UdcDataView` is its first consumer; `resolveChrome` and the chrome types moved with it.
- The action executor, `useActionExecutor`: runs a bulk action on a selection (by ids, or by
  filter with `except_ids`) or a row action on one row — the host's handler, `delete`, a
  `set` patch or the server action — and reports through an injected
  `confirm: (request) => Promise<boolean>` and `notify`. `useRowActions` builds a renderer's
  `RowActions` over it, `rowActionHasIconBy` answers its icon split from `hasIcon(name)`.
  `BulkBar` and `useRowActionRunner` call it with the kit's dialog and toast.
- `Translate` / `TranslateMaybe`: the translator types these take (`useI18n().t`, `.tMaybe`).

### Changed

- `react-dom`, `radix-ui` and `lucide-react` are optional peers (`peerDependenciesMeta`):
  `@jsudc/react/headless` and `@jsudc/react/i18n` need none of them. The root entry, the
  renderers and `@jsudc/react/ui` still import them; a web host installs them as before.
- `@jsudc/react/headless` no longer reaches lucide-react, not even through a type: its
  registry functions (`createRendererRegistry`, `rendererEntry`, `rendererTabs`,
  `UdcRenderersProvider`, `useRendererRegistry`) are generic in the renderer's props and
  icon, and the web-typed `RendererEntry`, `RendererDefinition` and `RendererRegistry` are
  exported from the package root only. The root's functions keep their web signatures.
  `test/entries.test.ts` walks both entries, type imports included.

- `UdcI18nProvider` writes `<html lang>` with the locale's `Intl` tag
  (`sr-Latn-RS`, `en-US`) instead of the bare code: a bare `sr` reads as
  Cyrillic and overwrote a Latin-script host's `sr-Latn`. It is written from
  an effect when the tag changes, no longer from inside the context's
  `useMemo` on every render.

- `src/icons/lucide.generated.ts` says it is edited by hand: its header named
  a generator script (`scripts/generate-icons.mjs`) that is not in this
  repository. `LUCIDE_ICONS` is unchanged.

### Fixed

- A view's `refresh_interval_ms` keeps polling while the change feed carries its collection
  (TCKTX6KHXK, decision TCKDF362WN). Only the `fallbackPollMs` timer stops while the feed is live
  (`listPollInterval`). Before, the view's own timer stopped as well. But a server with a feed says
  `capabilities.changes` for every collection, `http_api` ones included, and their upstream's
  changes never arrive as an event. So the flights map on the phone (and on the web) stayed on its
  first answer for good once the stream opened. A collection whose rows only jsudc writes makes no
  more requests than its view asks for: a view without `refresh_interval_ms` still polls on nothing
  while live.
- The change feed reports `reconnecting` when its first attempt to open the stream failed and is
  being retried (React Native 7/19, TCKKUFYFW6). It stayed `connecting` for good with a `fetch`
  that cannot stream a body, so the live indicator drew nothing while the lists polled on
  `fallbackPollMs`. On the web the amber "reconnecting" pill now also shows when the first
  connection fails; a stream that opens is reported as before.
- `ageText` and `ttlText` on Hermes, React Native's engine (React Native 7/19): it has no
  `Intl.RelativeTimeFormat` (found on the Android emulator: the freshness pill threw) and may not
  format `Intl.NumberFormat`'s `unit` style. Where the runtime has them they answer as before;
  elsewhere the same words in en, sr, de and it (any other locale reads as English).

- The filter panel holds in any host: its form, labels, inputs and buttons set
  their own display, width, max-width, gap, padding and `justify-self`, and the
  scoped reset (`.udc-data-view`, `.udc-scope`) covers `form`, `label`,
  `fieldset`, `button`, `input`, `select`, `textarea`. A host's
  `form { display: grid; max-width: 22rem }` no longer squeezes the panel and
  its selects to "e…". The panel is `min(720px, 100vw − 2rem)` wide; each
  group is a size container, so in a narrow group the value moves under field +
  operator, and narrower still the three stack; a long label wraps instead of
  being cut.

- German and Italian: `LOCALES` is `["en", "sr", "de", "it"]` and every term
  of the library's dictionary has `de` and `it`, so the pager, filters, menus,
  bulk bar, empty states and the other renderers' chrome follow a German or
  Italian host. `INTL_LOCALE` maps `de` → `de-DE` and `it` → `it-IT`. A host
  that already passed its own `de` / `it` strings in `messages` keeps them: a
  host term still wins over the library's.

- `UdcI18nProvider intlLocales`: the host's `Intl` tag per locale over the
  built-in mapping, `intlLocales={{ en: "en-GB" }}` for English dates day
  first and 24-hour. `intlLocale` in the context, and every formatter that
  reads it, follows it. `intlLocaleOf(locale, overrides?)` takes the same map;
  the `IntlLocales` type is exported (README "i18n").

- `UdcI18nProvider htmlLang`: `htmlLang={false}` leaves `<html lang>` to the
  host. Until now the provider wrote it on every render, with no way out.

- `UdcDataView pageSize`: the host chooses how many rows a page holds in
  pages mode, and how many each load asks for in infinite mode. It wins over
  the view's `page_size_default`, which stays the fallback (else 50). Until now
  only `page_size_default` paged, the same for every user of a collection, so a
  mail client's per-user "100 / 200 per page" could not be drawn. The count
  ("1–200 of N"), the pager, "more than loaded" and "select the page" follow
  it; each size keeps its own cache entry (the list key carries `limit`). A new
  `pageSize` on a mounted view goes back to page 1, as a new filter does: `?p=`
  is dropped, the old page number is not asked for at the new size, and the
  active row stays. Not written into the URL (README "Embedding a view").

- `UdcProvider icons`: the host registers icons by name,
  `icons={{ "user-x": UserX }}` (an `IconRegistry`, name → lucide-react
  component), for an `icon: lucide:<name>` the library does not bundle. Until
  now an action whose icon was not among the built-in ones had no icon button,
  so `row_actions_display: hover` put it behind the ⋮ and a host could not
  change that. The registry is read wherever a name becomes an icon: the row
  actions (buttons, menu items, the width of the `inline` column), the bulk
  bar, a table's `render: icon` cells and the tree's node icons. A registered
  name wins over a built-in one; nested providers add up, the inner names
  winning. Also exported: `UdcIconsProvider`, `useIconRegistry`,
  `registeredIcon`, `mergeIconRegistries`, `bareIconName` and the
  `IconRegistry` / `UdcIconsProviderProps` types. `resolveIcon(name, icons?)`
  takes the registry as an optional second argument; without it, it answers as
  before (README "Row actions").

- `UdcDataView`: a source that pages by cursor only (`capabilities.paging`
  given and without `"offset"`, jsvola's `files` for one) stays in infinite
  mode and gets no pages / infinite switch. Until now the view's
  `pagination: "pages"`, `?mode=pages`, a remembered `"pages"` or the host's
  `pagingMode="pages"` put it in pages mode, which asks for
  `page: { limit, offset }` and the source refused. These are now ignored for
  such a source; a source that does not declare `capabilities.paging` pages as
  before.

- `UdcDataView`, pages mode: another page opens at its first row. Until now
  the table and the cards scrolled back to the top only for a new filter,
  sort, mode or search, so a user who scrolled to the end of page 1 and
  pressed › (or a page number) saw page 2 still scrolled to its end, its first
  rows above the viewport. The renderers' `resetKey` now holds the page in
  pages mode, so every renderer that scrolls back on it (a host's own
  included) does so on a page change too. Infinite mode keeps its place, and
  the selection, which has its own key, still lasts across pages.

## [0.10.0] - 2026-11-29

`@jsudc/core`, `@jsudc/server` and `@jsudc/react` now live in one repository,
the monorepo [`digital-cube/jsudc`](https://github.com/digital-cube/jsudc)
(`packages/core`, `packages/server`, `packages/react`), and from this release on
they share one version and are released together: 0.10.0 for all three. React skips 0.9.0, which was a release of `@jsudc/server` alone.
Names, `exports` maps and published file lists are unchanged.

No change in the source. `dist` is rebuilt with the build tools of the
monorepo's one lock file (Vite 8.4.0, rolldown 1.3.4, Tailwind CSS 4.3.5,
`@vitejs/plugin-react` 6.3.0; 0.8.1 was built with 8.3.5, 1.2.16, 4.3.3 and
6.1.2). The output is equivalent:

- every `.d.ts` is byte for byte the one of 0.8.1, and every `.js` exports the
  same names; the `.js` files differ only in the order of their imports and in
  local identifier names (`Dialog$1` and `Dialog` swapped, for example);
- `styles.css` and `styles.scoped.css`: `udc:rounded-full` is written
  `border-radius: 2147483647px` instead of `3.40282e38px` (both are Tailwind's
  `calc(infinity * 1px)`), the `group-hover:` and `group-focus-visible:`
  selectors take the form `:is(:where(.group):hover .x)` instead of
  `.x:is(:where(.group):hover *)` (same elements, same specificity), and an
  empty `var()` fallback is written `var(--x, )` instead of `var(--x,)`.

### Changed

- **The `@jsudc/core` peer range is now `^0.10.0`** (was `^0.8.1`). A host
  updates `@jsudc/core` and `@jsudc/react` to 0.10.0 together. The other
  peers and the `dependencies` (`clsx`, `marked`, `tailwind-merge`) are
  unchanged.
- `repository` (now with `directory: packages/react`), `homepage` and `bugs` point
  at `digital-cube/jsudc`. The package is published from that repository's
  `publish.yml`, with provenance.
- The README no longer offers `npm install github:digital-cube/jsudc-…#v…`: a
  package in a subdirectory of a monorepo cannot be installed from a GitHub
  tag. Install it from npm.
- The published `package.json` runs the build in `prepack` instead of
  `prepare`. Nothing changes for an install from npm, which runs neither.

## [0.8.1] - 2026-11-25

The `hover` display of the row actions and plain-text lookup chips; released
together with `@jsudc/core` 0.8.1 (which defines `row_actions_display: hover`,
`row_actions_max` and an action's `placement`). The `@jsudc/core` peer range
is now `^0.8.1`. `@jsudc/server` is not released: 0.9.0 keeps its
`@jsudc/core` range `^0.8.0`, which takes 0.8.1. Nothing changes for a view
or a collection that worked on 0.8.0.

### Fixed

- A long `lookup_array` chip ends in "…" inside its rounded box instead of
  being cut off at the cell's edge. Its text is a span of its own that
  truncates (the bare text of an `inline-flex` box is an anonymous flex item
  that `text-overflow` never reaches), and the chip is no longer `shrink-0`:
  it is at most `--udc-chip-max-width` wide (default `12em`) and may shrink
  down to `--udc-chip-min-width` (default `2.5rem`, e.g. "K…"). When the chips
  do not fit, the first ones keep their width and the last visible one
  shrinks first (each chip's `flex-shrink` is a million times the one before
  it). A 150 px column with "Klijent Petrović — ugovor 2026" now shows
  "Klijent Petrović — …" in a 132 px chip (before: a 172 px chip cut hard).

### Added

- `row_actions_display: hover`, a third way to draw a view's row actions (the
  mail-list pattern): no action column at rest, and a compact bar of round icon
  buttons over the row's trailing cells while the row is hovered, holds the
  focus, has its menu open or runs an action. The column layout is exactly the
  one of the same view without row actions (`rowActionsColumnWidth` answers 0);
  the bar is stuck to the pane's right edge, above right-pinned columns, on the
  row's own background (hovered, selected or its `row_color` tone) with a fade
  at its left edge. Each button is `size-8`, round, with a hover / focus
  highlight, a tooltip and an `aria-label`; destructive ones keep the danger
  colours. Eligible actions with an icon and not `placement: menu` are buttons,
  up to `row_actions_max` (default 4); the rest go to a round ⋮ dropdown at the
  bar's end (no ⋮ when nothing is left over). Right-click on the row and the
  menu key open every eligible action. A hidden bar takes no pointer but stays
  in the Tab order. On a device that cannot hover (`@media (hover: none)`) it
  draws exactly as `menu`; the cards draw the menu as before. **Needs
  `@jsudc/core` 0.8.1 on the server and in the client**: an older core refuses
  a view that says `hover` (no fallback). A view with `inline`, `menu` or no
  display draws what it drew in 0.8.0.
- Headless: `splitRowActions(eligible, { hasIcon, max })` (`{ bar, overflow }`),
  `rowActionsMax(view)`, `rowActionPlacement(def)`, `DEFAULT_ROW_ACTIONS_MAX`,
  `useCanHover()` and `effectiveRowActionsDisplay(display, canHover)`;
  `RowActions.split(row)` next to `eligible(row)`. `rowActionsDisplay` answers
  `hover` and reads the view loosely, so it types against `@jsudc/core` 0.8.0.
  `RowActionsControls`' `display` takes `"hover"`; `rowActionsColumnWidth`
  takes the drawn display as an optional second argument.

- A lookup chip or label can be plain text instead of a link: when
  `UdcLinks.href` returns `null` for the target collection (the host has no
  view of it), the chip is a `<span>` with no hover underline, and a click on
  it falls through to the row (`onRowActivate`, a `row_link`). The same `null`
  makes a `row_link` to that collection do nothing. `collectionPath` of
  `UdcReactRouterUrlState` may return `null` to the same effect. A link chip
  carries `data-link`.
- The chip's weight and size are host variables: `--udc-chip-font-weight`
  (default `500`) and `--udc-chip-font-size` (default `11px`), next to
  `--udc-chip-max-width` and `--udc-chip-min-width`.

### Changed

- `UdcLinks.href` and `filterHref` are typed `string | null`. A host's
  `UdcLinks` that returns a string needs no change; code that calls
  `filterHref` itself and needs a string has to handle `null`.

## [0.8.0] - 2026-11-23

Coloured lookup chips; released together with `@jsudc/core` 0.8.0 (which
defines `lookup.color_field`) and `@jsudc/server` 0.8.0. The `@jsudc/core`
peer range is `^0.8.0`. Nothing changes for a view or a collection that worked
on 0.7.0.

### Added

- A `lookup_array` chip takes the colour of its target row when the lookup
  names a `color_field` (`@jsudc/core`: `LookupDef.color_field`): the row's
  value is the chip's `data-color`. A palette tone (`accent`, `success`,
  `warning`, `danger`, `info`, `muted`, `default`) draws as that tone's badge;
  any other name (e.g. `red`) is the host's to map with
  `.udc-lookup-chip[data-color="red"] { --udc-chip-bg: …; --udc-chip-fg: … }`,
  per theme. Without a value, or without `color_field`, the chip is unchanged.
  `lookupColor(row, lookup)` gives the value.

## [0.7.0] - 2026-11-23

The client side of the first SQLite set; released together with `@jsudc/core`
0.7.0 and `@jsudc/server` 0.7.0. Needs `@jsudc/core` 0.7.0. Nothing changes
for a view or a collection that worked on 0.6.0.

### Added

- The error code `busy` (`@jsudc/core` 0.7.0: another writer held the data's
  lock longer than the server waits, e.g. another process writing the same
  SQLite file; nothing was written) is a warning toast that says to try again
  — "The data is busy" / "Someone else is writing to it right now. Nothing was
  saved; try again in a moment." (`BUSY_TITLE`, `BUSY_BODY`, English and
  Serbian) — instead of a red failure carrying the server's text. Every write
  path shows it: a table cell edit, a kanban drop or card edit, a calendar
  move, a tree move, a row action and a bulk action. Optimistic changes roll
  back as for any failed write.
- A query that fails with `busy` is retried twice, as a transport failure is
  (`shouldRetry`); every other protocol error still is not.

### Changed

- The `@jsudc/core` peer range is `^0.7.0` (`busy`, `sqlite_table`); `^0.6.0`
  does not accept 0.7.0. Against 0.6.0 a `describe` of a `sqlite_table`
  collection does not parse, and a `busy` reply reads as a malformed error
  (`internal`).

A `sqlite_table` collection needs nothing else here: its `describe` is drawn
like any other table's, and `sourceGroup` (core) puts it in the sidebar's
`database` group, so a host's group icon applies as for `postgres_table`.

## [0.6.0] - 2026-11-23

What a mail client's list views asked for after 0.5.1: an embedded view without
a toolbar, a view's default order, hidden columns, headers that sort only what
the source sorts, column widths that follow the pane and an empty state per
collection; released together with `@jsudc/core` 0.6.0 and `@jsudc/server`
0.6.0. A view that uses none of the new keys renders exactly as before.

### Added

- One collection's empty state can be reworded: `EMPTY_TITLE`, `EMPTY_PLAIN`
  and `EMPTY_BODY` are looked up in `TBL_<COLLECTION>` before `APP`, as
  `SEARCH_PLACEHOLDER` already is, in every renderer (table, cards, kanban,
  tree, calendar, map, chart). `messages.TBL_MAIL_MESSAGES.EMPTY_PLAIN` makes
  an empty mail folder say "No messages here." while the app's other views
  keep "This collection has no rows yet.". `EmptyState` takes an optional
  `collection` for the same lookup in a host's own renderer. Without such
  terms nothing changes. See README "i18n".
- Table columns sized to the table's pane: a column `width: fill` takes the
  free width left by the fixed columns (never under its `min_width`, default
  `default_column_width`; several share it by `grow`), and `hide_below: N`
  leaves a column out while the table's pane is narrower than N px. The pane
  is measured with a `ResizeObserver`, only when a column uses either key; a
  view without them renders exactly as before. Works with `@jsudc/core`
  ^0.5.0 (the keys are read loosely). `layoutColumnWidths`, `hiddenAtWidth`,
  `isFillWidth` and `usePaneWidth` are exported from `@jsudc/react/table`. See
  README "Table column widths".
- Sortable headers: a table header is a sort button only for a field the source
  sorts on, as `describe.sortable` (`@jsudc/server` 0.6.0) says; any other is a
  plain header, like a `json` field's. A column marked `sortable: false` is
  plain too. A sort on a field the source does not sort (from the URL, an old
  link or a `default_sort`) is dropped before the list goes out, so one header
  click can no longer turn the list into "Could not load the data". Without
  `describe.sortable` (an older server) every header sorts, as before.
  `sourceSortable` and `columnSortable` are exported; `liveSort` takes the
  sortable set as an optional third argument. Works with `@jsudc/core` ^0.5.0
  (both keys are read loosely). See README "Sortable headers".
- A default sort: `UdcDataView` sends the view's `default_sort` (`@jsudc/core`
  0.6.0), or the new `defaultSort` prop instead of it (`[]`: none), as the
  list's `sort` while the URL state has no `sort`. The first page is already in
  that order; the default is shown in the headers (`RendererProps.sort`) and
  not written into the URL. "No sort" picked from a header is written as an
  empty `sort=`; picking the default again removes the parameter. While a
  search answered by the source is typed without a sort of the user's, the
  default steps aside so the rows come best match first. A view without either
  behaves exactly as before. Works with `@jsudc/core` ^0.5.0 (the key is read
  loosely). See README "Default sort".
- A column marked `hidden: true` is not drawn by any renderer: `liveView`
  drops it, so the table, the cards' default title, the map's default popup
  fields and the detail dialogs skip it even when an older server still
  serves it. The field stays in every row (`CellProps.row`), the filter builder
  and search; a `card_options.meta_fields` entry naming it still shows it.
  `columns_mode: listed` is the server's (`@jsudc/server` `describe`).
- `UdcDataView chrome` gains toolbar flags: `toolbar`, and per control
  `search`, `chips`, `filterBuilder`, `freshness` and `count`.
  `chrome={{ preset: "embedded", toolbar: false }}` embeds the rows alone, for
  a host whose screen has a toolbar of its own: no toolbar element is
  rendered (with it go the renderer's toolbar controls, the live indicator,
  the chart window control and `toolbarStart` / `toolbarEnd`). The filter
  pills and the bulk bar still show when in use. The flags are on in either
  preset, so every view without them renders as before; `resolveChrome`
  returns the six new keys, each control `false` when `toolbar` is.

### Changed

- The `@jsudc/core` peer range is `^0.6.0` (`default_sort`, `hidden` and
  `columns_mode`, `describe.sortable`, `width: fill` with `grow`, `min_width`
  and `hide_below`); `^0.5.0` does not accept 0.6.0. The new keys are still
  read loosely.

## [0.5.1] - 2026-11-22

Patch release of `@jsudc/react` alone; `@jsudc/core` and `@jsudc/server` stay
0.5.0 and the peer range `^0.5.0` is unchanged.

### Added

- `UdcChangeFeed.reconnect()` (also `useUdcChangeFeed()?.reconnect()`):
  closes the change feed's stream at once and opens it again for the same
  collections, so the server scopes it to whoever the client's `headers`
  say is signed in now. The collections report `reconnecting` until it is
  open; data fetched before the call is then refetched. It also asks again
  for a stream the server refused, which otherwise waits for the set of
  collections to change.
- `UdcProvider changes={{ identity }}` (`UdcProviderChangesOptions`): when
  `identity` changes the provider reconnects its feed, without remounting
  anything below it. For a `headers` function whose user changes (a demo
  user switcher, an account switcher, impersonation); before, the stream
  kept the previous user's scope until the collections on screen changed.
- `UdcChangeFeedContext` is exported (from `@jsudc/react` and
  `@jsudc/react/headless`), so a host can provide a `UdcChangeFeed` of its
  own.

### Fixed

- **A source that does not count (`capabilities.total_count: false`) no
  longer leaves the toolbar's row count a loading skeleton forever.** Such a
  source (`postgres_table`'s `totalCount: false` in `@jsudc/server` 0.4.0)
  answers every `list` with `total: null`, which the data view read as "still
  loading". The skeleton now stands only until the first page has answered;
  then the count shows what is known: "Showing 50+" while infinite mode has
  more to load, "Showing 12" once it has all of it, "Showing 51–100" in pages
  mode, and nothing when the list failed. `[data-testid="row-count"]` carries
  `data-loading="true"` while the skeleton is up and still no `data-total`
  without a total. A renderer that counts itself (the kanban) and reports no
  total shows "Showing N" when the source does not count.
- **Pages mode without a total.** The pager used to disappear (it drew only
  for `total > 0`), so there was no way past the first page. It now draws for
  a source that does not count too: the range of the page ("51–100", no "of"),
  the pages seen so far and the next one while the page is full, previous and
  next, "Page N" instead of "Page N of M", and no last page.
- **Infinite mode by offset without a total.** A source that pages by
  `offset` only and does not count stopped after its first page; a full page
  now asks for the next one, as `fetchAllRows` already did.

## [0.5.0] - 2026-11-22

Row selection and the bulk bar, row actions, host actions from the browser
(`useUdcAction`, `useUdcMutateMany`), search answered by the source, live
updates from the change feed and windowed rows for long lists, released
together with `@jsudc/core` 0.5.0 and `@jsudc/server` 0.5.0. Needs
`@jsudc/core` 0.5.0. A host that changes nothing keeps 0.4.0's behaviour.

Selection and bulk actions, row actions (R1 + S3, the React part), host
actions in the browser (S4), search answered by the source (S6), live
updates over the change feed (S5) and long lists in the table (R5). Builds on `@jsudc/core` 0.5.0's
`mutate_many`, typed host actions, eligibility helpers, the `set` / `action` /
`confirm` keys of `ActionDef`, `ListRequest.search` with the capability
`search`, and `UdcClient.changes` with the capability `changes`.

### Added

- Row selection in the data view: on when the view says `multiselect: true`
  or declares `bulk_actions`, forced on or off by the new `selectable` prop of
  `UdcDataView`. The table draws a checkbox column pinned at the start, a
  header checkbox for the loaded rows (with the indeterminate state) and
  selects a range on shift-click; the cards a checkbox per card; with row
  activation on, Space toggles the active row (Shift+Space a range). The
  selection is cleared by a new filter (search, chips, filter tree, the
  host's `filter`) or collection, kept across a sort, a refetch and more
  pages. Kanban, tree, calendar, map and chart do not select.
- "Select all that match": with the loaded rows all selected and more
  matching, the bar offers "Select all N that match" (no number when the
  list's `total` is `null`), switching to "every row the filter matches,
  except these" — the action then goes by filter and the message reports the
  server's `updated`.
- The bulk bar: the count (or "all matching"), a button per
  `view.bulk_actions` entry (label from `ACTION_<KIND>` of the collection's
  section, `ACTIONS.<kind>`, else the def's `label`; `icon`; `variant`),
  disabled unless `when` holds for every selected row (offered unless
  `when: false` in "all that match" mode), and a clear button.
- Handlers by `kind`: `UdcDataView actions` and `UdcProvider actions` (also
  `UdcActionsProvider`, `useBulkActionHandlers`) take
  `{ archive: ({ ids, filter, exceptIds, rows, collection, clearSelection, def, kind }) => … }`
  (`BulkActionHandlers`, `BulkActionContext`). Without a handler: `delete`
  asks, then `mutate_many` `delete`; a def with `set` sends `mutate_many`
  `update`; any other kind calls the server action its `action` names
  (default `kind`) with `{ collection, ids | filter, except_ids }`. An
  `unsupported_op` answer is shown naming the action; `failed` ids are
  reported by count and stay selected (`planBulkAction`,
  `bulkActionEligible`, `selectionTarget`, `MATCH_ALL`).
- `RendererProps.selection` (optional `RowSelection`): set while the view
  selects and the renderer reads the paged list. A renderer written against
  0.4.0's `RendererProps` still compiles.
- `@jsudc/react/headless` (and the root): `useRowSelection` and its pure
  operations `toggleSelection`, `selectRange`, `setPageSelection`,
  `selectAllMatching`, `pageSelectionState`, `selectionCount`,
  `selectionHas`, `selectionIsEmpty`, `EMPTY_SELECTION` (types
  `RowSelection`, `RowSelectionState`, `UseRowSelectionOptions`).
- `useUdcMutateMany(collection)`: `mutate_many` with the optimistic update
  `useUdcMutate` does for one row — loaded rows patched or removed (the total
  counted down) in every cached list at once, rolled back on an error, lists
  and lookups invalidated when settled; resolves to `{ updated, failed }`.
  Helpers `applyToListRows`, `mutateManyTouches`; type `UdcMutateManyVars`.
- `useUdcAction(definitionOrName, options?)` (S4): a mutation over the
  client's typed `call` for a host action — typed from a `defineHostAction`
  definition (the answer checked against its schema) or by the caller for a
  name; `invalidates` refetches collections' lists afterwards
  (`UseUdcActionOptions`, `callAction`).
- `useRowActivation` takes `isSelected` and `onToggleSelect(row, range)`;
  `RowActivationRowProps` gains the optional `aria-current`.
- i18n terms in `en` and `sr`: `SELECT_ROW`, `SELECT_PAGE`,
  `SELECTED_COUNT`, `SELECTED_ALL_COUNT`, `SELECTED_ALL_MATCHING`,
  `SELECT_ALL_MATCHING_COUNT`, `SELECT_ALL_MATCHING`, `SELECTION_CLEAR`,
  `BULK_ACTIONS`, `BULK_DELETE`, `BULK_NOT_ELIGIBLE`, `BULK_CONFIRM`,
  `BULK_CONFIRM_DELETE_COUNT`, `BULK_CONFIRM_DELETE_MATCHING`,
  `BULK_CONFIRM_DELETE_BODY`, `BULK_CONFIRM_ACTION_COUNT`,
  `BULK_CONFIRM_ACTION_MATCHING`, `BULK_DONE_COUNT`, `BULK_DONE`,
  `BULK_DELETED_COUNT`, `BULK_FAILED_COUNT`, `BULK_FAILED`,
  `BULK_UNSUPPORTED`.
- README section "Selection and bulk actions" (a worked mailbox example,
  the behaviour without a total, the accessibility of selection next to the
  active row, `useUdcMutateMany` and `useUdcAction` with a worked example).
- Row actions: each row offers its view's `row_action_defs` (else the kinds
  of `row_actions`, as udc-js reads them), each only where its `when` holds
  for that row. `row_actions_display: inline` (the default) draws icon
  buttons in a trailing table column pinned at the end; `menu` one "more"
  button per row and the same dropdown on right-click of the row. The cards
  draw them as a menu on each card. With row activation on, the focused row
  opens its menu from the context-menu key, Shift+F10 or `.`, and the focus
  returns to the row when it closes. A click on an action neither activates
  the row, nor follows its `row_link`, nor toggles its selection. A view with
  no row actions draws what it drew before.
- Running a row action is the bulk path on one row: the host's
  `actions[kind]` handler (its context gains the optional `row`, with
  `ids: [id]`, `rows: [row]`); else `delete` after a confirmation
  (`mutate_many` when the source has it, else `mutate`), a `set` patch
  (optimistic, rolled back on an error), or the server action the def names
  with `{ collection, ids: [id] }`. `BulkActionContext.row` is optional and
  absent for the bulk bar.
- `RendererProps.rowActions` (optional `RowActions`: `display`, `defs`,
  `eligible(row)`, `label(def)`, `run(def, row)`, `runningOn(id)`), set when
  the view declares row actions. `RowActionsControls`, `useRowMenu`,
  `rowMenuHandlers`, `rowActionsColumnWidth` draw the built-in ones in a
  host renderer; `rowActionDefs`, `rowActionsDisplay`, `eligibleRowActions`
  and `isRowMenuKey` are also in `@jsudc/react/headless`.
- The `UiKit` contract: `DropdownMenu` takes the optional `open` and
  `onOpenChange`, `DropdownMenuContent` the optional `onCloseAutoFocus` (the
  default kit passes them to Radix). A kit that ignores them still opens a
  row's menu from its trigger.
- i18n terms in `en` and `sr`: `ROW_ACTIONS`, `ROW_ACTIONS_MORE`,
  `ROW_CONFIRM_DELETE`, `ROW_CONFIRM_ACTION`.
- README section "Row actions" (a worked mailbox example: "mark read"
  through `set`, "archive" through a host handler, both hidden where `when`
  fails).
- Search answered by the source (S6): when `describe.capabilities.search`
  is `"source"`, the search box's text is sent as `ListRequest.search` and
  not composed into the filter — in the paged list, in the renderers that
  load their own rows (kanban, calendar, map, chart, a tree that does not
  highlight in the browser) and in the query keys. A collection without the
  capability sends exactly today's requests. With a search and no sort the
  table shows no sort indicator (relevance order); a chosen sort is sent with
  the search.
- `search?` on `useUdcCollection`, `useUdcAllRows` and `fetchAllRows`
  (blank: not sent, not in the key); `ListKeyParams.search?`;
  `RendererProps.listSearch?`, the text a renderer that loads its own rows
  passes on.
- The selection is cleared by a new source search text; "select all that
  match" is not offered while a source search is active (`mutate_many` by
  filter cannot carry the text), with a hint instead. i18n term
  `SELECT_ALL_MATCHING_SEARCH` in `en` and `sr`.
- README section "Search answered by the source".
- Live updates (S5): `UdcProvider changes` (`true` or `UdcChangeFeedOptions`
  `{ debounceMs, batchMs, removeDeleted, minDelayMs, maxDelayMs,
  idleTimeoutMs }`; off by default, no connection) opens one change-feed
  stream (`UdcClient.changes`) for the collections the views and hooks below
  show, each one that offers `capabilities.changes`. Collections are
  reference-counted: added when the first view of one mounts, dropped when
  the last one unmounts; the stream is reopened with the new list, the old
  one closed only once the new one is subscribed. A provider without
  `changes` under another one with the same client uses the outer feed.
- On an event the collection's lists, the lookup batches into it and its
  lookup picker options are invalidated, a burst debounced into one
  invalidation (and held back while a mutation is in flight); a `delete`
  with `ids` takes those rows out of the cached lists at once. "Reconnected"
  invalidates every collection of the stream; a collection that joins it is
  refetched when its data predates the subscription.
- Polling is the fallback: `refresh_interval_ms` (`refetchInterval` of
  `useUdcCollection` / `useUdcAllRows`) is suspended while the stream carries
  the collection and resumes while it reconnects, when it is refused, or
  without a feed. An unauthenticated stream goes to `createUdcQueryClient`'s
  `onUnauthenticated`, in the same burst as the queries, and is not reopened
  until the set of collections changes.
- `useUdcChanges(collection, onEvent?, options?)` → `{ status, live }`
  (`UdcChangeFeedStatus`: `off`, `connecting`, `live`, `reconnecting`,
  `down`; `UseUdcChangesOptions` `{ capabilities, enabled }`,
  `UdcChangesResult`): subscribes for a host (a badge counter) and is what
  the data view, `useUdcCollection`, `useUdcAllRows`, `useUdcLookup`,
  `useUdcLookups` and `useLookupOptions` subscribe through.
  `useUdcChangeFeed()` and the class `UdcChangeFeed` are exported too (also
  from `@jsudc/react/headless`).
- `UdcDataView liveIndicator` (default `true`): "live" / "reconnecting"
  beside the freshness pill while a feed carries the collection
  (`LiveIndicator`); nothing without a feed. i18n terms `FEED_LIVE`,
  `FEED_LIVE_HINT`, `FEED_RECONNECTING`, `FEED_RECONNECTING_HINT` in `en` and
  `sr`.
- `capabilities` of `useUdcCollection` and `useUdcAllRows` accept
  `changes` next to `paging` (a wider `Pick`; what compiled still compiles).
- README section "Live updates".
- Long lists: in infinite mode the table mounts only the rows in and near
  its viewport (an overscan of 10 rows on each side), spacer rows standing
  for the rest so the scrollbar and the scroll position are those of every
  loaded row. Automatic once more than 200 rows are loaded; a list at or
  under that draws the markup it drew before. Pages mode is never windowed.
  No new dependency: rows have one height, so the window is arithmetic.
- `UdcDataView virtualize` and `TableRenderer virtualize`
  (`TableVirtualizeProp`: `boolean` or `TableVirtualization`
  `{ enabled?: boolean | "auto", threshold?, overscan? }`) force it on or
  off and set the threshold and the overscan; `RendererProps.virtualize`
  carries it to a renderer when the host set it.
- Across the window: the keys of row activation scroll a row outside it in,
  mount it and focus it (Home / End to the first / last loaded row); the
  active row, the tab stop, the focused row, a row with an open cell editor
  and a row whose menu is open stay mounted wherever they are; selection
  ranges and "the page" are computed over the loaded rows; the sentinel,
  pinned columns, row actions, custom cells and lookup batching (one fetch
  for every loaded row) are unchanged; a refetch keeps the scroll position.
  A windowed table's `aria-rowcount` is the loaded count and each row has
  its `aria-rowindex`.
- `useRowActivation` takes an optional `reveal(row, index)`: a windowed list
  is asked to mount a row the keys moved to, which then takes the focus as
  it attaches.
- `@jsudc/react/headless` (and, the options, the root): `useRowWindow`,
  `virtualizationApplies`, `resolveVirtualization`, `visibleRange`,
  `withOverscan`, `keepRange`, `bodySlices`, `DEFAULT_VIRTUAL_THRESHOLD`,
  `DEFAULT_VIRTUAL_OVERSCAN`, the types `TableVirtualization`,
  `TableVirtualizeProp`, `RowRange`, `BodySlice`, `UseRowWindowOptions`,
  `RowWindow`.
- README section "Long lists" (its limits: find-in-page sees only the
  mounted rows, printing prints the window).

### Changed

- The `@jsudc/core` peer range is `^0.5.0` (`mutate_many`, host actions, action eligibility, `ListRequest.search` and
  `UdcClient.changes` come from core 0.5.0). The development
  dependency is pinned to core's `release-0.5.0` commit until core 0.5.0 is on
  npm.
- With selection on and row activation on, `aria-selected` on a row is its
  selection (the grid is `aria-multiselectable`) and the active row is marked
  `aria-current="true"`. With selection off nothing changes: `aria-selected`
  marks the active row as in 0.4.0.

## [0.4.0] - 2026-11-22

Sessions (a signed-out state, `onUnauthenticated`), embedding a view in a
host's screen with a scoped stylesheet, row activation and keyboard movement,
and a cell registry, released together with `@jsudc/core` 0.4.0 and
`@jsudc/server` 0.4.0. Needs `@jsudc/core` 0.4.0.

### Added

- Sessions: `createUdcQueryClient(options?)` takes `UdcQueryClientOptions` —
  `onUnauthenticated(error)`, called when a query or a mutation fails with
  `isUnauthenticated` (an HTTP 401, or the server's in-protocol "not signed
  in"), once per burst; `unauthenticatedQuietMs` (default 2000) ends a burst.
  Without arguments it is what it was.
- `ErrorState` shows "You are signed out" (`APP.SIGNED_OUT_TITLE`,
  `APP.SIGNED_OUT_BODY`, `en` and `sr`, overridable) without Retry for an
  unauthenticated error, in every view.
- README section "Sessions": a cookie session, a CSRF header read per call,
  `onUnauthenticated` sending the user to the host's login.
- Embedding a view (`UdcDataView`, every prop optional; without them the view
  is unchanged):
  - `filter`: a `FilterNode` of the host's, ANDed into every list the view and
    its renderers load (`filter`, `baseFilter`, `unwindowedFilter` of
    `RendererProps`) and counted in "of M"; not a chip or pill, not in the
    URL, not removed by "clear filters", not "the user filtered".
  - `chrome`: `"full"` (default), `"embedded"`, or `UdcDataViewChrome` flags
    `header`, `tabs`, `pagingToggle`, `docTab`, `sourceTab`, `frame` over a
    `preset`; `resolveChrome` resolves them. Without the paging toggle the mode
    is `pagingMode`, else the view's `pagination`, not a stored choice.
  - `pagingMode`: the mode to open in instead of the view's `pagination`.
  - `toolbarStart`, `toolbarEnd`: host content in the toolbar.
  - `urlPrefix` and `urlState` (`"url"`, `"memory"` or a `UrlStateAdapter`):
    the view's parameters, its renderers' (`board`, `win`, `from`, `to`,
    `preset`, `date`) included, under a prefix or in memory.
- `prefixUrlStateAdapter(inner, prefix)` (reads and writes only its own keys
  of any `UrlStateAdapter`) and `createMemoryUrlStateAdapter(initial?)` (a
  query string in memory, `MemoryUrlStateAdapter`), from the root and
  `@jsudc/react/headless`.
- `useDataViewState` options `mode` (instead of the view's `pagination`) and
  `fixedMode` (ignore `?mode=` and the stored choice).
- `@jsudc/react/styles.scoped.css`: the same utilities, tokens and resets as
  `styles.css`, applied only inside `.udc-data-view` and `.udc-scope`; no rule
  on `*`, `html`, `body` or `:root`, no global preflight, no `@property`.
  Built by `build:css` (`scripts/scope-css.mjs`) and guarded by
  `scripts/check-scoped-css.mjs`. `styles.css` is unchanged.
- The default UI kit's portalled content (dialogs and their overlay, popovers,
  dropdown menus, selects, tooltips, the toast viewport) carries the class
  `udc-scope`; `UDC_SCOPE_CLASS` from the root and `@jsudc/react/ui`.
- `RendererProps` is a documented public contract (README "Renderers", with a
  host-written renderer); `smoke/types.ts` compiles one against the published
  declarations, so `npm run check:types` fails when the contract changes.
- README sections "Embedding a view" (with a three-pane screen), "Writing a
  renderer: the `RendererProps` contract" and "The scoped sheet".
- `lightningcss` is a devDependency (it was already installed through
  Tailwind and Vite); the build uses it to scope the sheet.
- Row activation and keyboard movement (`UdcDataView`, every prop optional;
  without them the rows are unchanged):
  - `onRowActivate(row)`: Enter on a row, or a plain click of it.
  - `activeRowId`: the row drawn as active (`aria-selected="true"`,
    `data-active="true"`, the `--selected` background); controlled when
    passed, kept by the view (across tab switches) when not.
  - `onActiveRowChange(row | null)`: the active row moved by the keys (no
    Enter needed) or by a click on another row, so a host can preview on move.
  - In the table and the cards: ArrowDown / `j`, ArrowUp / `k`, Home, End
    move, Enter activates; not while an input, the search box, a cell editor,
    a menu, a list box or a dialog has the focus, nor with a modifier; Space
    is not bound. One tab stop for the rows (roving `tabindex`), the table and
    the card grid `role="grid"`, each row or card a `row`.
  - The active row and the focus are kept by row id across a refetch, a sort
    and infinite pages; ArrowDown on the last loaded row in infinite mode
    loads the next page and moves onto it; the active row is scrolled into
    view; a row that left the list stops being active.
  - `row_link`: unchanged without `onRowActivate`; with it a plain click
    activates and Cmd / Ctrl-click and the middle button follow the link.
- `RendererProps` gains the optional `onRowActivate`, `activeRowId` and
  `onActiveRowChange` (absent unless activation is on); a renderer written
  against 0.3.1's props still compiles (`smoke/types.ts`).
- `useRowActivation(options)` (with `rowActivationEnabled`, `ownsKeys` and the
  `RowActivationProps`, `RowActivation`, `RowActivationRowProps`,
  `UseRowActivationOptions` types), from `@jsudc/react/headless` and the
  root: the table's activation and keys for a host renderer (`rowProps(row)`,
  `handleClick`, `move`, `activate`).
- Custom cells: `createCellRegistry(...{ name, component })` (a `CellRegistry`;
  a plain object works too), `UdcProvider cells`, `UdcCellsProvider` (nested
  ones add up), `useCellRegistry`, `cellComponent`, `mergeCellRegistries`, and
  `UdcDataView cells` (added to the provider's, its names winning). A column's
  `render` resolves from the host's registry first, then the built-in kinds; a
  registered built-in name (`badge`, …) replaces that kind; an unregistered
  name behaves as before. The cards' meta fields use the same registry; the
  other renderers keep the built-in kinds. Root and `@jsudc/react/headless`.
- `CellProps`, the documented contract of a cell component: `value`, `row`,
  `column` (with `render_options`), `def`, `collection`, `locale`,
  `intlLocale`, `editable`, `surface` (`"table"` or `"card"`).
- `CellValue` takes the optional `cells`, `row`, `collection` and `surface`.
- The cell editor's root carries `data-cell-editor`.
- README sections "Row activation and keyboard" (a list and a reading pane,
  the pane following the keyboard; a host renderer on `useRowActivation`) and
  "Custom cells", linked from the `RendererProps` contract.

### Changed

- With `@jsudc/core` 0.4.0 an HTTP 401 / 403 in front of `/udc` is a `UdcError`
  (`forbidden`), so it is no longer retried twice and shown as a transport
  failure with Retry: it shows at once, a 401 as signed out, a 403 as the
  generic failure. `shouldRetry` itself is unchanged.
- The `@jsudc/core` peer range is `^0.4.0` (sessions import
  `isUnauthenticated`, which only core 0.4.0 exports). The development
  dependency is pinned to core's `release-0.4.0` commit until core 0.4.0 is on
  npm.

## [0.3.1] - 2026-11-15

Patch release of `@jsudc/react` alone; `@jsudc/core` and `@jsudc/server` stay
0.3.0 and the peer range `^0.3.0` is unchanged.

### Fixed

- A `row_link` drill-down onto a collection whose default renderer is kanban
  no longer lands on an empty board. Without `?board=`, the kanban's and the
  calendar's board select follow an `eq` on `kanban_options.ticket_board_field`
  in `?f=` (at the root or under `and`s); an unknown `?board=` falls back to it,
  and only then to the first board. `boardFromFilter(tree, boardField)` is
  exported from the headless entry with the rest of the kanban model.
- The option list of `LookupCombobox` (the inline editor of a `lookup` /
  `lookup_array` cell) had no background: it used `udc:bg-popover` /
  `udc:text-popover-foreground`, which the theme does not define, so the
  sheet had no rule for them. It now uses `udc:bg-surface-raised` /
  `udc:text-foreground`, like the other popovers.

### Added

- `scripts/check-classes.mjs`, run by `build:css`: the build fails when a
  `udc:` class used in `src` produces no rule in `dist/styles.css`, so a
  missing theme token or a misspelt utility cannot ship again.

## [0.3.0] - 2026-11-15

Lookups, level 1, and drill-down (`row_link`) in the components, released
together with `@jsudc/core` 0.3.0 and `@jsudc/server` 0.3.0. Needs
`@jsudc/core` 0.3.0, and a server that speaks lookups (`@jsudc/server` 0.3.0).

### Added

- Lookups, level 1: a `lookup` / `lookup_array` cell shows the target's
  `label_field` as a link to the target filtered by the key (the bare key
  until it resolves), a `lookup_array` as chips. Cards, kanban and calendar
  details draw the same cell; kanban avatars read the labels.
- `useUdcLookup(target, keys)` and `useUdcLookups`: one batch `list` with an
  `in` filter, cached under `["udc", "lookup", collection, sortedKeys]`.
  `useLookupBatch` / `UdcLookupBatch`: one call per lookup field for the rows
  of a table or a board.
- The `select` chip over a lookup field lists the target's rows by label
  (`LookupSelectChip`), with a server-side search above 50 rows.
- Inline edit of a lookup: `LookupCombobox`, a search over the target.
- `row_link`: a row click opens the linked collection filtered by the row's
  value; Cmd / Ctrl / middle click opens a new tab.
- `UdcLinks` (`UdcProvider links`, `UdcLinksProvider`, `useUdcLinks`,
  `defaultUdcLinks`, `filterHref`, `followLink`) and
  `UdcReactRouterUrlState collectionPath`: where those links go.
- `udcKeys.lookup`, `udcKeys.lookups`, `udcKeys.lookupOptions`.
- A filter pill on a lookup field shows the target's labels.

### Changed

- The `@jsudc/core` peer range (and the development dependency) is `^0.3.0`.
- `useUdcMutate` also invalidates the lookups of the collection it wrote.
- The kanban finds its board collection from a `lookup` board field too
  (`boardSource`), not only from a `relation`'s `ref`.
- A filter tree keeps a condition on `id` (the row id) instead of pruning it
  as an unknown field.
- `CellEditor`'s `onCommit` and `fromEditorValue` take `EditorRaw`
  (`string | boolean | { picked }`).

## [0.2.1] - 2026-10-30

Released in lockstep with `@jsudc/server` 0.2.1; `@jsudc/core` stays 0.2.0 and
the peer range `^0.2.0` is unchanged.

### Added

- `--radius`, `--font-sans` and `--font-mono` are runtime theme tokens on
  `:root`, next to the colours (README "Theming"). The compiled stylesheet
  reads them as `var(--radius)` / `var(--font-sans)` / `var(--font-mono)`, so a
  host that sets `--radius: 0` and `--font-sans: serif` gets square corners and
  a serif font. Every `rounded-*` step is a multiple of `--radius` (default
  `0.5rem`, which renders exactly as 0.2.0).

### Changed

- The last literal radii and fonts are token-derived: the bare `rounded`
  utility, the checkbox and the Segmented items, and the Doc tab's code
  blocks. The `--udc-radius-*` variables are no longer emitted: they were
  never public names, only the stylesheet's internals; a host that set them
  sets `--radius` instead.

## [0.2.0] - 2026-10-30

Released in lockstep with `@jsudc/core` 0.2.0 and `@jsudc/server` 0.2.0
(which carry no changes). Three breaking changes, each one a step of the
migration below:

1. **react-router adapter**: `react-router` is no longer a required peer; the
   URL state goes through a `UrlStateAdapter`, and a host on react-router
   mounts `UdcReactRouterUrlState`.
2. **UiKit provider**: the renderers take their primitives from a `UiKit` in
   context, and the primitives moved from the root to `@jsudc/react/ui`.
3. **Explicit renderer registry and the `udc:` prefix**: the root registers no
   renderer, each renderer is a subpath with optional peers, and the stylesheet
   is compiled with every Tailwind utility `udc:`-prefixed.

### Migrating from 0.1

In this order; a host that does all five renders as before.

1. **Versions and peers.** Install `@jsudc/core@^0.2.0` and
   `@jsudc/react@^0.2.0` (and `@jsudc/server@^0.2.0` on the server). The
   renderer peers are optional now: keep only those of the renderers you
   register — `@tanstack/react-table` (table), `@dnd-kit/core` (kanban, tree),
   `@dnd-kit/sortable` and `@dnd-kit/utilities` (kanban), `leaflet` (map),
   `recharts` (chart). `react-router` is needed only for step 3.
2. **Register the renderers.** `<UdcProvider client={client}>` becomes
   `<UdcProvider client={client} renderers={RENDERERS}>` with
   `import { RENDERERS } from "@jsudc/react/all"` to keep every tab, or a
   `createRendererRegistry(tableRenderer, …)` of the subpaths you use. Calls to
   `rendererEntry`, `rendererTabs` and `resolveTab` take the registry as their
   first argument; `RENDERERS` is no longer exported from the root.
3. **Mount the router adapter.** A host on react-router wraps its app, inside
   the router, in `<UdcReactRouterUrlState>` from `@jsudc/react/react-router`
   (with a data router: in the root route's element). Without a router there is
   nothing to do; another router gets a `UdcUrlStateProvider` (README, "URL
   state").
4. **Import the primitives from `@jsudc/react/ui`.** `Toaster`,
   `TooltipProvider`, `Button`, `Dialog*`, `useToast`, … are no longer on the
   root; the names and the components are the same.
5. **Import the compiled stylesheet.** Replace `@import
   "@jsudc/react/tokens.css"` plus `@source …/@jsudc/react/dist` in your
   Tailwind entry with `import "@jsudc/react/styles.css"`. CSS of your own
   that targets `scroll-thin`, `select-chevron` or `skeleton` targets
   `udc-scroll-thin`, `udc-select-chevron` and `udc-skeleton`; CSS that reads
   the library's `--color-*` theme variables reads the raw tokens
   (`--border`, …) instead. The stable `udc-*` classes (Added) are the
   supported hooks for overrides.

### Changed (breaking)

- **`react-router` is no longer a required peer.** The URL state of the data
  view (tab, search, chips, filter tree, sort, paging mode and page, the
  kanban `?board=`, the chart window, the calendar `?preset=&date=`) goes
  through a `UrlStateAdapter`. Without a provider the view uses
  `window.location` and the History API, so a page without a router works.
  **A host on react-router mounts `UdcReactRouterUrlState`** from
  `@jsudc/react/react-router` inside its router; otherwise the view writes the
  address bar behind the router's back. `react-router` ^7 stays listed as a
  peer, marked optional in `peerDependenciesMeta`, for that subpath only.
- The calendar's updates read the adapter's current query string instead of
  `window.location.search`, so they also step correctly under a
  `MemoryRouter`. Which keys are written, and replace vs push, are unchanged.
- **The UI primitives moved to `@jsudc/react/ui`.** The package root no longer
  re-exports `Button`, `Checkbox`, `Dialog*`, `DropdownMenu*`, `Input`,
  `inputClass`, `NativeSelect`, `Kbd`, `Skeleton`, `Spinner`, `Popover*`,
  `Segmented`, `Select`, `Toaster`, `useToast`, `Tip` and `TooltipProvider`;
  import them from `@jsudc/react/ui` (same names, same components). A host
  that only mounts `Toaster` and `TooltipProvider` changes that one import.
  The `SegmentedOption`, `SelectOption`, `ToastInput` and `ToastVariant`
  types stay on the root as well.
- The renderers take their primitives from a `UiKit` in context instead of
  importing them. With no kit given nothing changes: the default kit is the
  same Radix + Tailwind components. `DialogContent`'s `title` is typed
  `ReactNode` now; Radix's HTML `title` attribute had narrowed it to `string`.
- **Renderers are registered explicitly.** The package root no longer imports
  any renderer and no longer exports `RENDERERS`. Each renderer is a subpath
  (`@jsudc/react/table`, `/cards`, `/kanban`, `/calendar`, `/tree`, `/map`,
  `/chart`) exporting its definition (`tableRenderer`, …); a host passes a
  registry to `UdcProvider renderers={…}` (or `UdcRenderersProvider`, or
  `UdcDataView renderers={…}`). **The previous default is `RENDERERS` from
  `@jsudc/react/all`:** `<UdcProvider client={client} renderers={RENDERERS}>`
  keeps every tab. Without a registry every tab says no renderer is
  registered. `rendererEntry`, `rendererTabs` and `resolveTab` take the
  registry as their first argument.
- **`@tanstack/react-table`, `@dnd-kit/core`, `@dnd-kit/sortable`,
  `@dnd-kit/utilities`, `leaflet` and `recharts` are optional peers**
  (`peerDependenciesMeta`): each is needed only by the subpath of its
  renderer, so a host that never shows a map does not install Leaflet.
- **Every Tailwind utility is `udc:`-prefixed.** `styles.css` is compiled with
  `@import "tailwindcss" prefix(udc)`, every class in the components is
  written `udc:flex`, `udc:hover:bg-hover`, and the stylesheet carries no
  unprefixed class, so it cannot collide with a host's Tailwind. A host that
  ran Tailwind over the package (`@import "@jsudc/react/tokens.css"` plus
  `@source …/@jsudc/react/dist`) **imports `@jsudc/react/styles.css`
  instead**; its own Tailwind would not generate the prefixed classes. A host
  that passes classes into the components (`className`) uses its own
  utilities as before; `cn()` now merges `udc:` utilities.
- The library's own component classes are namespaced: `scroll-thin`,
  `select-chevron` and `skeleton` are `udc-scroll-thin`,
  `udc-select-chevron` and `udc-skeleton`.
- The plain-CSS rules in `tokens.css` read the raw tokens (`var(--border)`)
  instead of Tailwind's theme variables (`var(--color-border)`), which the
  prefixed build renames to `--udc-*`.

### Added

- `UrlStateAdapter`, `UdcUrlStateProvider`, `useUrlSearchParams()`
  (`[params, setParams]`, react-router's shape), `useUrlStateAdapter()` and
  `windowLocationAdapter`, from the package root.
- The `@jsudc/react/react-router` subpath (`dist/react-router.js`) with
  `UdcReactRouterUrlState`.
- README: a "URL state" section — the default, the react-router adapter,
  writing one for Next.js or TanStack Router.
- The UI kit contract: `UiKit` (one entry per primitive the renderers draw,
  typed by the props they pass) and its props types, `UdcUiProvider kit={…}`
  and `useUiKit()`, from the package root. `UdcProvider` takes an optional
  `kit` and mounts `UdcUiProvider` with it.
- The `@jsudc/react/ui` subpath (`dist/ui.js`): `defaultUiKit` and the
  primitives it is built from.
- README: "Bring your own primitives" — the interface, the provider, and the
  test suite's plain-HTML stub kit as the smallest example.
- Renderer subpaths `@jsudc/react/table`, `/cards`, `/kanban`, `/calendar`,
  `/tree`, `/map`, `/chart`, and `/schema-editor` (the schema editor on its
  own), each one `dist/<subpath>.js` with its `.d.ts`; `@jsudc/react/all`
  with `RENDERERS` and every definition. `createRendererRegistry(...)`,
  `UdcRenderersProvider`, `useRendererRegistry()`, the `RendererDefinition`
  and `RendererRegistry` types and `NoRendererState` from the root.
- `@jsudc/react/headless`: the hooks over the client, `useDataViewState` and
  the URL codecs, `composeFilter`, the folder and live-view helpers, every
  renderer's model, `useKanbanBoard`, `useChartWindow`, `useCalendarUrl`
  (new: the calendar's `?preset=&date=` state), `useTreeExpand`, the
  transforms and cell formatters, the zone helpers. No JSX, no CSS and no
  renderer peer is reachable from it; a test walks its imports.
- Stable classes on every structural element, for plain-CSS overrides:
  `udc-data-view`, `udc-toolbar`, `udc-search`, `udc-filter-chip`,
  `udc-table`, `udc-row`, `udc-cell`, `udc-pager`, `udc-card`, `udc-kanban`,
  `udc-kanban-column`, `udc-kanban-card`, `udc-calendar`,
  `udc-calendar-event`, `udc-tree`, `udc-tree-node`, `udc-map`, `udc-chart`,
  `udc-schema-editor`.
- README: "Renderers" (the subpaths and the peer each needs), "Headless", and
  "Styling" (the prefix, the token table, the stable classes with an override
  example).

### Changed

- The `@jsudc/core` peer range is `^0.2.0`.
- Development installs `@jsudc/core` from npm (`^0.1.1`) instead of
  `github:digital-cube/jsudc-core#v0.1.0`; `package-lock.json` no longer pins
  it over SSH, and CI and the publish workflow drop the deploy-key step.

### Fixed

- **The declarations resolve under `moduleResolution: NodeNext`.** Every
  relative import in the `.d.ts` (and in the source) carries its `.js`
  extension; before, a host on NodeNext got `any` for the root and "no
  exported member" for `@jsudc/react/headless`, `/table` and the other
  subpaths (0.1.x had the same defect). `tsconfig.build.json` compiles under
  NodeNext so an import without the extension no longer builds, and
  `npm run check:types` (in CI and in the publish workflow) compiles
  `smoke/types.ts` against the built package under NodeNext and Bundler.

### Follow-up

- `radix-ui` is still a required peer: the default kit is the fallback when no
  kit is given, so the root entry reaches it through `UdcProvider` and
  `useUiKit()`. Making it an optional peer (a host on its own kit installs no
  Radix) is a later change.
- `styles.css` still carries Tailwind's preflight and the library's `body` /
  `*` base rules, unscoped, in `@layer base`: any unlayered host CSS wins over
  them, but a host page without CSS of its own gets the library's font and
  resets. Scoping them under `.udc-data-view` is a later change.

## [0.1.1] - 2026-10-29

First release on npmjs.org. No change to the code or the API.

### Added

- Published to npmjs.org as a public package; `npm install @jsudc/react`.
- Tags `v*` publish themselves from GitHub Actions with npm provenance
  (`.github/workflows/publish.yml`, OIDC trusted publishing, no token).
- `CHANGELOG.md`; a committed `package-lock.json`, so CI and the publish
  workflow run `npm ci`.

### Changed

- `@jsudc/core` is a **peer dependency**, `^0.1.1` from npm, instead of a
  dependency on `github:digital-cube/jsudc-core#v0.1.0`: install it next to
  this package, so the application has one copy of the protocol.
- `package.json`: `publishConfig.access: "public"`, `repository` / `bugs` in
  object form, keywords `universal-data-collections` and `data-grid`.
- README: install from npm; the GitHub tag stays as an alternative.

## [0.1.0] - 2026-10-29

First tagged version, installed from the GitHub tag.

### Added

- React components for UDC collections: `UdcProvider` and the TanStack Query
  hooks over `@jsudc/core/client`, `UdcDataView` with the table, cards, kanban,
  calendar, tree, map and chart renderers, the schema editor, i18n (English,
  Serbian), theme and time-zone providers, the UI primitives.
- `styles.css`, compiled at build time, and `tokens.css`, its raw source.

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
[0.10.0]: https://github.com/digital-cube/jsudc/compare/react-v0.8.1...v0.10.0
[0.8.1]: https://github.com/digital-cube/jsudc-react/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/digital-cube/jsudc-react/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/digital-cube/jsudc-react/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/digital-cube/jsudc-react/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/digital-cube/jsudc-react/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/digital-cube/jsudc-react/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/digital-cube/jsudc-react/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/digital-cube/jsudc-react/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/digital-cube/jsudc-react/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/digital-cube/jsudc-react/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/digital-cube/jsudc-react/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/digital-cube/jsudc-react/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/digital-cube/jsudc-react/releases/tag/v0.1.0
