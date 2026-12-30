# @jsudc/react

[![npm](https://img.shields.io/npm/v/@jsudc/react)](https://www.npmjs.com/package/@jsudc/react)

React components for UDC (Universal Data Collection) collections. Give it a
collection name and `<UdcDataView>` asks a UDC server what the collection is
(`describe`) and draws it: search, filter chips and a filter builder, paging,
and one tab per renderer the view declares — **table**, **cards**, **kanban**,
**calendar**, **tree**, **map** and **chart** — with inline edits, drag and
drop, and a schema editor that adds, edits and deletes columns at runtime.

What is in the package:

- **`UdcProvider`** and **`createUdcQueryClient`**, and TanStack Query hooks over
  the transport client of [`@jsudc/core`](https://github.com/digital-cube/jsudc/tree/main/packages/core)
  (`useUdcCollections`, `useUdcDescribe`, `useUdcCollection`, `useUdcAllRows`,
  `useUdcFieldValues`, `useUdcMutate`, `useUdcMutateMany`, `useUdcAction`,
  `useUdcSchema`, `useUdcSource`);
- **`UdcDataView`** and **`createRendererRegistry`**; each renderer is a
  subpath of its own (`@jsudc/react/table`, `/cards`, `/kanban`, `/calendar`,
  `/tree`, `/map`, `/chart`), so a page bundles, and a host installs the peers
  of, only the renderers it registers; `@jsudc/react/all` has them all
  (see [Renderers](#renderers));
- **`@jsudc/react/headless`**: the hooks and every renderer's model without any
  markup, for a host that draws its own (see [Headless](#headless));
- **`UdcI18nProvider`** + **`useI18n`**: the library's strings in English and
  Serbian, with your own sections, overrides and locales layered over them;
- **`ThemeProvider`** + **`useTheme`** (light / dark), **`TimezoneProvider`**
  (the zone instants are shown in);
- the UI primitives the renderers are built from (Radix + Tailwind, the shadcn
  pattern): `Button`, `Input`, `Checkbox`, `Select`, `Dialog`, `DropdownMenu`,
  `Popover`, `Tip`, `Segmented`, `Spinner`, `Skeleton`, and the `Toaster` and
  `TooltipProvider` the data view needs;
- **`styles.css`**, compiled at build time with every utility `udc:`-prefixed, so
  it cannot collide with a host's own Tailwind, and **`tokens.css`**, its design
  tokens (see [Styling](#styling)).

```sh
npm install @jsudc/react @jsudc/core \
  react react-dom @tanstack/react-query radix-ui lucide-react
# then the peers of the renderers you register (see Renderers), all of them:
npm install @tanstack/react-table leaflet recharts @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
```

## Quick start

```tsx
import "@jsudc/react/styles.css";
import { UdcClient } from "@jsudc/core/client";
import { createUdcQueryClient, UdcDataView, UdcI18nProvider, UdcProvider } from "@jsudc/react";
import { RENDERERS } from "@jsudc/react/all"; // every renderer; or a registry of a few, see Renderers
import { Toaster, TooltipProvider } from "@jsudc/react/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";

const client = new UdcClient({ httpUrl: "" }); // same origin; or "https://api.example.com"

createRoot(document.getElementById("root") as HTMLElement).render(
  <UdcProvider client={client} renderers={RENDERERS}>
    <QueryClientProvider client={createUdcQueryClient()}>
      <UdcI18nProvider>
        <TooltipProvider>
          <Toaster>
            <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
              <UdcDataView collection="companies" />
            </div>
          </Toaster>
        </TooltipProvider>
      </UdcI18nProvider>
    </QueryClientProvider>
  </UdcProvider>,
);
```

The server is any UDC server, for example
[`@jsudc/server`](https://github.com/digital-cube/jsudc/tree/main/packages/server). It must be
same-origin, behind your dev server's proxy, or send CORS headers itself: the
client `POST`s JSON to `<httpUrl>/udc/<action>`.

`<UdcDataView>` fills its parent as a flex column (`flex: 1`, `min-height: 0`),
so give the parent a height. Key it by collection
(`<UdcDataView key={name} collection={name} />`) when one route shows many
collections, so each one starts from a fresh view.

### The providers a host wraps

| Provider                                              | Needed | Why                                                                                                                                                                          |
| ----------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UdcProvider client={new UdcClient(...)}`             | yes    | every hook reads the client from it; `renderers={…}` is what the data view draws its tabs with (none given: every tab says no renderer is registered)                        |
| `QueryClientProvider client={createUdcQueryClient()}` | yes    | the hooks are TanStack Query; `createUdcQueryClient` retries transport failures and `busy` only, never another protocol error; `onUnauthenticated` see [Sessions](#sessions) |
| `UdcI18nProvider`                                     | yes    | every string goes through `useI18n()`                                                                                                                                        |
| `TooltipProvider`                                     | yes    | Radix tooltips on headers, chips and buttons; with your own kit, `kit.TooltipProvider` (see [Bring your own primitives](#bring-your-own-primitives))                         |
| `Toaster`                                             | yes    | save, conflict, busy and schema-edit toasts (`useToast`); with your own kit, `kit.Toaster`                                                                                   |
| `UdcUrlStateProvider` / `UdcReactRouterUrlState`      | no     | where search, filters, sort, paging and the tab live; without it `window.location` (see [URL state](#url-state))                                                             |
| `UdcLinksProvider` / `collectionPath`                 | no     | where lookup links and `row_link`s go; without it `/c/<collection>` (see [Lookups and drill-down](#lookups-and-drill-down))                                                  |
| `TimezoneProvider`                                    | no     | without it instants are shown in the browser's zone; with it the user's pick, kept in `localStorage` (`udc-tz`), or the host's `zone` (see [Host time zone](#host-time-zone)) |
| `UdcClockProvider now={…}`                            | no     | without it "now" is the machine's (`Date.now()`); with it today, the now line, ages and overdue follow the host's clock (see [Host clock](#host-clock))                      |
| `ThemeProvider`                                       | no     | `useTheme()` toggles the `dark` class on `<html>` and keeps the choice (`udc-theme`); any other way of setting that class works too                                          |

### Host clock

What a user sees as "now" reads the host's clock when there is one: the
calendar's today and its now line, the "updated … ago" pill, the end of a
chart's window, a kanban card's overdue and the timestamp of a new tree reply.
Without a provider it is the machine's (`Date.now()`), as before.

```tsx
import { UdcClockProvider } from "@jsudc/react/headless";

<UdcClockProvider now={() => clock.now().epochMilliseconds}>
  <UdcDataView collection="appointments" />
</UdcClockProvider>;
```

`UdcProvider now={…}` mounts the same provider. `now` returns epoch
milliseconds and may be a new function every render: when the clock it reads
has moved (its distance from the machine's clock changed, as when a developer
clock panel jumps or a test steps a fixed clock), every view below reads it
again at once, without a remount; a function that only follows the machine's
clock changes nothing. A `now` that stays the same function while the clock
behind it jumps is seen on the views' next tick (the calendar's is a minute).
For a renderer of your own: `useUdcNow(everyMs)` is "now", read again every
`everyMs` (default a minute, `0` never) and when the clock moves;
`useUdcClock()` is the function to call in an event handler. Pure helpers keep
their argument (`isOverdue(value, today)`): pass the clock's value.

### Host time zone

Where the display zone is a preference of the user's account rather than of
this browser, the host owns it, as `UdcI18nProvider locale` owns the locale:

```tsx
<TimezoneProvider zone={preferences.zone} onPick={openHostZonePicker}>
  {app}
</TimezoneProvider>
```

With `zone`, `useTimezone().timeZone` is that zone (an old IANA name under
today's, `Asia/Katmandu` → `Asia/Kathmandu`; an invalid one is the browser's),
`followsBrowser` and `pickerOpen` are `false`, and nothing is read from or
written to `udc-tz`. `setTimeZone` and `setPickerOpen` do nothing: a new `zone`
is how the zone changes, and every instant on screen re-renders in it without a
remount. The calendar header's zone chip calls `onPick`; without `onPick` a
host-owned zone is plain text, not a button. `useTimezone().controlled` and
`.onPick` tell a renderer of your own the same. Without `zone` everything is as
before: the user's pick, stored under `udc-tz`, and the chip opens jsudc's
picker (or calls `onPick` when there is one).

## Renderers

The package root imports no renderer. A host registers the ones it shows, each
from its own subpath, and only those (with their peers) end up in its bundle:

```tsx
import { createRendererRegistry, UdcProvider } from "@jsudc/react";
import { cardsRenderer } from "@jsudc/react/cards";
import { tableRenderer } from "@jsudc/react/table";

// A module constant: the registry should not change between renders.
const renderers = createRendererRegistry(tableRenderer, cardsRenderer);

<UdcProvider client={client} renderers={renderers}>
  …
</UdcProvider>;
```

`RENDERERS` from `@jsudc/react/all` is the registry of all eight. A view's tab
whose renderer is not registered is drawn disabled; `UdcDataView renderers={…}`
overrides the provider's registry for one view. A renderer of your own is one
more definition: `{ name: "gantt", component, icon, labelKey, paging, editMode }`
(`component` takes `RendererProps`), and a later definition of a name replaces
an earlier one, so `createRendererRegistry(tableRenderer, myTable)` swaps the
table.

| Subpath                      | Exports                                                       | Peers it needs (optional peers of the package)             |
| ---------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| `@jsudc/react/table`         | `tableRenderer`, `TableRenderer`, `CellValue`, `Pager`        | `@tanstack/react-table`                                    |
| `@jsudc/react/cards`         | `cardsRenderer`, `CardRenderer`                               | —                                                          |
| `@jsudc/react/kanban`        | `kanbanRenderer`, `KanbanRenderer`, `KanbanBoardSwitcher`     | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| `@jsudc/react/calendar`      | `calendarRenderer`, `CalendarRenderer`                        | —                                                          |
| `@jsudc/react/tree`          | `treeRenderer`, `TreeRenderer`                                | `@dnd-kit/core`                                            |
| `@jsudc/react/map`           | `mapRenderer`, `MapRenderer`                                  | `leaflet`                                                  |
| `@jsudc/react/chart`         | `chartRenderer`, `ChartRenderer`, `ChartTable`, `useChartTable` | `recharts`                                               |
| `@jsudc/react/planner`       | `plannerRenderer`, `PlannerRenderer`, `UdcPlannerLink`, the scroll frame | —                                                          |
| `@jsudc/react/columns-menu-dnd` | `ColumnsMenuDndList`, the columns menu's [drag handles](#ordering-columns-a-persons-own-order) | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| `@jsudc/react/schema-editor` | `useSchemaEditor`, the field dialogs, the `fieldForm` helpers | —                                                          |
| `@jsudc/react/all`           | `RENDERERS`, every `…Renderer` definition, `ColumnsMenuDndList` | all of the above                                           |
| `@jsudc/react/headless`      | hooks and models, no markup (below)                           | none: `react`, `@tanstack/react-query`, `@jsudc/core` only |
| `@jsudc/react/i18n`          | `UdcI18nProvider`, `useI18n`, `makeT`, the dictionary         | none: `react` only                                         |

A subpath whose peer is not installed fails at that import and nowhere else:
Node stops with `ERR_MODULE_NOT_FOUND` for `leaflet`; Vite, which knows the
peer is optional, builds and the import throws
`Could not resolve "leaflet/dist/leaflet.css" imported by "@jsudc/react". Is it installed?`
when the module loads. The root, `/table`, `/cards`, `/calendar` and
`/headless` load without it.

### Table column widths: `fill` and narrow panes

A column's `width` is pixels, or `fill` (`@jsudc/core` 0.6.0): the table lays
itself out to its pane (the scroll box it renders in, measured with a
`ResizeObserver`, not the window). A `fill` column takes what is left after the
fixed columns and the checkbox / actions / add-column columns, never less than
its `min_width` (default `default_column_width`); several `fill` columns share
it by `grow`. Below the floors the table scrolls sideways, as before.
`hide_below: N` leaves a column out, header and cells, while the pane is under
N px; the room goes to the `fill` columns. A view with neither key renders
exactly as before (and the pane is not measured):

```yaml
# a message list in a pane between the folders and the reading pane
columns:
  - { field: from, width: 210, hide_below: 560 }
  - { field: subject, width: fill, min_width: 240 }
  - { field: date, width: 84, align: right }
```

At 1000 px the subject is 706 px wide; at 420 px the sender is gone and the
subject takes 336 px, the date still on screen. The keys are read loosely, so
the table honours them even in a view parsed by an older core.
`layoutColumnWidths`, `hiddenAtWidth`, `pinnedAtWidth` and `usePaneWidth`
(`@jsudc/react/table`) are the pieces, for a renderer of your own.

### Pinned columns, and a pane too narrow for them: `pin_above`

`pin: left` or `pin: right` draws a column among the table's first or last and
keeps it there while the rest scrolls sideways, at every width. On a phone two
pinned columns can fill the pane and leave nothing to scroll. `pin_above: N`
(Q5, 0.25.0) pins the column only while the pane is at least N px wide:

```yaml
columns:
  - { field: model, pin: left, pin_above: 640, width: 235 }
  - { field: serial_number, pin: left, pin_above: 640, width: 124 }
  - { field: customer, width: 220 }
```

- **The same place on both sides.** Under N px the column is an ordinary one,
  with no pin shadow, and still where its `pin` puts it: model and serial number
  stay the first two columns and scroll away with the rest.
- **The pane, not the window**, as for `hide_below`; the pane is measured for a
  view that has such a column. Before it is measured the column is not pinned,
  so a phone never shows it pinned first.
- **Crossing N** (a resize, a turned tablet, a sidebar) changes styles only: no
  cell is mounted again, and the scroll position on both axes, the selection and
  an open inline editor stay.
- **Per column.** A `pin` without `pin_above` holds at every width, as before;
  beside columns that let go it sticks to the edge once it gets there. Without
  `pin`, `pin_above` does nothing.
- **It is still a pinned column to the person's order** (`column_order`): never
  movable, at any width, and `useUdcTableColumns()` reports the view's `pin`, so
  an order does not depend on the device it was made on.

### Resizing columns by hand

Every column of a table has a handle on the right edge of its header (not the
checkbox, row-actions or add-column columns), on by default. Drag it, mouse or
touch: the column follows the pointer, held between a floor and a ceiling, and
Escape during the drag puts the width back. A focused handle (`role="separator"`,
`aria-valuenow/min/max`, named "Resize column …") takes Left / Right
(`keyboard_step` px), Home (the floor) and End (the ceiling); Enter or a double
click drops the dragged width, so the view lays the column out again. A dragged
width is a fixed width: also a `fill` column keeps it, and the other `fill`
columns share what is left; a table wider than its pane scrolls sideways.

The view's `column_resize` block sets it per table and a column's `resizable`
per column (see `@jsudc/core`'s README); a view without them (also one from a
server on an older core) is on with the defaults. With `persist: local` (the
default) the widths are kept through `UdcStorage` (`setUdcStorage`) under
`udc:table:widths:<collection>` and come back on the next mount; a kept width of
a column that is gone or no longer resizable is ignored, one out of bounds is
clamped. `persist: none` keeps them until the table unmounts.

A host that decides in code passes `columnResize`, laid over the view's block,
the host's word winning:

```tsx
<UdcDataView collection="boards" columnResize={false} />            // no handle anywhere
<UdcDataView collection="boards" columnResize={{ persist: "none", max_width: null }} />
```

`false` is absolute (also a column's `resizable: true` gets no handle);
`{ enabled: false }` is the table's switch, which a column's `resizable: true`
still overrides. `resolveTableResize`, `columnResizeBounds`,
`appliedColumnWidths`, `useColumnWidths` and the storage helpers are in
`@jsudc/react/headless` and `@jsudc/react/table`; `ColumnResizeHandle` in
`@jsudc/react/table`.

### Columns sized by their content: `column_resize.layout: "auto"`, a column's `max_width`

J5 (0.19.0). With `column_resize: { layout: auto }` (the host's `columnResize={{ layout: "auto" }}`
too) the table lays its columns out by their content (`table-layout: auto`, `width: max-content`,
at least the pane): each column is as wide as its widest cell or header, and the table scrolls
sideways in a narrow frame. The first drag of a handle (its first move: a press alone changes
nothing), or the first arrow key on one, measures every drawn column, keeps all of them as widths
(`freezeColumnWidths`: whole px, never under the floor) and switches to the fixed layout; no
column moves at the switch, and from then on the table resizes as above. Escape during that first
drag puts the dragged column back, the others stay frozen.

- Kept widths start a reload fixed. Enter or a double click on a handle drops that column's width;
  the table returns to `auto` when the last kept width is gone.
- While sized by content a px `width` is a minimum (the server's columns for unlisted fields carry
  `width: default_column_width`); `fill` means nothing (the column is sized by
  its content, its `min_width` the floor); every column is held to the lower of its `max_width`
  and the table's `column_resize.max_width` (800 by default), so the freeze never narrows one.
- The room the columns do not need goes to the empty last column. The header, the checkbox and
  the actions columns are cells of the same table and stay aligned; the pinned columns' offsets
  come from the widths as drawn.
- Pinned columns keep three guarantees here, before and after the freeze (Q6, 0.25.0). A pinned
  column stays put and its shadow shows as soon as the table is scrolled sideways. Of adjacent
  pinned columns each stands at the drawn right edge of the one before it, the checkbox column
  included, also when a width changes with no render of the table (a web font that arrives after
  the rows, a cell with a state of its own, a token set at run time). A pinned column's header
  cell is over the pinned body cells and over the other header cells while the table scrolls both
  ways, with the row window on too.
- With the row window on (`virtualize`), the widths are measured once after the first rows are
  drawn and held, not kept, until the data set changes (`resetKey`: filter, sort, search,
  collection).
- A column shown after the freeze (the columns menu, `hide_below`) gets the view's width for it.
- `table[data-layout="auto" | "fixed"]` says which layout is on.

A column's `max_width` (px) caps it in both layouts, the content cut with an ellipsis; a drag
stops there and a kept width over it is held to it. Without `layout` and `max_width` the table
renders exactly as in 0.18.0. `autoColumnFloor`, `columnCap` and `freezeColumnWidths` are in
`@jsudc/react/headless` and `@jsudc/react/table`.

### Hiding columns: the "Table columns" menu

A person can hide and show a table's columns (J4, 0.19.0) when the view turns it
on with `column_visibility` (off by default: a view without it looks and behaves
as before). The toolbar's right-hand group then draws a **Columns** button that
opens the "Table columns" menu: one checkbox per column in the order the table
draws them (pinned left, the rest, pinned right), labelled as its header is, then
**Show every column** and **Reset to default** (L9: back to the first-visit set,
the `hidden_by_default` columns hidden and every other shown; disabled while that
is the set shown). The menu stays open while you tick; unticking a
column removes its header and cells at once. The button shows how many columns
are hidden. The menu is drawn while the table tab is shown.

```yaml
column_visibility: { enabled: true, persist: local } # persist: local (default) | none
columns:
  - { field: name, hideable: false }         # ticked and disabled in the menu; never hidden
  - { field: legal_form, hidden_by_default: true } # absent until the person ticks it
```

- **`persist: local`** keeps the choice through `UdcStorage` (`setUdcStorage`)
  under `udc:table:hidden:<collection>`, a map of column id → hidden, and it comes
  back on the next mount. A stored choice wins over `hidden_by_default` both ways;
  a column the person never touched follows the view. "Reset to default" removes
  the stored entry rather than writing the defaults into it, so a column the view
  later marks `hidden_by_default` follows the view again. `none`: until the view
  unmounts. The state belongs to the view, so switching to another tab and back
  keeps it.
- **Layout.** A hidden column leaves the table as a narrow pane's `hide_below`
  column does: out of the frozen widths, so `fill` columns share the width it
  freed; `hide_below` still applies on top. Every `colSpan` (the empty state, the
  windowed rows' spacers, the skeleton rows) counts the visible columns only. A
  dragged width of a hidden column is kept for when it comes back. Sorting by a
  column that is then hidden keeps the sort (`?sort=` is untouched).

The host's props, all optional:

```tsx
<UdcDataView collection="companies" columnVisibility />              // on in code, whatever the view says
<UdcDataView collection="companies" columnVisibility={{ persist: "none" }} />
<UdcDataView
  collection="companies"
  hiddenColumns={hidden}                       // controlled: exactly these ids are hidden
  onHiddenColumnsChange={(ids) => setHidden(ids)}
/>
```

- `columnVisibility` is laid over the view's `column_visibility`, the host's word
  winning (`true` / `false` set `enabled`).
- `hiddenColumns` + `onHiddenColumnsChange` work as `kanbanColumns` does:
  given, the table draws exactly those ids (a `hideable: false` column and an id
  the table does not have are ignored), stores nothing and only calls
  `onHiddenColumnsChange` with the new hidden ids in table order. A host that
  controls them gets hiding even where the view leaves `column_visibility` off;
  the built-in menu is drawn only where it is on. Left out, the view keeps the
  choice itself; `onHiddenColumnsChange` still hears each change. Controlled,
  "Reset to default" calls `onHiddenColumnsChange` with the default set (the
  `hidden_by_default` ids in table order), as "Show every column" calls it with
  `[]`.
- **Column widths are not reset.** The widths a person dragged (`column_resize`)
  are a separate state, kept under their own key; "Reset to default" leaves them
  as they are.

**Placing the menu yourself.** `<UdcColumnsMenu />` (from `@jsudc/react` and
`@jsudc/react/table`) draws the same menu anywhere inside the view, its toolbar
slots included; `chrome={{ columnsMenu: false }}` drops the built-in one so it
does not show twice. `useUdcTableColumns()` returns the data instead, for a menu
of your own: `{ enabled, columns: [{ id, field, label, hidden, hideable,
hiddenByDefault, pin, movable }], hidden, setHidden(id, hidden), showAll(), reset(),
isDefault, … }`, `null` outside a view or while hiding and
[ordering](#ordering-columns-a-persons-own-order) are both off. `hiddenByDefault` is the column's
`hidden_by_default` (on a column that may be hidden); `reset()` goes back to the
first-visit set (and the view's column order) and `isDefault` says the table already
is there, so a menu can disable its reset item. A host whose toolbar stands **outside** the view (say
`chrome={{ toolbar: false }}`) hears the same object through `onTableColumns`
and hands it to the menu:

```tsx
const [columns, setColumns] = useState<UdcTableColumns | null>(null);
<MyToolbar><UdcColumnsMenu columns={columns} /></MyToolbar>
<UdcDataView collection="companies" chrome={{ toolbar: false }} onTableColumns={setColumns} />
```

`TableRenderer` takes `hiddenColumns` directly. The settings and the storage
(`resolveTableColumnVisibility`, `hiddenColumnIds`, `useHiddenColumns`,
`loadColumnChoices`, `clearColumnChoices`, `defaultHiddenColumnIds`, …) are in `@jsudc/react/headless` and `@jsudc/react/table`.
The menu's words are `APP.COLUMNS_MENU`, `COLUMNS_MENU_TITLE`, `COLUMNS_SHOW_ALL`,
`COLUMNS_RESET` and `COLUMNS_NOT_HIDEABLE` (every shipped locale). Its button and panel carry
`data-testid="columns-menu"` / `"columns-menu-panel"`, each entry
`columns-menu-item-<id>` (with `data-hidden`, and `data-hideable="false"` on a
column that may not be hidden), "Show every column" `columns-menu-show-all`, "Reset to default"
`columns-menu-reset`; the
wrapper is `data-part="columns-menu"`. While a person may also order the columns, the same menu
has a [drag handle](#dragging-in-the-table-columns-menu) on each movable row. `@jsudc/react-native` has no menu: its
table leaves a `hidden_by_default` column out while `column_visibility` is on and
accepts the rest without acting on it.

### Ordering columns: a person's own order

A person can arrange a table's columns in an order of their own (Q1–Q3, 0.25.0) when
the view turns it on with `column_order`. Off by default: a view without it draws its
columns as before. The library keeps the order and draws the table in it. A person changes it
by [dragging in the "Table columns" menu](#dragging-in-the-table-columns-menu), or in a menu
of the host's own, built from `useUdcTableColumns()` (below).

```yaml
column_order: { enabled: true, persist: local } # persist: local (default) | none
columns:
  - { field: name, pin: left } # pinned: keeps its place, never moved
  - { field: city }
  - { field: industry }
```

- **Only the unpinned columns are ordered.** The table draws the columns pinned left,
  the unpinned ones in the person's order, then those pinned right; each pinned group
  keeps the view's order. The header, the cells, the widths, the windowed rows, Tab in
  the inline editor and the "Table columns" menu all follow the one list.
- **`persist: local`** keeps the order through `UdcStorage` under
  `udc:table:order:<collection>`: a JSON array of the ids of **every** unpinned column,
  the hidden ones included. `none`: until the view unmounts; nothing is read or written.
- **A hidden column keeps its position**, so it comes back where it was.
- **When the view's columns change.** A stored id the table no longer has is ignored. A
  column the order does not name (the view added it later) stands right after the
  nearest column before it in the view's order that the order does name, or first among
  the unpinned ones when there is none.

The host's props, all optional:

```tsx
<UdcDataView collection="companies" columnOrdering />              // on in code, whatever the view says
<UdcDataView collection="companies" columnOrdering={{ persist: "none" }} />
<UdcDataView
  collection="companies"
  columnOrder={order}                          // controlled: the unpinned columns in this order
  onColumnOrderChange={(ids) => save(ids)}     // every unpinned id in the new order
/>
```

- `columnOrdering` holds the **settings**, laid over the view's `column_order` as
  `columnVisibility` is over `column_visibility`; `columnOrder` is the **list of ids**.
- Given `columnOrder`, `UdcStorage` is neither read nor written: a change only calls
  `onColumnOrderChange`, once, and the table waits for the new `columnOrder`. It turns
  ordering on where the view has no `column_order`. The rule for unknown and unnamed ids
  applies to it too, so a list saved before the view changed is safe to pass.
- Left out, `onColumnOrderChange` still hears each change.

**The hook.** `useUdcTableColumns()` (and `onTableColumns`) gives the order beside the
hidden set:

| | |
|---|---|
| `columns` | in the person's order: pinned left, the unpinned ones, pinned right, the hidden ones too |
| `columns[].pin` | `"left"`, `"right"` or `null`, the view's, also while a `pin_above` leaves the column unpinned |
| `columns[].movable` | `false` for a pinned column, and for every column while ordering is off; it does not depend on the pane's width |
| `move(id, toIndex)` | the index is among the movable columns, hidden ones counted; a pinned or unknown id and an index out of range are ignored |
| `setOrder(ids)` | a whole order at once; pinned and unknown ids are dropped |
| `reset()` | the first-visit hidden set **and** the view's order: the stored entries removed, or the host's handlers called with the defaults. Dragged widths stay |
| `isDefault` | the hidden set and the order are both the view's |
| `orderEnabled` | ordering is on: `move` and `setOrder` work |
| `hidingEnabled` | hiding is on (`column_visibility`, or a host's `hiddenColumns`): `setHidden` and `showAll` work |
| `enabled` | the built-in "Table columns" menu is on (`column_visibility`), as before |

The object is there while **either** is on. With ordering alone `enabled` and
`hidingEnabled` are `false`, every `hideable` is `false`, and `<UdcColumnsMenu />` draws
nothing. With both on, its list follows the person's order and its "Reset to default"
resets both.

```tsx
function ArrangeColumns() {
  const table = useUdcTableColumns();
  if (!table?.orderEnabled) return null;
  const movable = table.columns.filter((c) => c.movable);
  return movable.map((c, i) => (
    <button key={c.id} type="button" disabled={i === 0} onClick={() => table.move(c.id, i - 1)}>
      ◀ {c.label}
    </button>
  ));
}
<UdcDataView collection="companies" toolbarEnd={<ArrangeColumns />} />
```

#### Dragging in the "Table columns" menu

With `column_visibility` and `column_order` both on, each movable row of the menu has a
handle (a grip) right of its label (Q4, 0.25.0). Dropping the row moves the column in the
table at once and leaves the menu open; the row itself still ticks the column. The handles
use dnd-kit, an optional peer, so the list that draws them is a subpath of its own and the
host registers it on its table, as it registers the kanban:

```tsx
import { createRendererRegistry } from "@jsudc/react";
import { ColumnsMenuDndList } from "@jsudc/react/columns-menu-dnd"; // npm i @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
import { tableRenderer } from "@jsudc/react/table";

const RENDERERS = createRendererRegistry({ ...tableRenderer, columnsMenuList: ColumnsMenuDndList });
```

`RENDERERS` from `@jsudc/react/all` has it already. Without it nothing asks for dnd-kit: the
menu lists the columns in the person's order, ticks them and resets both, with no handles.
A `<UdcColumnsMenu columns={…} />` outside the view reads the provider's registry
(`UdcProvider renderers`).

- **Pinned rows have no handle** and stay first and last: a row dropped over them lands
  beside them.
- **Keyboard:** on a focused handle, Arrow Up / Arrow Down move the row one place, and an
  `aria-live` line says where it went. Escape during a drag puts the row back and leaves
  the menu open.
- **Touch:** a finger on the handle drags at once; it does not scroll the list. Held near
  the list's edge, the drag scrolls it.
- **Controlled** (`columnOrder`): a drop calls `onColumnOrderChange` once. The row waits
  where it was dropped for up to 0.8 s for the next `columnOrder`, then follows the host's
  order.
- The words are `APP.COLUMNS_MENU_MOVE` (the handle's name, `{label}`),
  `COLUMNS_MENU_MOVE_HINT` and `COLUMNS_MENU_MOVED` (`{label}`, `{position}`, `{total}`).
  Test ids: `columns-menu-row-<id>` (`data-dragging` during its drag),
  `columns-menu-handle-<id>` and `columns-menu-live`.

`TableRenderer` takes `columnOrder` directly; nothing in the table itself moves a column,
so it has no change handler. The settings, the rule and the storage
(`resolveTableColumnOrdering`, `arrangeColumnIds`, `useColumnOrder`, `loadColumnOrder`,
`saveColumnOrder`, `clearColumnOrder`, `tableColumnOrder(columns, fields, order)`, …) are
in `@jsudc/react/headless` and `@jsudc/react/table`. `@jsudc/react-native` does not read
`column_order`: its table keeps the view's order.

### Row height that follows the columns: a column's `row_height`

Every row of the table has one height (J7, 0.19.0): the largest of the view's
`row_height` (40 px when it sets none) and the `row_height` of every column drawn
now. A column with a tall cell (an avatar, two lines of text) asks for its height
only while it is shown: hidden by `hidden`, by `hide_below` on a narrow pane or by
the person in the "Table columns" menu, it gives the rows their height back.

```yaml
row_height: 40
column_visibility: true
columns:
  - { field: name }
  - { field: avatar, row_height: 52 } # 52 px rows while shown, 40 px when the person hides it
```

Showing or hiding such a column changes every row at once, the skeleton rows
too; the empty state is drawn as before. In infinite mode with windowed rows the
window is placed again in the same frame, and the scroll position is scaled by
the change, so the row at the top of the viewport stays at the top: no band of
empty spacer, no jump. A view whose columns set no `row_height` renders exactly
as in 0.18.0. The resolved height is the number the table and its row window
compute with; it is also set, **read only**, as `--udc-table-row-height` on the
table's root (`data-part="table"`), for a host's own styling (a cell content
centred to it, say). Setting the variable does not change the rows' height: set
`row_height` in the view. The rule is `resolveTableRowHeight` in `@jsudc/core`;
`useRowWindow` takes `nominalHeight` and `measureRow` for a host renderer that
changes its row height. React Native honours the key (see its README).

**A cell with two lines.** A row has ONE height and does not grow with its
content: the windowed rows (infinite mode, `useRowWindow`) place every row at
`index × height` and count on it, so a cell is clipped to the row, never the
row stretched to the cell. A cell that draws a second line (a name over an
e-mail, a subject over a preview) asks for the height those lines need, either
for the whole view or on the column that has the second line, where it holds
only while that column is shown:

```yaml
row_height: 52 # every row 52 px: room for two lines of text and the cell's padding
# or only while the two-line column is drawn:
row_height: 40
columns:
  - { field: name, row_height: 52 } # 52 px rows while `name` is shown, 40 px without it
  - { field: city }
```

### One cell tinted by its row's data: a column's `cell_color`

A column's `cell_color` (N10, 0.22.0; the shape of `row_color`, see `@jsudc/core`'s README)
tints that column's cell of a row whose data matches a rule, and only it:

```yaml
columns:
  - field: normal
    cell_color: { field: normal_own, rules: [{ value: true, bg: info, color: info }] }
```

- The first matching rule's tone goes on the `<td>` itself, so it fills the cell edge to edge,
  padding included, drawn with the classes of a column's `bg` / `color` (`BG_COLOR`,
  `TEXT_COLOR`): `color: info` or `accent` brings the medium weight, as on a column.
- Most specific wins, for `color` and `bg` each on its own: `cell_color` over the column's
  `color` / `bg`, over the row's `row_color`. A selected or active row draws `bg-selected` over
  the tinted cell as over a column's `bg`; a hovered row hovers its plain cells and the tinted one
  keeps its tint (a column's `bg` does the same).
- The tinted `<td>` carries `data-cell-tone="<tone>"`: the rule's `bg` tone, or its `color` tone
  when it gives no `bg`.
- It is resolved from the row's data on every render: in a pinned column, the cell being edited,
  after a save and in the windowed rows of a long list it is always the row's own.
- Headless: `resolveTone(row, cfg)` is the matching of `row_color` and `cell_color` (the old
  `resolveRowColor` calls it), and `resolveCellTone(row, column, rowTone)` gives a cell's
  `{ color, bg, cell }` with that precedence, for a host renderer.
- Only the table draws it; the cards and the other renderers do not. `liveView` drops a
  `cell_color` whose field the schema no longer has, as it drops `row_color`.

### Table header: the sort icon at rest, column dividers, required markers

Three view keys (see `@jsudc/core`'s README) and three props laid over them, the
host's word winning, as with `columnResize`:

| View key           | Prop              | Values                                    | Unset                                       |
| ------------------ | ----------------- | ----------------------------------------- | ------------------------------------------- |
| `sort_indicator`   | `sortIndicator`   | `"always"` \| `"sorted"` \| `"user"`    | `"sorted"`: the ↕ shows on hover only       |
| `column_dividers`  | `columnDividers`  | `boolean`                                 | `false`: no dividers                        |
| `required_markers` | `requiredMarkers` | `boolean`                                 | `true`: a `*` after a required field's label |

```tsx
<UdcDataView collection="tickets" sortIndicator="always" columnDividers />
```

- **`sortIndicator="always"`**: every sortable column that is not sorted shows
  its ↕ (14 px) beside the label at rest, at `--udc-table-sort-rest-opacity`
  (0.4), 0.6 on hover. The icon is `aria-hidden`; the `<th>` keeps `aria-sort`
  and the header button sorts by click, Enter and Space as before. The sorted
  column's ↑ / ↓ is `--udc-table-sort-color` in either mode.
- **`sortIndicator="user"`** (`sort_indicator: user`, P10, 0.24.0): the
  unsorted columns as under `sorted` (their ↕ on hover). The sorted column's
  ↑ / ↓ shows at rest only while the sort is not the default one: the host's
  `defaultSort` prop, else the view's `default_sort`. So a list in its default
  order marks no column at rest (the arrow shows on that header's hover, and the
  label keeps its muted colour), and a sort the user chose (a click on another
  column, a click that reverses the default, a sort restored from the URL or the
  saved state) is marked as under `sorted`. `aria-sort` on the `<th>` says the
  order in every mode. Not `"none"`: the arrow is not hidden for good, only while
  it would repeat the default. The table gets the default as the renderer prop
  `defaultSort` (web only); a table mounted without it reads the view's
  `default_sort`. `@jsudc/react-native` accepts the view key and draws its
  sorted column's arrow as before (a phone has no hover).
- **`columnDividers`**: a 1 px × 16 px line, vertically centred, in
  `--udc-table-divider-color`, at the right edge of every view column's header
  but the last (`data-divider` on the `<th>`). On a resizable column it is the
  resize handle's own line at rest: on hover, focus and while dragging it turns
  into the full-height `--primary` line it always was. A column without a handle
  (`resizable: false`, `column_resize: false`) gets the same resting line
  (`.udc-col-divider`, `aria-hidden`) and nothing to drag. The checkbox, row
  actions and add-column cells get none: they are the table's furniture, not
  columns of the data, and a line beside a 40 px checkbox cell reads as noise.
- **`requiredMarkers={false}`** (`required_markers: false`, M6, 0.21.0): no red
  `*` (`data-testid="required-marker"`, titled `APP.FORM_REQUIRED`) after the
  label of a column whose field is `required`. In a read-only list the marker
  says nothing a reader can act on. Only the table's header changes: the record
  form and the inline cell editor keep their markers and their checks. Unset, a
  0.20.0 view draws what it drew.

`resolveTableHeader(view, props)` and `DEFAULT_TABLE_HEADER` are exported from
`@jsudc/react`, `@jsudc/react/headless` and `@jsudc/react/table`;
`ColumnDivider` from `@jsudc/react/table`. `@jsudc/react-native`'s table
ignores the first two and honours `required_markers` (its README).

### What a header click does: `sort_cycle`

A click on a sortable header goes asc → desc → none (unsorted), around again.
The view's `sort_cycle: toggle` (0.19.0) makes it asc → desc → asc: the first
click sorts ascending, further clicks alternate, and a sorted column never
returns to unsorted by a click. `aria-sort` and `?sort=` follow either way.
Shift-click (multi sort) follows the same rule per field: the clicked key flips
in place, the others stay. Left out, or `cycle`: as before.

```yaml
sort_cycle: toggle # cycle (default) | toggle
```

The step itself is `cycleSort(sort, field, multi, mode)` of
`@jsudc/react/headless` (`mode` defaults to `"cycle"`); the view model passes
the view's `sort_cycle`, so a native view and a host renderer calling
`onSort(field, multi)` get the same rule.

### The table's scroller: `[data-part="table-scroll"]`

The box that scrolls the table's rows (both ways; `data-testid="table-scroll"`,
class `udc-scroll-thin`) carries `data-part="table-scroll"` (0.19.0), stable as
the toolbar's and the kanban's parts are: renamed only with a note in the
changelog. The view has no option for its scrollbar; a host that wants no
visible vertical bar on a device with a mouse hides it by a rule (the wheel and
the trackpad still scroll):

```css
@media (hover: hover) {
  /* Firefox, and Chromium from 121: hides both bars of the box. */
  .my-app [data-part="table-scroll"] { scrollbar-width: none; }
  /* Older WebKit / Chromium, which read only this: the vertical bar alone. */
  .my-app [data-part="table-scroll"]::-webkit-scrollbar:vertical { display: none; width: 0; }
}
```

`scrollbar-width` has no per-axis form: where a browser honours it, the
horizontal bar goes too. A host that needs that bar on a wide table keeps only
the `::-webkit-scrollbar:vertical` rule (Chromium and Safari).

### The calendar's host: `beforeChange` and series

`calendar_options` in `view.yaml` says everything declarative about a
calendar. What a YAML file cannot say, code, the host hands the data view's
`calendar` prop (`CalendarHostOptions`, from `@jsudc/react` and
`@jsudc/react/headless`; the same prop on React Native's `UdcDataView`):

```tsx
<UdcDataView
  collection="events"
  calendar={{
    beforeChange: async ({ row, kind, patch }) => {
      if (!row.series_id) return patch ?? {}; // not a series: as it is
      const scope = await askThisFollowingAll(); // the host's own dialog
      if (!scope) return false; // cancelled: the event snaps back
      if (scope === "all") {
        await api.updateSeries(row.series_id, patch);
        return "handled"; // written by the host: the window is listed again
      }
      return { ...patch, scope }; // sent in place of the calendar's patch
    },
  }}
/>
```

- `beforeChange({ row, kind, patch })` is asked before a write: `kind` is
  `"move"` (a drag of the body, a month drop, "Move…" keeping the length),
  `"resize"` (an edge, or "Move…" changing the length), `"edit"` (a field of
  the detail) or `"delete"`; `patch` is the fields the calendar would send
  (`null` for `delete`). Creating an event is not asked about.
- It answers (or resolves to) a **patch**, sent in place of the calendar's
  with the row's id and `expected_version` (for `delete`, any object means
  "go on and delete"); **`false`**, nothing is sent and the event snaps back;
  or **`"handled"`**, nothing is sent and the window's `list` is asked
  again. A rejection is shown as a failed move (or a failed delete).
- While it is pending a dragged event stays where it was dropped. The prop
  is read anew on each call, so an inline object needs no `useMemo`.

**Series.** jsudc knows no RRULE: the host's server expands a series in the
window it is asked for, one row per occurrence, each with an id of its own
(the series id and the original start, say), which jsudc sends back with a
patch for the server to map. `calendar_options.series_field` names the field
that holds the series; a row with a value there gets a repeat mark on its
block, its all-day bar, its month chip and its agenda row (React Native: the
block, the all-day bar and the agenda row). A cancelled occurrence is a
`style_field` value, `cancelled`.

**Zones.** The calendar draws every event in the display zone. On the day
that zone changes its offset the time grid keeps its 24 equal hour rows and
marks the change: the day header shows an arrow and the new offset (`UTC+2`,
the change in words in its tooltip), the hour the clocks skip is hatched and
labelled as not existing, the hour they repeat is labelled with both offsets
and its events are set side by side. `calendar_options.zone_field` names a
field holding the IANA zone an event is kept in; when that zone's clock reads
otherwise than the display zone's, the block and the detail add the event's
own wall time and the zone's city, `15:00 – 16:00 (9:00 New York)`. The event
is still drawn, moved and written in the display zone.

**Working windows.** `business_hours` (whole hours, the same every day) is
what the time grid shades by default. A host that knows a person's hours per
weekday, with exceptions by date, kept in that person's zone, hands them as
`workingWindows` in the same prop: for each day column it is asked for
`[from, to)` ranges in minutes of the **display zone's** wall clock, and
everything outside them is shaded.

```tsx
calendar={{
  // A colleague's Mon–Thu 09:00–13:00 and 14:00–17:00, already in `timeZone`.
  workingWindows: (day, timeZone) => hoursOf(colleague, day, timeZone),
}}
```

The host does the zone conversion; jsudc clamps the ranges to 0–1440, sorts
and merges them, ignores one with `from >= to`, and shades the whole day for
an empty array. It is called while drawing, so keep it cheap. The grid still
opens at `scroll_to_hour`, else at the first `business_hours` hour.
`normalizeWindows`, `outsideWindows` and `shadedMinutes` (headless) are the
arithmetic, for a renderer of your own.

### The kanban's host: `beforeMove`, `canDrop`, `onCardOpen`

`kanban_options` says everything declarative about a board; the code a host
needs around a card move goes in the data view's `kanban` prop
(`KanbanHostOptions`, from `@jsudc/react` and `@jsudc/react/headless`; the
same prop on React Native's `UdcDataView`):

```tsx
<UdcDataView
  collection="deals"
  kanban={{
    beforeMove: async ({ row, fromBucket, toBucket, order, patch }) => {
      if (toBucket !== WON) return patch; // as the kanban would send it
      const reason = await askWhyWon(row); // the host's own dialog
      if (!reason) return false; // cancelled: the card goes back
      if (reason.viaAction) {
        await runHostAction("close-won", row, reason);
        return "handled"; // written by the host: the cards are listed again
      }
      return { ...patch, won_reason: reason.text }; // sent in place of the kanban's
    },
    pendingMove: "origin", // the card waits in its old column while the dialog is open
    canDrop: (row, { bucket }) =>
      bucket === LOST ? row.amount === 0 : bucket === WON && !row.contact ? "warn" : true,
    onCardOpen: (row) => navigate(`/deals/${row.__meta.id}`),
  }}
/>
```

- `beforeMove({ row, fromBucket, toBucket, fromLane, toLane, order, patch })`
  is asked **once per card drop**, a reorder inside a column included, before
  anything is written. `order` and `patch` are what the kanban would send:
  the order, and the bucket field when the column changed. When the
  neighbours left no room the column is renumbered first (`reindex`) and the
  host is asked with the final order. `fromLane` / `toLane` are `null` on
  the plain board; on the lanes board (below) they are the lanes the card
  left and entered, and `patch` carries the lane field too. Quick-add, a
  column's reorder, rename and delete are not asked about.
- It answers (or resolves to) a **patch**, sent in place of the kanban's
  with the row's id and `expected_version`, in one `update`; **`false`**,
  nothing is sent and the card goes back; or **`"handled"`**, nothing is
  sent and the cards are listed again. While it is pending the card is
  drawn as `pendingMove` says. A rejection, or any other answer, is shown as
  a failed move.
- `pendingMove: "origin" | "target"` (J11, 0.19.0; default `"target"`):
  where the card is drawn while `beforeMove` is pending. `"target"` draws it
  where it was dropped, as before. `"origin"` leaves it in its old place
  until `beforeMove` answers: a patch or `"handled"` then moves it (and it
  gets `data-landed`), `false` leaves the board exactly as it was — nothing
  moves, nothing flickers. That suits a `beforeMove` that opens a dialog: the
  card does not sit in a column it may never reach. It holds for a pointer
  drop, a keyboard move and "Move to…", on the plain board and the lanes
  board; without `beforeMove` it has no effect. It is the one entry of the
  `kanban` prop that is not a function: it only says how `beforeMove` is
  waited on, so it lives next to it rather than in `kanban_options`.
- `canDrop(row, { bucket, lane })` is asked when a drag starts, once for
  each other column, and answers `true`, `false` or (J12, 0.19.0) `"warn"`.
  A column it refuses is no drop target (no placeholder, no drop) and is
  drawn dimmed, with `data-drop-refused` on its `kanban-column`. A column it
  answers `"warn"` takes the drop as `true` does, and carries
  `data-drop-warning=""` for the whole drag (see
  [Drop states](#kanban-drop-states-and-the-drag-overlay)). The card's own
  column always takes it back (a reorder) and is not asked.
- `onCardOpen(row)`: a click or Enter on a card calls it, and the kanban's
  own read-only card dialog does not open.
- `renderCardBody(row, { opts, schema, menu })` (web only): what is drawn inside a
  card, in place of the kanban's own body — see
  [Kanban card look](#kanban-card-look-coloured-tags-a-body-icon-rendercardbody).
- `cardMenu(row, ctx)`, `cardMenuMoveTo`, `cardMenuIcon` (M1, 0.21.0, web only): a
  menu on every card with the host's items — see
  [The kanban card menu](#the-kanban-card-menu-cardmenu).
- `cardMenuClassName` (P14, web only): a class on the card menu's panel, to
  scope the menu tokens to it — see
  [The kanban card menu](#the-kanban-card-menu-cardmenu).
- `bucketActions(bucket)` (K2) is asked as a column's head draws, with the
  bucket's row: `{ rename?, move?, delete? }`, where `false` switches that
  action off for that bucket — its menu item is drawn disabled, `rename:
  false` also takes the double click on the name and `move: false` the
  head's drag (other columns still move past it). A missing key keeps the
  board's rules; it never offers what `kanban_options` or read-only do not
  allow. See [The column menu](#kanban-the-column-menu).
- The prop is read anew on each call, so an inline object needs no
  `useMemo`. Without it the board behaves, draws and writes as before.

**A card that has just landed (K3).** After a move went through — the
kanban's own `update`, a patch `beforeMove` answered, or `"handled"` — the
card's element (`[data-testid="kanban-card"]`) carries a bare `data-landed`
attribute for about 1.5 s (`LANDED_MS`), then loses it: a hook for a host's
one-time pulse, which `data-dragging` cannot be (it goes away at the drop,
before `beforeMove` has answered). It is set once the card is drawn where it
stays — after the cards were listed again, when a reindex or `"handled"` made
the lists stale — on an element that is not remounted while it has it, so an
animation on `[data-landed]` runs once. Plain board and lanes board alike, for
a pointer drop, a keyboard move and "Move to…"; on the lanes board a card drawn
in two lanes has it only on the copy in the lane it landed in. Not set for
`false`, a rejection, a failed update or a version conflict, a refused or
cancelled drop, nor a drop that left the card where it was. A second move of
the same card within the time starts it again. The library adds no animation
and no style; web only (a DOM attribute).

```css
.my-app [data-testid="kanban-card"][data-landed] { animation: landed-pulse 900ms ease-out 1; }
@keyframes landed-pulse { from { box-shadow: 0 0 0 4px rgb(59 130 246 / 0.5); } }
@media (prefers-reduced-motion: reduce) { .my-app [data-landed] { animation: none; } } /* the host's part */
```

**Stable hooks for a host's stylesheet (K4).** A host that restyles the
kanban selects its parts by `data-testid` and `data-part`, never by the
utility class names (`.udc\:size-2\.5`, `.udc\:rounded-full` …): those are an
implementation detail and change in any refactor, with no notice in this
changelog. The stable selectors:

| Selector | What it is |
| --- | --- |
| `[data-part="column-dot"]` | a column head's colour dot (plain board, lanes board's column heads) |
| `[data-part="lane-dot"]` | a lane head's colour dot (`kanban-lane-header`) |
| `[data-testid="kanban-lanes-corner"]` | the corner over the lane heads (fold-all and the label) |
| `[data-part="corner-label"]` | the corner's text (not drawn when `kanbanLanes.cornerLabel` is `""`) |
| `[data-part="lane-head-surface"]` | what the lane-names column stands on: one element behind every lane head, one behind the corner (L2, see [Kanban widths and the lane-names column](#kanban-widths-and-the-lane-names-column-css-variables)) |
| `[data-part="kanban-column"]` | a column of the plain board (`kanban-column`): the "cell" of "Show more" (M2, 0.21.0) |
| `[data-part="kanban-cell"]` | a cell of the lanes board (`kanban-cell`, bucket × lane) |
| `[data-part="show-more"]` | a column's (cell's) "Show more" / "Show fewer" row, `data-state="more"` (a card is hidden) or `"fewer"` (every card shown); see [Kanban "Show more" and "Show fewer"](#kanban-show-more-and-show-fewer) |
| `[data-dragging]` | the board's root (`kanban`, `kanban-lanes`) while a card (`"card"`) or a column (`"bucket"`) is dragged |

<a id="kanban-drop-states-and-the-drag-overlay"></a>
**Drop states and the drag overlay (J12, J13; 0.19.0).** While a card is
dragged, every column (plain board, `kanban-column`) and every cell (lanes
board, `kanban-cell`) says what a drop there would do; these attributes are
stable, on both boards:

| Selector | What it is |
| --- | --- |
| `[data-drop-refused]` | `canDrop` answered `false` (or, lanes board, a lane's `droppable: false`): no target, drawn dimmed |
| `[data-drop-warning]` | `canDrop` answered `"warn"`: a target, set for the whole drag (`""`) |
| `[data-drop-target]` | the column or cell the dragged card is over now (never a refused one) |
| `[data-drop-warning][data-drop-target]` | the hovered warning column or cell |
| `[data-part="drag-overlay"]` | the dragged card under the pointer (dnd-kit's overlay; web only) |

All of them go when the drag ends. jsudc draws a modest default for the
warning, from the theme's warning tokens (`--sem-warning`,
`--sem-warning-bg`): a warning-tinted outline for the whole drag, and a
warning ring and fill while hovered. The plain board's hovered column gains
`data-drop-target` with no drawing of its own (as before), the lanes board's
hovered cell keeps its ring. A host restyles them by the attributes:

```css
.my-app [data-testid="kanban-column"][data-drop-warning][data-drop-target],
.my-app [data-testid="kanban-cell"][data-drop-warning][data-drop-target] { outline: 2px dashed var(--sem-warning); }
.my-app [data-part="drag-overlay"] { rotate: 0deg; }
```

The data view's toolbar has stable `data-part`s of its own (0.19.0): see
[The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts).

`kanban_options.buckets.show_color_dot: false` (default `true`) draws no
column dot, on both boards; a lane's dot is the lane's colour and stays. On
React Native the column head's dot (`testID="kanban-column-dot"`) follows the
same option. `kanbanLanes.cornerLabel` is the corner's text instead of the
lane field's name ("Prioritet" instead of "Priority"); `""` draws no text.

```yaml
kanban_options:
  buckets:
    show_color_dot: false   # default true
```

The lane heads and the corner stay where they are from the first pixel of a
sideways scroll (they stick at the board's 16 px left padding, where they rest),
and what scrolls under them is covered, to their left and in the gap to the
first column. At scroll 0 the board is drawn as in 0.17.0.

**Fixed column names.** `kanban_options.board.buckets_editable: false` turns
off renaming (the double click on a name and the menu item) and deleting a
column while cards still move; with nothing left in the column menu (no
Move left / right, no Collapse column), the menu button is not drawn. Adding a column (`extendable_with_buckets`) and
reordering them (`buckets_sortable`) stay their own switches.

```yaml
kanban_options:
  board:
    buckets_editable: false # the pipeline's stages are the host's
```

<a id="kanban-the-column-menu"></a>
**The column menu** (K2). The "⋯" button in a column head
(`kanban-column-menu`), on the plain board and on the lanes board's column
heads, holds, in this order:

| Item | `data-testid` | Drawn when | Disabled when |
| --- | --- | --- | --- |
| Rename (pencil) | `kanban-rename` | `buckets_editable` | `bucketActions().rename === false` |
| Move left (arrow) | `kanban-move-left` | `buckets_sortable` | the first column; `move === false` |
| Move right (arrow) | `kanban-move-right` | `buckets_sortable` | the last column; `move === false` |
| Collapse column | `kanban-menu-fold` | the columns fold (`bucketsFoldable`) | — |
| a separator | | with Delete | |
| Delete column (trash, danger) | `kanban-delete-bucket` | `buckets_editable` | the column has cards; `delete === false` |

Move left / right write exactly what a head drag writes (the column's order
between its new neighbours, a reindex when they leave no room). Collapse
column is the head's fold button's action (the same state, the same
`onFoldedChange`). Delete is always labelled `KANBAN_DELETE`; disabled, its
`title` says why (`KANBAN_DELETE_NOT_EMPTY`, `KANBAN_DELETE_NOT_ALLOWED`). An
item the board's options turn off is not drawn; one the host's `bucketActions`
turns off is drawn disabled, so the menu keeps its shape. Read-only boards
offer only Collapse column; with no item there is no button, and a folded
column has no menu (its fold button opens it). The strings, in the four
languages and overridable through `i18n.messages` like the others:
`KANBAN_MOVE_LEFT`, `KANBAN_MOVE_RIGHT`, `KANBAN_COLLAPSE_COLUMN`,
`KANBAN_EXPAND_COLUMN`, `KANBAN_DELETE_NOT_ALLOWED`.

```tsx
<UdcDataView
  collection="tickets"
  kanban={{
    // The pipeline's fixed stages stay where they are and cannot be deleted.
    bucketActions: (bucket) => (bucket.system ? { move: false, delete: false } : {}),
  }}
/>
```

**Folding a column** (K1). `kanban_options.board.buckets_foldable` puts a fold
button (`kanban-column-fold`) in each column head. Not set, it is `true` on the
lanes board (as since 0.15.0) and `false` on the plain board (no button: the
0.17.0 look); `true` / `false` set it for both boards (`bucketsFoldable(board,
lanes)` in `@jsudc/core` resolves it). A folded plain column is a narrow
8.5rem strip (`data-folded`; `data-count` still its card count) with its head —
colour dot, name, count, the button — and its whole name written down the
strip (`kanban-column-folded`); no cards, no quick-add rows, no column menu. It
takes no card (no pointer drop, skipped by the keyboard move), while it still
reorders and moves by its head under `buckets_sortable`. The button is a real
button (`aria-expanded`, "Collapse …" / "Expand …"; its pointer and keys start
no column drag), revealed on the head's hover or focus where the device hovers,
always while folded and on touch. A read-only board folds too.

```yaml
kanban_options:
  board:
    buckets_foldable: true # the plain board folds its columns too
```

```tsx
<UdcDataView
  collection="tickets"
  kanbanColumns={{
    folded: foldedColumns,          // optional: controlled, bucket ids
    onFoldedChange: setFoldedColumns, // every column folded or unfolded, either board
  }}
/>
```

**One fold state for both boards.** The folded columns are one state per
board, the lanes board's: uncontrolled, both boards read and write `columns` of
`udc:kanban:lanes:<collection>:<boardId>` in `UdcStorage` (its `lanes` and
`phoneLane` kept as they are), so a column folded on the plain board is folded
when lanes are switched on, and the other way round. Which columns are folded,
first given first: `kanbanColumns.folded`; else `kanbanLanes.folded.columns`
when `kanbanLanes.folded` is given; else the stored state. Controlled, the board
draws exactly the prop and stores no columns (`kanbanLanes.folded` given stores
nothing at all, as before). `kanbanColumns.onFoldedChange(columns)` hears every
column change on either board, controlled or not; `kanbanLanes.onFoldedChange`
works as in 0.17.0 on the lanes board, and on the plain board hears a column
change only while `kanbanLanes.folded` holds the columns. An id the board no
longer has is ignored. React Native ignores `buckets_foldable` and
`kanbanColumns` (its columns snap one per screen).

### Kanban card look: coloured tags, a body icon, `renderCardBody`

A card draws `kanban_options.card`'s fields: the title, the body line, the
tags, the due date, the assignees' avatars, the footer. Three things change
its look (J4); without them every card is drawn as on 0.15.0.

```yaml
kanban_options:
  card:
    tags_field: type # a scalar (string, enum, lookup key) is one tag; an array one per value
    tags_color: field # none (default: grey) | field
    body_field: client_short
    body_icon: building-2 # drawn before the body's first line
```

- **`tags_color: field`.** A tag takes the colour its value has elsewhere in
  jsudc, in this order: (1) the field is a `lookup` / `lookup_array` whose
  `lookup.color_field` has a value for the target row — the tag is drawn as
  that lookup chip (a tone as its badge, any other name with `data-color` and
  the class `udc-lookup-chip`, so the host's `--udc-chip-bg` / `--udc-chip-fg`
  rule of [Lookups](#lookups-and-drill-down) colours it, light and dark) and
  reads the target's label, not its key; (2) the view has a column for the
  field with `render_options.map` — the tag has that badge's tone and classes
  (`BADGE_TONE`); a value the map does not name is `render_options.default`,
  else muted, as in the table; (3) otherwise today's grey tag. A coloured tag
  has no border and round ends.
- **Seven tones, or any colour.** `render_options.map` names one of the seven
  palette tones (`default`, `accent`, `success`, `warning`, `danger`, `info`,
  `muted`): `badgeTone` has no more, and that is not changing here. A design
  with more hues (Vivex's chip: 13, a tint ground with dark text of the same
  hue) takes them from a **lookup**: point `tags_field` at a lookup whose
  target rows carry a colour name and map each name once in CSS.
- **No column for the field?** Add a hidden one; it carries the map without
  showing in the table: `{field: type, hidden: true, render: badge,
  render_options: {map: {fault: danger}}}`. There is no separate map on the
  card.
- **Size.** Tags are `--udc-chip-height` high (default `1.25rem`) at
  `--udc-chip-font-size` (default `11px`), a coloured one at
  `--udc-chip-font-weight` (default `500`). Vivex's 22 px / 12 px chip:

  ```css
  .udc-kanban { --udc-chip-height: 22px; --udc-chip-font-size: 12px; }
  ```
- **`body_icon`.** An icon name: a bundled lucide name (`building-2`, also
  as `lucide:building-2`) or one registered with `UdcProvider icons`. It is
  drawn 14 px in `--muted-foreground` before the body text, on its first
  line, `aria-hidden`. A card whose body is empty has neither; an unknown
  name draws no icon and warns once per name in development.
- **Test handles.** `kanban-card-tag` (with `data-tag`, and `data-tone` or
  `data-color` when coloured), `kanban-card-tags-more`,
  `kanban-card-body-icon`.

**`renderCardBody`** (the `kanban` prop, web only) replaces what is drawn
**inside** a card — the title, body, tags, due date, avatars and footer —
with the host's own content. The card around it stays the kanban's: its frame
and priority border, the drag (pointer and keyboard), "Move to…", the focus
ring, and a click or Enter opening it (`onCardOpen` or the kanban's dialog).
It draws the card in its column, the copy under the pointer while it is
dragged, and the cards of the lanes board.

```tsx
<UdcDataView
  collection="tickets"
  kanban={{
    renderCardBody: (row, { opts }) =>
      row.type === "fault" ? <FaultCard row={row} /> : undefined, // undefined: the kanban's own
  }}
/>
```

It is a render function, called as the card draws: a host that needs hooks
returns a component of its own, as above. A control inside it that must not
open the card stops the click's propagation. `null` draws an empty card.

### The kanban card menu (`cardMenu`)

Every card can carry a menu of the host's own items (M1, 0.21.0), on the plain board
and on the lanes board. The host gives its **content**; the kanban keeps the
trigger, the menu's root, the focus and the drag.

```tsx
import { useUiKit, type KanbanCardMenuContext } from "@jsudc/react";

function TicketMenu({ row, ctx }: { row: Row; ctx: KanbanCardMenuContext }) {
  const kit = useUiKit(); // the kit's parts: a host kit draws them too
  return (
    <>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger>Move to</kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent>
          {columns.map((c) => (
            <kit.DropdownMenuItem key={c.id} disabled={c.id === ctx.bucketId} onSelect={() => move(row, c.id)}>
              {c.name}
            </kit.DropdownMenuItem>
          ))}
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuSub>
        <kit.DropdownMenuSubTrigger>Priority</kit.DropdownMenuSubTrigger>
        <kit.DropdownMenuSubContent>
          <kit.DropdownMenuRadioGroup value={String(row.priority)} onValueChange={(p) => setPriority(row, p)}>
            <kit.DropdownMenuRadioItem value="low">Low</kit.DropdownMenuRadioItem>
            <kit.DropdownMenuRadioItem value="high">High</kit.DropdownMenuRadioItem>
          </kit.DropdownMenuRadioGroup>
        </kit.DropdownMenuSubContent>
      </kit.DropdownMenuSub>
      <kit.DropdownMenuSeparator />
      <kit.DropdownMenuItem onSelect={() => archive(row)}>Archive</kit.DropdownMenuItem>
    </>
  );
}

<UdcDataView
  collection="tickets"
  kanban={{ cardMenu: (row, ctx) => (ctx.readOnly ? null : <TicketMenu row={row} ctx={ctx} />) }}
/>;
```

- **`cardMenu(row, ctx)`** returns the menu's content. `ctx` is
  `KanbanCardMenuContext`: `{ opts, schema, board: "plain" | "lanes", bucketId,
  lane, readOnly, moveTo? }` — `lane` is the copy's lane value (`null` for the
  no-value lane and on the plain board); `moveTo()` opens the board's built-in
  "Move to…" dialog for the card where there is one (the lanes board, not
  read-only), `undefined` elsewhere. `null` / `undefined` / `false`: no host
  items for that card. It is called as the card draws (cheap: the items only
  mount when the menu opens).
- **The built-in "Move to…"** (the lanes board) comes after the host's items,
  behind a separator. **`cardMenuMoveTo: false`** leaves it out (a host item
  can call `ctx.moveTo`); the card's `M` shortcut stays. A card with neither
  host items nor the built-in item has no trigger — so without `cardMenu`
  both boards are exactly 0.20.0's (the lanes board's one item, the plain
  board none).
- **The trigger**: `data-testid="kanban-card-menu"`,
  `data-part="card-menu-trigger"`, `aria-label` "Actions for {title}", its
  icon **`cardMenuIcon`** (default the horizontal dots). Hidden until its card
  is hovered or holds the focus (and while its menu is open), always shown
  under `(hover: none)`; opacity only, so its box stays and nothing jumps.
  By default it stands in the card's top right corner, a sibling of the
  card's `role="button"` (on the plain board, a card with a menu is wrapped
  in a `data-part="card-frame"` box that holds both).
- **The panel** (P14): `data-testid="kanban-card-menu-content"` and the
  class `udc-kanban-card-menu`, plus the host's **`cardMenuClassName`**. It is
  the kit's `DropdownMenuContent`, portalled to `<body>`, so it reads the
  [menu tokens](#floating-panel-tokens) `--udc-menu-min-width` and
  `--udc-menu-radius` — but a value set on the board or on any other ancestor
  of the trigger does not reach it. Scope them to the card menu on its class:

  ```css
  /* vivex-crm-app: a 128 px card menu with 8 px corners; every other menu keeps 12rem */
  .udc-kanban-card-menu { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }
  ```

  or, for one board of several, on the host's own class
  (`kanban: { cardMenuClassName: "crm-card-menu" }`).
- **Placed by the host**: `renderCardBody`'s context carries **`menu`**, the
  same trigger. Rendered in the body (say, at the end of the first row), it
  stands there and the kanban draws none in the corner (it notices the
  trigger mount before the paint). `menu` is `null` when the card has no
  menu, and on the copy under the pointer while a card is dragged.
- **The drag and the click**: a press on the trigger, or anywhere in its
  menu, never starts the card's drag and never opens the card — the
  trigger's `pointerdown`, `click` and keys (a menu item's, through the
  portal) stop at the trigger, wherever it stands.
- **The keyboard**: Tab from the card reaches its trigger; Enter, Space or
  ArrowDown opens the menu; the arrows move, ArrowRight opens a submenu,
  Enter chooses, Escape closes; the focus goes back to the trigger.

The submenu and the radio items are `@jsudc/react/ui`'s `DropdownMenuSub`,
`DropdownMenuSubTrigger` (with a chevron), `DropdownMenuSubContent`,
`DropdownMenuRadioGroup` and `DropdownMenuRadioItem` (a dot marks the
chosen one), and optional slots of the [UI kit](#bring-your-own-primitives). React Native
ignores `cardMenu`.

### Kanban lanes (swimlanes)

A board can also split its cards **down** by a field: the buckets stay across,
one lane per value runs down (lanes by priority, by type, by assignee), and a
card sits in the cell where its bucket and its lane cross. It is off unless a
lane field is named; with none, the board is the plain kanban, unchanged.

```yaml
kanban_options:
  lanes:
    field: priority                       # the lane field the board opens with; absent: no lanes
    fields: [priority, type, assignees]   # what a "Lanes:" select offers (plus "None")
    empty_label: "No priority"            # the no-value lane's label (else "No value")
    hide_empty: false                     # true: a lane with no card is not drawn; "no-value": only the empty no-value lane
```

A lane field is an `enum`, a `lookup` / `relation`, a `lookup_array` or a
`string_array`; any other field (or one the schema lacks) is shown as a
configuration error in place of the board (`kanban-lanes-invalid`).

**Which lanes.** The host's list (below) when it gives one, exactly in its
order; else an enum's values in the enum's order (labelled with the value, as
the filter chips show it; toned like the priority dot when the field is
`card.priority_field`); else one lane per value the board's cards hold, by
label (a lookup's label from the board's lookup batch, its `color_field` as
the lane's colour; a `relation`'s key). A lane for cards **without a value**
(`null`, `""`, `[]`, or a value the lanes do not know) is always last
(`data-lane=""`). Empty lanes are drawn, as drop targets, unless `hide_empty`:
`true` leaves out every lane no card is in, `"no-value"` (M3, 0.21.0) only the
no-value lane when no card is in it — the empty lanes of real values stay,
as drop targets. A lane left out is not brought back while a card is dragged:
under `"no-value"` with no card in the no-value lane, a card cannot be dropped
to "no value" from the board, neither by a drag nor by *Move to…* (which
offers the drawn lanes); the card's own form still can.

**Order.** Each bucket keeps its one order (`ticket_order_field`): a cell shows
its bucket's cards of that lane, in bucket order, and a drop between two cards
of a cell takes an order between theirs (cards of other lanes may sit between
them). At the start or end of a cell the bucket's next card on the other side
is the other bound; in an empty cell the card goes after the bucket's last. A
reindex, when the neighbours leave no room, renumbers the bucket.
`buckets.max_visible_tickets` counts per cell.

**A drop** writes ONE `update`: the order, the bucket field when the bucket
changed, and the lane field when the lane did (an enum's value, a lookup's key,
`null` for the no-value lane). It goes through `beforeMove` with
`fromLane` / `toLane` set to the lane values (`null` for the no-value lane),
and `patch` holding the whole new value. `canDrop(row, { bucket, lane })` is
asked at drag start for every cell but the card's own; a refused cell takes no
drop and carries `data-drop-refused`, a cell it answers `"warn"` takes it and
carries `data-drop-warning` (and `data-drop-target` while hovered, as every
open cell does).

**A card with several lane values** (a `lookup_array` / `string_array`, e.g.
two assignees) is drawn once in each of those lanes, same bucket and order. A
drop **replaces the value of the lane it was dragged from with the lane it
enters**:

| The card | Dragged      | Writes   |
| -------- | ------------ | -------- |
| `[A, B]` | A → C        | `[C, B]` |
| `[A, B]` | A → B        | `[B]`    |
| `[A, B]` | A → no value | `[B]`    |
| `[A]`    | A → no value | `[]`     |
| `[]`     | no value → C | `[C]`    |

**Counts and headers.** A lane's head shows its label (and colour) and its
count of cards drawn in it (a card with two lane values counts in both); a
column's head counts its cards once, with the plain column's name, colour and
menu. The column heads stay on top while the board scrolls down, the lane heads
at the left while it scrolls sideways; the board is the scroll container, the
page does not scroll sideways. A card in priority lanes leaves out its priority
dot (the lane says it). Each cell has a "+ Add ticket" at its foot (with
`buckets.show_add_ticket_button`), whose insert carries the board, the bucket,
the lane's value and an order after the bucket's last.

**"+ Add ticket" on hover** (0.15.0). A cell's row is drawn only while the
pointer is anywhere over that cell (its cards and its empty space too) or
while anything in it has the keyboard focus, so a board of many cells does not
read as a grid of identical lines. `kanban_options.buckets.add_ticket_visibility`
decides it: not set, `hover` on the lanes board and `always` on the plain one;
set, that value on both. Under `hover`:

- the row keeps its space (opacity only, a 100 ms fade, none under
  `prefers-reduced-motion: reduce`), so cards and lanes do not move;
- the button stays in the tab order and in the accessibility tree (no
  `aria-hidden`, `display: none` or `visibility: hidden`); Tab shows it;
- on a device without hover (`@media (hover: none)`: phones, tablets) every
  row is always shown;
- an open "new card" form stays shown while it holds text, the pointer
  elsewhere;
- while a card (or a column) is dragged the board's root carries
  `data-dragging="card"` (`"bucket"`), and no row shows in the cells the
  pointer crosses.

The row's container carries `data-add-visibility="hover"` (and `data-open`
while its form is open), the cell or column the `udc-add-reveal-host` class:
a test can assert the mode without computing styles. With `always` the plain
board's DOM is the 0.14.0 one.

```yaml
kanban_options:
  buckets:
    add_ticket_visibility: always # every cell's row on screen, as in 0.14.0
```

### Kanban "Show more" and "Show fewer"

A column of the plain board (a cell of the lanes board) draws its first
`buckets.max_visible_tickets` cards, then a row "Show {n} more"
(`kanban-show-more`). `buckets.show_more` (M2, 0.21.0) decides what one click does:

```yaml
kanban_options:
  buckets:
    max_visible_tickets: 20
    show_more: all   # "step" (default): 20 more per click; "all": the rest of the column at once
```

Once more than the first step is drawn, the row offers **"Show fewer"**
(`kanban-show-fewer`, `APP.KANBAN_SHOW_FEWER`, in the four built-in
languages), in both modes: it returns to the first `max_visible_tickets`.
Under `step` the two buttons stand side by side while cards are still hidden.
After "Show fewer" **the row stays under the pointer**: the nearest scroller
(the plain column's card list, the lanes board) scrolls by as much as the row
moved, as far as it can; the keyboard focus stays in the row (on "Show more").
Without `show_more` a board behaves as in 0.20.0, plus "Show fewer".

**The row as a hook.** The row is `data-part="show-more"` with
`data-state="more"` while a card is hidden, `"fewer"` when every card is
shown; it is as tall as one button in both states, so a host that hides it
with `opacity` keeps the cell's height. The column is
`data-part="kanban-column"`, the lanes cell `data-part="kanban-cell"`, and the
board's root carries `data-dragging` while a card is dragged. The library draws
the row always (as before); a design that shows it only on hover or focus, and
never during a drag, is three rules of the host's stylesheet, no `!important`:

```css
.my-app [data-part="show-more"] { opacity: 0; }
.my-app :is([data-part="kanban-column"], [data-part="kanban-cell"]):is(:hover, :focus-within) [data-part="show-more"] { opacity: 1; }
.my-app [data-dragging] :is([data-part="kanban-column"], [data-part="kanban-cell"]) [data-part="show-more"] { opacity: 0; }
```

The second and third rules weigh the same (four attributes or pseudo-classes
each), so the later one wins while a card is dragged over a hovered cell.
`opacity` (not `visibility` or `display`) keeps the buttons in the tab order,
so Tab reaches them and `:focus-within` shows them. Wrap the rules in
`@media (hover: hover)` to keep the row on touch screens. React Native reads
`show_more: all` (one press shows the rest) and has no "Show fewer".

### Kanban headers: a plain count, the whole name, "6 tickets"

Three switches (J5) give the column and lane heads another look; without them
a board looks as before (a pill count, one cut line, the bare lane number).

```yaml
kanban_options:
  buckets:
    count_style: plain   # pill (default) | plain — "In progress 6": muted text after the name
    name_overflow: wrap  # ellipsis (default) | wrap — two lines at most, then "…"
  lanes:
    count_label: true    # default false — "6 tickets" under the lane's name
```

- **`count_style: plain`** draws the column count (`kanban-column-count`,
  `data-count-style="plain"`) as muted text after the name, on the plain board
  and on the lanes board's column heads (a folded column's head too). A folded
  **cell**'s count keeps its pill: it stands in for the cell's cards, it is not
  a header.
- **`name_overflow: wrap`** lets a long name (`kanban-column-name`,
  `data-overflow="wrap"`) take two lines, then cuts it with "…"; the whole name
  is its `title`. Every column head of the row is as tall as the tallest: the
  lanes board's header row is one grid row (it stays on top while the board
  scrolls); the plain board, and the lanes board on a phone, measure their
  heads and set `--udc-kanban-head-h` on `kanban-scroll`, so every column's
  cards start on one line. A double click still renames.
- **`lanes.count_label`** puts the count with a noun under the lane's name
  (`kanban-lane-count`, `data-count-label`): "1 card", "2 cards" by default
  (Serbian "1 kartica", "2 kartice", "5 kartica"), the number formatted in the
  locale. A folded lane shows it on its one line. The count's `title` keeps the
  full "6 in this lane" (`KANBAN_LANE_COUNT`).

**The cards' own noun.** The words are the plural message
`KANBAN_LANE_COUNT_LABEL`, looked up in the cards' collection's section
`TBL_<COLLECTION>` first, then in `APP` — the same place as a collection's
field labels and its empty state. Name the noun there, with a form per plural
category of each locale (see [i18n](#i18n)):

```tsx
const messages: Messages = {
  TBL_TICKETS: {
    KANBAN_LANE_COUNT_LABEL: {
      en: { one: "{n} ticket", other: "{n} tickets" },
      sr: { one: "{n} tiket", few: "{n} tiketa", other: "{n} tiketa" },
    },
  },
};
```

Overriding `APP.KANBAN_LANE_COUNT_LABEL` instead renames the noun of every
board. React Native's kanban (no lanes) reads `name_overflow` only.

**The host's side** is data, in a prop of its own — `kanbanLanes`
(`KanbanLanesProp`):

```tsx
<UdcDataView
  collection="tickets"
  kanbanLanes={{
    field: laneField,                 // controlled: a field, or null for no lanes
    onFieldChange: setLaneField,
    lanes: [                           // exactly these, in this order
      { value: "critical", label: "Critical", color: "danger" },
      { value: "high", label: "High", color: "warning" },
      { value: "blocked", label: "Blocked", droppable: false },
    ],
    emptyLabel: "No priority",
    hideEmpty: false,                  // or true, or "no-value": only an empty no-value lane is left out
    cornerLabel: "Prioritet",          // optional: the corner's text (else the field's name; "" none)
    lanesNarrow: "grid",               // optional: below 640px the whole grid (else lanes.narrow, else "picker")
    folded: { lanes: ["low"], columns: [] },  // optional: controlled folds (kanbanColumns.folded wins for columns)
    onFoldedChange: setFolded,
  }}
/>
```

Without `field` the board keeps the choice itself, starting at `lanes.field`,
and draws the "Lanes:" select (`kanban-lanes-select`) when `lanes.fields` has
entries; `onFieldChange` still hears it. A lane with `droppable: false` refuses
every card coming from another lane, while its own cards still change bucket
inside it. Switching the lane field (to none and back included) neither lists
anything again nor remounts the board: the same scroll container
(`kanban-scroll`) keeps its scroll offsets.

**Folding.** A lane folds to its head (one line: chevron, label, total; each
cell shows only its count, "–" for none), a column to a narrow 8.5rem track
whose cells show a count pill; folded cells take no drop. Columns fold unless
`board.buckets_foldable: false`, in one state with the plain board's
(`kanbanColumns`, see "Folding a column" above). The corner cell folds
or unfolds every lane. Without `folded` the board keeps the folds per board and
per lane field through `UdcStorage`, under
`udc:kanban:lanes:<collection>:<boardId>` (`{ columns: [bucketId…], lanes:
{ <laneField>: [laneValue…] } }`, the no-value lane as `""`; an id the board no
longer has is ignored). With `folded` it draws exactly that, stores nothing,
and reports each change to `onFoldedChange({ lanes, columns })`.

**Without a pointer.** A lanes card has a "…" menu with **Move to…**, also on
`M` while the card has focus: a dialog with a column, a lane and the top or the
bottom of that cell, offering only the cells a drag may reach (`canDrop`,
`droppable: false`). Confirming it is a drop — one `beforeMove`, one `update`,
the multi-value rule replacing the lane it was opened from — and the focus
returns to the card in its new cell (unfolded if it was folded). Space + arrows
drag as before.

**Structure.** The board is an ARIA grid: `role="grid"` (`aria-rowcount`,
`aria-colcount`), the header row and each lane `row`, column heads
`columnheader`, lane heads `rowheader`, cells `gridcell` labelled by their
column and lane; cards stay buttons.

**Phone width.** Below a container width of 640px (the board's own box, not
the viewport: it may sit in a side panel) one lane at a time: a lane picker
(`kanban-lane-picker`, each lane with its count) above that lane's columns,
which scroll sideways as the plain board's do. The picked lane is kept with the
folds; a lane change on a phone goes through Move to….

**Phone width as a grid (O6).** `kanbanLanes.lanesNarrow: "grid"` (YAML:
`kanban_options.lanes.narrow: grid`; the host's prop goes first) keeps the
wide board's grid in such a container: every lane on the page, no picker, no
`data-layout`, the board scrolling sideways and down inside `kanban-scroll`
with the column heads on top and the lane heads at the left. The lane-names
column is `--udc-kanban-lane-head-w` (136px by default) and a column its track
(`buckets.width_px`, `--udc-kanban-bucket-track` — e.g. `240px` in a host's
media query — else `minmax(14rem, 1fr)`, which the grid does not squeeze below
14rem). Folds, the fold-all corner, "+ Add bucket" and Move to… work as on the
desktop. On touch a card is dragged after a 180ms press (the wide board's
`TouchSensor`), so a quicker swipe scrolls the board. `"picker"`, or leaving
both out, is the phone layout above. In the example app the tickets route
takes `?lanesNarrow=grid` (`kanban-lanes-narrow.cy.ts`).

**What lanes do not do.** Lanes are drawn from the field's values; there is no
editing of lanes on the board (no add, rename, reorder or delete of a lane:
an enum's lanes change with the schema, a lookup's with its rows, the host's
with its list). Lanes are one level deep (no lanes inside lanes), and there
are no WIP limits, per cell or per column. A board with no lane field (no
`lanes.field`, "None" in the select, or `kanbanLanes.field: null`) is exactly
the plain kanban: the same DOM, test ids, requests and writes as before 0.14.0.

**In the example app** the tickets board has `lanes.fields: [priority,
assignees]` and no `field`: it opens plain, and the "Lanes:" select switches to
priority or assignee lanes. Its host hands the board a `beforeMove` that asks
for a confirmation when a ticket enters the board's last column
(`examples/app/frontend/src/ticketsKanban.tsx`); the Cypress spec
`kanban-lanes.cy.ts` walks every case above.

Test ids: `kanban-lanes` (the grid; `data-board-id`, `data-lane-field`,
`data-layout="phone"` at phone width, unless `lanesNarrow: "grid"`), `kanban-lane` (`data-lane`,
`data-folded`), `kanban-lane-header`, `kanban-lane-count`, `kanban-cell`
(`data-bucket-id`, `data-lane`, `data-folded`), `kanban-cell-count`,
`kanban-lanes-select`, `kanban-lane-fold`, `kanban-column-fold`,
`kanban-fold-all`, `kanban-card-menu`, `kanban-move-to`,
`kanban-move-to-bucket`, `kanban-move-to-lane`, `kanban-move-to-position`,
`kanban-move-to-confirm`, `kanban-lane-picker`; cards keep `kanban-card`
(`data-card-id` is the row id, `data-lane` the lane), column heads
`kanban-column-header` (`data-folded`) / `kanban-column-count`. React Native
ignores lanes.

### Kanban widths and the lane-names column: CSS variables

**A fixed column width (L1, 0.20.0).** `kanban_options.buckets.width_px` (an integer
≥ 160, not set by default) gives every column one width, on the plain board
and on the lanes board: columns never stretch, the board scrolls sideways, a
wide screen leaves free space at the right. Without it nothing changes: the
plain board draws `min_width_px` (default 280), the lanes board's columns share
the width (`minmax(14rem, 1fr)`). A folded column keeps its `8.5rem` on both
boards whatever the width or the variables say.

```yaml
kanban_options:
  buckets:
    width_px: 330
```

The widths are CSS variables: the inline styles hold a `var()` with the
options as its fallback, so a host's stylesheet (a media query) decides, with
no `!important`. Set them on the board or on an ancestor.

| Variable | What it sets | Fallback |
| --- | --- | --- |
| `--udc-kanban-bucket-width` | the plain board's column width (a length); a phone-width lanes board's column, as `min(<it>, 85%)` | `<width_px>px`, else `<min_width_px>px` |
| `--udc-kanban-bucket-grow` | the plain board's columns' `flex-grow`; `1` with a width is `minmax(<width>, 1fr)` | `0` |
| `--udc-kanban-bucket-track` | a column's track in the lanes board's grid | `<width_px>px`, else `minmax(14rem, 1fr)` |
| `--udc-kanban-lane-head-w` | the lanes board's lane-names column (a track) | `8.5rem` |
| `--udc-kanban-lane-head-bg` | the lane-names column's background (L2, 0.20.0) | `var(--background)` |
| `--udc-kanban-lane-head-backdrop` | the lane-names column's `backdrop-filter` (L2, 0.20.0) | `none` |
| `--udc-kanban-lane-count-indent` | an unfolded lane's count under its name, from the head's left edge (P14) | `2.125rem` |

`--udc-kanban-head-h` is the board's own (its tallest column head), not a
host's.

```css
/* Under 768 px a column is minmax(240px, 1fr), on both boards. */
@media (max-width: 767px) {
  .my-app {
    --udc-kanban-bucket-track: minmax(240px, 1fr);
    --udc-kanban-bucket-width: 240px;
    --udc-kanban-bucket-grow: 1;
  }
}
```

The lanes grid is `justify-content: start`: with fixed tracks the "+ Add
bucket" slot keeps its own width and the rest of the row stays empty. The drag
overlay takes the width of the card it lifts (0.19.0 drew it `min_width_px -
16` px wide on the plain board).

**The lane-names column as one surface (L2, 0.20.0).** The lanes board's sticky left
column — the lane heads and the corner above them — stands on
`[data-part="lane-head-surface"]`: one element behind every lane head, from
the scroller's left edge (the board's 16 px padding) to the first column (the
12 px gap included), and one behind the corner, over the same span. The heads
and the corner draw no background of their own. A frosted-glass column:

```css
.my-app {
  --udc-kanban-lane-head-bg: color-mix(in oklab, var(--card) 72%, transparent);
  --udc-kanban-lane-head-backdrop: blur(12px) saturate(1.4);
}
```

`--card` is the host's own token (shadcn's, as in the design); jsudc's card
colour is `--surface`. A variable the page does not define makes the whole
value invalid, and the column falls back to the opaque `--background`.

One element rather than 0.19.0's `::before` / `::after` strips (gone): each
element blurs on its own, so strips drew seams, and a pseudo-element of a
blurred head sees nothing behind the head. The surface sticks with the heads
(they still do not slide, K4) and takes the pointer where the strips did.
React Native accepts `width_px` and ignores it; it has no lanes.

### The chart: horizontal bars, values at the bars' ends, Chart · Table (M15, 0.21.0)

Four keys of `chart_options` (0.21.0; `@jsudc/core` refuses each where it makes no sense):

```yaml
chart_options:
  type: bar
  x_field: category              # a category axis: horizontal bars and the sort need one
  series:
    - {field: faults, agg: sum}
  orientation: horizontal        # vertical (default) | horizontal — bar only
  sort: desc                     # none (default: the order the categories first appear) | desc | asc — bar only
  value_labels: true             # default false — bar only, not with a `stack`
  table_toggle: true             # default false — any type
```

- **`orientation: horizontal`** draws the categories down the left and the one value axis along
  the bottom. That axis is still configured as `y_axis.left` (`baseline`, `format`). A series
  cannot be on `axis: right` here, and a time x axis is refused (`chartOptionsProblems`). A
  long category is cut with an ellipsis, and its whole name is the tick's `<title>`. The label
  column is `--udc-chart-category-width` wide (px or rem, default 7.5rem). The chart grows past
  `height_px` so that every category gets at least 28 px.
- **`sort`** orders the categories by their total over the series (with one series, its
  value). Ties keep the order of first appearance.
- **`value_labels`** writes each bar's value at its end, in the side's `y_axis` `format` and
  the locale, in the text ink. A label stands after the bar's end, or inside the end when
  outside would leave the plot. Inside, its ink is the slot's `--chart-N-ink` (white or
  near-black, set for both themes). When it fits neither place it is left out, and the tooltip
  and the table keep the value. On vertical bars the label stands above the bar, and only when
  it is no wider than its bar, so a thin time bar keeps its value in the tooltip.
- **`table_toggle`** draws "Chart · Table" (the kit's `Segmented`, `data-testid="chart-view"`)
  above the plot. The table holds the same aggregated values as the bars (categories or time
  buckets, every series, a pie's slices with their share), in the chart's order and formatted
  as the value labels. It is a plain `<table>` with a screen-reader caption ("Faults by
  Category"), `scope`d column headers, and each row's x as its row header.

The host can hold the view: `<UdcDataView chartView={view} onChartViewChange={setView} />`.
When `chartView` is given, the tab shows it even without `table_toggle`, and a flip only calls
`onChartViewChange`. When it is left out, the tab keeps the person's pick while it stays open.
The tab carries `data-view="chart" | "table"`.

The table elsewhere: `useChartTable({ collection, describe, rows, opts, timeZone })` returns
`{ columns, rows, caption }`. Columns are `{ key, label, numeric }`, and each row is
`{ key, cells: [{ value, text }] }`. `<ChartTable collection describe rows opts />` draws that
table. Both come from `@jsudc/react/chart`, and both read rows that are already loaded (as
`ChartView` does). The model behind them (`cartesianTable`, `pieTable`, `sortPoints`,
`valueLabelPlacement`, `insideInk`) is in `@jsudc/react/headless`.

### Planner

`@jsudc/react/planner`'s `plannerRenderer` (J8b) draws a collection as a
**Week planner**: a row per value of a field (a work order's technician), the
rows in groups that fold (teams), the days across under a head of months, ISO
weeks and days, and a bar per item over the days it covers. It draws into the
[scroll frame](#scroll-frame) and keeps its contract: the strip opens with
today `today_offset_days` in, and nothing but the user moves it — not a first
load that starts empty, an error and its retry, a fold, a refetch, a change from
the change feed, nor more weeks loaded at an end. React Native has no planner.

```yaml
available_renderers: [table, cards, planner]
planner_options:
  start_field: scheduled_for # a `date`, or a `datetime` drawn on its day in the display zone
  end_field: scheduled_to # optional; empty means one day
  row_field: assignee_ids # enum, lookup, lookup_array, relation, string_array
  title_field: customer_name
  color_field: status # a lookup's colour, else the column's badge map, else the accent
  weeks: 16
  weeks_before: 5
  today_offset_days: 2
  week_starts_on: 1 # 0 Sunday … 6 Saturday (or monday / sunday)
  day_width: 3.5rem
  empty_label: "Unassigned" # else the i18n default
  label_days: 3 # days kept free after a bar for its title; 0: none
  load_weeks: 4 # weeks added at an end the strip reaches; 0: a fixed window
```

- **Rows.** Without the host: a row per value the listed items hold, by label
  (a lookup's through the batch), an `enum`'s values in its order. With
  `planner.rows`: exactly those, in that order, the empty ones included. The
  no-value row (`empty_label`) is last and drawn while an item is in it; an
  item whose value has no row of the host's goes there too. An item with
  several values is drawn in each of their rows.
- **Only the rows with work.** `planner.hideEmptyRows: true` draws only the
  host's rows that hold an item in the loaded window (the Week with what the
  strip has loaded at its ends, the Day's day or days; the filter and search
  count), and no group left without a row. The no-value row and the unplaced
  column are not affected; the rows are frozen while a drag and its write last;
  "Move to…" still offers every row. Without `planner.rows` it does nothing
  (`plannerFilledRows`, `plannerPanels(…, { hideEmptyGroups })`).
- **Buttons on a card.** `planner.renderCardActions(row, ctx)` draws the host's
  controls ("Assign") inside a card's frame but outside its `<button>`, under
  its content — the Day's cards and the unplaced column's, not the Week's bars.
  A press there drags nothing, a click activates nothing; Tab from the focused
  card reaches its controls, then leaves the grid (one tab stop kept); they are
  a `group` named by the card's title. Nothing returned: the card as without it.
- **Days.** A `date` is a civil day no zone moves; a `datetime` is drawn on its
  day in the display zone and keeps its wall time when moved. The window is one
  `list` with a filter on the two fields — an item belongs when any of its days
  is in it (`plannerWindowFilter`, the calendar's overlap listing on days) —
  ANDed with the search, the chips and `filter` / `baseFilter`. Scrolled to an
  end, the strip grows by `load_weeks` (at most 156 weeks); weeks added at the
  left move the strip by as many columns, so what is on screen stays.
- **The head.** Months, ISO weeks (`week_starts_on`; a week takes the ISO number
  of its fourth day) and days, in the i18n locale; month and week labels stay in
  view while their days pass. Today is marked (`aria-current="date"`) with a
  line down the grid; weekends and the host's `nonWorkingDay` are shaded. With
  `onDayOpen` a day is a button.
- **Bars** run from the first day to the last, packed on as few lines as fit;
  after each bar `label_days` days stay free for its title, which runs on past
  a short bar. `label_days: 0`: no day is kept free; a bar's title is then
  clipped to the bar unless `renderBar` draws it (a bar ending on day N and one
  starting on N+1 share a line). A row is as tall as its lines. The default bar
  is the tone of `color_field` and the title of `title_field`;
  `renderBar(row, ctx)` draws the content (marks such as "late").
- **The box of a bar or a card** (L3, 0.20.0). `renderBar` / `renderCard` draw
  the content; `barProps(row, ctx)` / `cardProps(row, ctx)` put the host's
  attributes on the box itself — `{ className?, style?, "data-…"? }`
  (`PlannerBoxProps`). `className` is added, `style` goes under the planner's
  own (its width wins), and a `data-*` the planner sets itself (`data-tone`,
  `data-color`, `data-active`, `data-pending`, `data-drag-source`,
  `data-draggable`, `data-clipped-*`, `data-undated`, `data-id`, `data-row`,
  `data-first`, `data-last`, `data-nav-*`, `data-testid`) is not overwritten (a
  development build warns once per key). The drop preview and the unplaced
  column's cards get them too; with `renderCardActions` a card's box is its
  frame (`planner-card-frame`). The box reads its colours and spacing from
  variables a host rule sets with no `!important`, over any `data-tone` (the
  tone's own values are private): `--udc-planner-bar-edge` (the 3px left edge;
  else `--udc-planner-bar-fg`, else the tone's), `--udc-planner-bar-bg` (the
  fill), `--udc-planner-bar-fg` (the text), `--udc-planner-bar-padding` (a
  bar's, `0 0.5rem`; a card keeps its own) and `--udc-planner-bar-gap`
  (`0.25rem`, inside the content). Unset, every bar is drawn as in 0.19.0. A bar is a focusable button named
  "customer, from … to …, status"; a click is the data view's `onRowActivate`.
- **Writes.** Drag a bar to another row and / or day (its length kept) or drag
  one of its ends; `Escape` cancels, the strip scrolls near its edges. `canDrag`
  and `canDrop` are asked first (a refused row is tinted while the bar is over
  it), then `beforeChange` with the calendar's three answers: a patch to send
  instead, `false` (the bar snaps back) or `"handled"` (nothing is sent and the
  window is listed again: a server action). Without it the planner sends one
  `update`: the row field (a multi-value field's dragged-from value replaced,
  the lanes' rule) and the day fields that moved. The bar stays where it was
  dropped while the write is pending.
- **A drop on a row's head** (R5): `planner.rowHeadDrop: true` (default `false`)
  makes every row's head a target of the same drag — a bar, a card of the Day, a
  card of the unplaced column, a host's own element; never a resize — meaning
  "this row, on the item's own day". Only the row field is written. `canDrop` is
  asked with `{ rowValue, rowHead: true, day }` and `beforeChange` hears
  `rowHead: true`, `day` / `lastDay` the item's own. **An item with no day**: both
  hear `day: ""` (never `null`), and it still has none after the drop — answer
  with a patch that plans it, or with `"handled"`. The head of the row the item is
  in changes nothing. While a drag is over a head it carries `data-drop`
  (`allowed` / `refused`), drawn as a ring (`--udc-planner-row-head-drop-color`,
  `--ring`; `--udc-planner-row-head-refused-color`, `--sem-danger`), the grid
  shows no drop preview, `usePlannerDrag()`'s `over` is
  `{ type: "row", key, head: true }`, and the strip does not scroll sideways
  under a pointer that rests on the heads.
- **A drop of something that is no row of the collection** (R6), from another
  planner or from an element of yours: a **payload**, any value.
  `planner.onOutsideDrop(payload, target)` makes a planner take it and is called
  on the drop — a server action that creates work orders, say; the planner
  writes nothing, and asks neither `canDrop` nor `beforeChange`. `target` is
  `{ rowValue, day }`, on a head (`rowHeadDrop`)
  `{ rowValue, rowHead: true, day: "" }`, on the unplaced column or a
  `usePlannerDropTarget` element `{ rowValue: null, unplaced: true, day: "" }`.
  `canDropOutside(payload, target)` refuses a place. The day cell under the
  pointer carries `data-drop` (`allowed` / `refused`), a ring
  (`--udc-planner-cell-drop-color`, `--ring`; `-refused-color`,
  `--sem-danger`), and `data-pending` (dashed) until the promise settles and the
  window is listed again — with every planner linked to it and the one the
  payload came from. A rejection shows as a failed write.
  **Sources**: `usePlannerDraggable({ payload, to, preview, disabled })` on an
  element (`to`: the collection or collections that may take it; left out, any);
  `planner.dragPayload(row)` for the bars and cards of a planner (moved as ever
  within their own grid, the payload once they leave it; one `canDrag` refuses is
  dragged for its payload alone) and `planner.rowDragPayload(plannerRow)` for a
  whole row by its head — `undefined`: none. `renderDragPayload(payload)` draws
  the card under the pointer; without it, the title or the row's label.
  **Without a pointer**: `handle.openDropTo(payload, { title })` on the receiving
  planner opens a dialog with the row and the day. The source planner's
  `onPayloadMenu(payload)` is where to call it: `M` or Shift+F10 on a row head
  with a payload and on an item that has one and cannot be moved, and "Place in
  another planner…" in the menu of an item that can. No provider is needed.
  Example app `/planner/linked`.

  ```tsx
  <UdcPlannerLink>
    <UdcDataView collection="work_orders" planner={{ handle: orders,
      onOutsideDrop: (visit, { rowValue, day }) => createWorkOrders(visit, rowValue, day) }} />
    <UdcDataView collection="service_visits" urlState={state} planner={{
      dragPayload: (row) => ({ visit: row.__meta.id }),
      rowDragPayload: (site) => ({ site: site.value }),
      onPayloadMenu: (payload) => orders.current?.openDropTo(payload) }} />
  </UdcPlannerLink>
  ```
- **Counts.** `onCount` and the toolbar report items, not drawn bars or rows.
- **The Day preset** (0.16.0). `default_preset: day`, or `presets: [weeks, day]`
  for a Weeks / Day control above the grid. One day column; each row holds that
  day's items (every item covering it: the same overlap listing on one day) as
  **cards side by side**, wrapping onto more lines (the row grows). Rows, groups,
  folds, row heads, search and counts are the Week's. A card has the bar's tone
  and title; `renderCard(row, ctx)` draws its content (else `renderBar`, else
  the title). Previous / next day and *Today* step it. The preset and the day
  are `?preset=&date=` through the data view's URL state, as the calendar's (a
  link to `?preset=day&date=2027-03-11` opens either on that day; it survives a
  reload when the view keeps its state in the URL). **A day of the Week's head
  opens the Day on that day** when `day` is among `presets` and the host gives
  no `onDayOpen`; with `onDayOpen` the host's handler runs instead.
- **The Day over a range of days** (0.17.0). `&to=` makes the Day a range:
  `?preset=day&date=2026-12-08&to=2026-12-12` draws **a column per day** inside
  each row, under a head with each day's weekday and date (today marked,
  weekends and `nonWorkingDay` shaded as in the Week). `to` absent, unparsable
  or before `date` is one day, exactly the Day above; more than
  `PLANNER_DAY_RANGE_MAX` (31) days is cut to 31. One `list` covers the range
  (`plannerDayWindow(first, today, days)`, the same overlap filter). An item
  over several days is a card in **each** column it covers, and
  `renderCard`'s `ctx.day` says which — `{ day, index, of }`, `index` 1-based,
  `of` all the item's days (`null` in the unplaced column); `dayCards` keeps
  its order per column. The columns are `--udc-planner-day-column-width`
  (10rem) at least, wider while the days fit, and scroll sideways on the frame
  with the row heads fixed. The title is the range (`formatPlannerDayRange`:
  the provider's `dateFormat` with the year once, `08.12. – 12.12.2026.`, else
  the locale's range). ‹ › move by the range's length, *Today* goes back to one
  day, a day of the Week's head opens the Day on that single day. A drop on a
  day column targets that row and that day — `canDrop` is asked `{ rowValue,
  day }` of the column, `beforeChange` hears the item's resulting `day` /
  `lastDay`; a card of a multi-day item moves it by the distance between the
  column it was taken from and the one it lands in, keeping its length.
  "Move to…" offers the range's days; the arrows move between a row's day cells
  as well as between rows, PageUp / PageDown by the range. The unplaced column
  stays one column for the whole range. **`planner.dayRange`** (`{ from, to }`)
  hands the range over from the host's own filter: it wins over the URL, which
  the planner then does not write; **`onDayRangeChange(range)`** hears ‹ ›,
  *Today* and a day opened from the Week's head (with `dayRange` and no handler
  those controls are disabled).
- **The host's days in the Week** (`planner.focusRange`, `{ from, to }`): a
  page that filters by a planned day or a range moves the Week there. When it
  is set and whenever its days change, the strip scrolls its first day to near
  its start (a range wider than the strip shows its start); a range outside the
  loaded window first loads the whole weeks that hold it (one query per window,
  as scrolling to an end), then scrolls. Its day heads and the rows' day cells
  carry `data-focus` (`--udc-planner-focus-bg`, `--udc-planner-focus-border`,
  over a weekend's shade), and a marked day head's name says "in the selected
  range". A change is a change of its days: an inline object with the same days
  is none, and a person's own scrolling is not fought; `undefined` again removes
  the marks and leaves the strip where it is. A range that starts more than 52
  weeks (`PLANNER_FOCUS_MAX_WEEKS`) from the window is not followed (a
  development build warns once); `to` before `from` is the day `from`. The Day
  preset ignores it.
- **The row count's noun** of a group's head ("2 rows") is
  `TBL_<COLLECTION>.PLANNER_ROWS` first, then `APP.PLANNER_ROWS`, then the
  library's — as the kanban's `KANBAN_LANE_COUNT_LABEL` — so one planner counts
  "people" and another "machines".
- **The unplaced column** (0.16.0). `unplaced.enabled` puts a column beside
  the grid, outside the strip's sideways scroll: the window's items with no
  value in `row_field` (they leave the grid's no-value row) and, with
  `unplaced.undated`, the items with no day at all — read with their own query
  (`plannerUndatedFilter`: the view's filter, `start_field` empty,
  `unplaced.undated_filter`). It folds to a strip with its count (kept through
  `UdcStorage` per collection, or `unplacedFolded` / `onUnplacedFoldedChange`).
  It is a source and a target of the drag: a card dragged onto a person's day
  assigns and plans it (an undated one gets that day; in the Day preset, the
  Day's); a bar or card dropped on the column takes every value off — the row
  field emptied (`[]` for an array field), the days kept — with `canDrop`
  asked `{ rowValue: null, unplaced: true }` and `beforeChange` `toRow: null`.
  A `"handled"` answer lists the grid and the column again.
  `unplaced.side: start` (default `end`) puts it before the row heads — the
  layout's first child, the right in a right-to-left document — its fold arrow
  pointing to that edge; the drag, the strip's edge auto-scroll and the
  keyboard (DOM order: the column before the grid) work as on the end side.
  The toolbar's count (`onCount`) adds the undated list's items (its query's
  total) to the window's, a folded column included; an item is counted once.
- **The column off for one render** (`planner.unplaced: false`, a technician
  who reads only their own row): no column in any state (no folded strip, no
  toggle), no undated query, no drop target, nothing for it in "Move to…". The
  window's items with no row value are then drawn **nowhere** and not counted —
  unlike the view's `unplaced.enabled: false`, where they are the grid's
  no-value row. Absent, the view's setting holds; there is no `true` (a host
  cannot turn on a column the view does not configure).
- **A host's own element as a drag source or a drop target** (0.16.0): a row of
  the host's table, a card of a sidebar, joins the same drag, the built-in
  column on or off, anywhere on the page (the hooks need no planner above them:
  `collection` names it).
  `usePlannerDraggable({ collection, row, disabled, preview })` makes an element
  a source (spread its `props`; a press and a move start the planner's drag of
  that row) and `usePlannerDropTarget({ collection, disabled })` a target that
  takes every value off, as the column (`over`, `allowed`, `refused`, `dragging`
  to draw it; `disabled`: no target at all, no attribute). Both go
  through `canDrag` / `canDrop` / `beforeChange`; nothing happens while no
  planner of that collection is mounted. `usePlannerDrag()` reads the drag in
  progress. **The carried card** (R3): `preview: () => <Small row={row} />` is
  drawn in a box beside the pointer, over the whole page, from the start of the
  drag (a finger's: after the still press) until the drop or its cancel; without
  it nothing follows the pointer outside the grid. The box stands on `<body>`:
  set `--udc-planner-drag-card-max-width` (none), `-shadow` and `-radius` on
  `:root`. **The source's fade is the host's**: `dragging` (`opacity: .45`), or a
  rule on the `data-drag-source` the element carries meanwhile
  (`tr:has([data-drag-source]) { opacity: .45 }`). Put the `props` on a block in
  a cell, not on the `<tr>` (they hold `touch-action: none`, which a table row
  ignores). Example app `/planner/dock`.

  ```tsx
  const { props, dragging } = usePlannerDraggable({
    collection: "work_orders", row, preview: () => <SmallCard row={row} />,
  });
  <div {...props} style={{ ...props.style, opacity: dragging ? 0.45 : 1 }}>{row.title}</div>
  ```
- **Without a pointer** (0.16.0). **"Move to…"** — `M` on a focused bar or card,
  or the item's menu (its ⋯ button: on hover, on focus, always on touch;
  Shift+F10 opens it from the keyboard) — chooses a row (or the unplaced column)
  and the days (*From* / *Until*; a new *From* keeps the length). It goes the
  drop's way: `canDrag` decides whether it is offered, `canDrop` refuses a place
  (it cannot be confirmed), then `beforeChange` with `via: "move-to"` (a drag:
  `via: "drag"`). For a row of the host's own list, which the grid does not
  draw, `handle.openMoveTo(row)` (R3) opens it, and the focus goes back to the
  element that had it; `canDrag` `false` opens nothing. With no unplaced column
  drawn, `planner.moveToUnplaced: { label }` (R2) offers that label among the
  rows: choosing it is a drop on `usePlannerDropTarget` (`toRow: null`, `canDrop`
  asked with `unplaced: true`). With the column on, its own entry is there and
  the option is ignored.
- **The keyboard.** The grid has ONE tab stop (a roving focus): the arrows move
  between day cells and bars (a bar is passed over whole sideways; up and down
  go through a row's lines first), from a row's first day Left reaches its row
  head, Home / End go to the first / last day (with Ctrl: the first / last line),
  PageUp / PageDown a week back / on (in the Day: the day — or range — before /
  after), and
  the strip scrolls to keep the focus in view (the frame's controller). Enter on
  a bar is a click (`onRowActivate`), on a day of the head `onDayOpen`, on a
  group's head its fold. The focus follows an item "Move to…" moved. In the
  unplaced column Up / Down move between its cards. The roving focus is the
  DOM focus: the bar or card the arrows reach IS focused (`tabindex` 0 on it,
  -1 on the rest), so `:focus-visible` matches and a host's handlers on its box
  run — `barProps` / `cardProps` may return **`onFocus` / `onBlur`** (0.21.0),
  e.g. to open a preview from the keyboard as on hover. With
  `renderCardActions` the box is the card's frame, so they also hear its
  controls (React's `onFocus` bubbles; `e.target` says which).
- **Narrow screens** (0.21.0). Under **768px of the planner's own width** —
  measured on its root, not the window, so a planner in a narrow panel is
  narrow too — the root carries `data-narrow` and: the unplaced column stacks
  ABOVE the grid (either `side`), full width, at most
  `--udc-planner-unplaced-max-height` (12rem) tall with its list scrolling
  inside, folding to one line (in a short planner it gives way, down to its
  head line, before the grid goes under `--udc-planner-grid-min-height-narrow`,
  10rem); the row heads are
  `--udc-planner-row-head-width-narrow` (6rem) wide, and `renderRowHead`'s
  context says `narrow: true` (leave the avatar out); the corner's "Today" is
  its icon. `planner.narrowBelow` moves the threshold (px) or, `false`, turns
  it off; at the threshold and wider nothing changes. A drag from the stacked
  column into the grid works as beside it.
- **A panel under the grid** (R1). `planner.dock` draws the host's content under
  the grid — a table of the unplanned work, a second planner — outside the
  scroll frame, with a handle between the two:
  `{ render(ctx), size, defaultSize, onSizeChange, minGrid, minSize, folded, onFoldedChange }`
  (`PlannerDockOptions`). A size is the dock's share, 0–1, of the height it and
  the grid (with the unplaced column) share, the toolbar and the handle not
  counted. `ctx` (`PlannerDockContext`): `folded` (draw the strip, your tabs) and
  `narrow`. **The handle** (`role="separator"`, its value the share in percent,
  named by the i18n key `PLANNER_DOCK_RESIZE`): a drag; Arrow Up / Down by 5%;
  Home the most room; End folds; a double click back to `defaultSize` (0.4),
  open. The grid never goes under `minGrid` (224px) above an open dock; dragged
  under `minSize` (88px) the dock folds: still drawn, at its content's height and
  at most `minSize`, the handle staying. A drag up, Arrow Up, Home or the host's
  `folded: false` opens it at its last open size, which a drag that folds it does
  not change (`onSizeChange` hears it back). In a planner too short for both
  minimums it is drawn folded until there is room, with no handler called.
  **Controlled or not**, each on its own: with `size` (and `folded`) nothing is
  stored and `onSizeChange` (each move of a drag) / `onFoldedChange` only ask;
  without, they are kept through `UdcStorage` per collection
  (`udc:planner:dock-size:<collection>`, `udc:planner:dock-folded:<collection>`).
  **The height contract**: the split needs a planner with a height of its own —
  the view's `height="fill"` in a parent that has one, or `height="content"`,
  whose box is `--udc-data-view-fill-height` tall. In a parent that gives it none
  the dock takes its content's height and there is no handle. Neither is there
  one in the narrow layout: the grid and the dock stand one under the other at
  their full heights and scroll together — the page under `height="content"`,
  the planner's own box where its parent bounds it. Where there is no handle
  `ctx.folded` is always `false`. A `<UdcDataView>` in the dock fills it (give it
  `height="content"` when `ctx.narrow`, and a `urlState` or `urlPrefix` of its
  own); a planner there reads its own box for `narrowBelow`. The tokens:
  `--udc-planner-dock-handle-size` (0.75rem), `--udc-planner-dock-line`
  (`--border`), `--udc-planner-dock-grip` (`--border-strong`),
  `--udc-planner-dock-active` (hover, focus ring and drag; `--ring`),
  `--udc-planner-dock-bg` (transparent). Example app `/planner/dock`.
- **The row heads' width** (R8). `planner.rowHeadWidth` sets it in px over the
  token `--udc-frame-row-head-width`; the host may change it at any time.
  `planner.rowHeadResize: { min, max, minDays, above }` draws a handle on the
  line between the heads and the days, as tall as the grid
  (`role="separator"`, its value the width in px, named by the i18n key
  `PLANNER_ROW_HEAD_RESIZE`): a drag; Arrow Left / Right by 16px; Home to `min`,
  End to the widest; a double click back to **the token's width** (within the
  limits), not to the first `rowHeadWidth`. The heads go from `min` to `max`, and
  the days keep `minDays` px of the grid's visible width: in a planner that
  shrinks the heads give way, down to `min`, and come back with the room. Under
  `above` px of the planner's own width, and always in the narrow layout, there
  is no handle and the token's (the narrow layout's own) width holds, also over a
  `rowHeadWidth`. None of these calls the handler.
  `onRowHeadWidthChange(px)` hears whole px, **once at the end of a drag** — the
  planner draws the drag itself, the Day's columns with it — and at each key and
  double click that changes the width. **Controlled or not**: with
  `rowHeadWidth` nothing is stored, and the handler sets the new value, or the
  heads go back; without, the width is kept through `UdcStorage` per collection
  (`udc:planner:row-head-width:<collection>`). Linked planners have one width
  (below). Tokens `--udc-planner-row-head-handle-size` (0.75rem),
  `--udc-planner-row-head-handle-active` (`--ring`). Example app
  `/planner?rowheads=resize`.
- **Row heads with columns** (R9). `planner.renderCorner({ narrow, preset })`
  draws the host's content in the corner over the row heads, and
  `planner.rowHeadScroll: true` scrolls the corner's content and every row
  head's sideways together, under the heads' width, apart from the days. The
  library draws no columns: lay the SAME CSS grid in both —

  ```tsx
  const columns = {
    display: "grid", gridTemplateColumns: "64px minmax(120px, 1fr) 128px 64px 40px",
    columnGap: 8, width: "100%", minWidth: 460, // what it scrolls to
  };
  planner={{
    rowHeadScroll: true,
    renderCorner: () => (
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <FilterButton />
        <div className="udc-planner-corner-names" style={columns}>
          <span>Town</span><span>Client</span><span>Location</span><span>Devices</span><span>RC</span>
        </div>
      </div>
    ),
    renderRowHead: (row) => <span style={columns}>{/* the same five cells */}</span>,
  }}
  ```

  **The corner**: the content's box is the whole corner, from the head's first
  line to its last; `udc-planner-corner-names` puts an element on the bottom one,
  the Week's line of days, as tall as it. The library's buttons (the fold-all
  with groups, "Today" unless `cornerToday: false` or in the Day) stand beside
  it at the corner's top end, over that box, so they never push the names off
  their columns; with neither, the corner is the host's alone. The content is in
  no button: its controls are ordinary tab stops before the grid's one, the
  grid's keys do nothing on them and its arrows never land there. **The scroll**:
  a sideways wheel (or Shift and the wheel), a mouse drag of an empty part or a
  swipe over the heads; the scrollbar under them, shown while the pointer is
  over the planner or the focus is in it (always where the device does not
  hover); on it Arrow Left / Right by 40px, Home, End (a `group`, i18n key
  `ROW_HEADS_SCROLL`, a tab stop after the grid); a control Tab reaches out of
  view is brought in. It scrolls to the widest head's content — the grid's
  `min-width` —, and there is no scrollbar when all fits. The group heads and
  the library's buttons do not scroll; linked planners each scroll their own; it
  works in the narrow layout and with `rowHeadResize`. Tokens
  `--udc-planner-corner-padding` (`0 0.75rem`: the same sides as
  `--udc-planner-row-head-padding`), `--udc-planner-corner-names-height` (the
  day line's), `--udc-planner-corner-names-border` (1px in the frame's line
  colour), `--udc-planner-row-head-scrollbar-size` (0.5rem), `-color`
  (`--border-strong`), `-active` (`--ring`). Example app
  `/planner?rowheads=columns`.
- **Linked planners** (R7). `<UdcPlannerLink>` (from `@jsudc/react/planner`)
  keeps every planner mounted under it on the same days, of whatever
  collections — one above the other, or one in the other's `dock`:

  ```tsx
  <UdcPlannerLink>
    <UdcDataView collection="work_orders" planner={{ unplaced: false, dock: { render: () => (
      <UdcDataView collection="service_visits" urlState={state} chrome={{ frame: false }}
        planner={{ unplaced: false, toolbar: false, head: false }} />
    ) } }} />
  </UdcPlannerLink>
  ```

  They share **the strip** (its first day and length, the weeks loaded at an end
  by any — each lists its own collection), **the sideways scroll** (in the same
  frame, whichever is scrolled), **the preset and the Day's days**, `focusRange`'s
  marks, today and the row heads' width: the widest token's, until one has a
  `rowHeadWidth` or was dragged (kept when that planner unmounts). A drag of the
  handle in either moves both; `onRowHeadWidthChange` is called on the planner
  whose handle it was, and every other one that has `rowHeadResize` and no
  `rowHeadWidth` keeps the width as its own. Give all of them the same
  `rowHeadWidth`, or none: of different values that of the first one shown holds
  (a development build warns), and one given holds over any dragged. `handle.today()`, `step()` and `setPreset()` of any move all;
  `onViewChange` fires on each; `onPresetChange` and `onDayRangeChange` of each
  hear what is asked for in any. Each keeps its rows, folds, scroll up and down,
  toolbar, head and `narrowBelow`. **The first in the document leads**: its
  view's `weeks`, `weeks_before`, `week_starts_on`, `today_offset_days`,
  `load_weeks` and `day_width` hold for all, and its URL state is the one read
  and written (`?preset=&date=&to=`), also when another data view has a
  `urlState` of its own. A controlled `preset`, `dayRange` or `focusRange` on any
  holds for all, the leader's first. A follower whose view lacks the preset stays
  on one it has. Unmounting one, the leader too, leaves the others where they
  were; mounting it joins them there. A provider in a provider is a group of its
  own. **The host keeps** the same width and left edge for every grid (no
  unplaced column or `chrome.frame` in only one, the same
  `--udc-planner-padding`) and one time zone. A development build warns, once
  each, about other strip options, conflicting values, a missing preset, another
  zone and another width. A linked grid always has its vertical scrollbar, so one
  that only one of them needs shifts no day. **`planner.head: false`** draws no
  head and no corner, for a planner right under another; its cells keep their
  names. No drag from one planner to another. Example app `/planner/linked`.
- **Touch** (0.21.0). A finger held still on a bar or a card (300ms) picks it
  up — its drop preview shows at once — and the drag follows the finger; a
  swipe that starts on one scrolls the grid or the column, as before. While an
  item is held the page does not scroll, and a long press opens no menu.
- **A day of one row** (R10). `planner.cellProps(day, row, ctx)` puts the
  host's `{ className?, style?, title?, "data-…"? }` (`PlannerCellProps`) on one
  day of one row; `undefined`: nothing. `ctx`: `preset`, `today`, `weekend`,
  `off`. They merge as `barProps` do; a `data-*` the planner sets on a cell is
  dropped with a development warning. In the Day they go on the day cell. The
  Week has no element per day: a box (`planner-cell-box`) is drawn only for the
  days it answers for, over the shade and under the bars; a press on it still
  pans and a drop lands on its day. A `title` is the tooltip and the
  description of the day's cell (its name stays the row and the date): the
  Week's box is then a `gridcell`, and the arrow keys read it; without one the
  box is `aria-hidden`. Called while drawing for every loaded day of every row
  drawn: keep it cheap, and the same function between renders.
- **Panning.** A mouse press on the empty grid, dragged past 4px, moves the
  strip (`data-panning` on the frame); a press on a bar or a card is its drag,
  and touch scrolls natively. `planner.pan: false` (R12) turns the mouse's off,
  over the row heads of `rowHeadScroll` too.
- **A toolbar of the host's** (0.21.0). `planner.toolbar: false` draws no
  built-in toolbar (the presets' switch, the Day's "Today", ‹ › and label); the
  corner's fold-all and "Today" stay. The host draws its own with
  `planner.handle` (a ref to a `PlannerHandle`: `setPreset(preset)`, `today()`
  — the Week scrolls to today, the Day goes to today —, `step(±1)` — the Day by
  its length, the Week a week —, `getView()`) and `onViewChange(view)`, told on
  mount and whenever what it shows changes: `{ preset, presets, days, label,
  navLocked, visible, atToday }` (`days` / `label` the Day's, `null` in the
  Week; `navLocked`: the host's `dayRange` with no `onDayRangeChange`).
  `visible` (R11): `{ from, to, week, year }`, the first and last day wholly in
  sight and the ISO week that holds the first — the Week's as it scrolls, the
  Day's days; `null` in a Week not laid out or too narrow for one day.
  `atToday`: the strip stands where `today()` puts it, within 1px (the Day:
  today alone). A scroll tells them at most once a frame, and only when one of
  them changes. The preset may be controlled
  too: `planner.preset` (one of the view's `presets`) with `onPresetChange` —
  the URL's `?preset=` is then neither read nor written. What 0.20.0 already
  allowed stays: the Day's days are controllable (`dayRange` /
  `onDayRangeChange`), the URL state (`usePlannerUrl`) can be read and written.
- **Flat in a host's panel.** The card around the data view is its own
  `chrome.frame` (`false`: no border, radius, background or margins);
  `--udc-planner-padding` (0.5rem; 0.21.0) is the space around the planner's
  grid and column, and the panels' look is the frame's tokens
  (`--udc-frame-panel-border: transparent`, `--udc-frame-radius: 0`,
  `--udc-frame-panel-bg`). **Groups are already separate panels**: each
  group is a panel of its own, `--udc-frame-gap` (0.5rem) apart and from the
  head.
- **The unplaced column's look** (0.21.0). Its surface is
  `--udc-planner-unplaced-bg` (else `--udc-frame-panel-bg`), its border
  `--udc-planner-unplaced-border`, its corners `--udc-planner-unplaced-radius`.
  `planner.renderUnplacedHead(ctx)` draws the host's head — `ctx`: `count`,
  `folded`, `label`, `narrow` — beside the library's fold button (its arrow
  and name stay; the host's content is outside it, so it may hold controls).
  `unplaced.sections: false` in `view.yaml` (or `planner.unplacedSections`
  for one render) draws ONE list — the window's items, then those with no
  day, the same order — with no "Scheduled" / "No date" titles.
- **The heads, an empty day, a group's head** (0.21.0, M10 2/2).
  `planner.renderDayHead(day, ctx)` draws the content of a day head — the
  Week's, the Day's, a Day range's; `ctx` (`PlannerDayHeadContext`): `preset`,
  `today`, `weekend`, `off`, `count` (the grid rows' items that day, each once;
  not the unplaced column's) and `focused` (a day of `focusRange`). The cell
  stays the library's: its role, the roving tab stop, `onDayOpen`'s button
  (the content goes inside it: no controls), `data-day` / `-today` /
  `-weekend` / `-off` / `-focus`, its name (the full date), the shade and
  today's mark. `planner.renderWeekHead(week, ctx)` draws a week's ("Week 50";
  `week`: `{ week, year, first, last }`, `ctx`: `{ label, current }`, `label`
  the library's "W50" — an app's i18n may also just reword `PLANNER_WEEK`).
  `planner_options.empty_cell_label` (`view.yaml`) and / or
  `planner.renderEmptyCell(day, row, ctx)` put a muted text in each empty day
  cell of the Day (`ctx`: `preset`, `today`, `weekend`, `off`, `label`; `null`
  leaves the cell empty) — not while the window loads, not in the cell a
  drag's drop preview is in, and `aria-hidden` (the cell's name already says
  the row and the day; a screen reader is not read "Free" per cell).
  `planner.renderGroupHead(group, ctx)` draws a group head's content beside the
  library's fold button (its chevron, name, `aria-expanded` and keyboard stop
  stay; the content is outside it, so it may hold controls); `ctx`: `folded`,
  `rowCount`, `itemCount`, `rowsLabel`. Its ground is
  `--udc-planner-group-head-bg`.
- **The bar's border, height, corners; the Week's shade** (0.21.0).
  `--udc-planner-bar-border` (an outer border, e.g. `1px solid var(--border)`;
  none by default — the 3px left edge stays over it),
  `--udc-planner-bar-radius` (`calc(var(--radius) * 0.75)`),
  `--udc-planner-bar-height` (a Week bar's height: `100%` of its line, which
  is `--udc-planner-line-height`, 2.25rem, less the cell's 0.1875rem above and
  below — 30px; a 28px bar in a tight line is `--udc-planner-bar-height: 28px`
  with `--udc-planner-line-height: 34px`, a shorter bar is centred). The Day's cards
  keep their own height. `--udc-planner-week-shade` is the Week's weekend and
  day-off shade (else `--udc-planner-shade`, which the Day keeps). **The row
  heads' width was already a token**: `--udc-frame-row-head-width` (12rem).
- **A design's measures** (O7 + O8). Each is unset by default, so the planner
  is drawn as before. A Week row: `--udc-planner-row-min-height` (its least
  height, its 1px line included; unset: its lines') and
  `--udc-planner-row-padding` (above its first line of bars and under its
  last; 0; one side alone: `--udc-planner-row-padding-top` / `-bottom`) — the
  lines stay `--udc-planner-line-height` each and start at the
  top, so one line of 28px bars sits at the top of a 72px row, and a row of
  more lines grows past the minimum. A row head:
  `--udc-planner-row-head-align` (`center`; `start` puts the name block at
  the top) and `--udc-planner-row-head-padding` (`0 0.75rem`). A bar:
  `--udc-planner-bar-inset` (0.125rem: the free space on either side within
  its days; 5px makes a one-day bar 46px of a 56px day), and
  `planner.barEdge: "inside"` (default `"border"`) draws the priority edge as
  a 3px stripe **inside** the bar's border — so `--udc-planner-bar-border`
  shows on every side, the edge within it, its corners following the bar's
  (the root carries `data-bar-edge="inside"`). The unplaced column's head:
  `--udc-planner-unplaced-head-height` (2.5rem) and
  `--udc-planner-unplaced-head-border` (`1px solid var(--border)`; `none`),
  and `planner.unplacedFoldButton: "end-on-hover"` (default `"start"`) puts
  the fold button at the head's end, a 1.5rem square shown while the pointer
  is over the head or anything there has the focus (its tab stop and name
  stay; always shown on a device that does not hover, and first and shown
  while folded). The label's type is the host's through
  `renderUnplacedHead` ("UNASSIGNED", its count, a sentence below). The
  corner: `planner.cornerToday: false` draws no "Today" (`handle.today()`
  stays for a host's own button) and `planner.cornerFold: "on-hover"` shows
  the fold-all, a 1.5rem square, on the corner's hover and focus only (same
  rule). The Week head: `--udc-planner-head-day-height` (a day cell's height;
  its content's, at least 1.5rem — the month and week lines stay 1.5rem and
  a 1px line each, so 32px makes an 82px head). The Day: its one column is
  `max(--udc-planner-day-column-min, the visible width less the row heads)`;
  `--udc-planner-day-column-min` is 16rem, and `0px` makes the column exactly
  the width beside the row heads (a phone scrolls nothing sideways). Give
  these lengths their unit — `0px`, not `0`: a bare `0` is no length inside
  CSS `max()` / `calc()`, and the declaration is dropped. A Day
  range keeps `--udc-planner-day-column-width`.
- **The rest of the design** (P7 + P13). Unset, the planner is drawn as in
  0.23.0. `planner.unplacedFoldButton: "end-overlay"` is `"end-on-hover"` out
  of the flow: the fold button stands at the head's end over its content and
  takes no room, so `renderUnplacedHead`'s content runs the head's full width
  (less its 0.625rem padding on either side) whether the button shows or not;
  its top is `--udc-planner-unplaced-fold-top` (unset: centred). Without
  `renderUnplacedHead` the label and the count keep its room. Folded (and
  folded in the narrow layout) as `"end-on-hover"`; the column carries
  `data-fold-overlay`. A new value, not a change of `"end-on-hover"`, which
  would reflow a 0.23.0 host's head. A card: `--udc-planner-card-padding`
  (`.25rem 1.75rem .25rem .5rem`, 1.75rem at the right for its ⋯), and
  `planner.cardMenuRoom: "title-line"` (default `"full-height"`) puts the ⋯ at
  the card's top end (`--udc-planner-card-menu-top`, 0.25rem) with its room
  (`--udc-planner-card-menu-room`, 1.5rem) on the title's line only — the
  library's title, or the element of `renderCard` with
  `className="udc-planner-card-title-line"` — so the lines under it run the
  card's full width; the padding then falls back to `.25rem .5rem` and the
  root carries `data-card-menu="title-line"`. A Day cell:
  `--udc-planner-day-cell-padding` (`0.375rem 0.5rem`) and
  `--udc-planner-day-cell-gap` (0.375rem). A group head:
  `--udc-planner-group-head-border` (the line under an open group's band;
  `none`) and `--udc-planner-group-toggle-icon-size` (its chevron, 0.875rem).

```tsx
<UdcDataView
  collection="work_orders"
  planner={{
    rows: technicians, // [{ value, label, … }]
    groups: teams, // [{ key, label, rows: [value…] }]; a value in no group goes last
    folded, onFoldedChange, // else kept through UdcStorage per collection
    canDrag: (row) => isMovable(row),
    canDrop: (row, { rowValue, day, rowHead, unplaced }) => true,
    rowHeadDrop: true, // R5: a drop on a row's head: that row, on the item's own day; default false
    onOutsideDrop: async (payload, { rowValue, day }) => {}, // R6: takes what is no row of it
    canDropOutside: (payload, { rowValue, day }) => true,
    dragPayload: (row) => ({ order: row.__meta.id }), // R6: what a bar is to another planner
    rowDragPayload: (plannerRow) => undefined, // and a whole row, by its head
    renderDragPayload: (payload) => <Small payload={payload} />,
    onPayloadMenu: (payload) => other.current?.openDropTo(payload), // M, Shift+F10, the item's menu
    beforeChange: async ({ row, kind, patch, fromRow, toRow, day, lastDay, rowHead, via }) => "handled",
    onDayOpen: (day) => openDay(day), // "YYYY-MM-DD"
    dayRange: { from: "2026-12-08", to: "2026-12-12" }, // the Day's days; wins over ?date=&to=
    onDayRangeChange: ({ from, to }) => setPlannedDays({ from, to }),
    focusRange: plannedDays, // the Week scrolls to these days and marks them
    nonWorkingDay: (day) => holidays.has(day),
    renderBar: (row, ctx) => <MyBar row={row} />,
    renderRowHead: (plannerRow, { count }) => <Person row={plannerRow} />,
    renderCorner: ({ narrow, preset }) => <ColumnNames />, // R9: in the corner, over the row heads
    rowHeadScroll: true, // R9: the corner's and the heads' content scrolls sideways; default false
    renderCard: (row, ctx) => <MyCard row={row} />, // ctx.placement; ctx.day: { day, index, of } | null
    renderCardActions: (row, ctx) => <Button onClick={() => assign(row)}>Assign</Button>, // outside the card's button
    barProps: (row, ctx) => ({ "data-priority": row.priority }), // on the bar's own box
    cardProps: (row, ctx) => ({ "data-priority": row.priority }), // on the card's (its frame's)
    cellProps: (day, plannerRow, { preset, today, weekend, off }) =>
      isAway(plannerRow.value, day) ? { className: "day-away", title: "On leave" } : undefined, // R10
    pan: true, // R12: a mouse press on the empty grid moves the strip; default true
    unplacedFolded, onUnplacedFoldedChange, // else kept through UdcStorage per collection
    unplaced: isTechnician ? false : undefined, // no column, the no-value items drawn nowhere
    moveToUnplaced: { label: "Unassigned" }, // R2: "Move to…" takes everybody off with no column drawn
    // 0.21.0 (M10):
    narrowBelow: 768, // px of the planner's own width; false: never narrow
    renderUnplacedHead: ({ count, folded, label, narrow }) => <MyHead count={count} />,
    unplacedSections: false, // one list; else the view's unplaced.sections
    toolbar: false, // the host draws its own, with handle / onViewChange (below)
    handle: plannerRef, // useRef<PlannerHandle>(null); R3: .openMoveTo(row) for a row of your own list; R6: .openDropTo(payload)
    onViewChange: setPlannerView, // { preset, presets, days, label, navLocked, visible, atToday }
    preset, onPresetChange, // optional: the preset controlled (no ?preset=)
    // 0.21.0 (M10 2/2):
    renderDayHead: (day, { preset, today, weekend, off, count, focused }) => <MyDay day={day} />,
    renderWeekHead: ({ week, year, first, last }, { label, current }) => `Week ${week}`,
    renderEmptyCell: (day, plannerRow, { label }) => label ?? "Free", // the Day's empty cells
    renderGroupHead: (group, { folded, rowCount, itemCount, rowsLabel }) => <TeamHead team={group} />,
    // O7:
    barEdge: "inside", // the priority edge a stripe inside the bar's border; default "border"
    unplacedFoldButton: "end-on-hover", // the column's fold button at its head's end; default "start"
    // P7 + P13: "end-overlay", the same out of the flow, over the head's content
    cardMenuRoom: "title-line", // a card's ⋯ on its title's line only; default "full-height"
    cornerToday: false, // no "Today" in the Week's corner; default true
    cornerFold: "on-hover", // the corner's fold-all on hover / focus; default "always"
    // R1: a panel under the grid; without size / folded, kept through UdcStorage per collection
    dock: {
      render: ({ folded, narrow }) => <MyPanel strip={folded} />,
      size, onSizeChange, folded, onFoldedChange,
      defaultSize: 0.4, minGrid: 224, minSize: 88,
    },
  }}
/>
```

A host toolbar for that planner (`toolbar: false`), as the example app's
`/planner?layout=host` draws it:

```tsx
const plannerRef = useRef<PlannerHandle>(null);
const [view, setPlannerView] = useState<PlannerView | null>(null);

<div className="flex items-center gap-2">
  {view && view.presets.length > 1 ? (
    <Segmented
      value={view.preset}
      onChange={(p) => plannerRef.current?.setPreset(p)}
      options={view.presets.map((p) => ({ value: p, label: p === "day" ? "Day" : "Weeks" }))}
    />
  ) : null}
  <Button disabled={view?.navLocked} onClick={() => plannerRef.current?.today()}>Today</Button>
  <Button aria-label="Back" onClick={() => plannerRef.current?.step(-1)}><ChevronLeft /></Button>
  <Button aria-label="On" onClick={() => plannerRef.current?.step(1)}><ChevronRight /></Button>
  <span>{view?.label ?? (view?.visible ? `Week ${view.visible.week}` : "")}</span>
</div>
```

The grid is the frame's ARIA grid (`row`, `rowheader`, `columnheader`,
`gridcell`): a row head names the person, a day column head the full date, the
focused empty day cell "person, date". Test ids: `planner` (`data-preset`),
`planner-frame`, `planner-row` (`data-row`), `planner-bar` (`data-id`,
`data-row`, `data-first`, `data-last`), `planner-card` (the same, `data-undated`), `planner-card-frame` and
`planner-card-actions` (`data-id`; only a card with `renderCardActions`),
`planner-day` (`data-day`, `data-today`, `data-focus`), `planner-day-cell` (in a range:
`data-day`, one per day of a row), `planner-cell` (`data-day`, `data-focus`),
`planner-focus-cell` (`data-day`, `data-focus-start` / `-end`; one per day of
the `focusRange` under each row),
`planner-group-toggle`, `planner-group-head-host` (with `renderGroupHead`),
`planner-empty-cell` (an empty Day cell's text), `planner-fold-all`, `planner-today`, `planner-toolbar`,
`planner-presets` (`planner-preset-weeks` / `-day`), `planner-day-prev` / `-next`
/ `-today` / `-label`, `planner-layout` (`data-unplaced-side`; with the column),
`planner-unplaced` (`data-folded`, `data-side`), `planner-unplaced-toggle`,
`planner-unplaced-count`, `planner-unplaced-dated` / `-undated`,
`planner-unplaced-list` (`unplaced.sections: false`), `planner-unplaced-head`
and `-head-host` (with `renderUnplacedHead`), `planner-unplaced-fold` (the
arrow at the head's end, `unplacedFoldButton: "end-on-hover"`; the column
carries `data-fold-button="end"`, and `data-fold-overlay` under `"end-overlay"`),
`planner-drag-card` (on `<body>`, a source's `preview`, a payload's card),
`planner-drop-cell` (`data-drop`, `data-pending`; the Week's day cell a payload is
over, the Day's `planner-day-cell` carries the same), `planner-drop-to-dialog`
(`handle.openDropTo`) and `planner-payload-menu`,
`planner-dock-handle` (`data-dragging`) and `planner-dock` (`data-folded`,
`data-mode`: `split`, `content` or `narrow`; with `dock`),
`planner-row-head-handle` (`data-dragging`; with `rowHeadResize`),
`planner-corner-host` (with `renderCorner`; `planner-frame` then carries `data-corner="host"`),
`planner` carries `data-narrow`, `data-dock` (with `dock`), `data-bar-edge` (`barEdge: "inside"`) and
`data-card-menu` (`cardMenuRoom: "title-line"`),
`planner-item-menu`, `planner-move-to`, `planner-move-to-dialog` (`-row`,
`-first`, `-last`, `-confirm`, `-cancel`, `-refused`); `planner-frame` carries
`data-label-days`, a Day's `planner-day-cell` `data-weekend` / `data-off` /
`data-today`. Tokens:
`--udc-planner-line-height`, `--udc-planner-shade` (a weekend's and a day
off's shade, in the Week and the Day, over the grounds below),
`--udc-planner-today`, `--udc-planner-focus-bg`, `--udc-planner-focus-border`,
`--udc-planner-bar-edge`, `--udc-planner-bar-bg`, `--udc-planner-bar-fg`,
`--udc-planner-bar-padding`, `--udc-planner-bar-gap` (above),
`--udc-planner-day-cell-bg` (the ground of every Day cell, one day or a range,
empty ones too; transparent), `--udc-planner-day-head-bg` (the Day's day heads,
not the corner; transparent), the frame's `--udc-frame-corner-bg` (the head's
corner; `--udc-frame-head-bg`),
`--udc-planner-unplaced-width` (16rem), `--udc-planner-day-column-width` (10rem,
a day column of a Day range at least), and from 0.21.0 `--udc-planner-padding`
(0.5rem), `--udc-planner-unplaced-bg` / `-border` / `-radius`,
`--udc-planner-unplaced-max-height` (12rem, narrow),
`--udc-planner-grid-min-height-narrow` (10rem) and
`--udc-planner-row-head-width-narrow` (6rem), `--udc-planner-bar-border`
(none), `--udc-planner-bar-radius`, `--udc-planner-bar-height` (100%),
`--udc-planner-week-shade` (the Week's; `--udc-planner-shade`),
`--udc-planner-group-head-bg` (transparent) and `--udc-planner-empty-cell-fg`
(`--muted-foreground`), and from O7 + O8 `--udc-planner-row-min-height`,
`--udc-planner-row-padding` (0) and its sides `--udc-planner-row-padding-top` /
`-bottom`, `--udc-planner-row-head-align` (`center`),
`--udc-planner-row-head-padding` (`0 0.75rem`), `--udc-planner-bar-inset`
(0.125rem), `--udc-planner-unplaced-head-height` (2.5rem),
`--udc-planner-unplaced-head-border` (`1px solid var(--border)`),
`--udc-planner-head-day-height` and `--udc-planner-day-column-min` (16rem),
and from P7 + P13 `--udc-planner-unplaced-fold-top` (centred),
`--udc-planner-card-padding`, `--udc-planner-card-menu-top` (0.25rem),
`--udc-planner-card-menu-room` (1.5rem), `--udc-planner-day-cell-padding`
(`0.375rem 0.5rem`), `--udc-planner-day-cell-gap` (0.375rem),
`--udc-planner-group-head-border` (none) and
`--udc-planner-group-toggle-icon-size` (0.875rem); the row heads' width is the frame's
`--udc-frame-row-head-width` (12rem). Not in the planner: hours inside a day,
links between bars, adding or renaming rows.

### Writing a renderer: the `RendererProps` contract

A host draws rows its own way (a message list, a timeline) by registering a
renderer of its own; `UdcDataView` hands its `component` the props below. They
are a **public contract**: from 0.4.0 none of them is renamed, removed or
retyped outside a major release, and a prop added later is optional, so a
renderer written today keeps compiling (the package's `npm run check:types`
compiles a host-written renderer against the published declarations and fails
when this table drifts).

| Prop                                 | Type                                       | What it is                                                                                                                        |
| ------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `collection`                         | `string`                                   | the collection's name                                                                                                             |
| `describe`                           | `DescribeResponse`                         | its schema, view and capabilities, soft-deleted fields already gone                                                               |
| `data`                               | `UdcCollectionResult`                      | the view's paged list (`rows`, `total`, `isLoading`, `error`, `hasNextPage`, `fetchNextPage`, …); loaded only when `paging: true` |
| `filter`                             | `FilterNode \| undefined`                  | everything that filters the rows, composed: the host's `filter`, search, chips, the filter tree, the chart window                 |
| `baseFilter`                         | `FilterNode \| undefined`                  | `filter` without the search, for a renderer that searches what it loaded                                                          |
| `unwindowedFilter`                   | `FilterNode \| undefined` (optional)       | `filter` without the chart window: what "of M" counts                                                                             |
| `chartWindow`                        | `ChartWindowState \| undefined` (optional) | the chart window when one applies (already in `filter`)                                                                           |
| `search`                             | `string`                                   | the search box as typed (for highlighting)                                                                                        |
| `listSearch`                         | `string \| undefined` (optional)           | the text to send as `search` with every list, when the source answers search itself ([Search](#search-answered-by-the-source))    |
| `sort`, `onSort(field, multi)`       | `SortKey[]`, function                      | the sort and the header click that cycles it                                                                                      |
| `mode`, `page`, `limit`, `onPage(n)` | `"pages" \| "infinite"`, numbers, function | the paging mode, the 1-based page, the page size, go to a page                                                                    |
| `filtered`, `onClearFilters()`       | `boolean`, function                        | did the user filter (the host's `filter` does not count), and "clear filters" for the empty state                                 |
| `resetKey`                           | `string`                                   | changes whenever the rows mean something else (in pages mode, another page too): scroll back to the top on it                     |
| `onCount(count \| null)`             | function                                   | a renderer with `paging: false` reports what the toolbar's "Showing N of M" says (`RendererCount`)                                |
| `onSchemaAction`                     | function (optional)                        | set when the schema may be edited and the renderer has `editMode`                                                                 |
| `folder`                             | `FolderNav \| undefined` (optional)        | set when the view has `folder_options`                                                                                            |
| `onRowActivate(row)`                 | function (optional)                        | Enter or a plain click on a row ([Row activation and keyboard](#row-activation-and-keyboard)); set only when the host passed one  |
| `activeRowId`                        | `string \| null` (optional)                | the row to draw as active; set whenever activation is on (the view keeps it when the host does not)                               |
| `onActiveRowChange(row \| null)`     | function (optional)                        | report the active row moving (keys, a click on another row); set whenever activation is on                                        |
| `selection`                          | `RowSelection` (optional)                  | the row selection ([Selection and bulk actions](#selection-and-bulk-actions)); set while the view selects and the renderer pages  |
| `selectVisibility`                   | `"always" \| "hover"` (optional)           | M9: when the table draws its checkboxes ([The host holds the selection](#the-host-holds-the-selection)); passed only when the host set it |
| `selectionLabels`                    | `RowSelectionLabels` (optional)            | M9: the checkboxes' accessible names (`all`, `row(row)`); passed only when the host set it                                        |
| `rowActions`                         | `RowActions` (optional)                    | the actions of each row ([Row actions](#row-actions)); set when the view declares `row_action_defs` or `row_actions`              |
| `calendar`                           | `CalendarHostOptions` (optional)           | the host's calendar functions ([The calendar's host](#the-calendars-host-beforechange-and-series)); passed only when the host set `UdcDataView calendar` |
| `kanban`                             | `KanbanHostOptions` (optional)             | the host's kanban functions ([The kanban's host](#the-kanbans-host-beforemove-candrop-oncardopen)); passed only when the host set `UdcDataView kanban` |
| `kanbanLanes`                        | `KanbanLanesProp` (optional)               | the web kanban's lanes as the host sets them ([Kanban lanes](#kanban-lanes-swimlanes)); passed only when the host set `UdcDataView kanbanLanes` |
| `virtualize`                         | `TableVirtualizeProp` (optional)           | the table's long-list windowing ([Long lists](#long-lists)); passed only when the host set `UdcDataView virtualize`               |

The three activation props are absent unless the host turned activation on;
`useRowActivation` of `@jsudc/react/headless` does everything they describe
(see [Row activation and keyboard](#row-activation-and-keyboard)). How one
column's cells are drawn is not a renderer's business: see
[Custom cells](#custom-cells).

A renderer with `paging: true` draws `data` and needs nothing else; one with
`paging: false` loads its own rows with `filter` and `listSearch` (the hooks
of `@jsudc/react/headless`, e.g. `useUdcAllRows({ filter, search: listSearch })`)
and reports `onCount`. A message
list of a mail client:

```tsx
import { createRendererRegistry, type RendererDefinition, type RendererProps } from "@jsudc/react";
import { tableRenderer } from "@jsudc/react/table";
import { Inbox } from "lucide-react";

function MessageList({ data, filtered, onClearFilters, mode, page, limit, onPage }: RendererProps) {
  if (data.isLoading) return <p>Loading…</p>;
  if (data.rows.length === 0) {
    return filtered ? <button onClick={onClearFilters}>Clear filters</button> : <p>No messages</p>;
  }
  return (
    <div>
      <ul>
        {data.rows.map((row) => (
          <li key={row.__meta.id}>
            <b>{String(row.subject)}</b> · {String(row.from)}
          </li>
        ))}
      </ul>
      {mode === "infinite" && data.hasNextPage ? (
        <button onClick={data.fetchNextPage}>More</button>
      ) : null}
      {mode === "pages" && data.total !== null && page * limit < data.total ? (
        <button onClick={() => onPage(page + 1)}>Next</button>
      ) : null}
    </div>
  );
}

export const messageList: RendererDefinition = {
  name: "messages", // the name a view lists in available_renderers
  component: MessageList,
  icon: Inbox,
  labelKey: "TAB_MESSAGES", // APP.TAB_MESSAGES, through `messages` of UdcI18nProvider
  paging: true, // reads `data`: the list loads, the paging toggle shows
  editMode: false,
};

const renderers = createRendererRegistry(tableRenderer, messageList);
```

## Scroll frame

`@jsudc/react/planner` (J8a) draws a head and panels of rows over columns of
equal width, all on **one sideways scroll**: a planner's days across, its people
down, its teams as panels. It knows nothing of a collection, a renderer or
dates (it imports no data layer; a test walks its imports): you put your own
rows and bars in it. The [planner renderer](#planner) (J8b) draws a collection into it; the
subpath carries both (a bundler keeps only what is imported).

```tsx
import {
  ScrollFrame, ScrollFrameCell, ScrollFrameHeadCell, ScrollFrameHeadLine,
  ScrollFramePanel, ScrollFrameRow, type ScrollFrameHandle,
} from "@jsudc/react/planner";

const frame = useRef<ScrollFrameHandle>(null);

<ScrollFrame
  ref={frame}
  aria-label="Team plan"
  columns={112} columnWidth="3.5rem" rowHeadWidth="12rem"
  initialColumn={todayIndex - 2}     // where it opens, once per mount
  resetKey={period}                  // a change may move the strip; nothing else does
  corner={<span>People</span>}       // the sticky top-left cell
  head={<>
    <ScrollFrameHeadLine>{months.map((m) =>
      <ScrollFrameHeadCell key={m.key} column={m.start} span={m.days}>{m.label}</ScrollFrameHeadCell>)}
    </ScrollFrameHeadLine>
    <ScrollFrameHeadLine>{/* weeks */}</ScrollFrameHeadLine>
    <ScrollFrameHeadLine>{/* days, one cell each */}</ScrollFrameHeadLine>
  </>}
>
  {teams.map((t) => (
    <ScrollFramePanel key={t.id} head={t.name} folded={folded[t.id]}>
      {t.people.map((p) => (
        <ScrollFrameRow key={p.id} head={p.name}>
          {p.bars.map((b) => (
            <ScrollFrameCell key={b.id} column={b.start} span={b.days} line={b.line}>
              <Bar bar={b} />
            </ScrollFrameCell>
          ))}
        </ScrollFrameRow>
      ))}
    </ScrollFramePanel>
  ))}
</ScrollFrame>
```

**The scroll contract.** The head and every panel live in ONE scroll
container (the frame, `role="grid"`), so:

1. **One sideways position.** They are always at the same horizontal offset; a
   wheel, trackpad, touch, key or the scrollbar over any of them moves all.
2. **Same frame.** Nothing is synchronised, so no panel can trail another.
3. **Independent of when content comes.** Rows that arrive after the first
   render, an error then a retry (new elements), a panel that unfolds or
   appears, a change of `columns`: all inside the same container. The frame is
   as wide as `rowHeadWidth + columns × columnWidth` from the first render,
   whatever the rows.
4. **What stays in place.** Row heads and panel heads at the left, the head on
   top, the corner both ways; a head cell over several columns (a month, a
   week) keeps its label in view just right of the row heads while its columns
   pass (`stickyLabel`, on by default when `span > 1`). The frame is never
   wider than its parent and contains sideways overscroll: the page does not
   scroll sideways.
5. **A kept position.** Re-renders, folding and content changes do not move
   the strip; a change of `resetKey` moves it back to `initialColumn`.
6. **Where it opens.** `initialColumn` at the left edge (right after the row
   heads), once per mount; when the content cannot reach it yet it is applied
   as soon as it can, unless the user has scrolled, pressed or used a key.
7. **Panning.** A mouse press on an empty part of the grid (not a button, link,
   input, `role="button"`… or anything under `data-no-pan`) and a drag past
   4 px moves the strip sideways and down (`data-panning` on the frame while
   it does); the click that ends a pan is swallowed, a press without a move is
   a click. Touch scrolls natively. `pan={false}` turns it off.
8. **One scrollbar**, the frame's own, at its bottom.
9. **Edge auto-scroll** for a drag: `frame.current.edgeAutoScroll()` returns
   `{ update(clientX, clientY), stop(), active }`; its left zone starts after
   the row heads. `createEdgeAutoScroll(element, options)` is the same over any
   element (`zone` 48 px, `maxSpeed` 18 px a frame, `insetLeft`/`insetRight`,
   `restOnInset`: no sideways scroll over the left inset itself,
   `vertical`).
10. **Floating panels.** The head and each panel are separate rounded panels
    with a transparent gap. Each draws its ground under its rows and its border
    over them as layers kept in the visible part sideways; a panel's top
    corners belong to its head and its bottom corners to a strip as tall as the
    radius, so no row passes under a rounded corner.

**Row heads wider than their column** (R9). `rowHeadScroll` makes the corner and
every row head one region that scrolls sideways on its own, under the row heads'
width; the columns stay, and their scroll does not move it (panel heads are not
part of it). `cornerFixed` is drawn over the corner and does not scroll. The
scrollbar is drawn beside the frame, over it: its parent must be positioned
(`position: relative`). One position moves every head by a transform: with a
scroll container per head kept together by events, the one under the pointer
would run ahead of the others. The planner's "Row heads with columns" is this.

The frame needs a bounded height to scroll down under its head: a parent with
a height (a flex child with `min-height: 0`), or `height` (default `100%`).

**Parts.** `ScrollFrameHeadLine` (a `row`) holds `ScrollFrameHeadCell column
span` (`columnheader`); `ScrollFramePanel head folded` (`rowgroup`, its head a
`rowheader` spanning the row); `ScrollFrameRow head bodyProps` (`row`, its head
a `rowheader`, its body the columns' grid: `bodyProps` takes a click handler);
`ScrollFrameCell column span line` (`gridcell`): a row grows a line for each
line its cells use. Every part takes `className`, `style` and `data-*`. The
frame takes `aria-label` / `aria-labelledby`; it is focusable, so the arrow
keys scroll it (J8c adds a cell focus). Test ids: `scroll-frame`,
`scroll-frame-head`, `-corner`, `-head-line`, `-head-cell`, `-sticky-label`,
`-panel` (`data-folded`), `-panel-head`, `-row`, `-row-head`, `-row-body`,
`-cell`; with `rowHeadScroll` `-scrolled` (what moves in a head),
`-row-head-scrollbar`, `-row-head-thumb`.

**The handle** (`ref`): `scrollToColumn(column, { behavior })`, `position()`
(`{ left, top, column }`: the first column at the left edge), `element`,
`controller` (`subscribe(listener)`, at most once a frame, `subscribeLayout(listener)`
when the frame or its content has another size, and
`columnWidthPx()`), `edgeAutoScroll()`. `onPositionChange` is the same
subscription as a prop.

**Headless.** `@jsudc/react/headless` exports the controller without the
markup: `useScrollFrame({ columns, columnWidth, initialColumn, resetKey, pan })`
returns `{ ref, controller, scrollToColumn, position, edgeAutoScroll }`; put
`ref` on your own single scroll container (it is a ref callback: the listeners
follow the element's lifetime) and the head and panels inside it.
`useScrollFrameColumn(controller)` is the first visible column as state.
`ScrollFrameController` and `createEdgeAutoScroll` need no React.

**Tokens.** Unset, the defaults in brackets apply; `columnWidth`,
`rowHeadWidth`, `gap` and `radius` set the first four on the frame:
`--udc-frame-col-width` [3.5rem], `--udc-frame-row-head-width` [12rem],
`--udc-frame-row-height` [2.5rem, a line], `--udc-frame-gap` [0.5rem],
`--udc-frame-radius` [1.5 × `--radius`], `--udc-frame-panel-bg`
[`--surface`], `--udc-frame-head-bg` [the panel's], `--udc-frame-corner-bg`
[the head's: the corner apart from the day heads], `--udc-frame-panel-border`
[`--border`], `--udc-frame-line` [`--border` at 60 %], `--udc-frame-backdrop`
[transparent: set it to the page's ground to hide what scrolls up under the
head]. Light and dark follow the colour tokens. The classes
(`.udc-scroll-frame`, `-panel`, `-row-head`, `-row-body`, `-head-cell`, …)
are stable; the layout the contract rests on (overflow, sticky, z-order,
widths) is inline, so it holds with the scoped sheet too. Web only.

The example app's `/scroll-frame` is a demo with a head of three lines, three
panels and 40 people.

## Headless

`@jsudc/react/headless` is the data layer under the renderers, with no JSX, no
CSS and no renderer peer (a test walks its imports): a host on Material, Ant or
plain HTML builds its own renderer on it and gets the same queries, filters and
URL state.

- the client context and the hooks: `useUdcClient`, `useUdcDescribe`,
  `useUdcCollection`, `useUdcAllRows`, `useUdcFieldValues`, `useUdcMutate`,
  `useUdcSchema`, `udcKeys`,
  and the change feed's `useUdcChanges` (see [Live updates](#live-updates));
- the data view's state: `useDataViewState` (tab, search, chips, filter tree,
  sort, paging in the URL), `composeFilter`, the URL codecs of `urlState.ts`,
  `liveDescribe` / `liveSort`, the folder helpers;
- each renderer's model and state hook: `useKanbanBoard` and the drop planner,
  `useChartWindow` and the chart series model, `useCalendarUrl` and the
  calendar window model, the card, map and tree models (`planTreeDrop`,
  `TreeDropPlan`: the tree's names, prefixed), `useTreeExpand`;
- `applyTransforms`, `displayText`, `renderKind` and the cell formatters;
  the zone helpers and `useTimezone`; the host's clock (`UdcClockProvider`,
  `useUdcNow`, `useUdcClock`, see [Host clock](#host-clock));
- `useRowActivation` (the active row and the keys, see
  [Row activation and keyboard](#row-activation-and-keyboard)), `useRowSelection`
  and what runs a bulk action (`planBulkAction`, `bulkActionEligible`, see
  [Selection and bulk actions](#selection-and-bulk-actions)) and the cell
  registry (`createCellRegistry`, `UdcCellsProvider`, `useCellRegistry`, see
  [Custom cells](#custom-cells));
- the scroll frame's controller (`useScrollFrame`, `ScrollFrameController`,
  `createEdgeAutoScroll`, see [Scroll frame](#scroll-frame));
- the planner's pure half (see [Planner](#planner)): `plannerWindow` /
  `plannerWindowFilter` (the window ↔ filter), `monthRuns` / `weekRuns` /
  `isoWeek` (the head's runs of days), `plannerRowsOf` / `placeItems` /
  `plannerPanels` / `plannerFilledRows` (rows from a field or the host, groups,
  `hideEmptyRows`), `packBars` (bars on
  lines), `plannerPatch` / `draggedDays` / `plannerPlacePatch` (what a drop, a
  drop on the unplaced column or "Move to…" writes), `plannerDayWindow` /
  `dayCards` (the Day preset), `plannerDayRangeDays` / `windowCards` /
  `dayCardPlace` / `formatPlannerDayRange` / `PLANNER_DAY_RANGE_MAX` (the Day
  over a range), `plannerUndatedFilter` / `looseItemOf` (the
  column's undated list), `plannerNavMove` / `plannerCursorAt` (the grid's
  keys), and its host channel (`PlannerHostOptions`, `askPlannerChange`);
- the registry functions (`createRendererRegistry`, `resolveTab`) and the URL
  state adapters (`windowLocationAdapter`, `prefixUrlStateAdapter`,
  `createMemoryUrlStateAdapter`), so its hooks behave exactly as inside
  `UdcDataView`.

### Platform seams

For a host without a DOM (React Native: `@jsudc/react-native` builds on
headless), every place the headless layer assumed a browser can be replaced;
the browser stays the default, so a web host changes nothing. They are part of
headless like the rest of it (they were experimental until
`@jsudc/react-native` shipped):

- `setUdcStorage({ get, set })`: where preferences are kept (the paging mode,
  a tree's expanded nodes, the time zone, the theme, the locale). Synchronous;
  `localStorage` by default, `null` restores it. An optional `remove(key)` is
  used to forget a preference (the columns menu's "Reset to default"); without
  it the key gets an empty value, read as nothing stored.
- `defaultUrlStateAdapter`: without `window.location` the data view's URL
  state lives in memory instead of throwing; pass an adapter of your own
  (`UdcUrlStateProvider`, `createMemoryUrlStateAdapter`) for one per screen.
- `setUdcCanHover(false)`: a touch platform answers `useCanHover` itself, so
  the `hover` row actions display becomes `menu`.
- `RendererPropsBase`, `RendererEntryBase<P, I>`, `RendererDefinitionBase<P, I>`:
  the renderer contract without the DOM (`RendererProps` is `RendererPropsBase`
  plus `virtualize`) and with any icon type. Headless's registry functions are
  generic in both; `resolveTab` and `useDataViewState`'s `renderers` take any
  registry of names (`RendererNames`). The web-typed `RendererEntry`,
  `RendererDefinition` and `RendererRegistry` are on the package root.
- `useDataViewState(collection, view, { defaultRenderer })`: the tab a screen
  opens on when the parameters name none.
- `UDC_TONES` / `UdcTone`: the models answer tone names (`badgeTone`,
  `resolveRowColor`, `markerTone`), which a platform maps to its own colours;
  `airplaneGlyph` is the map's aeroplane as a path and a rotation. Series and
  accent colours stay token references (`var(--chart-7)`).
- `UdcProvider changes={{ fallbackPollMs: 15_000 }}`: while the change feed is
  not live (a `fetch` that cannot stream never makes it live), the lists of
  every collection with `capabilities.changes` refetch on that timer. Off by
  default.
- `@jsudc/react/i18n`: the provider, `useI18n`, `makeT`, `mergeMessages`,
  `schemaLabelTerms`, `tableSection`, `intlLocaleOf`, `LOCALES` and
  `TRANSLATIONS` without the rest of the root; `<html lang>` is not written
  where there is no `document`.

### Logic lifted out of the components

What the web components computed is in headless too, so a platform that draws
its own components (React Native) reuses it rather than copying it; the web
components import it back:

- `useDataViewModel(props)`: everything `UdcDataView` computes before it
  draws — describe and the live view, the state, the composed `filter` /
  `baseFilter` / `unwindowedFilter`, `listSearch`, the paged `data`, the count
  (`{ shown, total, pending, text }`), `resetKey`, `filtered` / `clearFilters`,
  the folder navigation, the selection, the row actions, the resolved `chrome`,
  the tabs and which are registered, `countMatches`. It takes the platform's
  `t`, `tMaybe`, `locale`, `intlLocale`, `hasIcon(name)`, `confirm` and
  `notify`; the schema editor is each platform's own (`schemaEditable`).
- `useActionExecutor`: runs a bulk action on a selection (ids, or a filter with
  `except_ids`) or a row action on a row, through the host's handler or the
  server, asking with `confirm(request) => Promise<boolean>` and reporting with
  `notify(notice)`; `useRowActions` is a renderer's `RowActions` over it.
- The filter builder: the draft model (`treeToDraft`, `draftToTree`,
  `opChoices`, `wrapInGroup`, `ungroup`, …), the words of a draft as tokens
  (`filterWordTokens`: field, operator, value, connective, parenthesis, NOT,
  each with its group), `opLabel`, `saysSomething`, `filterTextMessage`,
  `useFilterMatchCount`, `defaultChipLabel`.
- Cell editing (`editorKind`, `toEditorValue`, `fromEditorValue`, `sameValue`,
  `fieldProblem`), `pageWindow`, `sparkValues` / `sparkGeometry` /
  `headingDegrees`, `layoutColumnWidths` / `hiddenAtWidth` / `isFillWidth`,
  `ageText` / `ttlText`, `blobUrl`, `prefillFromFilter`, `presetLabel`,
  `busyMessage`, the tree's `withMoves`, the schema editor's `fieldForm`
  helpers.
- Lookups without JSX (`useLookupBatch`, `batchCovers`, `useLookupRows`,
  `useLookupLabels`, `filterHref`, `UdcLinks`) and icon names (`iconNameOf`:
  `lucide:<name>` → a name a platform maps to its own icon).

Neither `@jsudc/react/headless` nor `@jsudc/react/i18n` reaches `react-dom`,
`radix-ui`, `lucide-react` or a stylesheet, not even through a type import
(`test/entries.test.ts`), and those three are optional peers.

## URL state

The data view keeps what the user chose in the query string, so a link or a
reload opens the same view: the tab (`?tab=`), the search (`?q=`), the chips
and the filter tree, the sort, the paging mode and the page, the kanban board
(`?board=`; without it, the board an `eq` filter on the board field names, else
the first), the chart window (`?win=`, `?from=&to=`) and the calendar
(`?preset=&date=`). Filters, sort and windows **replace** the current history
entry; they are not a step the Back button walks through.

It reaches the address bar through a `UrlStateAdapter`:

```ts
interface UrlStateAdapter {
  get(): URLSearchParams;
  set(next: URLSearchParams, opts?: { replace?: boolean }): void;
  subscribe(listener: () => void): () => void; // back / forward
}
```

**Default: no router needed.** Without a provider the view uses
`windowLocationAdapter`: `window.location.search`, written with
`history.pushState` / `replaceState`, the path and the hash left alone, read
again on `popstate`. That is all a plain React page needs. Where there is no
`window.location` (React Native, a server render) the default is an in-memory
query string instead (`defaultUrlStateAdapter`).

**On react-router** (^7 or ^8), mount the adapter from the subpath inside your
router, around the views. It is the only module of the package that imports
react-router, and react-router is an optional peer for it:

```tsx
import { UdcReactRouterUrlState } from "@jsudc/react/react-router";

<BrowserRouter>
  <UdcReactRouterUrlState>
    <App />
  </UdcReactRouterUrlState>
</BrowserRouter>;
```

With a data router, put it in the root route's element. Use it whenever the
host navigates with react-router: the default adapter writes the History API
behind the router's back, so the router would not see the change.

**Any other router**: write the three calls and mount them with
`UdcUrlStateProvider`. `get` is called during render, so return the current
query string cheaply; `subscribe` only has to report changes the view did not
make itself, or none at all when a new adapter object is passed on every
location change (that re-renders the view's hooks too). Two sketches, to adapt
to your router's version. TanStack Router:

```tsx
import { UdcUrlStateProvider, type UrlStateAdapter } from "@jsudc/react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useMemo } from "react";

function TanStackUrlState({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const adapter = useMemo<UrlStateAdapter>(
    () => ({
      get: () => new URLSearchParams(router.state.location.searchStr),
      set: (next, opts) => {
        const qs = next.toString();
        router.history[opts?.replace ? "replace" : "push"](
          `${router.state.location.pathname}${qs ? `?${qs}` : ""}`,
        );
      },
      subscribe: () => () => {},
    }),
    // biome-ignore lint/correctness/useExhaustiveDependencies: a new adapter per query string
    [router, searchStr],
  );
  return <UdcUrlStateProvider adapter={adapter}>{children}</UdcUrlStateProvider>;
}
```

Next.js (App Router, a client component):

```tsx
"use client";
import { UdcUrlStateProvider, type UrlStateAdapter } from "@jsudc/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

export function NextUrlState({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const adapter = useMemo<UrlStateAdapter>(
    () => ({
      get: () => new URLSearchParams(search),
      set: (next, opts) => {
        const qs = next.toString();
        const url = `${pathname}${qs ? `?${qs}` : ""}`;
        if (opts?.replace) router.replace(url, { scroll: false });
        else router.push(url, { scroll: false });
      },
      subscribe: () => () => {},
    }),
    [router, pathname, search],
  );
  return <UdcUrlStateProvider adapter={adapter}>{children}</UdcUrlStateProvider>;
}
```

`useUrlSearchParams()` gives your own components the same
`[params, setParams]` pair the view uses, over whichever adapter is in effect;
a function passed to `setParams` receives the query string as it is now.

### Default sort

Without a `sort` in the URL state, a list goes out with the view's
`default_sort` (`view.yaml`, `@jsudc/core` 0.6.0), or the host's `defaultSort`
prop instead of it (`[]` turns the view's off):

```yaml
default_sort:
  - { field: received_at, dir: desc }
```

```tsx
<UdcDataView collection="mail_messages" defaultSort={[{ field: "received_at", dir: "desc" }]} />;
```

The very first `list` of a fresh page is already in that order, with any URL
adapter (the address bar, react-router, memory). The default is **not written
into the URL**: an absent `sort` means it, so a link stays short and a later
change of the default reaches old links. It is the `sort` renderers get
(`RendererProps.sort`), so the table's header shows it. A header click starts
from it (`received_at` desc → none → asc); "none" is written as an empty
`sort=`, so the default does not come back, and picking the default again
removes the parameter. While a search answered by the source
(`capabilities.search: "source"`) is typed and the user has picked no sort, the
default steps aside: the source answers best match first, and the default
returns when the box is cleared. A search composed into the filter (`contains`)
has no order of its own, so the default stays.

### Sortable headers

A table header is a sort button (`data-testid="sort-<field>"`) only when the
source sorts on its field. `describe.sortable.fields` (`@jsudc/server` 0.6.0)
lists those fields: a `postgres_table` field declared `sortable: false` is not
in it, and its header is drawn as plain text, as a `json` field's already was.
A sort naming such a field never goes out, whether it comes from the URL, an
old link or a `default_sort`, so it cannot turn the list into an error. A
server before 0.6.0 sends no `sortable`; every header then sorts, as before.

A view can also take the button off a column whose field the source does sort:

```yaml
columns:
  - { field: snippet, sortable: false }
```

`columnSortable(config, def, sourceSortable(describe))` answers the same
question for a renderer of your own.

The prop and the view key are read by `@jsudc/react` against a `@jsudc/core`
of 0.5.0 too (whose loose view parse keeps the key); an ill-formed
`default_sort` reads as none.

Two views on one page, or a view inside a host route with parameters of its
own: give each a prefix (`urlPrefix`) or keep its state in memory
(`urlState="memory"`), see [Embedding a view](#embedding-a-view).

## Embedding a view

`UdcDataView` can be one pane of a host's screen rather than a page: the
message list of a mail client between its folder list and its reading pane.
Every prop below is optional; without them the view is what it always was.

| Prop                         | What it does                                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filter`                     | a `FilterNode` of the host's (the open folder), ANDed into every list the view and its renderers load and counted in "of M"; not a chip or pill, not in the URL, not removed by "clear filters" |
| `chrome`                     | which parts of the frame are drawn: `"full"` (default), `"embedded"`, `"bare"` (a table in the page's flow, N12, 0.22.0; see [A table in the page's flow](#a-table-in-the-pages-flow-chromebare)), or flags |
| `pagingMode`                 | the paging mode to open in, instead of the view's `pagination`                                                                                                                                  |
| `pageSize`                   | the rows per page (`pages`) and per load (`infinite`), instead of the view's `page_size_default`; see [Page size](#embedding-a-view)                                                            |
| `pagesPageSize`              | the rows per page in `pages` mode only, over the view's `page_size_pages` and `pageSize`; infinite mode keeps `pageSize` / `page_size_default` (N6, 0.22.0); see [Page size](#embedding-a-view) |
| `height`, `maxRows`          | `"content"`: the view as tall as what it shows, for a list inside a page that scrolls as a whole; `maxRows` caps the table at that many rows, scrolling inside past them (N11, 0.22.0); see [Height](#height-a-list-as-tall-as-its-rows-heightcontent-maxrows). `"fit"`: as tall as what it shows, at most as tall as `"fill"` (O2, 0.23.0); see [`height="fit"`](#height-as-tall-as-its-rows-at-most-its-parent-heightfit) |
| `defaultSort`                | the order the rows come in until the user picks one, instead of the view's `default_sort` (`[]`: none); see [Default sort](#default-sort)                                                       |
| `toolbarStart`, `toolbarEnd` | the host's own controls at the start (before the search) and at the end (after the count) of the toolbar                                                                                        |
| `toolbarAfterSearch`         | the host's own controls right after the search box, before the chips and the Filter button (0.19.0); see [The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts) |
| `toolbarBeforePaging`        | the host's own controls in the toolbar after the count, before the "Table columns" menu and the paging toggle (L6, 0.20.0); see [The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts) |
| `onCount`                    | `({ total, loaded, filtered, unfiltered_total, mode }) => void`: the count of rows matching the search, chips, filters and the host's `filter`, also with `chrome.toolbar: false` (0.19.0; `filtered`, `unfiltered_total` L7; `mode` N6); see [The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts) |
| `countUnfiltered`            | `true`: while the list is filtered, one more count-only list without the user's filters, for "7 of 23 rows match" (`unfiltered_total`, `APP.SHOWING_MATCH`; L7); off by default |
| `renderCount`                | `(count) => ReactNode`: the host draws the row count, in the toolbar and in the table's and the cards' footer (L7, 0.20.0); see [The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts) |
| `searchDebounceMs`           | how long the search box waits after the last keystroke, over the view's `search.debounce_ms` (else 300); `0` searches on every keystroke (0.19.0) |
| `emptyState`                 | `({ filtered, clear }) => ReactNode`: the host's own empty state, drawn in place of the built-in one by every renderer (0.19.0); see [The empty state for a host](#the-empty-state-for-a-host-emptystate-and-filtered) |
| `filtered`                   | `true`: the host's own `filter` narrows the list, so the empty state says "nothing matches" (0.19.0); see [The empty state for a host](#the-empty-state-for-a-host-emptystate-and-filtered) |
| `urlPrefix`                  | a prefix for every parameter the view and its renderers read and write                                                                                                                          |
| `urlState`                   | `"url"` (default: the adapter in effect), `"memory"`, or any `UrlStateAdapter`                                                                                                                  |
| `filterMatchCount`           | `true`: the filter builder's footer says how many rows the draft would leave ("4 of 12 rows match"), asked (debounced) with the search, chips and host filter; off by default, each edit costs two counted requests |
| `calendar`                   | `{ beforeChange }`: asked before the calendar moves, resizes, edits or deletes an event; see [The calendar's host](#the-calendars-host-beforechange-and-series)                                    |
| `kanban`                     | `{ beforeMove, pendingMove, canDrop, onCardOpen, renderCardBody, cardMenu, … }`: asked before a card move is written, where the card waits meanwhile, which columns a dragged card may land in (or with a warning), the host's own card screen, the host's content inside a card, and a card's menu; see [The kanban's host](#the-kanbans-host-beforemove-candrop-oncardopen) |
| `kanbanLanes`                | `{ field, onFieldChange, lanes, emptyLabel, hideEmpty, cornerLabel, lanesNarrow, folded, onFoldedChange }`: the web kanban's lanes (swimlanes) as data; see [Kanban lanes](#kanban-lanes-swimlanes) |

**The host's filter** is what the host decides and the user does not: the
folder, the account, the project. The user still searches, picks chips and
builds filters on top of it; "Clear" and "Clear filters" remove theirs and
leave the host's; an empty folder shows "no rows", not "no rows match, clear
filters". It reaches every renderer through `filter` / `baseFilter` (see
[the contract](#writing-a-renderer-the-rendererprops-contract)), so the
kanban, the calendar, the tree, the map and the chart load the folder's rows
too. Change it and the view asks again; an equal object passed anew each
render asks nothing.

**Paging mode.** `pagingMode` wins over the view's `pagination`; with the
toggle on, `?mode=` and the choice remembered for the collection win over
both. A source that pages by cursor only (`capabilities.paging` given and
without `"offset"`, jsvola's `files` for one) cannot answer pages mode's
`page.offset`, so its view is infinite whatever any of these say: no
pages / infinite switch, and a host's `pagingMode="pages"` is ignored.

**Page size.** `pageSize` is how many rows a page holds in pages mode and how
many each load asks for in infinite mode; without it, the view's
`page_size_default` (else 50). The count ("1–200 of 1,234"), the pager, "more
than loaded" and "select the page" follow it, and every size has a cache
entry of its own (the list's query key carries `limit`), so switching back
draws the earlier size's rows at once. Change it on a mounted view and it goes
back to page 1 as a new filter does (`?p=` is dropped, the old page number is
never asked for at the new size); the active row stays. It is not written into
the URL: a host offering its users a choice (a mail client's "50 / 100 / 200
per page" setting) keeps that choice and passes it in.

```tsx
<UdcDataView collection="messages" pagingMode="pages" pageSize={settings.pageSize} />
```

**A page size for pages mode** (N6, 0.22.0). A design that shows 10 rows a
page in pages mode but loads 50 at a time in infinite mode passes
`pagesPageSize`, or says `page_size_pages` in the view. The size in force:

| Mode       | Rows                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------- |
| `pages`    | `pagesPageSize`, else the view's `page_size_pages`, else `pageSize`, else `page_size_default`, else 50 |
| `infinite` | `pageSize`, else `page_size_default`, else 50 (as before)                                    |

So `pageSize` alone keeps its meaning for both modes. A switch of mode lands
on page 1 and loads at the new mode's size; each size has its own cache entry,
so a page of 50 is never drawn as a page of 10, and the count ("Showing 1–10 of
1,234"), the pager and "select the page" follow the size in force. A new
`pagesPageSize` on a mounted view goes back to page 1, as a new `pageSize`
does. A source that pages by cursor only has no pages mode and never reads
either. The host that needs to know the mode (to word its own title, say)
reads it from what `onCount` and `renderCount` hear: `mode: "pages" |
"infinite"`, the mode the user is in, reported again when they switch.

```tsx
<UdcDataView collection="clients" pagesPageSize={10} />
```

**Chrome.** `chrome` is a preset or flags, `true` drawing the part; a flag
left out takes the preset's value:

| Flag           | `full` | `embedded` | `bare` | The part                                                                                                                                                |
| -------------- | :----: | :--------: | :----: | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`       | on     | off        | off    | the title and the description                                                                                                                           |
| `tabs`         | on     | off        | off    | the renderer tabs (with Doc or Source still on, the renderer in use stays as the way back)                                                              |
| `pagingToggle` | on     | off        | off    | the pages / infinite switch; without it the mode is `pagingMode`, else the view's `pagination`, never a choice stored by an earlier session or `?mode=` |
| `docTab`       | on     | off        | off    | the Doc pseudo-tab (the collection's README)                                                                                                            |
| `sourceTab`    | on     | off        | off    | the Source pseudo-tab (the source file)                                                                                                                 |
| `frame`        | on     | off        | off    | the card around toolbar and rows: border, rounding, shadow and the outer margins                                                                        |
| `toolbar` and its controls | on | on | off | the toolbar row (see the next table)                                                                                                                  |
| `bulkBar`      | on     | on         | off    | the bulk bar while rows are selected (M9, 0.21.0)                                                                                                       |
| `footer`       | on     | on         | off    | the renderer's footer (N12, 0.22.0): the pager of `pages` mode, Infinite's "All N rows loaded" / "Loading more…"                                        |

**The footer** (N12, 0.22.0) is a flag of its own: `chrome={{ footer: false }}`
drops the pager and Infinite's last line in the table and the cards, in any
preset, for a host that draws its own. Where Infinite's line stands is
`footerPlacement` (O2, 0.23.0, see below): inside the list, pinned under it, or (P1, 0.24.0) right under the last row. Infinite still loads as the list
scrolls; in `pages` mode the page is then the host's to change (`?p=`, or a
pager of its own). `onCount` still hears `total` and `loaded`.

**The bulk bar** (M9, 0.21.0) is a switch of its own, on in `full` and `embedded`:
`chrome={{ bulkBar: false }}` draws no bulk bar whatever is selected, and the
view's `bulk_actions` are then the host's to offer, from the ids it hears
(see [The host holds the selection](#the-host-holds-the-selection)).

`chrome="embedded"` leaves the toolbar and the rows only;
`chrome={{ preset: "embedded", tabs: true }}` adds the tabs back. The parts
keep their [stable classes](#stable-classes); `data-testid="data-view-frame"`
carries `data-framed`.

The toolbar is not part of the frame: its flags are on in `full` and
`embedded`, so `"embedded"` keeps it (`"bare"` does not). A host whose screen has a toolbar of its own turns it
off:

| Flag            | The part                                                                                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toolbar`       | the toolbar row as a whole; `false` leaves no toolbar element, with every control below, the renderer's own controls, the live indicator, the chart window control and `toolbarStart` / `toolbarEnd` |
| `search`        | the search box (when the view has `search`)                                                                                                                                                          |
| `chips`         | the filter chips (when the view has `filters`)                                                                                                                                                       |
| `filterBuilder` | the "Filter" button that opens the filter builder                                                                                                                                                    |
| `freshness`     | "Updated …" and the stale pill                                                                                                                                                                       |
| `count`         | the row count                                                                                                                                                                                        |

`chrome={{ preset: "embedded", toolbar: false }}` draws the rows alone. The
filter pills and the bulk bar are rows of their own, not the toolbar: they
still show when there is a filter or a selection. What the toolbar showed is
in the renderer's `data` (`rows.length`, `total`, `isFetching`, `fetchedAt`),
for a renderer of the host's to lift into the host's own toolbar. A filter,
search or chip in the URL still applies with its control off.

**Where the toolbar, the paging toggle and the footer stand.** Three more flags move a part
rather than draw it. Left out, either preset keeps the markup and classes of
earlier releases:

| Flag                    | Values                                     | The move                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `toolbarPlacement`      | `"inside"` (default) \| `"outside"`        | `outside`: the toolbar is a row of its own on the page, the sibling before `data-view-frame`, with no border, background or bottom line; its side inset is the frame's (`mx-6` when framed, none with `frame: false`) and it stands `var(--udc-data-view-toolbar-gap, 0.5rem)` (8 px) above the next row. The frame then holds only the renderer (header row, rows, footer / pager). The filter pills, the folder bar and the bulk bar become rows of their own between the toolbar and the frame, each a small bordered card. |
| `pagingTogglePlacement` | `"above"` (default) \| `"toolbar"`         | `toolbar`: the pages / infinite toggle is drawn in the toolbar, after the row count and before `toolbarEnd`. Nothing is drawn for it above: when that row then has no title and no tabs it is not rendered at all. `pagingToggle: false` still removes the toggle; with `toolbar: false` no toggle is drawn anywhere (it does not fall back to the row above).                                                                                  |
| `pagingToggleIcons`     | `{ pages?: ReactNode; infinite?: ReactNode }` | P9, 0.24.0. The toggle's icons, each before its label. A key left out keeps today's (`Rows3` for Pages, `Infinity` for Infinite); `null` draws the label alone. `chrome={{ pagingToggleIcons: { pages: <Table /> } }}` gives Pages lucide's `Table`. Wherever the toggle stands; the web view only (a native view accepts and ignores it). |
| `footerPlacement`       | `"inline"` (default) \| `"pinned"` \| `"after-rows"` | O2, 0.23.0. `pinned`: Infinite's last line ("All N rows loaded", "Loading more…", the host's `renderCount`) is a bar under the scroller, where the pager of `pages` mode stands, with the pager's box: its top line, its ground (`bg-surface`) and its 2.75 rem row. The rows scroll above it and it is in view without scrolling. While a next page is still to come and none is loading the bar is **empty at its height**, so it never jumps. The table and the cards; the sentinel that loads the next page stays in the scroller. `inline`: the last thing inside the scroller, seen at the end of the list, as in 0.22. Either way the line is `[data-testid="infinite-footer"][data-part="infinite-footer"]` with `data-placement="inline" \| "pinned" \| "after-rows"`. `footer: false` still draws neither. P1, 0.24.0: `after-rows`, the footer follows the rows (see below). |

```tsx
// One toolbar row on the page, a bordered card under it with only the table:
<UdcDataView
  collection="teams"
  chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}
/>
```

The two are independent: `pagingTogglePlacement: "toolbar"` works in an inside
toolbar too. Every `data-testid` stays the same, so a test that finds
`toolbar`, `paging-toggle` or `filter-pills` by id finds them wherever they
stand. They work for every renderer (a kanban board's columns sit in the frame
under the toolbar), with `chrome="embedded"` plus `frame: true` in a split
view, and on the Doc / Source page, where the toolbar is hidden as before.
`@jsudc/react-native` resolves both through the shared `resolveChrome` and
ignores them.

**The footer that follows the rows** (P1, 0.24.0). `footerPlacement: "after-rows"`
is for a list in a pane of a set height (`height="fill"`, the default) that keeps
its card to the pane's foot whatever the row count: while the rows are fewer than
the frame holds, the footer stands **right under the last row** and the frame
keeps its full height, its border and ground running on to the bottom, empty
under the bar. Once the rows fill the frame it is exactly `"pinned"`: the rows
scroll above the bar at the frame's foot. It holds for Infinite's line (drawn as
the pinned bar: top line, ground, 2.75 rem, `data-placement="after-rows"`) and for
the pager of `pages` mode, in the table and the cards. Under `height="fit"` and
`"content"` it is `"pinned"` (the card already ends under the rows there).

For Pages, `chrome.pager.afterRows: "center"` stands the pager in the middle of
the room left between the last row and the frame's foot, at its own height and
with its own tokens; `"top"` (default) keeps it right under the rows. Under any
other placement it changes nothing.

```tsx
<div className="flex h-[734px] flex-col">
  <UdcDataView
    collection="clients"
    chrome={{ footerPlacement: "after-rows", pager: { afterRows: "center" } }}
  />
</div>
```

The room under the bar (and above the pager when centred) is an empty
`[data-part="footer-room"]` element with `data-edge="below" | "above"`, no
ground of its own; with no footer drawn (no rows yet, the empty state, an error,
`footer: false`) there is none and the scroller fills the frame as under
`"fill"`. React Native accepts and ignores both.

### A table in the page's flow (`chrome="bare"`)

A record page shows a collection's rows as a plain table between its own
blocks: a location's "Devices at the location" (8 columns, a handful of rows, a
row opens the device), its "Latest tickets" (the newest 10). `chrome="bare"`
(N12, 0.22.0; also `chrome={{ preset: "bare", … }}`) draws that, with the
view's columns, cells and colours, so the host does not rebuild the table over
`useUdcCollection`:

```tsx
<div className="overflow-y-auto">
  <LocationDetails location={location} />
  <h2>Devices at the location</h2>
  <UdcDataView
    collection="devices"
    filter={{ field: "location_id", op: "eq", value: location.id }}
    chrome="bare"
    urlState="memory"
    onRowActivate={(row) => navigate(`/devices/${row.__meta.id}`)}
  />
  <h2>Latest tickets</h2>
  <UdcDataView
    collection="tickets"
    filter={{ field: "location_id", op: "eq", value: location.id }}
    chrome="bare"
    urlState="memory"
    defaultSort={[{ field: "created_at", dir: "desc" }]}
    pageSize={10}
  />
</div>
```

| | `chrome="bare"` |
| --- | --- |
| around the rows | nothing: everything `embedded` switches off, plus the toolbar, the bulk bar and the footer (no pager, no "All N rows loaded" / "Showing…" line). A flag the host sets comes back: `{ preset: "bare", footer: true }` |
| height | as tall as its rows whatever `height` / `maxRows` say (`height="content"` with no `maxRows`): no inner vertical scroller, the page scrolls as a whole. The header row is a plain first row (not sticky). A table wider than its box scrolls sideways inside it (`overflow-x: auto`): a wide table on a phone never widens the page |
| rows | one request of `pageSize`, else the view's `page_size_default`, in the view's default sort (or `defaultSort`) and the host's `filter`; never a second (Infinite mode with no sentinel; `pagingMode` and `pagesPageSize` are not read). More rows in the source than loaded draws nothing; `onCount` hears `total` and `loaded`, for the host's own "Show all 23" |
| unchanged | the view's `columns` (`hide_below`, formats, `color` / `bg`, `cell_color`), the host's cell registry, `onRowActivate` and `row_link`, row actions, column resize as the view says, live updates, the empty / loading / error states at their natural height |
| selection | off by default, and no bulk bar: `{ preset: "bare", bulkBar: true }` brings the view's selection and its bar back; `selectable` draws the checkboxes without the bar |
| the columns menu | no toolbar to stand in; a `<UdcColumnsMenu columns={…} />` the host places with `onTableColumns` still works |

The table is the target. With the cards tab the cards flow in the page without
the frame parts or a footer; the kanban, calendar, planner, map, chart and tree
get the `--udc-data-view-fill-height` box of `height="content"`, without the
frame parts. The table's scroller carries `data-flow="page"`.
`@jsudc/react-native` accepts the preset and treats it as `embedded` with no
toolbar.

### Height: a list as tall as its rows (`height="content"`, `maxRows`)

By default (`height="fill"`) the view fills its parent — a flex column or a box
of a set height — and its rows scroll inside. A record page that scrolls as a
whole (a client's page with its Locations as a full list: search, Filter,
Pages · Infinite) wants the opposite: the list as tall as the rows it shows, at
most N, and the page's next block right under it. `height="content"` (N11,
0.22.0) does that; `maxRows` caps it.

```tsx
<div className="overflow-y-auto">
  <ClientDetails client={client} />
  <UdcDataView
    collection="locations"
    filter={{ field: "client_id", op: "eq", value: client.id }}
    chrome={{ header: false, pagingTogglePlacement: "toolbar" }}
    height="content"
    maxRows={10}
  />
  <ClientNotes client={client} />
</div>
```

With `"content"` the view takes no height from its parent. Top to bottom: the
header, tabs, toolbar, filter pills and bulk bar at their natural height (a
toolbar that wraps on a phone simply makes the view taller), then the table's
header row, its rows and its footer (the pager, or Infinite's "All N rows
loaded"). Nothing is clipped and there is no blank space under the last row.

| | `maxRows={10}` | no `maxRows` |
| --- | --- | --- |
| up to 10 rows | the scroller is as tall as its rows, no inner scroll | every row in the page's flow |
| more rows | the scroller is 10 rows tall (`max-height`: the header row plus 10 rows as drawn, so density, `row_height` and a host's row-height tokens count) and scrolls inside; sideways scroll stays in it | every loaded row in the page's flow; the header row is a plain first row (not sticky) and the scroller scrolls sideways only (`overflow-y: hidden`, `data-flow="page"`, N12) |
| the row window (`virtualize`) | works as under `"fill"`, against the 10-row box | **off**: there is no inner viewport to window against |
| Infinite | loads more on the sentinel at the end of the box | loads more as the page scrolls (the viewport is the sentinel's root) |

Without `maxRows` every loaded row is mounted, so keep such a list short: past
the row window's threshold (200 rows, see [Long lists](#long-lists)) give it a
`maxRows`. `maxRows` is a whole number of at least 1 (`0` and negatives clamp
to 1, `7.5` to 7); it is read only with `height="content"`.

The empty, loading and error states stand at their own height. While the first
page loads, the skeleton is `min(maxRows, page size, 12)` rows, so the view does
not jump when the rows arrive.

**Other renderers.** The cards flow at their natural height too (no inner
scroll, Infinite loads as the page scrolls; `maxRows` does not apply). The
kanban, calendar, planner, map, chart and tree, and the Doc / Source pages,
need a height: under `"content"` the frame gives them a box of
`--udc-data-view-fill-height` (default `30rem`, 480 px) and they fill it as
under `"fill"`, so they never collapse to 0 px. A renderer of your own says it
draws at its own height with `contentHeight: true` on its entry; it then
receives `height: "content"` and `maxRows` in its props (see [the
contract](#writing-a-renderer-the-rendererprops-contract)).

`height` left out draws exactly the 0.21 layout. The root carries
`data-height="fill" | "content" | "fit"`; the table's scroller `data-max-rows`.
`@jsudc/react-native` accepts both props and ignores them (a native list
scrolls itself). The arithmetic is in headless: `resolveMaxRows`,
`contentMaxHeight`, `contentSkeletonRows`.

### Height: as tall as its rows, at most its parent (`height="fit"`)

`"fill"` gives a short list its parent's whole height: ten rows in a 734 px
pane leave the card empty between the last row and the pager. `"content"`
takes no height from the parent at all, so a long list grows the page.
`height="fit"` (O2, 0.23.0) is in between: the view is as tall as what it shows
and **at most** as tall as `"fill"` would make it.

```tsx
<div className="flex h-[734px] flex-col">
  <UdcDataView
    collection="clients"
    chrome={{ header: false, footerPlacement: "pinned" }}
    height="fit"
  />
</div>
```

| | `height="fit"` |
| --- | --- |
| few rows | the card ends under its footer (the pager, Infinite's line or its pinned bar): no blank space inside it; the parent's rest is the parent's |
| many rows | as `"fill"`: the frame fills the parent, the rows scroll inside, the pager (or the pinned bar) at the bottom |
| the row window, Infinite | as `"fill"`: the scroller scrolls, the row window and the sentinel work inside it |
| `maxRows` | ignored (it is `"content"`'s) |
| other tabs | the table and the cards fit; the kanban, calendar, planner, map, chart, tree and the Doc / Source pages keep `"fill"` |

The parent is the one `"fill"` needs: a flex column or a box of a set height.
The view, its frame, the renderer and its scroller take their content's height
as their basis and shrink to the parent's (`flex: 0 1 auto; min-height: 0`; the
view also `max-height: 100%`). The root carries `data-height="fit"`, as does the
table's and the cards' root; a renderer of your own with `contentHeight: true`
receives `height: "fit"`. React Native accepts it and ignores it.

### The pager: `chrome.pager`

Since 0.22.0 the pager of `pages` mode (`data-testid="pager"`, `nav.udc-pager`)
takes one object of options, `chrome.pager` (`UdcPagerOptions`), so an app keeps
one `chrome` for every list. Every option left out keeps the 0.21 pager, in
either preset:

| Option      | Values                                       | What it changes                                                                                                                                                                                                                                                                 |
| ----------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `current`   | `"filled"` (default) \| `"outline"`          | The current page number. `filled`: the primary colour, as in 0.21. `outline`: the kit's outline `Button`, the other numbers ghost buttons. Either way the current page keeps `aria-current="page"` and takes no click (`aria-disabled`, no hover change; not `disabled`, so it stays in the reading order). |
| `ends`      | `boolean` (default `true`)                   | `false`: no First / Last buttons (`pager-first`, `pager-last`).                                                                                                                                                                                                                 |
| `navLabels` | `boolean` (default `false`)                  | `true`: "‹ Previous" and "Next ›" — the chevron and its word (`APP.PAGE_PREV_SHORT` / `APP.PAGE_NEXT_SHORT`, in `data-part="pager-nav-label"`), no tooltip; the accessible name stays `APP.PAGE_PREV` / `APP.PAGE_NEXT`. Disabled on the first / last page as before.                                       |
| `perPage`   | `boolean` (default `true`)                   | `false`: neither the "·" nor "N per page" after the range, also after a host's `renderCount`.                                                                                                                                                                                  |
| `status`    | `boolean` (default `true`)                   | `false`: no "Page N of M" (`pager-status`); the page numbers then stand at the right, the range at the left.                                                                                                                                                                   |
| `window`    | `{ all?: number; radius?: number }`          | The page numbers shown. `all` (default 0): every page while there are at most that many. Otherwise the first and last page, `radius` (default 1) pages either side of the current one, and a gap of exactly one page shows that page rather than an ellipsis.                    |
| `compactBelow` | `string \| number \| false` (default `"40rem"`) | Below this width of the pager's own box it is compact (see below). A number is px, a string `"<n>px"` or `"<n>rem"`; `false` or `0`: never compact. |
| `afterRows` | `"top"` (default) \| `"center"` | P1, 0.24.0. Under `footerPlacement: "after-rows"` and `height="fill"`: the pager right under the last row, or in the middle of the room between it and the frame's foot. No room once the rows fill the frame; ignored under any other placement. |

```tsx
// "31–40 of 78    ‹ Previous 1 2 3 4 5 … 8 Next ›"
const LIST_CHROME: UdcDataViewChrome = {
  pager: {
    current: "outline",
    ends: false,
    navLabels: true,
    perPage: false,
    status: false,
    window: { all: 7 },
  },
};
<UdcDataView collection="tickets" pagingMode="pages" chrome={LIST_CHROME} />;
```

Every number, Previous / Next and First / Last is the kit's `Button` at 28 px
(`size="sm"` / `"icon-sm"`, the size 0.21 drew); a gap is lucide's `Ellipsis`
(`aria-hidden`) in a 28 px box (`data-part="pager-gap"`). The test ids are
those of 0.21: `pager`, `pager-first`, `pager-prev`, `pager-next`,
`pager-last`, `pager-page-N`, `pager-status`. Outside a data view `Pager`
takes the same object as its `options` prop. `pageWindow(page, pages,
radius | { all, radius })` is the window's arithmetic (also in
`@jsudc/react/headless`); the old `(page, pages, radius)` call is unchanged.

**On a narrow box** (0.22.0). The pager measures its own width (a
`ResizeObserver` on the `nav`, so a list in a narrow pane behaves like one on a
phone) and below `compactBelow` (default `40rem`, 640 px) it is compact, marked
`data-compact` on the `nav`: the footer wraps, the range (and "· N per page")
on the first line and the pages on the second (`gap: 0.5rem 1rem`,
`padding-block: 0.5rem`, at least the 2.75rem of one row); Previous / Next are
the chevron alone, the word in their tooltip and accessible name, whatever
`navLabels` says; First / Last and "Page N of M" are left out (the first and
the last page are numbers in the window anyway); and the window is the first
page, the last and the current page's neighbours, whatever `window.all` says
("31–40 of 78" over "‹ 1 2 3 4 5 … 8 ›"; a gap of one page still shows that
page, a number being as wide as the ellipsis). At or above `compactBelow`
nothing changes, except that the row now wraps rather than run off the edge
when a long range, the pages and the status do not fit (one row of 2.75rem
otherwise, as before).
`@jsudc/react-native` honours `window`, `ends` and `status`, has no "per page"
to hide, and accepts and ignores `current` and `navLabels`.

Its colours and measures — the text, the chevrons, the gaps, the current page's
line, shadow and corners, the bar's height and padding — are tokens: see
[Pager and footer tokens](#pager-and-footer-tokens).

### The toolbar for a host: onCount, a slot after the search, stable parts

Since 0.19.0 a host that builds its screen around the view gets four more
handles on the toolbar. Left out, each keeps the 0.18.0 look and behaviour; the
only change to the DOM is the `data-part` attributes below.

**`onCount`, the count for the host.** `onCount={({ total, loaded }) => …}` is
called with the count of rows that match the search, the chips, the filter
builder and the host's `filter`: once when it first settles, and again
whenever it changes (a search, a chip, a new host `filter`, another page). It
is called with `chrome.toolbar: false` and `chrome.count: false` too, so a host
that draws its own title can say "Support (71)":

- `total` is every matching row; `null` when the source does not count
  (`capabilities.total_count: false`, every list answers `total: null`).
- `loaded` is how many of them the view has: the page in `pages` mode,
  everything loaded so far in `infinite` mode. With `total: null` it is the
  only number there is.
- It is never called while a new count is on its way: not before the first
  page answers, and not while the previous filter's rows still stand in for
  the new one's. So it never repeats the old number under the new filter, and
  a change that leaves both numbers as they were calls nothing.
- On a renderer that loads its own rows (tree, map, chart, kanban, calendar,
  planner) it reports what that renderer counts, as the toolbar's count does.
  On the Doc and Source pages it is not called.

It is not `RendererProps.onCount`: that one is the channel a renderer without
paging reports *to the view* through. The headless model names the two apart:
`useDataViewModel(...).onRendererCount` is the renderer's (its old name
`onCount` stays as a deprecated alias), and the `onCount` you pass in is the
host's.

**`toolbarAfterSearch`, a slot after the search.** Content right after the
search box and before the chips and the Filter button ("Mine only", a saved
search picker), in a wrapper `data-testid="toolbar-after-search"`. Not drawn
when the prop is left out, nor with `chrome.toolbar: false`.

**`toolbarBeforePaging`, a slot before the paging toggle** (L6, 0.20.0). Content in
the toolbar's info group after the row count and before the "Table columns"
menu and the paging toggle ("Overview"), in a wrapper
`data-testid="toolbar-before-paging"`, `data-part="toolbar-before-paging"`.
Where both controls show it stands before the columns menu; with the toggle
above the view (`chrome.pagingTogglePlacement: "above"`) or absent it still
stands after the count. Not drawn when the prop is left out, nor with
`chrome.toolbar: false`.

**The count with the unfiltered total** (L7, 0.20.0). `onCount` hears two more fields,
and `renderCount` draws them (and, since 0.22.0, `mode`: `"pages"` or
`"infinite"`, the paging mode in force, heard again on a switch; N6):

- `filtered`: the list is narrowed, by the user's search, chips or filter tree,
  or because the host said so (`filtered`, J9).
- `unfiltered_total`: the rows there are without the user's search, chips and
  filter tree, for "7 of 23 rows match". Asked only with `countUnfiltered` and
  while `filtered` is true: one more count-only list (`page.limit: 1`) that
  keeps the host's `filter`, the open folder and the chart window and leaves
  the user's filters out. It is cached by the query client under the
  collection's lists, so a mutation and the change feed refresh it with them,
  and a new search reuses it. `null` while it loads, when the source does not
  count (`total_count: false`; nothing is asked then) and without the opt-in.
  When the host's `filtered` flag is the only filter, it is the list's own
  `total` and nothing more is asked.

With `countUnfiltered` and a known `unfiltered_total` the built-in count reads
`APP.SHOWING_MATCH` ("{shown} of {total} rows match", `shown` being the
matching rows); otherwise the `APP.SHOWING*` text as before. `onCount` waits
for the unfiltered total, so it is called once with both numbers, not before
and after it.

**`renderCount`, the count drawn by the host** (L7, 0.20.0). `renderCount={(count) => …}`
hears what `onCount` hears and replaces the built-in count text wherever the
view draws one: the toolbar's count (inside `data-testid="row-count"`, which
keeps its `data-total` / `data-shown`), the pager's range in `pages` mode
("1–50 of 1,234" becomes the host's node, "50 per page" stays) and the
infinite list's "All N rows loaded" in the table and the cards. The skeleton
while the first count is on its way stays the view's. A renderer of the host's
draws the same node in its own footer through `useDataViewCountNode()`
(`undefined` without `renderCount`).

```tsx
<UdcDataView
  collection="clients"
  countUnfiltered
  toolbarBeforePaging={<Button size="sm" variant="outline">Overview</Button>}
  renderCount={({ total, filtered, unfiltered_total }) =>
    filtered && unfiltered_total !== null
      ? `${total} of ${unfiltered_total} clients`
      : `${total ?? "…"} clients`
  }
/>
```

**Stable parts.** The toolbar row already wraps on a narrow pane, so there is
no wrap flag; what a host's stylesheet needs is a selector that does not
change with the utilities. Every group of the toolbar carries a `data-part`,
listed beside [the kanban's (K4)](#the-kanbans-host-beforemove-candrop-oncardopen)
as stable: renamed only with a note in the changelog.

| Selector | What it is |
| --- | --- |
| `[data-part="toolbar"]` | the toolbar row (`data-testid="toolbar"`, class `udc-toolbar`) |
| `[data-part="toolbar-start"]` | `toolbarStart`'s wrapper (not drawn without it) |
| `[data-part="toolbar-search"]` | the search box's wrapper (class `udc-search`; not drawn without the view's `search` or with `chrome.search: false`) |
| `[data-part="toolbar-after-search"]` | `toolbarAfterSearch`'s wrapper (not drawn without it) |
| `[data-part="toolbar-filters"]` | the chips and the Filter button (not drawn with neither; O1, 0.23.0) |
| `[data-part="toolbar-info"]` | the renderer's own controls, the chart window, the live dot, "Updated …", the count, `toolbarBeforePaging`, the "Table columns" menu, the paging toggle when it stands in the toolbar |
| `[data-part="toolbar-before-paging"]` | `toolbarBeforePaging`'s wrapper, inside `toolbar-info` (not drawn without it; L6) |
| `[data-part="toolbar-end"]` | `toolbarEnd`'s wrapper (not drawn without it) |
| `[data-part="table-scroll"]` | the table's scroller (see [The table's scroller](#the-tables-scroller-data-parttable-scroll)) |
| `[data-part="empty-row"]` | the table's empty row (`data-testid="table-empty-row"`), one cell over every column (see [The empty state for a host](#the-empty-state-for-a-host-emptystate-and-filtered)) |
| `[data-part="empty-state"]` | the wrapper of the host's `emptyState` (`data-testid="table-empty"`, `data-host`) |

The library's utilities sit in `@layer utilities`, so a plain rule of the
host's wins over them without `!important`. The search box's wrapper is
`flex-shrink: 0` with `--udc-search-width` (18rem) as its width; a
`flex-basis` of the host's replaces that width in the row, so the search can
take a line of its own on a phone:

```css
@media (max-width: 640px) {
  .my-app [data-part="toolbar-search"] { flex-basis: 100%; }
}
```

**How the toolbar wraps** (O1, 0.23.0). The toolbar is one wrapping flex row
(gap `--udc-toolbar-gap`, 8 px), and its groups are its items, each kept whole:
`toolbar-start`, the search, `toolbar-after-search`, `toolbar-filters`,
`toolbar-info`, `toolbar-end`. A group goes to the next row only when it does
not fit beside the one before it. `toolbar-info` has `margin-left: auto`, so it
stands at the end of whichever row it is on (set `margin-left: 0` to start it
at the row's left instead). Its own controls wrap only when the group is wider
than a whole row. With the rule above, a 70 px Filter button in
`toolbarAfterSearch` and the paging toggle in the toolbar
(`chrome.pagingTogglePlacement: "toolbar"`) take two rows at 390 px: the search,
then Filter with Pages · Infinite at the row's end (64 px with 28 px controls).
In a 720 px pane, the same toolbar with a 28 px button in `toolbarBeforePaging`
is one row.

- **A host's slot is as wide as its content.** `toolbar-start`,
  `toolbar-after-search`, `toolbar-before-paging` and `toolbar-end` are
  `flex: 0 1 auto`, `min-width: 0` and `max-width: 100%`: as wide as their
  content's max-content width, and never wider than the row. A label too long
  for a phone is cut by its own `truncate`; the page does not scroll sideways.
  Content that grows to fill does not widen the slot: `w-full`, `flex-1`,
  `flex-basis: 100%`, a `flex-wrap` row, a `1fr` grid.
- **Some content is wider than it looks.** Its max-content width is more than
  it draws, and the slot takes that width, up to the rest of the row. The next
  group then goes down a row. Examples: an `<input>` with no width (the
  browser's default, about 180 px), a label that truncates (its max-content is
  the whole text), a box that is laid out but hidden (`visibility: hidden`,
  `opacity: 0`). Give such content a width (`w-40`, `max-w-48`).
- **No empty filter group.** `toolbar-filters` is drawn only with the chips or
  the Filter button in it. With `chrome.chips: false` and
  `chrome.filterBuilder: false` there is no element and no gap; 0.22.0 drew an
  empty group, which cost the row 8 px.

**The search's debounce and its name.** The search box reports the text 300 ms
after the last keystroke, as before. The view's `search.debounce_ms` (a whole
number ≥ 0) changes that for a collection, and `searchDebounceMs` on
`UdcDataView` wins over the view (a value that is not a whole number ≥ 0 is
ignored). `0` reports every keystroke at once: right for a small local
collection, costly for a large remote one. The input's accessible name
(`aria-label`) is the collection's `TBL_<COLLECTION>.SEARCH_LABEL` when the
host's messages have it, else `APP.SEARCH` ("Search"), the same lookup the
placeholder makes with `SEARCH_PLACEHOLDER`.

```tsx
<UdcDataView
  collection="tickets"
  chrome={{ toolbar: false }}
  filter={{ field: "queue", op: "eq", value: "support" }}
  onCount={({ total, loaded }) => setTitle(`Support (${total ?? loaded})`)}
/>
```

React Native: `onCount`, `countUnfiltered`, `searchDebounceMs`,
`search.debounce_ms` and `SEARCH_LABEL` work the same (the native view shares
the model, so its count reads `APP.SHOWING_MATCH` too); `toolbarAfterSearch`,
`toolbarBeforePaging`, `renderCount` and the `data-part`s are web only,
accepted and ignored.

**URL state per view.** By default the view's parameters are the page's own
(`?q=`, `?sort=`, …), which is right for a view that is the page. A pane
shares the query string with its host and maybe with other views, so:

- `urlPrefix="inbox."` makes the view and its renderers use `inbox.q`,
  `inbox.sort`, `inbox.p`, `inbox.board`, `inbox.win`, … and leave every
  other parameter alone: a host route with a `?q=` of its own is neither read
  nor removed, and two views with different prefixes keep separate search,
  sort and page on one page. End the prefix with a separator: every key that
  starts with it is the view's.
- `urlState="memory"` keeps the view's state in memory, its own store: the
  address bar is never touched, and a reload starts afresh.
- `urlState={adapter}` uses any `UrlStateAdapter` (a host store, a router
  adapter); `urlPrefix` applies on top of it.

Both are adapters, exported from the root and from `@jsudc/react/headless`
for a host's own components and headless renderers:
`prefixUrlStateAdapter(inner, prefix)` wraps any `UrlStateAdapter` (it reads
and writes only its own keys; `subscribe` is the inner one's), and
`createMemoryUrlStateAdapter(initial?)` is a store of its own (its `history`
lists what was written). Because the prefix applies at the adapter, every
parameter is covered, the kanban's, the chart's and the calendar's included:

```tsx
import { prefixUrlStateAdapter, UdcUrlStateProvider, useUrlStateAdapter } from "@jsudc/react";
import { type ReactNode, useMemo } from "react";

/** The host's own controls of the pane share the view's `inbox.` parameters. */
function InboxPane({ children }: { children: ReactNode }) {
  const inEffect = useUrlStateAdapter();
  const adapter = useMemo(() => prefixUrlStateAdapter(inEffect, "inbox."), [inEffect]);
  // Inside: useUrlSearchParams() sees `q` where the address bar has `inbox.q`.
  return <UdcUrlStateProvider adapter={adapter}>{children}</UdcUrlStateProvider>;
}
```

**A three-pane screen.** The folder list and the reading pane are the
host's; the message list is a data view with the folder as its filter, no
frame, the host's buttons in the toolbar and its state under `list.`:

```tsx
import type { FilterNode } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react";
import { useState } from "react";
import "@jsudc/react/styles.scoped.css";

const FOLDERS = ["inbox", "sent", "archive"] as const;

export function Mail() {
  const [folder, setFolder] = useState<(typeof FOLDERS)[number]>("inbox");
  const inFolder: FilterNode = { field: "folder", op: "eq", value: folder };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "200px 1fr 1fr", height: "100vh" }}>
      <nav>
        {FOLDERS.map((f) => (
          <button key={f} aria-current={f === folder} onClick={() => setFolder(f)}>
            {f}
          </button>
        ))}
      </nav>

      <UdcDataView
        collection="messages"
        renderers={renderers} // createRendererRegistry(tableRenderer, messageList), see Renderers
        filter={inFolder}
        chrome={{ preset: "embedded", tabs: true }}
        pagingMode="infinite"
        urlPrefix="list."
        toolbarStart={<button onClick={() => compose()}>Compose</button>}
        toolbarEnd={<button onClick={() => syncMailbox()}>Sync</button>}
      />

      <article>{/* the host's reading pane */}</article>
    </div>
  );
}
```

The address bar then reads `/mail?list.q=invoice&list.sort=date:desc`, and a
parameter the host keeps for itself (`?folder=`, `?q=`) stays untouched.
Opening a row in the reading pane is
[row activation](#row-activation-and-keyboard).

### The empty state for a host: emptyState and filtered

When no row matches, the view draws its empty state: "This collection has no
rows yet", or, when the user searched or filtered, "No rows match the current
search and filters" with a **Clear all filters** button. Since 0.19.0 a host
decides it with two props of `UdcDataView`. Left out, the empty state is what
it was, in every renderer, except where the table draws it (below).

**`emptyState`, the host's own.** `emptyState={(ctx) => …}` is drawn in place
of the built-in empty state, by every renderer that draws one (the table, the
cards, the tree, the map, the chart; the kanban, the calendar and the planner,
which draw their empty board, columns or days when nothing was filtered and the
empty state when the user's filter leaves nothing). Its result sits in a
wrapper `data-testid="table-empty"`, `data-part="empty-state"`, `data-host`.
`ctx` holds:

- `filtered`: the list is narrowed. True after a search, a chip or a filter
  tree of the user's, and when the host passed `filtered`.
- `clear()`: clears the view's own search, chips and filter tree, as the
  built-in "Clear all filters" does. It does not touch the host's `filter`: a
  host that filters clears its own in the same handler.

**`filtered`, the host's filter counts.** The host's `filter` is a scope by
default (the open folder), not a filter of the user's: an empty folder says
"no rows yet". `filtered` says the host's filter narrows the list ("Mine
only", a saved search): the model's `filtered`, `ctx.filtered`, and the
built-in's "nothing matches" variant are then true without any search. The
built-in then shows **no** Clear all filters button unless the user filtered
too, because that button cannot clear a filter that is the host's; a host that
wants one passes `emptyState` and draws it. The headless model returns both
flags: `filtered` (the user's or the host's) and `userFiltered` (the user's
alone, what Clear filters clears and what a renderer gets as
`RendererProps.filtered`).

**The table draws it under its header.** The table's empty state (the
built-in or the host's) is one row of the table, `data-testid=
"table-empty-row"`, `data-part="empty-row"`, under the header row, whose one
cell spans every column (the checkbox and the row actions columns included),
so the header's fill and lines run on across the frame. Its content keeps to
the visible width when the columns scroll sideways. Before 0.19.0 it was a
block under the `<table>`; the testids `table-empty` (the panel) did not
change.

```tsx
<UdcDataView
  collection="tickets"
  filter={mineOnly ? { field: "owner", op: "eq", value: me } : undefined}
  filtered={mineOnly}
  emptyState={({ filtered, clear }) =>
    filtered ? (
      <NoMatch onReset={() => { clear(); setMineOnly(false); }} />
    ) : (
      <NoTicketsYet />
    )
  }
/>
```

A renderer of the host's that draws the exported `EmptyState` honours both
props as well: the data view provides them in `DataViewEmptyContext` (headless
`useDataViewEmpty()`, `resolveEmptyState()`). React Native: `emptyState`
(returning native nodes, in a `testID="empty-host"` view) and `filtered` work
the same, through the shared model.

## Row activation and keyboard

A row can do something of the host's: open the message in the reading pane.
`UdcDataView` takes three props, all optional; passing any of them turns
activation on, and without them the rows are what they were (no tab stop, no
keys, no active row, a `row_link` still followed on click):

| Prop                     | What it does                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `onRowActivate(row)`     | called on Enter on a row and on a plain click of it (the main button, no modifier, not on a link, button or input in it, nor on a `data-row-activate="false"` trigger) |
| `activeRowId`            | the row drawn as active. Passed: controlled (`null` for none), the host moves it in `onActiveRowChange`. Left out: the view keeps it itself            |
| `onActiveRowChange(row)` | the active row changed by the user: moved by the keys (no Enter needed), or a click on another row (just before `onRowActivate`). Preview on move here |

**Keys**, in the table and the cards, while the focus is on a row:
ArrowDown / `j` and ArrowUp / `k` move the active row (and the focus) by one,
Home / End jump to the first / last loaded row, Enter activates. They are
left alone while an input, the search box, a cell editor, a menu, a list box
or a dialog has the focus, and with Ctrl, Cmd, Alt or Shift held. Space is
not bound unless the view selects; then it toggles the active row (0.5.0). Double-click and Enter still
edit an editable cell when the focus is on the cell itself.

**One tab stop.** The rows are a roving-`tabindex` list: Tab reaches the
active row (else the one last focused, else the first) and leaves the list on
the next Tab. The table is `role="grid"`; the card grid too, each card a
`row`. The active row has `aria-selected="true"` (while the view selects,
`aria-selected` is the selection and the active row has `aria-current`: see
[Selection and bulk actions](#selection-and-bulk-actions)), the attribute
`data-active="true"` (`.udc-row[data-active]`, `.udc-card[data-active]` for
your CSS) and the `--selected` background.

**Kept by id.** The active row and the focus follow the row's id across a
refetch, a sort and pages loading in infinite mode; ArrowDown on the last
loaded row in infinite mode loads the next page and moves onto its first
row; the active row is scrolled into view, also when the host sets
`activeRowId`. A row that left the list (deleted, filtered out) stops being
active without an error; when it comes back it is active again.

**`row_link`.** Without `onRowActivate` a click follows the view's
`row_link` as before. With it a plain click activates the row, and Cmd /
Ctrl-click and the middle button still open the link (in a new tab).

**A cell's own trigger: `data-row-activate="false"`** (0.19.0). A click on a
link, button, input or label in a row is that control's. A cell component with
a trigger of another kind (a focusable `span`, an icon that opens a popover)
marks it `data-row-activate="false"`: a click on it or inside it, and Enter or
Space while the focus is inside it, neither activate the row, nor toggle its
selection, nor follow its `row_link` (Cmd / Ctrl-click and the middle button
included). A click elsewhere in the same cell still does, and the arrows still
move the active row from inside it. It holds in the table, the cards, a kanban
card drawn by the host's `renderCardBody`, and a host renderer on
`useRowActivation`; the selector is exported as `NO_ROW_ACTIVATE`.

```tsx
<span
  role="button"
  tabIndex={0}
  data-row-activate="false"
  onClick={copy}
  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && copy()}
>
  ⧉
</span>
```

A list and a reading pane side by side, the pane following the keyboard: the
arrows preview, Enter or a click opens (marks the message read):

```tsx
import type { Row } from "@jsudc/core";
import { UdcDataView } from "@jsudc/react";
import { useState } from "react";

export function Mailbox() {
  const [open, setOpen] = useState<Row | null>(null);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: "100vh" }}>
      <UdcDataView
        collection="messages"
        chrome="embedded"
        pagingMode="infinite"
        // Controlled: the open message is the active row, so the pane and the list agree.
        activeRowId={open?.__meta.id ?? null}
        onActiveRowChange={setOpen} // ArrowDown / j: the pane previews the next message
        onRowActivate={(row) => {
          setOpen(row);
          void markRead(row.__meta.id); // Enter or a click: the host's own action
        }}
      />
      <article aria-live="polite">
        {open ? (
          <>
            <h2>{String(open.subject)}</h2>
            <p>{String(open.from)}</p>
          </>
        ) : (
          <p>No message selected</p>
        )}
      </article>
    </div>
  );
}
```

Leave `activeRowId` out and the view keeps the active row itself (across
tab switches too); pass only `onRowActivate` when moving should not open
anything.

**In a host renderer.** `UdcDataView` hands a renderer the same three props
(see [the contract](#writing-a-renderer-the-rendererprops-contract)), and
`useRowActivation` of `@jsudc/react/headless` (also on the root) gives it the
table's behaviour: spread `rowProps(row)` on each row's element (ref,
`tabIndex`, `aria-selected`, `data-active`, the key and focus handlers) and
call `handleClick(e, row)` from its `onClick`:

```tsx
import type { RendererProps } from "@jsudc/react";
import { useRowActivation } from "@jsudc/react/headless";

function MessageList({ data, onRowActivate, activeRowId, onActiveRowChange }: RendererProps) {
  const nav = useRowActivation({
    rows: data.rows,
    onRowActivate,
    activeRowId,
    onActiveRowChange,
    // Infinite mode: moving past the last row loads the next page.
    hasNextPage: data.hasNextPage,
    isFetchingNextPage: data.isFetchingNextPage,
    fetchNextPage: data.fetchNextPage,
  });
  return (
    <ul role={nav.enabled ? "grid" : undefined}>
      {data.rows.map((row) => (
        <li
          key={row.__meta.id}
          role={nav.enabled ? "row" : undefined}
          {...nav.rowProps(row)}
          onClick={(e) => nav.handleClick(e, row)}
        >
          {String(row.subject)}
        </li>
      ))}
    </ul>
  );
}
```

`nav.activeRowId` is the active row (when it is loaded), `nav.move("next")`
and `nav.activate(row)` drive it from the host's own buttons, and `ownsKeys`
says whether a key belongs to the element it was pressed on.

## The values found in a column: `useUdcFieldValues`

A host's own filter chip ("Any + every value found in that column", sorted) asks the server
for the values instead of reading every row (`udc.distinct`, `capabilities.distinct`):

```tsx
import type { FilterNode } from "@jsudc/core";
import { useUdcFieldValues } from "@jsudc/react";

function StageChip(props: {
  filter?: FilterNode;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { filter, value, onChange } = props;
  const stages = useUdcFieldValues({ collection: "deals", field: "stage", filter, counts: true });
  // A source without distinct: fall back to a free-text chip.
  if (stages.supported === false) {
    return <input value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />;
  }
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Any</option>
      {stages.values.map((v) => (
        <option key={String(v.value)} value={String(v.value)}>
          {v.label ?? String(v.value)} ({v.count})
        </option>
      ))}
      {stages.hasNull ? <option value="__empty">(empty)</option> : null}
    </select>
  );
}
```

- Arguments: `collection`, `field`, `filter?` (the caller's row scope always applies),
  `search?` (narrows the values, text-like fields only), `limit?` (server default 200, at most
  1000), `counts?`, `enabled?`.
- Answer: `values` (`{ value, count?, label?, color?, row? }` in the field's order; `null` is
  never one), `truncated` (more than `limit` exist), `hasNull` (what `is_null` selects),
  `nullCount`, `isLoading`, `isFetching`, `error`, `refetch`, and `supported`: `false` when
  `describe` lacks `capabilities.distinct` (nothing is asked; fall back), `undefined` while
  `describe` loads.
- A lookup field's values carry `label` and `color` (and the target `row`), resolved through
  the same lookup batch as its cells.
- Cached under `udcKeys.fieldValues(collection)` and refetched wherever the collection's lists
  are: `useUdcMutate`, `useUdcMutateMany`, `useUdcSchema`, `useUdcAction`'s `invalidates`, the
  bulk actions and the change feed. Exported from `@jsudc/react/headless` and
  `@jsudc/react-native` too.

The example app's `/host-toolbar/companies` has an "Industry" chip built on it.

## Search answered by the source

The search box filters in the browser's terms by default: its text becomes
`contains` over the view's `search.fields`, or-ed, and is ANDed with the chips
and the filter tree. When a collection's `describe` says
`capabilities.search: "source"` (a `postgres_table` with a `tsvector`, a
collection backed by OpenSearch; see `@jsudc/server`'s "Search answered by the
source"), the data view sends the text as `search` in `list` instead and
composes nothing for it:

- **The paged list** carries `search` next to the filter (the host's filter,
  the chips, the tree), and so does its query key, so every text is its own
  cache entry. A blank box sends no `search`.
- **Renderers that load their own rows** get the text as `listSearch` (and a
  `filter` / `baseFilter` without it). Kanban, calendar, map, chart and tree
  pass it on; a tree that highlights what it loaded
  (`on_search: highlight_and_expand`) keeps searching in the browser. A renderer of your
  own passes it as `search` to `useUdcAllRows` or `useUdcCollection`.
- **Relevance order.** With a search and no sort chosen, the request has no
  sort and the source answers by relevance, so no column shows a sort
  indicator. Clicking a header still sorts, and the sort is sent with the
  search.
- **The selection** is cleared by a new search text, as by a new filter.
  "Select all that match" is not offered while a source search is active:
  `mutate_many` by filter cannot carry the search, so it could not name the
  same rows. The bar says so instead ("Only the loaded rows can be selected
  while searching"); the loaded rows can still be selected and acted on.
- The rest of the box is unchanged: the debounce, `?q=` in the URL, and the
  clear button.

Nothing changes for a host: the capability comes from the server, and a
collection without it sends exactly the requests it sent before.

```tsx
import { useUdcAllRows, type RendererProps } from "@jsudc/react";

// A renderer of your own that loads its rows: pass the source's search on.
function Timeline({ collection, describe, filter, listSearch }: RendererProps) {
  const { rows } = useUdcAllRows({
    collection,
    filter, // no `contains` for the box under the capability
    search: listSearch, // undefined without it, or with an empty box
    capabilities: describe.capabilities,
  });
  return (
    <ol>
      {rows.map((r) => (
        <li key={r.__meta.id}>{String(r.subject)}</li>
      ))}
    </ol>
  );
}
```

## Live updates

By default a view refreshes on a timer: the view's `refresh_interval_ms`
becomes the list's polling interval, and nothing at all without it. A server
with the change feed (`@jsudc/server`'s "Change feed": `createChangeFeed()`
passed as `changes` to `createDispatcher`) says `capabilities.changes: true`
on its collections and serves one Server-Sent Events stream for a list of
collections (`UdcClient.changes` in `@jsudc/core`). Turn it on in the
provider and the views refetch when the server says their rows changed:

```tsx
import { UdcClient } from "@jsudc/core/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createUdcQueryClient, UdcDataView, UdcProvider, useUdcChanges } from "@jsudc/react";
import { RENDERERS } from "@jsudc/react/all";
import { useState } from "react";

const client = new UdcClient({ httpUrl: "" });
const queryClient = createUdcQueryClient({ onUnauthenticated: () => location.assign("/login") });

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* `changes`: one stream for the collections on screen. Off by default. */}
      <UdcProvider client={client} renderers={RENDERERS} changes>
        <InboxBadge />
        {/* Mark a message read in another tab: this list refetches within a moment. */}
        <UdcDataView collection="messages" />
      </UdcProvider>
    </QueryClientProvider>
  );
}

// A host's own counter: every insert the feed reports, as it arrives.
function InboxBadge() {
  const [unseen, setUnseen] = useState(0);
  const { status } = useUdcChanges("messages", (event) => {
    if (event.op === "insert") setUnseen((n) => n + (event.ids?.length ?? 1));
  });
  return (
    <button type="button" onClick={() => setUnseen(0)} title={status}>
      Inbox {unseen > 0 ? `(${unseen})` : null}
    </button>
  );
}
```

What happens:

- **One stream per provider.** A collection joins the stream when the first
  view or hook that shows it mounts (the data view, `useUdcCollection`,
  `useUdcAllRows`, `useUdcLookup` / `useUdcLookups` and `useLookupOptions`
  for the collection a lookup points to, `useUdcChanges`) and leaves it when
  the last one unmounts. A new list opens a new stream; the old one is closed
  only once the new one is subscribed, so the collections that stay miss
  nothing. Mounts close together (`batchMs`, 50 ms) make one reopen.
- **On an event** (`{ collection, op, ids? }`, no row data) the collection's
  lists, the lookup batches into it (the labels other views show) and its
  picker options are invalidated, so what is on screen refetches. A burst is
  debounced into one refetch (`debounceMs`, 200 ms), held back while a
  mutation of yours is in flight. A `delete` that names its `ids` takes those
  rows out of the cached lists at once (`removeDeleted: false` turns that
  off); nothing else is applied without the server's answer: a row is never
  synthesised from an event.
- **On "reconnected"** (the stream dropped and is back) everything the stream
  carries is refetched: changes made meanwhile were not sent. A collection
  that joins the stream is refetched when its data was fetched before the
  stream was asked for.
- **Polling is the fallback.** While the stream carries a collection the
  `fallbackPollMs` timer is suspended; it runs again while the stream
  reconnects, when the server refused it, and always without a feed. The
  view's own `refresh_interval_ms` keeps polling while live: the server
  announces jsudc's writes, not an upstream's (an `http_api` source's rows
  change without an event). An
  unauthenticated stream goes to `createUdcQueryClient`'s
  `onUnauthenticated` (in the same burst as failed queries) and is not
  reopened until the set of collections changes.
- **What stays put** across such a refetch: the active row and the focus, the
  selection, an open cell editor (and what was typed in it), the scroll
  position of an infinite list. The rows are replaced under them, by id.
- **The indicator.** Beside the freshness pill the data view shows "live"
  while the stream carries its collection and "reconnecting" while it is
  being reopened (`FEED_LIVE`, `FEED_RECONNECTING` and their `_HINT`
  tooltips, in every built-in locale); `liveIndicator={false}` hides it, and
  `LiveIndicator` draws it in a toolbar of your own.

`changes` also takes `UdcChangeFeedOptions`: `debounceMs`, `batchMs`,
`removeDeleted`, and `minDelayMs`, `maxDelayMs`, `idleTimeoutMs` passed to
`UdcClient.changes`. A `UdcProvider` without `changes` inside one with the
same client uses the outer feed; `changes={false}` turns it off below.

**When the user behind the client changes** (0.5.1). The server runs the plugin's
`context` once, when a stream opens, and keeps that scope for the life of the
stream. With `headers` as a function (`new UdcClient({ headers: () => ({
"x-user": current }) })`: a demo user switcher, an account switcher,
impersonation) a switch leaves the collections on screen as they were, so
nothing would reopen the stream: the new user would hear the old user's
events and miss their own. Tell the provider who the stream is for:

```tsx
<UdcProvider client={client} changes={{ identity: user }}>
  <Routes />
</UdcProvider>;
```

When `identity` changes (compared with `Object.is`: pass an id, not a new
object per render) the provider calls `reconnect()` on its feed: the stream
is closed at once and reopened for the same collections, `headers` read
again; meanwhile the views say `reconnecting` and poll, and once it is open
what was fetched before the switch is refetched. Nothing below the provider
remounts, so component state survives (no `key={user}` needed). The same is
`useUdcChangeFeed()?.reconnect()` from your own code, which also asks again
for a stream the server refused (after signing in again). For full control,
provide a feed of your own through `UdcChangeFeedContext` (`new
UdcChangeFeed(client, options)`, one per user, `close()` it when replaced);
a `UdcProvider` below it with the same client and without `changes` uses it.

`useUdcChanges(collection, onEvent?, { capabilities?, enabled? })` answers
`{ status, live }`: `off` (no feed, or the collection does not offer it),
`connecting`, `live`, `reconnecting`, or `down` (refused). It reads the
capability from the collection's cached `describe` unless you pass
`capabilities`.

**Without the feed** nothing changes: a provider without `changes` opens no
connection and asks no `describe` for it, a collection whose `describe` does
not say `capabilities.changes: true` is never subscribed, and every view
polls on `refresh_interval_ms` (or not at all) exactly as before.

## Selection and bulk actions

A user selects rows (one, a range, the page, or everything that matches the
filter) and runs the view's `bulk_actions` on them. Selection is on when the
view says `multiselect: true` or declares `bulk_actions`; `selectable` on
`UdcDataView` forces it on (`true`) or off (`false`). A view with neither
draws exactly what it drew before 0.5.0.

**What the user does.** The table gets a checkbox column pinned at the start
and a header checkbox for the page (checked, empty or indeterminate);
shift-click selects the range from the last row toggled; with row activation
on, Space toggles the active row and Shift+Space selects a range to it. The
cards get a checkbox each. Kanban, tree, calendar, map and chart do not
select. While anything is selected a bar over the list shows the count, a
button per `bulk_actions` entry and a clear button.

**All that match.** When the whole page is selected and more rows match than
are loaded, the bar offers "Select all 1,234 that match". Taking it switches
the selection to "every row the filter matches, except the ones you uncheck"
(the bar reads "All 1,234 are selected"), and an action then goes to the
server by filter, not by ids. When everything is loaded already the page is
everything, and nothing is offered.

**The selection is cleared** (unless the host holds it, see
[The host holds the selection](#the-host-holds-the-selection)) when the filter changes (the search, a chip,
the filter builder, the host's `filter`) or the collection does (under a
source search, see [Search answered by the source](#search-answered-by-the-source),
"all that match" is not offered); a sort, a
refetch and more pages loading keep it. In id mode the selected rows are
remembered, so a row a refetch drops still counts and still reaches a
handler.

**Without a total.** A source answering `capabilities.total_count: false`
lists with `total: null`. The offer then reads "Select all that match", with
no number, the bar "All matching rows are selected", with no number, and the
result message reports the count the server answers (`updated`).

### The host holds the selection

M9 (`UdcDataView` props; on React Native `selection` and the two callbacks work the same, the other three are accepted and do nothing, see its CHANGELOG):

| Prop                     | Type                                         | What it does                                                                                                                                                                                                                                                                                                         |
| ------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selection`              | `readonly string[]`                          | The selected row ids, controlled. The view shows exactly these as selected and never clears them itself: not on a filter, a search, a sort, a page or a refetch. An id whose row is not loaded, or not in the current filter, stays in the list.                                                                       |
| `onSelectionChange`      | `(ids: string[]) => void`                    | The ids after each change. Controlled: every change the user makes. Uncontrolled: every change while the selection is ids, including the clearing a new filter or search does; not called while it is "every row that matches".                                                                                         |
| `onSelectionStateChange` | `(state: RowSelectionState) => void`         | The whole state after each change, in either mode: `{ mode: "ids", ids }` or `{ mode: "matching", except }`, both with the shift-range `anchor`.                                                                                                                                                                         |
| `selectVisibility`       | `"always"` (default) \| `"hover"`            | The table's checkboxes (`data-select-visibility` on `udc-table`). `hover`: a row's shows while the row is hovered, holds the focus or is selected, the header's while the head is hovered or focused, all of them while anything is selected, and always where the device cannot hover (`@media (hover: none)`).         |
| `selectionLabels`        | `{ all?: string; row?: (row) => string }`    | The accessible names of the table's header checkbox (`all`, default `APP.SELECT_PAGE`) and of each row's or card's (`row`, default `APP.SELECT_ROW`).                                                                                                                                                                  |
| `selectControl`          | `"native"` (default) \| `"kit"`              | P5: what draws the table's and the cards' checkboxes. `native`: the browser's, as in 0.23.0. `kit`: the UI kit's `Checkbox` (the host's own when it set a kit), told `indeterminate` for the header's mixed state; shift-click ranges, Space, the names, the hover reveal, `disabled` and the test ids are the same.     |
| `chrome.bulkBar`         | `boolean` (default `true`)                   | `false`: no bulk bar, whatever is selected.                                                                                                                                                                                                                                                                          |

**"Survives the filter" is controlled selection.** Pass `selection` and the
host's list is the truth: a person ticks two devices, filters to another site,
ticks one more, clears the filter, and three are selected. There is no
separate switch for it.

**Ids only.** A list of ids cannot say "every row that matches", so with
`selection` the bulk bar offers no "Select all 1,234 that match" (nor its hint
under a source search). The header checkbox selects or clears the rows as
loaded and leaves the other ids alone; its checked / mixed / empty state is
that of the loaded rows, so with two ids from another filter and none of the
loaded rows ticked it reads empty while the bar says "2 selected". Shift-range,
Space and Shift+Space work as before. What the view still changes is what the
user asks for: a checkbox, the header checkbox, the bulk bar's clear, and what
a bulk action leaves selected (the failed rows), each reported through
`onSelectionChange`.

**A host that only listens.** Leave `selection` out and pass
`onSelectionChange`: the view keeps the selection, clears it on a new filter
as before, and tells the host each time, `[]` for the clearing. While the user
has taken "all that match" there are no ids to report; `onSelectionStateChange`
carries that state.

**The kit's checkbox and the column's width (P5).** `selectControl="kit"` draws the UI kit's
`Checkbox` (16 px, its corners `--udc-checkbox-radius`) where the browser's checkbox was. The
kit's box reports no modifier keys, so the view reads the shift from the press that toggles it
(the mouse button going down, or the key); a host kit's `Checkbox` gets two optional props for
it, `indeterminate` (passed only while mixed) and `aria-label`. The column is
`--udc-table-select-width` wide (unset `40px`); the columns pinned left after it stand at that
width plus their own offset, so they follow it.

```css
/* A design's table: the kit's checkbox with 3 px corners in a 32 px column. */
:root { --udc-table-select-width: 32px; --udc-checkbox-radius: 3px; }
```

```tsx
<UdcDataView collection="devices" selectable selectControl="kit" />
```

**Hover checkboxes.** With `selectVisibility="hover"` a hidden checkbox is
transparent, not removed: the column keeps its 40px in every state (nothing
jumps), and each checkbox stays a tab stop that shows when it takes the focus.
The rule is in the stylesheet (`.udc-table[data-select-visibility="hover"]`,
`.udc-select-reveal`, `data-checked` on a checked one's label,
`data-has-selection` on the table); the cards ignore it.

```tsx
// A "Generate QR labels" button in the page header, outside the data view.
const [ids, setIds] = useState<readonly string[]>([]);
<PageHeader>
  <Button disabled={ids.length === 0} onClick={() => printLabels(ids)}>
    Generate QR labels ({ids.length})
  </Button>
</PageHeader>
<UdcDataView
  collection="devices"
  selectable
  selection={ids}
  onSelectionChange={setIds}
  chrome={{ bulkBar: false }}
  selectVisibility="hover"
  selectionLabels={{ all: "Select every device shown", row: (d) => `Select ${d.name}` }}
/>
```

### Running an action

Each `bulk_actions` entry is an `ActionDef` of `@jsudc/core`: `kind`,
`label`, `icon` (`lucide:<name>`), `variant`, `when`, and 0.5.0's `set`,
`action` and `confirm`. Its button reads the term `ACTION_<KIND>` of the
collection's section (`TBL_<COLLECTION>`), else `ACTIONS.<kind>`, else the
def's `label`. It is disabled unless its `when` holds for every selected row
(`isActionEligibleForAll`); in "all that match" mode rows that are not loaded
cannot be checked in the browser, so it is offered unless `when` is `false`
and the server decides.

A click runs the first of these that applies:

1. **A handler for its `kind`**: the view's `actions` prop, else
   `UdcProvider actions`. It gets `{ kind, def, collection, ids }` in id mode
   or `{ kind, def, collection, filter, exceptIds }` in "all that match" mode,
   with `rows` (the selected rows that are loaded) and `clearSelection`. The
   view does not clear the selection after a handler; call `clearSelection`
   when you are done. A handler that throws shows its message.
2. **`delete`**: a confirmation, then `mutate_many` `delete`.
3. **A def with `set`**: `mutate_many` `update` with that patch.
4. **Anything else**: the server action the def's `action` names (default its
   `kind`) with `{ collection, ids }` or `{ collection, filter, except_ids }`
   — a host action registered on the dispatcher (`@jsudc/server`'s
   `Dispatcher.register`). An `unsupported_op` answer shows "The server does
   not support …", naming the action.

The built-in paths ask first when `actionConfirms(def)` says so: `delete` by
default, any other def with `confirm: true` or a question of its own. They
change the loaded rows at once (`useUdcMutateMany`), put them back if the
call fails, refetch the collection's lists and lookups when it settles, and
report what the server answers: "12 rows deleted", "Mark read: 12 rows", and
"3 rows could not be changed" for the ids in `failed`, which stay selected.

A mailbox whose view archives through the host's own endpoint, marks read
with a patch, and deletes with the built-in delete:

```yaml
# The view of `messages`
view:
  columns: [{ field: subject }, { field: from }, { field: received_at }]
  bulk_actions:
    - kind: archive
      label: Archive
      icon: lucide:archive
    - kind: mark_read
      label: Mark read
      icon: lucide:mail-open
      set: { read: true }
      when: { field: read, op: eq, value: false }
    - kind: delete
      variant: destructive
```

```tsx
import { UdcDataView } from "@jsudc/react";

export function Inbox() {
  return (
    <UdcDataView
      collection="messages"
      filter={{ field: "folder", op: "eq", value: "inbox" }}
      actions={{
        // Id mode: `ids`. "All that match": `filter` (the host's folder, the search, the chips)
        // and `exceptIds`. `rows` are the selected rows the view has loaded.
        archive: async ({ ids, filter, exceptIds, clearSelection }) => {
          await fetch("/api/mail/archive", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(ids ? { ids } : { filter, except_ids: exceptIds }),
          });
          clearSelection();
        },
        // mark_read has `set`: a mutate_many update, no handler needed.
        // delete is built in: a confirmation, then a mutate_many delete.
      }}
    />
  );
}
```

**Accessibility.** With selection on and row activation off the table stays a
table: each row's checkbox is a native checkbox labelled "Select row", the
header's "Select all rows shown" (`aria-checked="mixed"` when some are). With
both on the list is ARIA's multi-select grid (`aria-multiselectable="true"`):
`aria-selected` on a row says whether it is **selected**, and the active row
is the one holding the focus (the roving tab stop), marked
`aria-current="true"` and `data-active="true"`. With selection off,
`aria-selected` marks the active row as in 0.4.0. A selected row carries
`data-selected="true"` (`.udc-row[data-selected]`, `.udc-card[data-selected]`)
and the `--selected` background; the bar is `role="toolbar"` and its count is
announced politely.

**In a host renderer.** `RendererProps.selection` (a `RowSelection`, set
while the view selects) carries `mode`, `ids`, `exceptIds`, `count`
(`null` in "all that match" mode without a total), `rows`, `pageState`,
`isSelected(id)`, `toggle(id, { range })`, `setPage(on)`,
`selectAllMatching()`, `setIds(ids)` and `clear()`; the view draws the bar.
`useRowSelection({ rows, total, resetKey })` of `@jsudc/react/headless` is
the same model for a list of your own, and its pure operations
(`toggleSelection`, `selectRange`, `setPageSelection`, `selectAllMatching`,
`selectionCount`, …) range over the rows as loaded, not over the DOM.
`useRowActivation` takes `isSelected` and `onToggleSelect(row, range)` for
Space and the ARIA above.

### `useUdcMutateMany` and `useUdcAction`

`useUdcMutateMany(collection)` is `useUdcMutate` for many rows: `mutateAsync({
op: "update", ids, row })`, `{ op: "delete", ids }`, or by `filter` with
`except_ids`. The rows it touches are patched (or removed, the total counted
down) in every cached list at once, put back on an error, and the lists and
lookups are invalidated when it settles. It resolves to the server's `{
updated, failed }`: report `failed` yourself.

`useUdcAction(action)` is a mutation over the client's typed `call` for any
host action. Given the action's definition (`defineHostAction`, in a module
the server and the browser share), the payload and the answer are typed from
its schemas and the answer is checked; given a name, you type it
(`useUdcAction<Res, Req>("mail.flag")`). `invalidates` names the collections
whose lists to refetch afterwards; every other TanStack mutation option
passes through.

```ts
// shared/actions.ts — imported by the server (Dispatcher.register) and by the browser
import { defineHostAction } from "@jsudc/core";
import { z } from "zod";

export const snooze = defineHostAction({
  name: "mail.snooze",
  request: z.object({ ids: z.array(z.string()), until: z.iso.datetime() }),
  response: z.object({ snoozed: z.number().int() }),
});
```

```tsx
import { useUdcAction } from "@jsudc/react";
import { snooze } from "../shared/actions";

export function SnoozeButton({ ids }: { ids: string[] }) {
  const run = useUdcAction(snooze, { invalidates: ["messages"] });
  return (
    <button
      type="button"
      disabled={run.isPending}
      // The payload is typed { ids: string[]; until: string }; data is { snoozed: number }.
      onClick={() => run.mutate({ ids, until: new Date(Date.now() + 3_600_000).toISOString() })}
    >
      {run.data ? `Snoozed ${run.data.snoozed}` : "Snooze an hour"}
    </button>
  );
}
```

## Row actions

Each row offers the actions its view declares for one row, as icon buttons at
the end of the row or in a "more" menu, each only where its `when` holds for
that row. They run exactly as a bulk action does on a selection of that one
row: the same handlers, the same server paths. A view that declares none
draws exactly what it drew before 0.5.0.

**What a row offers.** The three keys are udc's, read as udc-js reads them:
`row_action_defs` (a list of `ActionDef`, the shape of `bulk_actions`) when
the view has any, else the kinds of the legacy `row_actions: string[]`
lifted to `{ kind }`. Each is filtered by its `when` for that row
(`isActionEligible` of `@jsudc/core`: against `row.__meta.state` when the
source sends one, else the row's fields). A row none of whose actions apply
shows nothing.

**How they are drawn**, by `row_actions_display`:

- `inline` (the default, as in udc-js): the table gets a trailing column
  pinned at the end (after any column pinned right) with one icon button per
  action, labelled for screen readers and in a tooltip; an action whose
  `icon` is not known draws its label as a small text button. The column is
  sized from every declared action, with the `when`-gated ones counted as
  alternatives (only the widest), so it does not jump as rows change.
- `menu`: one "more" button per row opening a dropdown, and the same menu on
  right-click anywhere on the row.
- `hover` (0.8.1; the mail-list pattern): at rest the row shows no action
  column, so the last column sits at the right edge. While the pointer is over
  the row, while the focus is inside it, and while its menu is open or one of
  its actions runs, a compact bar of round icon buttons appears over the row's
  trailing cells, stuck to the pane's right edge when the table scrolls
  sideways and above right-pinned columns. It wears the row's background
  (hovered, selected, or its `row_color` tone) with a short fade at its left
  edge, so the text under it is covered; the row's height and the column
  layout are exactly those of the same view without row actions. Each button
  has a round highlight on hover and focus, its name in a tooltip and as its
  accessible name; `variant: destructive` and the kind `delete` keep the
  danger colours. A hidden bar takes no pointer but stays in the Tab order,
  and tabbing into it shows it. Right-click on the row and the menu key open
  the full menu (every eligible action).

  Which actions are buttons: in declared order, each eligible action that has
  an icon (a known `icon`, see "Icons" below, or the kind `delete`) and is not `placement: menu`,
  up to `row_actions_max` (default 4). Every other eligible action (no icon,
  `placement: menu`, past the cap) goes to a round "more" (⋮) button at the
  end of the bar; with nothing left over there is no ⋮. While an action runs,
  its button (the ⋮ for one from the dropdown) shows a spinner and the others
  are disabled. `placement` and `row_actions_max` are read for `hover` only:
  `inline`, `menu` and the bulk bar ignore them.

  On a device that cannot hover (`@media (hover: none)`, a touch screen),
  `hover` draws exactly as `menu`: the 40 px column with an always visible ⋮.
  **It needs `@jsudc/core` 0.8.1 on the server and in the client**: up to
  0.8.0 `row_actions_display` is a strict `inline | menu` enum on both sides
  (the server reads `view.yaml` with it, the client parses the `describe`
  answer with it), so an older core refuses a view that says `hover` at load,
  with no fallback. `placement` and `row_actions_max` pass an older core
  untouched.

**Icons.** An action's `icon` is `lucide:<name>` (or the bare name). The
library knows the lucide icons it bundles (`LUCIDE_ICONS`, and the ones a
mailbox's actions name most: `archive`, `check`, `clock`, `flag`,
`folder-input`, `mail`, `mail-open`, `star`, `tag`, `trash-2`) and
**the icons the host registers**: `UdcProvider icons={{ "user-x": UserX }}`,
name → lucide-react component (an `IconRegistry`). An action with any other
icon has no icon button: `hover` puts it behind the ⋮, `inline` draws its
label as text. A registered name wins over a built-in one of the same name.
The registry is read wherever a name becomes an icon: the row actions
(buttons, menu items, the width of the `inline` column), the bulk bar, a
table's `render: icon` cells and the tree's node icons (`resolveIcon(name,
icons)`). Keys are bare names (`"user-x"`); a key written `"lucide:user-x"`
means the same. Nested `UdcProvider`s (or `UdcIconsProvider`s) add up, an
inner one's names winning; `useIconRegistry()` reads the merged registry.
Keep the object stable: a module constant, or a memo.

```tsx
import { type IconRegistry, UdcProvider } from "@jsudc/react";
import { KeyRound, LockOpen, ShieldOff, UserCheck, UserX } from "lucide-react";

// An admin table's actions: icon: lucide:user-x, lucide:user-check, …
const ICONS: IconRegistry = {
  "user-x": UserX,
  "user-check": UserCheck,
  "lock-open": LockOpen,
  "key-round": KeyRound,
  "shield-off": ShieldOff,
};

<UdcProvider client={client} renderers={RENDERERS} icons={ICONS}>
  {/* … */}
</UdcProvider>;
```

The cards draw the same actions as a "more" menu on each card (right-click
opens it too), whatever the display, `hover` included. Kanban, tree,
calendar, map and chart draw no row actions.

**The keyboard.** With row activation on, the focused row opens its menu from
the context-menu key, Shift+F10 or `.` (`isRowMenuKey`); in the inline and
hover displays the keys open the same actions as a menu (all of them). Arrow keys move in the
menu, Enter runs, Escape closes, and the focus goes back to the row. Opened
from the "more" button, the focus goes back to that button.

**A click on an action is the action's**: it neither activates the row
(`onRowActivate`), nor follows its `row_link`, nor toggles its selection; a
click anywhere else on the row does what it did.

**Running one** goes through [Running an action](#running-an-action) with
`ids: [id]` and `rows: [row]`:

1. **A handler for its `kind`** (the view's `actions`, else `UdcProvider
   actions`): it gets the bulk context with `ids: [id]`, `rows: [row]` and
   `row`, the one row (absent when the bulk bar runs it). `clearSelection`
   clears the view's selection, if it selects.
2. **`delete`**: a confirmation ("Delete this row?"), then `mutate_many`
   `delete` when the source has `capabilities.mutate_many`, else `mutate`
   `delete`. The row leaves the list and the selection.
3. **A def with `set`**: an update with that patch (`mutate_many` or
   `mutate`), shown at once and put back if the call fails.
4. **Anything else**: the server action the def's `action` names (default its
   `kind`) with `{ collection, ids: [id] }`.

As for a bulk action, the built-in paths ask first per `confirm`, a handler
asks its own questions, and an error (or the row named in a `failed` answer)
is shown as a toast. A row action names its button with the term
`ACTION_<KIND>` of the collection's section, else `ACTIONS.<kind>`, else the
def's `label`, else the kind made readable.

A mailbox drawn the way a webmail draws it: the actions appear over the row
under the pointer. Its rows mark themselves read or unread through a patch
and archive through the host's own endpoint, each hidden where it does not
apply:

```yaml
# The view of `messages`
view:
  columns: [{ field: from }, { field: subject }, { field: received_at }]
  row_actions_display: hover # or `inline`, `menu`
  row_actions_max: 4 # the default
  row_action_defs:
    - kind: archive
      label: Archive
      icon: lucide:archive
      when: { field: folder, op: neq, value: archive }
    - kind: delete # the bin icon and the danger colours; asks first
    # A toggle is two defs with opposite `when`s: a row shows one of them.
    - kind: mark_read
      label: Mark read
      icon: lucide:mail-open
      set: { read: true } # no handler needed: an optimistic update
      when: { field: read, op: eq, value: false }
    - kind: mark_unread
      label: Mark unread
      icon: lucide:mail
      set: { read: false }
      when: { field: read, op: eq, value: true }
    - kind: snooze # no icon: in the ⋮ dropdown
      label: Snooze
      action: mail.snooze
    - kind: move
      label: Move to…
      icon: lucide:folder-input
      placement: menu # always in the ⋮ dropdown
```

```tsx
import { UdcDataView } from "@jsudc/react";

export function Inbox() {
  return (
    <UdcDataView
      collection="messages"
      filter={{ field: "folder", op: "eq", value: "inbox" }}
      onRowActivate={(row) => openMessage(row.__meta.id)}
      actions={{
        // The same handler serves the bulk bar (`ids` of the selection, or `filter`) and the row
        // ("archive" on one row: `ids: [id]`, `rows: [row]`, `row`).
        archive: async ({ ids, filter, exceptIds, row, clearSelection }) => {
          await fetch("/api/mail/archive", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(ids ? { ids } : { filter, except_ids: exceptIds }),
          });
          if (!row) clearSelection();
        },
      }}
    />
  );
}
```

Hovering an unread message in the inbox shows Archive, Delete and Mark read
as buttons and a ⋮ with Snooze and Move to…; a read one shows Mark unread in
place of Mark read; an archived one, Delete and the toggle. Clicking "Mark
read" shows the row read at once, and the button under the pointer becomes
"Mark unread"; clicking the row itself still opens the message.

**In a host renderer.** `RendererProps.rowActions` (a `RowActions`, set when
the view declares row actions) carries `display`, `defs` (every declared
action, before `when`), `eligible(row)`, `split(row)` (for `hover`: `{ bar,
overflow }`, the bar's buttons and the ⋮ dropdown's rest), `label(def)`, `run(def, row)` (the
path above; it shows its errors and does not reject) and `runningOn(id)`
(the kind running on that row, else `null`). `RowActionsControls` with
`useRowMenu()` draws the built-in buttons and menu (its `display` takes
`hover` too: the bar, shown while an ancestor marked `udc:group/row` is
hovered or holds the focus, positioned by your `className`); `rowMenuHandlers` gives a
row element its menu key and right-click. The headless parts —
`rowActionDefs(view)`, `rowActionsDisplay(view)`, `rowActionsMax(view)`,
`eligibleRowActions(defs, row)`, `splitRowActions(eligible, { hasIcon, max })`,
`isRowMenuKey(e)`, and `useCanHover()` with `effectiveRowActionsDisplay`
(`hover` becomes `menu` on touch) — are in `@jsudc/react/headless`. A UI kit's
`DropdownMenu` may take the optional `open` / `onOpenChange` and its content
`onCloseAutoFocus` (the default kit does); a kit that ignores them still
opens the menu from its trigger, but not from the keys or a right-click.

## Long lists

In infinite mode the table mounts only the rows in and near its viewport,
however many pages are loaded: a mailbox scrolled through for thousands of
messages keeps a few dozen `<tr>` in the page, not thousands. The rows
outside the window are stood in for by spacer rows of their height, so the
scrollbar, the scroll position and the sticky header behave as if every row
were there. Rows have one height (the view's `row_height`, default 40 px,
raised by the `row_height` of a column drawn: see
[Row height that follows the columns](#row-height-that-follows-the-columns-a-columns-row_height)),
so the window is arithmetic: no dependency, no measuring of each row. When
that height changes the window is placed again and the scroll position
scaled, so the top row stays on top.
Each page loaded asks for the view's `page_size_default` rows (else 50), or
`UdcDataView`'s `pageSize` when the host passes one (see
[Embedding a view](#embedding-a-view)); `pagesPageSize` and `page_size_pages`
are pages mode's only.

**When it applies.** Only in infinite mode (pages mode is never windowed;
a source that pages by cursor only is always infinite, see
[Embedding a view](#embedding-a-view))
and, by default, only once **more than 200 rows** are loaded: a list at or
under that draws exactly the markup it drew before 0.5.0. The `virtualize`
prop of `UdcDataView` (and of `TableRenderer`) changes that:

| `virtualize`                       | Infinite mode windows its rows…                    |
| ---------------------------------- | -------------------------------------------------- |
| left out, or `{ enabled: "auto" }` | once more than `threshold` (200) rows are loaded   |
| `true` / `{ enabled: true }`       | always, however few                                |
| `false` / `{ enabled: false }`     | never: every loaded row is mounted, as before      |
| `{ threshold: 500 }`               | once more than 500 are loaded                      |
| `{ overscan: 20 }`                 | with 20 rows mounted beyond each edge (default 10) |

```tsx
import { UdcDataView } from "@jsudc/react";

// The mailbox: always infinite, always windowed (even a short folder), with a deeper overscan
// for fast keyboard scrolling.
export function Mailbox({ folder }: { folder: string }) {
  return (
    <UdcDataView
      collection="messages"
      filter={{ field: "folder", op: "eq", value: folder }}
      pagingMode="infinite"
      virtualize={{ enabled: true, overscan: 20 }}
      onRowActivate={(row) => openMessage(row.__meta.id)}
    />
  );
}
```

With 5 000 messages loaded this mounts about 40 rows (the ~10 that show, 20
above and 20 below); scrolling moves the window, and reaching the end of the
loaded rows loads the next page as before.

**What keeps working across the window.**

- The sticky header, pinned columns and their shadows, column widths and
  horizontal scroll: the spacers span every column.
- The infinite sentinel: it sits under the full height of the rows, so it
  comes into view at the end of the loaded rows and asks for the next page.
- The keys of row activation: ArrowDown / ArrowUp / `j` / `k` onto a row
  outside the window scroll it in (to the nearest edge), mount it and focus
  it; Home and End go to the first and the last loaded row. A row is kept
  mounted, wherever it is, while it is the active row, holds the list's tab
  stop or has the focus, so it keeps the focus when it is scrolled away and
  back.
- Selection: a shift-range and "select the page" are computed over the
  loaded rows, never the mounted ones, so a range spanning rows that were
  never drawn selects them all.
- An open cell editor: its row stays mounted while the editor is open (the
  edit is neither committed nor cancelled by scrolling), and a row whose
  "more" menu is open stays mounted too.
- Row actions, custom cells and lookups: a lookup column still makes one
  fetch for every loaded row, not one per window.
- A refetch from the change feed keeps the scroll position: the window
  follows `scrollTop`, which a refetch of the same pages does not change.
- `aria-rowcount` on the table is the loaded count and every mounted row
  carries its `aria-rowindex` (1-based, over the loaded rows), so a screen
  reader hears "row 2 501 of 5 000" for a row it could not otherwise place.

**Limits.** The browser's find-in-page (Ctrl / Cmd+F) sees only the mounted
rows; search the list with the view's search box instead. Printing prints
the window, not the list. Rows of variable height are not supported (a row
taller than `row_height` is measured once and its height used for all; a
column's `row_height` raises every row, not one), and
the cards, kanban and tree renderers are not windowed.

**In a host renderer.** The arithmetic is in `@jsudc/react/headless`:
`virtualizationApplies(virtualize, mode, count)`,
`resolveVirtualization(virtualize)` (with `DEFAULT_VIRTUAL_THRESHOLD`,
`DEFAULT_VIRTUAL_OVERSCAN`), `visibleRange`, `withOverscan`, `keepRange`,
`bodySlices(count, range, pinned)` and the hook `useRowWindow`. A windowed
list of your own passes `reveal(row, index)` to `useRowActivation`: the keys
call it for a row that is not mounted, and the row takes the focus the
moment its element attaches. `RendererProps.virtualize` carries the view's
prop when the host set it.

## Custom cells

A column of the table can be drawn by a component of the host's. Register
cell components by name, the way renderers are registered, and name one in
the column's `render`:

```yaml
view:
  columns:
    - field: from
      render: sender # the host's component
      render_options: { avatar: true }
    - field: label
      render: badge # built in, unless the host registered "badge"
```

`render: "<name>"` resolves from the host's registry first, then from the
built-in kinds (`bool`, `badge`, `sparkline`, `heading_glyph`, `icon`,
`date`, `datetime`, `number_format`, `bytes`, `text`); a name nobody
registered behaves as before (the field type's kind). Registering a built-in
name replaces that kind for every column that names it in `render` (a
column that only inherits a kind from its field type keeps the built-in).
The cards draw their meta fields through the same registry; the other
renderers (the kanban's, the calendar's, the map's and the chart's details)
keep the built-in kinds.

A cell component receives `CellProps`, a public contract like
`RendererProps`:

| Prop                   | Type                    | What it is                                                                                |
| ---------------------- | ----------------------- | ----------------------------------------------------------------------------------------- |
| `value`                | `unknown`               | `row[column.field]` as the server sent it; blank values too (draw your own empty)         |
| `row`                  | `Row`                   | the whole row, `__meta` (id, version) included                                            |
| `column`               | `ColumnConfig`          | the column from `view.columns[]` (or the card's meta field): `render_options`, `align`, … |
| `def`                  | `FieldDef \| undefined` | the field's definition in the schema                                                      |
| `collection`           | `string`                | the collection's name                                                                     |
| `locale`, `intlLocale` | `string`                | the UI's language and its `Intl` locale                                                   |
| `editable`             | `boolean`               | the cell edits on double-click (the inline editor draws over your component)              |
| `surface`              | `"table" \| "card"`     | a table cell or a card's meta field                                                       |

```tsx
import { type CellProps, createCellRegistry, UdcDataView, UdcProvider } from "@jsudc/react";

/** The sender as an avatar and a name, the unread ones bold. */
function SenderCell({ value, row, column }: CellProps) {
  const name = String(value ?? "");
  return (
    <span style={{ display: "flex", gap: 6, fontWeight: row.unread ? 600 : 400 }}>
      {column.render_options?.avatar ? (
        <img src={`/avatars/${name}.png`} alt="" width={20} />
      ) : null}
      {name || "—"}
    </span>
  );
}

// A module constant, like the renderer registry.
const cells = createCellRegistry({ name: "sender", component: SenderCell });

<UdcProvider client={client} renderers={renderers} cells={cells}>
  …
</UdcProvider>;

// Or for one view, added to the provider's (this view's names win):
<UdcDataView collection="messages" cells={cells} />;
```

`createCellRegistry` takes `{ name, component }` definitions, a later one
replacing an earlier name; a plain `{ sender: SenderCell }` object is a
registry too. `UdcCellsProvider cells={…}` sets one anywhere in the tree
(nested providers add up, the inner names winning) and `useCellRegistry()`
reads the one in effect; `CellValue` of `@jsudc/react/table` draws with it
when passed `cells`, `row` and `collection`.

## Bring your own primitives

The renderers never import a button, a dialog or a menu. They take every
primitive from a **UI kit** in context: `const { Button, Popover } = useUiKit()`.
The kit the package ships, Radix primitives styled with Tailwind, is
`defaultUiKit` from `@jsudc/react/ui`, and it is what the view uses when you
pass nothing. Hand another kit to `UdcProvider` (or mount `UdcUiProvider`
yourself) to draw the same view with MUI, Ant Design, or your own shadcn
components:

```tsx
import { UdcProvider } from "@jsudc/react";
import { myKit } from "./myKit"; // a module constant: `const myKit: UiKit = {...}`

<UdcProvider client={client} kit={myKit}>
  <myKit.TooltipProvider>
    <myKit.Toaster>
      <UdcDataView collection="companies" />
    </myKit.Toaster>
  </myKit.TooltipProvider>
</UdcProvider>;
```

`UdcProvider` without `kit` leaves the kit alone: an outer `UdcUiProvider`'s
wins, else the default. `useUiKit()` returns the kit in effect, so your own
components can draw with the same primitives.

**The contract** is the `UiKit` interface (exported from the package root
with one props type per primitive, `UiButtonProps`, `UiDialogContentProps` and
so on). It lists exactly the props the renderers pass, no more:

| Family  | Members                                                                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fields  | `Button` (`variant`, `size`), `Input`, `NativeSelect`, `Checkbox`, `Select` (an options list), `Segmented`                                          |
| Small   | `Spinner`, `Skeleton`, `Kbd`                                                                                                                        |
| Dialog  | `Dialog` (controlled), `DialogContent` (`title`, `description`, a close button), `DialogBody`, `DialogFooter`                                       |
| Menu    | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` (`onSelect`, `tone`), `DropdownMenuLabel`, `DropdownMenuSeparator` |
| Submenu | `DropdownMenuSub?`, `DropdownMenuSubTrigger?`, `DropdownMenuSubContent?`, `DropdownMenuRadioGroup?` (`value`, `onValueChange`), `DropdownMenuRadioItem?` (`value`) (optional, 0.21.0: a kit without them gets the default Radix parts, which need the kit's `DropdownMenu` to be Radix's too) |
| Popover | `Popover` (controlled or not), `PopoverTrigger`, `PopoverContent`, `PopoverAnchor` (a `virtualRef`)                                                 |
| Tooltip | `TooltipProvider`, `Tip` (`label` on its single child)                                                                                              |
| Toast   | `Toaster` (the stack and its viewport), `useToast()` → `{ toast({ title, description?, variant? }) }`                                               |
| Dates   | `DatePicker?`, `DateRangePicker?`, `Calendar?` (optional: the default ones, drawn with the kit's `Popover` and `Button`, fill a kit without them)    |

Three things a kit must honour: a trigger with `asChild` merges into its single
child instead of drawing a button; `DialogContent`'s `onEscapeKeyDown` /
`onInteractOutside` and `PopoverContent`'s `onOpenAutoFocus` get an event whose
`preventDefault()` keeps the dialog open or the focus in place; `useToast` is
called as a hook. Keep the kit object stable (a module constant): it is read on
every render.

**The smallest kit** is plain HTML. The package's own test suite has one,
[`test/stubKit.tsx`](test/stubKit.tsx), and renders every renderer with it;
a few of its members:

```tsx
import type { UiKit } from "@jsudc/react";

export const stubKit: UiKit = {
  Button: ({ variant, size, type, ...props }) => (
    <button data-variant={variant} data-size={size} type={type ?? "button"} {...props} />
  ),
  Input: (props) => <input {...props} />,
  Checkbox: ({ onCheckedChange, ...props }) => (
    <input type="checkbox" {...props} onChange={(e) => onCheckedChange(e.target.checked)} />
  ),
  Spinner: ({ className }) => <span aria-hidden className={className} />,
  Tip: ({ label, children }) => (
    <span title={typeof label === "string" ? label : undefined}>{children}</span>
  ),
  // … Dialog, DropdownMenu and Popover keep their open state in a small context;
  // see test/stubKit.tsx for all of it.
};
```

### Date pickers

`DatePicker` and `DateRangePicker` are the kit's date fields, exported from `@jsudc/react` (and
`@jsudc/react/ui`). jsudc's own date editors draw with them: the table's inline `date` and
`datetime` editors, the filter builder's date values (a range for `between`) and the chart's
custom window. No calendar dependency: the month grid is drawn by hand on the kit's `Popover`,
from the month model in `@jsudc/react/headless` (`monthWeeks`, `moveDay`, `pickRange`, …).

```tsx
import { DatePicker, DateRangePicker, type DateRange } from "@jsudc/react";

<DatePicker
  value={due} // ISO "YYYY-MM-DD", or null
  onChange={setDue}
  placeholder="Pick a day"
  weekStartsOn={1}
  format="DD/MM/YYYY" // the date_format transform's tokens: 11/12/2026, whatever the browser
  min="2026-01-01"
  max="2026-12-31"
  clearable
/>;
<DateRangePicker value={span} onChange={(r: DateRange | null) => setSpan(r)} />;
```

| Prop                        | Meaning                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `value` / `onChange`        | ISO `YYYY-MM-DD` or `null`; the range picker's is `{ from, to }` or `null`, called once both are set |
| `placeholder`               | the empty trigger's text; default "Pick a day" / "Pick a range", translated                         |
| `weekStartsOn`              | 0 = Sunday … 6 = Saturday; default the UI locale's first day where `Intl` tells it, else Monday     |
| `format`                    | `DD/MM/YYYY`, `DD. MMM YYYY`, …; default the UI locale's medium date (`Dec 11, 2026`)              |
| `min` / `max`               | the first and last day that can be picked                                                           |
| `clearable`, `disabled`     | a clear control on the trigger while there is a value; a trigger that does not open                 |
| `defaultOpen`, `autoFocus`  | open on mount with the focus on the day (an inline editor); focus the trigger on mount              |
| `aria-label`, `data-testid` | the trigger's name (the value is read after it); `<id>-calendar` is the popover, `<id>-clear`        |
| `icon`                      | P6: the trigger's icon, drawn 16 px in the muted colour (`data-part="date-picker-icon"`); default `CalendarDays`, `null` none |

The trigger is an outline button of the kit's control height (32 px) with a calendar icon. It
reads the field tokens (P6): `--udc-field-height` (on the picker's box), `-font-size`, `-radius`,
`-border`, `-shadow` and `-padding`, so a form that sets them for its inputs draws its pickers
alike; unset it keeps 0.23.0's look (240 × 32, 13 px, `rounded-md`, `border-strong` at 80 %, the
`xs` shadow, 10 px padding; the range picker 280 px wide). A `className` height on the picker
still wins (the table's editor is `h-7`). The clear control keeps its 32 px of room whatever the
padding. The
popover holds one month (two side by side for a range, the span shaded), today and the selected
day marked, and buttons for the month and the year. Keys in the grid: arrows by a day / a week,
PageUp / PageDown by a month (Shift: a year), Home / End to the week's ends, Enter / Space pick,
Esc closes and gives the focus back to the trigger; ArrowDown on the trigger opens it. The grid
is `role="grid"`, labelled by the month's heading (`aria-live="polite"`); each day is labelled
with its full date in the UI locale, with ", today" and ", selected". Month and weekday names come
from `Intl` in the UI locale; the other strings (`APP.DATE_*`) are in en / sr / de / it.

A kit replaces either one with its own (`DatePicker: MyDatePicker` in the kit object, typed
`UiDatePickerProps` / `UiDateRangePickerProps`). A kit written before these slots needs nothing:
`useUiKit()` fills them with the defaults (`resolveUiKit`), drawn with that kit's popover.

Without `format` a picker shows its day in the app's `dateFormat` (`<UdcI18nProvider
dateFormat="DD/MM/YYYY">`, below), and without that in the locale's medium date.

#### Calendar: the month grid inline

`Calendar` (L10, 0.20.0) is the grid the two pickers draw in their popover, on its own: no trigger, no
popover, no portal. Put it inside a popover of your own (a filter chip's "Custom dates" under its
list of values) or on a page. Exported from `@jsudc/react/ui` (and `@jsudc/react`), and a slot of
`UiKit` like the pickers (`Calendar?`, typed `UiCalendarProps`); the pickers are built on it.

```tsx
import { Button, Calendar } from "@jsudc/react/ui";

<Calendar
  mode="range" // or "single", with value: "YYYY-MM-DD" | null
  value={range} // { from, to } | null; a range in progress has to: null
  onChange={setRange}
  months={1}
  weekStartsOn={1}
  footer={
    <Button variant="ghost" size="sm" onClick={() => setRange(null)}>
      Clear
    </Button>
  }
/>;
```

| Prop                                     | Meaning                                                                                                                                                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                                   | `"single"`: a click calls `onChange("YYYY-MM-DD")`. `"range"`: the first click `onChange({ from, to: null })`, the second the whole range; a click before `from`, or after a whole range, starts again there (`pickRange`) |
| `value` / `onChange`                     | controlled, the pickers' value types: a day or `null`; `{ from, to }` or `null`                                                                                                                                            |
| `months`                                 | 1 (default) or 2 side by side                                                                                                                                                                                              |
| `weekStartsOn`                           | 0 = Sunday … 6 = Saturday; default the UI locale's first day, as in the pickers                                                                                                                                            |
| `min` / `max`, `isDayDisabled`           | the first and last day that can be picked; more days drawn disabled (`(day: "YYYY-MM-DD") => boolean`), the keys still visit them                                                                                          |
| `month` / `onMonthChange`                | the first month shown, `"YYYY-MM"`, when the host keeps it; without `month` the calendar keeps its own, starting at the value or today                                                                                     |
| `footer`                                 | under the grid, in `[data-calendar-footer]` (a Clear or Apply button)                                                                                                                                                      |
| `autoFocus`                              | the focus to the focused day on mount (the pickers' popover passes it)                                                                                                                                                     |
| `aria-label`, `data-testid`, `className` | a `role="group"` named so (only with a label); on the root, `[data-calendar="single" \| "range"]`, `[data-months]`                                                                                                         |

The markup is the pickers': `[data-month="YYYY-MM"]` per month, `button[data-date]` per day with
`data-today`, `data-selected`, `data-outside`, `data-range-start` / `-middle` / `-end`, and the
month buttons `date-prev-year`, `date-prev-month`, `date-next-month`, `date-next-year`. Today is
ringed from the host's clock (`UdcClockProvider`); the keys and the grid's roles are the pickers'.

**The default kit's primitives** are exported one by one from
`@jsudc/react/ui` too (`Button`, `Dialog`, `DialogContent`, `Popover`,
`Select`, `Segmented`, `Toaster`, `useToast`, `Tip`, …), for a host page that
wants the same look outside the view. Radix (`radix-ui`) is still a required
peer while the default kit is the fallback.

### HoverCard and Command

Two more primitives of `@jsudc/react/ui` (0.19.0) for a host page next to the view. They are
standalone exports, **not** members of `UiKit`: a host's own kit compiles as before, and each
is one module of its own, so a host that imports neither ships neither. **Web only**: React
Native (`@jsudc/react-native`) has neither.

**`HoverCard`**, `HoverCardTrigger`, `HoverCardContent` (on Radix `HoverCard`, the `radix-ui`
peer the kit already uses):

```tsx
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@jsudc/react/ui";

<HoverCard openDelay={200} closeDelay={300}>
  <HoverCardTrigger asChild>
    <span tabIndex={0}>Ada Lovelace</span>
  </HoverCardTrigger>
  <HoverCardContent>Analyst · Engines · 3 open tickets</HoverCardContent>
</HoverCard>;
```

| Prop                                      | Meaning                                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `openDelay`                               | the rest of the pointer on the trigger before the card opens, ms; default 200                              |
| `closeDelay`                              | how long the card stays after the pointer left the trigger and the card, ms; default 300                   |
| `open` / `defaultOpen` / `onOpenChange`   | controlled or not                                                                                          |
| `HoverCardTrigger asChild`                | merges into its single child (a `tabIndex={0}` element, a link); without it the trigger is a focusable `<span tabindex="0">` with a dotted underline |
| `HoverCardContent`                        | Radix `HoverCard.Content` props (`side`, `align`, `sideOffset`, …), portalled, `w-72` on the raised surface |

The card opens after the rest of the pointer, and **at once** when the trigger takes the
keyboard focus (`:focus-visible`; a focus from a click waits like the pointer). It stays while
the pointer is on the trigger or the card, and closes `closeDelay` after it left both, when the
trigger loses the focus, and on Escape. While open the trigger is `aria-describedby` the card.
A card is extra detail: put nothing there that a keyboard or touch user cannot reach otherwise
(touch does not open it).

**`Command`**, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`,
`CommandSeparator`, `CommandStatus`: a search row over a filtered list, on its own or in the kit's
`Popover` as a combobox. No new dependency: the list, its filter and its keys are the library's own (the
`LookupCombobox` pattern: the input keeps the focus and points at the active option).

```tsx
import {
  Button, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
  Popover, PopoverContent, PopoverTrigger,
} from "@jsudc/react/ui";

const [owner, setOwner] = useState<string | null>(null);

<Popover>
  <PopoverTrigger asChild>
    <Button>{owner ?? "Pick an owner"}</Button>
  </PopoverTrigger>
  <PopoverContent className="udc:w-64 udc:p-0">
    <Command label="Owner" value={owner} onValueChange={setOwner}>
      <CommandInput placeholder="Search people…" />
      <CommandList>
        <CommandEmpty />
        <CommandGroup heading="Engines">
          <CommandItem value="ada" textValue="Ada Lovelace" keywords={["analyst"]}>
            Ada Lovelace
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  </PopoverContent>
</Popover>;

// Several ticks; the list stays open after each one.
<Command label="Crew" multiple value={crew} onValueChange={setCrew}>…</Command>;
```

| `Command` prop                               | Meaning                                                                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `value` / `defaultValue` / `onValueChange`   | the chosen item's `value` (or `null`); with `multiple`, a `string[]` that each choice toggles             |
| `multiple`                                   | several items can be ticked (`aria-multiselectable`)                                                      |
| `keepOpen`                                   | stay open after a choice; default `true` with `multiple`, else `false`: a choice closes the kit's `Popover` around the list |
| `onClose`                                    | called after a choice unless `keepOpen` (for a host's own popover or a `Dialog`)                          |
| `label`                                      | the accessible name of the list and the search row                                                        |
| `search` / `defaultSearch` / `onSearchChange`| the search, controlled or not                                                                             |
| `shouldFilter`                               | `false` leaves every item in the list: the host filters (a search on a server)                            |
| `filter`                                     | `(item: { value, text, keywords }, search) => boolean`; default `commandFilter`: every word of the search in the text or the keywords, any case |
| `loop`                                       | ArrowDown on the last item goes to the first, and back                                                    |
| `checkmarks`                                 | the check-mark column; default `true` (`false` for a list of actions)                                     |
| `checkPosition`                              | `"start"` (default) puts the mark before the label; `"end"` lets the label take the row and puts the mark at its right. An unchosen item keeps the mark's (invisible) box in both, so the labels line up. On the root as `data-check-position` |
| `homeEnd`                                    | `"list"` (default): Home / End go to the first / last item. `"input"`: they are the search row's and move the caret. Ctrl+Home / Ctrl+End (Cmd on a Mac) go to the first / last item in both |

`CommandItem` takes `value` (its key, unique in the list), `textValue` (what the search matches;
default its children when they are a string, else `value`), `keywords`, `disabled` and
`onSelect(value)`. `CommandGroup` takes a `heading` and hides itself while the search leaves none
of its items; `CommandSeparator` is hidden while there is a search; `CommandEmpty` is drawn only
when nothing matches ("No match", translated, without children). `CommandInput`'s placeholder is
"Search…", translated, unless given.

`CommandStatus` (0.21.0) is a line under the list for the state of a search the host runs
("Searching…", "The first 20 of 140"). Place it after `CommandList`, inside `Command`: it stays
put while the list scrolls. It is `role="status"` with `aria-live="polite"`, not an option and
never focused; the keys and the filter pass it by, and a click on it leaves the focus in the
search row. Keep it rendered, empty while there is nothing to say (it then draws no border), so
that a screen reader announces the text when it arrives:

```tsx
<Command label="Company" shouldFilter={false} search={q} onSearchChange={setQ} homeEnd="input"
  checkPosition="end">
  <CommandInput />
  <CommandList>
    {hits.map((c) => <CommandItem key={c.id} value={c.id}>{c.name}</CommandItem>)}
  </CommandList>
  <CommandStatus>{loading ? "Searching…" : `The first ${hits.length} of ${total}`}</CommandStatus>
</Command>
```

Keys (on the search row, or on the list when there is no search row): ArrowDown / ArrowUp move
over the enabled items, Home / End go to the first / last (with `homeEnd="input"` they move the
caret instead; without a search row they always move the list), Ctrl+Home / Ctrl+End (Cmd on a
Mac) go to the first / last, Enter chooses the active item. Escape
is the popover's: it closes it. The search row is a `combobox` (`aria-expanded`,
`aria-controls` the `listbox`, `aria-autocomplete="list"`, `aria-activedescendant` the active
`option`); options carry `aria-selected` (chosen) and `aria-disabled`; a group is a `group`
labelled by its heading. A new search makes the first match active; on open the first chosen
item is.

The kit's `Popover` became a thin wrapper around Radix `Popover.Root` (same props) so a
`Command` inside it can close it; `usePopoverClose()` gives that close to a component of the
host's. Both components draw with the kit's tokens. Under `styles.scoped.css` the hover card
and the popover carry `udc-scope` themselves; a `Command` placed directly on a host page needs an
ancestor with `UDC_SCOPE_CLASS`, like any library component outside a data view.

#### Command tokens

`Command`'s measures (0.21.0) are tokens, each with 0.20.0's value as its fallback, so nothing
changes until a host sets one. Set them on any ancestor, or on the `Command` itself
(`className` / `style`). The parts are `data-slot="command"` (with `data-check-position`),
`command-input`, `command-list`, `command-group`, `command-item`; an item's mark is
`data-part="command-check"`, the status line `data-part="command-status"`.

| Variable                         | What it sizes                                                                | Unset          |
| -------------------------------- | ---------------------------------------------------------------------------- | -------------- |
| `--udc-command-input-px`         | the search row's left / right padding, also the status line's               | `0.625rem`     |
| `--udc-command-list-padding`     | the list's padding (any `padding` value)                                     | `0.25rem`      |
| `--udc-command-list-gutter`      | the list's `scrollbar-gutter`: `stable` keeps the bar's room whether the list scrolls or not | `auto` |
| `--udc-command-scrollbar-width`  | the list's `scrollbar-width`                                                 | `thin`         |
| `--udc-command-group-padding`    | a group's padding (any `padding` value); the first group keeps no top padding | `0.25rem 0`   |
| `--udc-command-item-height`      | an item's height                                                             | `2rem`         |

The Vivex CRM design: a 14 px search row, groups inset 6 px, 32 px items, a stable gutter for
the thin bar on a mouse and none on touch (where the bar overlays the list), a roomier list on
touch:

```css
.crm-command {
  --udc-command-input-px: 14px;
  --udc-command-group-padding: 4px 0 4px 6px;
  --udc-command-item-height: 32px;
  --udc-command-list-padding: 4px;
}
@media (pointer: fine) {
  .crm-command { --udc-command-list-gutter: stable; }
}
@media (pointer: coarse) {
  .crm-command { --udc-command-list-padding: 12px; --udc-command-scrollbar-width: none; }
}
```

### Sheet

A modal panel at the side of the window (0.21.0), the part of `@jsudc/react/ui` for a record's
detail next to a list: 704 px wide at the right on a desktop, the whole width of a phone. Like
`HoverCard` and `Command` it is a standalone export, **not** a `UiKit` member (no renderer
draws one), one module of its own. **Web only.**

`Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetTitle`,
`SheetDescription`, `SheetBody`, `SheetFooter`, on Radix `Dialog`, modal: the focus is trapped
in the panel and goes back to the trigger when it closes (a sheet opened by state, from a row
or a shortcut, gives it back to whatever had it when it opened; `onCloseAutoFocus` with
`preventDefault()` keeps it where the host puts it), Escape and a click on the overlay
close it, the page does not scroll under it, and `SheetTitle` names it (`aria-labelledby`;
`SheetDescription`, when there is one, describes it).

```tsx
import {
  Button, Sheet, SheetBody, SheetClose, SheetContent, SheetDescription, SheetFooter,
  SheetHeader, SheetTitle,
} from "@jsudc/react/ui";

const [partId, setPartId] = useState<string | null>(null);

<Sheet open={partId != null} onOpenChange={(open) => !open && setPartId(null)}>
  <SheetContent>
    <SheetHeader>
      <SheetTitle>Brake pad, front axle</SheetTitle>
      <SheetDescription>Part 4711 · bin A-03-2</SheetDescription>
    </SheetHeader>
    <SheetBody>…</SheetBody>
    <SheetFooter>
      <SheetClose asChild>
        <Button>Cancel</Button>
      </SheetClose>
      <Button variant="primary" onClick={order}>Order</Button>
    </SheetFooter>
  </SheetContent>
</Sheet>;

// Uncontrolled, from a trigger, at the left.
<Sheet>
  <SheetTrigger asChild><Button>Filters</Button></SheetTrigger>
  <SheetContent side="left">…</SheetContent>
</Sheet>;
```

| Part / prop                               | Meaning                                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `Sheet` `open` / `defaultOpen` / `onOpenChange` | controlled or not, as `Dialog` (Radix `Dialog.Root`)                                                 |
| `SheetTrigger`, `SheetClose`              | Radix `Dialog.Trigger` / `Dialog.Close` (`asChild` onto a `Button`)                                        |
| `SheetContent` `side`                     | `"right"` (default) or `"left"`; in a right-to-left document the logical end / start, so `"right"` stands at the left there |
| `SheetContent` `showCloseButton`          | the × at the top corner; default `true`. `closeLabel` names it (default "Close")                          |
| `SheetContent` Radix props                | `onOpenAutoFocus`, `onCloseAutoFocus`, `onEscapeKeyDown`, `onPointerDownOutside`, … passed through; `overlayClassName` for the overlay |
| `SheetHeader`                             | the fixed top: title, description, the host's own controls (room left for the ×)                          |
| `SheetBody`                               | takes the room left and scrolls (`overscroll-behavior: contain`)                                           |
| `SheetFooter`                             | the fixed bottom: the button row, clear of a phone's home indicator (`safe-area-inset-bottom`)             |

The panel is the window's height (`100dvh`) and `--udc-sheet-width` wide, `min(44rem, 100vw)`
(704 px) by default; under 640 px it is `--udc-sheet-width-narrow` wide, the whole width unless
that is set, whatever `--udc-sheet-width` says. It slides in
from its side in about 200 ms and out a little faster; under `prefers-reduced-motion: reduce` it
does not move. Radix focuses the first focusable element in the panel; `onOpenAutoFocus` with
`preventDefault()` lets the host choose. Under `styles.scoped.css` the panel and the overlay
carry `udc-scope` themselves.

#### Sheet tokens

Read with the dialog's look as the fallback, not set by the library: put them on `:root` /
`.dark`, or on one panel through its `className` / `style`.

| Token                   | Default                                                     |
| ----------------------- | ----------------------------------------------------------- |
| `--udc-sheet-width`     | `min(44rem, 100vw)`, from 640 px up                          |
| `--udc-sheet-width-narrow` | the width under 640 px, any width value (`75%`): `100%`, whatever `--udc-sheet-width` says |
| `--udc-sheet-bg`        | `var(--surface-raised)`                                     |
| `--udc-sheet-border`    | the inner edge, a `border` value: `1px solid var(--border)` |
| `--udc-sheet-shadow`    | the dialog's: `0 25px 50px -12px` black at 15 %, 50 % in `.dark` |
| `--udc-sheet-overlay`   | the dialog's: black at 35 %, 55 % in `.dark`                |
| `--udc-sheet-duration`  | `200ms` (out: three quarters of it)                         |
| `--udc-sheet-header-padding` | `SheetHeader`'s, a `padding` value: 16 px above and under, 20 px at the start, 48 px at the end (room for the ×), mirrored under `dir="rtl"` |
| `--udc-sheet-header-border` | the line under the header, a `border-bottom` value: `1px solid var(--border)`; `none` for none |
| `--udc-sheet-header-gap` | between the header's parts (title, description): `0.25rem`  |
| `--udc-sheet-body-padding` | `SheetBody`'s, a `padding` value: `1rem 1.25rem`. The room between header and body is the header's bottom padding plus the body's top one |
| `--udc-sheet-title-size` | `15px`                                                     |
| `--udc-sheet-title-line-height` | a `line-height` value; unset, the inherited line (22.5 px at 15 px) |
| `--udc-sheet-close-inset` | the × icon's distance from the panel's top and end edges: 18 px (the 24 px button 14 px from them) |

The × reads the shared `--udc-close-size`, `--udc-close-padding`, `--udc-close-opacity` and
`--udc-close-hover-bg` too ("Dialog and field tokens"); its focus ring stays.

Hooks: `data-part="sheet"` with `data-side` and Radix's `data-state` on the panel,
`sheet-overlay`, `sheet-header`, `sheet-title`, `sheet-description`, `sheet-body`,
`sheet-footer`, `sheet-close`.

```css
:root { --udc-sheet-width: min(35rem, 100vw); --udc-sheet-shadow: none; }

/* A design's sheet (P12): 75 % of a phone, no header band, 24 px all round, 16 px between header
   and body, an 18 px title on a tight line, a bare 16 px × 16 px from the corner at 70 %. */
:root {
  --udc-sheet-width-narrow: 75%;
  --udc-sheet-header-border: none;
  --udc-sheet-header-padding: 24px 24px 16px; --udc-sheet-body-padding: 0 24px 24px;
  --udc-sheet-title-size: 18px; --udc-sheet-title-line-height: 1;
  --udc-sheet-close-inset: 16px;
  --udc-close-size: 16px; --udc-close-padding: 0px; --udc-close-opacity: 0.7;
  --udc-close-hover-bg: transparent;
}
```

### A form dialog: Dialog, fields, Button `lg` and Label

The kit's `Dialog` is what the library's own dialogs draw with (the confirm, the schema editor's
field form, the kanban's and planner's Move to, the card detail, the file preview), and a host
composes its own form dialogs of the same parts (O4, after 0.22.0): `DialogContent` (`title`, an
optional `description` under it, `overlayClassName` for the overlay), `DialogBody`,
`DialogFooter`, the fields `Input`, `NativeSelect`, `Select`, the 16 px `Checkbox`, `Button` and
**`Label`**. `@jsudc/react` has no form dialog generated from a collection's schema; the form is
the host's.

```tsx
import {
  Button, Checkbox, Dialog, DialogBody, DialogClose, DialogContent, DialogFooter, Input, Label,
} from "@jsudc/react/ui";

<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent title="New user" description="They get an email with a link." className="crm-dialog" overlayClassName="crm-dialog">
    <form onSubmit={save} className="flex min-h-0 flex-col">
      <DialogBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name" required>Name</Label>
          <Input id="name" name="name" required />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="invite" checked={invite} onCheckedChange={(v) => setInvite(v === true)} />
          <Label htmlFor="invite">Send an invitation email</Label>
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button size="lg">Cancel</Button></DialogClose>
        <Button size="lg" variant="primary" type="submit">Create user</Button>
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>;
```

| Part / prop                    | Meaning                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `Button` `size="lg"`           | 36 px, padding 8 / 16, 13 px / 500 (`sm` 28 px, `md` 32 px as before)                         |
| `Label` `required`             | a `*` after the text in `--udc-required-color`, hidden from assistive technology: mark the field itself `required` |
| `Label`                        | a `<label>`, 12 px on a 16 px line, weight `--udc-label-weight` (500), the colour inherited    |
| `DialogContent` `overlayClassName` | classes for the overlay, a sibling of the panel in the portal (where a dialog's own `--udc-dialog-overlay` goes) |
| `DialogFooter` `stack`         | `"narrow"` (under 640 px of the window) or `"always"`: the buttons in a column, the primary (the row's last child) on top, each the footer's width; `data-stack` on the footer. Unset: one row at the end, as before. The DOM order, and so the Tab order, stays |

#### Dialog and field tokens

Read with 0.22.0's measures as the fallback, not set by the library: put them on `:root` /
`.dark`, or on one dialog through `className` and `overlayClassName`. Every dialog and field of the
default kit follows them; a host kit (`UdcUiProvider`) is unaffected, and the toolbar's search
keeps its own `--udc-toolbar-*` / `--udc-search-*`.

| Token                            | Default                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------- |
| `--udc-dialog-width`             | the panel's max width, `28rem` (448 px); a `className` such as `max-w-lg` still wins |
| `--udc-dialog-radius`            | `calc(var(--radius) * 1.5)` (12 px); the footer's bottom corners follow        |
| `--udc-dialog-inset`             | the panel's distance from the window's sides, `1rem`: its width is `calc(100vw - 2 * inset)` up to `--udc-dialog-width`. Zero is `0px` (a bare `0` breaks the `calc()`) |
| `--udc-dialog-padding`           | the panel's inset: the sides of header, body and footer (20 px), above the title (16 px), under the footer (12 px) or under a last body (16 px) |
| `--udc-dialog-gap`               | under the header (12 px) and under the body (16 px)                           |
| `--udc-dialog-shadow`            | `0 25px 50px -12px` black at 15 %, 50 % in `.dark`; `none` is valid           |
| `--udc-dialog-overlay`           | black at 35 %, 55 % in `.dark`                                                |
| `--udc-dialog-title-size` / `-title-weight` | `15px` / `600`                                                     |
| `--udc-dialog-title-line-height` | a `line-height` value; unset, the inherited line (22.5 px at 15 px)          |
| `--udc-dialog-header-gap`        | between the title and the description: `0.25rem`                             |
| `--udc-dialog-description-size`  | `13px`, muted                                                                 |
| `--udc-dialog-footer-bg`         | the band, `var(--muted)` at 50 %                                              |
| `--udc-dialog-footer-border`     | the line above it, a `border-top` value: `1px solid var(--border)`            |
| `--udc-dialog-footer-inset`      | above the footer's buttons, inside the band: `0.75rem`. A plain footer: `transparent`, `none`, `0` |
| `--udc-dialog-close-inset`       | the close icon's (16 px) distance from the panel's top and end, inside the border: 20 px / 18 px |
| `--udc-close-size`               | the × icon of the dialog and the sheet: `1rem`                                 |
| `--udc-close-padding`            | around the icon, inside its button: `0.25rem`; `0px` leaves the bare icon (zero as `0px`: it is read in a `calc()`) |
| `--udc-close-opacity`            | the × at rest: `1`; it is 1 on hover and on keyboard focus                     |
| `--udc-close-hover-bg`           | its ground on hover: `var(--hover)`; `transparent` for none. The focus ring stays |
| `--udc-field-height`             | `Input`, `NativeSelect`, the `Select` trigger, and (P6) the `DatePicker` / `DateRangePicker` trigger: `2rem` |
| `--udc-field-font-size`          | `13px`                                                                        |
| `--udc-field-radius`             | `calc(var(--radius) * 0.75)` (`rounded-md`)                                    |
| `--udc-field-border`             | the border's colour, `var(--input)`                                           |
| `--udc-field-shadow`             | `0 1px 2px 0 #0000000d`; it shares `box-shadow` with the focus ring, so no shadow is `0 0 #0000`, not `none` |
| `--udc-field-padding`            | any `padding` value, `0 0.625rem`; it counts inside the height                |
| `--udc-button-font-size`         | every `Button` size with text: `sm` 12 px, `md` and `lg` 13 px; the weight stays 500 |
| `--udc-button-radius`            | P4: every `Button` size's corners, `calc(var(--radius) * 0.75)` (`rounded-md`)  |
| `--udc-button-border`            | P4: the `outline` Button's border colour, `var(--border-strong)` at 80 %        |
| `--udc-button-border-hover`      | the same on hover, `var(--border-strong)`                                      |
| `--udc-checkbox-radius`          | P5: the 16 px `Checkbox`'s corners, `calc(var(--radius) * 0.5)` (`rounded-sm`)  |
| `--udc-label-weight`             | `500`                                                                          |
| `--udc-required-color`           | `Label`'s `*`: `var(--sem-danger)`                                            |

Hooks: `data-part="dialog"` on the panel, `dialog-overlay`, `dialog-header`, `dialog-title`,
`dialog-description`, `dialog-close`, `dialog-body`, `dialog-footer`; `label` and
`label-required`.

```css
/* A design's dialog.css / input.css: 512 px, radius 10, padding 24, gap 16, a plain footer,
   36 px fields at 12 px, 36 px buttons at 12 / 500. */
.crm-dialog {
  --udc-dialog-width: 512px; --udc-dialog-radius: 10px;
  --udc-dialog-padding: 24px; --udc-dialog-gap: 16px;
  --udc-dialog-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
  --udc-dialog-overlay: rgb(0 0 0 / 0.45);
  --udc-dialog-title-size: 18px; --udc-dialog-description-size: 12px;
  --udc-dialog-footer-bg: transparent; --udc-dialog-footer-border: none;
  --udc-dialog-footer-inset: 0; --udc-dialog-close-inset: 16px;
  --udc-field-height: 36px; --udc-field-font-size: 12px; --udc-field-radius: 8px;
  --udc-field-border: #e5e7eb; --udc-field-padding: 8px 12px;
  --udc-field-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  --udc-button-font-size: 12px;
}
```

On a phone (P2) the design's dialog takes the screen's whole width with square corners and stacks
its footer. Put the media query on the same selector as the other values: a rule on `:root` loses
to a class on the panel.

```css
.crm-dialog { --udc-dialog-title-line-height: 1; --udc-dialog-header-gap: 6px; }
@media (max-width: 40rem) {
  .crm-dialog { --udc-dialog-inset: 0px; --udc-dialog-radius: 0px; }
}
/* With the values on :root instead: */
@media (max-width: 40rem) {
  :root { --udc-dialog-inset: 0px; --udc-dialog-radius: 0px; }
}
```

```tsx
<DialogFooter stack="narrow">
  <DialogClose asChild><Button size="lg">Cancel</Button></DialogClose>
  <Button size="lg" variant="primary" type="submit">Create user</Button>
</DialogFooter>
```

The example app's `/ui-kit` has this dialog ("New user") in the kit's look and with these values;
Cypress `dialog-tokens.cy.ts` measures both, and `dialog-sheet-phone.cy.ts` the phone, the
stacked footer, the title's line and the sheet's tokens at 390 × 844.

### Stepper and Progress

Two small parts of `@jsudc/react/ui` (0.21.0) for a host's multi-step page, an import of parts
from Excel or a diagnostic: **`Stepper`**, a numbered row of steps (done / current / upcoming),
and **`Progress`**, a thin progress bar. Like `Sheet` they are standalone exports, **not**
`UiKit` members, one module each; their prop types are exported from `@jsudc/react` too. The
wizard around them (the steps' content, validation, Back / Next) is the host's. **Web only.**

```tsx
import { Button, Progress, Stepper, type StepperStep } from "@jsudc/react/ui";

const steps: StepperStep[] = [
  { id: "file", label: "Choose the file", description: "parts.xlsx" },
  { id: "columns", label: "Match the columns" },
  { id: "check", label: "Check and import" },
];
const [current, setCurrent] = useState("file");

<Stepper steps={steps} current={current} onStepSelect={setCurrent} aria-label="Import of parts" />
<p id="import-line">Imported {done} of {total} rows</p>
<Progress value={done} max={total} aria-labelledby="import-line" />
<Progress aria-label="Reading the file" />  {/* no value: indeterminate */}
```

**`Stepper`** is presentational: the host holds `current` and moves it.

| Prop                | Meaning                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `steps`             | `readonly { id; label; description?; disabled?; state?: "error" }[]`                                 |
| `current`           | the `id` of the step the person is on. Every step before it is `done`, the rest `upcoming`; an `id` not in `steps` leaves them all upcoming |
| `orientation`       | `"horizontal"` (default) or `"vertical"`                                                             |
| `onStepSelect(id)`  | given, a done step is a `<button>` back to it (Tab reaches it, Enter / Space press it); the current and the upcoming steps never are, nor a step with `disabled`. Not given, every step is a plain item |
| `aria-label` / `aria-labelledby` | names the list                                                                          |
| `doneLabel`, `errorLabel` | read after a done / failed step's label (visually hidden); default "completed" / "error" |
| a step's `state: "error"` | a cross in its marker and the label in the danger colour, whatever its place; `data-state` keeps the place, `data-error` marks it |
| a step's `content`  | what the step holds (text, buttons, a `FileDropzone`, a table), **vertical only**: see below      |

The markup is an ordered list: `<ol data-part="stepper" data-orientation>`, one
`<li data-part="stepper-item" data-state="done" | "current" | "upcoming">` per step
(`aria-current="step"` on the current one, `data-step` its id, `data-error`, `data-disabled`),
inside it `stepper-trigger` (the `<button>`, or a `<div>`), `stepper-marker` (the number, or a
check when done; `aria-hidden`), `stepper-text` with `stepper-label` and `stepper-description`,
and `stepper-connector`, the line to the next step.

**A step's content (vertical):** `content?: ReactNode` on a step (0.24.0) is drawn in its `<li>`,
after the trigger, in `<div data-part="stepper-content">`: under the label and the description,
its inline start the label's, as wide as the room beside the marker (a table or a drop zone in it
may be `width: 100%`; the box has `min-width: 0`), `--udc-stepper-content-gap` (0.5rem) under
the text's last line. The rail runs the whole step, past the content, to the next marker. The
content is **not** inside the trigger: a done step that is a button (`onStepSelect`) stays a
button of its label alone, and the content's own buttons and inputs stand beside it, reached by
Tab after it. Any step may hold content — usually only the current one does, the host decides.
**Horizontal, `content` is not drawn**: a row has no room beside its markers, so the host keeps
drawing the step's content under the row, as before (and the narrow container is untouched).
Without `content` the markup and the measures are 0.23.0's.

```tsx
<Stepper
  orientation="vertical"
  aria-label="Import of parts"
  current={current}
  onStepSelect={setCurrent}
  steps={[
    { id: "file", label: "Choose the file", content: current === "file" ? <FileDropzone … /> : null },
    { id: "columns", label: "Match the columns" },
    { id: "check", label: "Check and import" },
  ]}
/>
```

**Narrow:** a horizontal stepper is a size container (`container: udc-stepper / inline-size`).
Narrower than **32rem (512 px)** — a phone, a 320 px side column — the labels and descriptions
of the steps that are not current are visually hidden (still read, and still a done button's
name), the numbers and the current step's label stay. The threshold is a fixed width, not a
count of steps: three or four steps with short labels fit at 512 px, and a container query
cannot read a custom property. A host that wants every label at any width turns the container
off: `[data-part="stepper"] { container-type: normal; }`. A vertical stepper never collapses.
A stepper placed directly on a page (no data view around it) needs an ancestor with
`UDC_SCOPE_CLASS` under `styles.scoped.css`, like `Command`.

**`Progress`**: `value` from 0 to `max` (default 100; clamped), `role="progressbar"` with
`aria-valuenow`, `aria-valuemin` (0) and `aria-valuemax`; `null`, a missing value or `NaN` is
**indeterminate**: no `aria-valuenow` / `-min` / `-max`, a stripe running along the track. Name
it with `aria-label` or `aria-labelledby`; `aria-valuetext` and the other `div` props pass
through. It fills from the inline start, so from the right in a right-to-left document. A new
value slides the fill in 200 ms; under `prefers-reduced-motion: reduce` it jumps, and the
indeterminate stripe stands still, a tint over the whole track. `data-part="progress"` with
`data-state="loading" | "complete" | "indeterminate"`, `data-value`, `data-max`, and
`progress-fill` inside.

#### Stepper and Progress tokens

Read with the defaults below as the fallback, not set by the library: put them on `:root` /
`.dark`, or on one stepper or bar through its `className` / `style`.

| Token                                   | Default                                                     |
| --------------------------------------- | ----------------------------------------------------------- |
| `--udc-progress-height`                 | `4px`                                                       |
| `--udc-progress-track`                  | `var(--primary)` at 15 %                                    |
| `--udc-progress-fill`                   | `var(--primary)`                                            |
| `--udc-progress-radius`                 | `calc(var(--radius) * 0.5)`: round ends at 4 px, square under `--radius: 0` |
| `--udc-stepper-marker-size`             | `1.5rem`                                                    |
| `--udc-stepper-marker-font-size`        | `0.75rem`                                                   |
| `--udc-stepper-done-bg` / `-fg` / `-border`     | `var(--primary)` / `var(--primary-foreground)` / `var(--primary)` |
| `--udc-stepper-current-bg` / `-fg` / `-border`  | `var(--surface)` / `var(--primary)` / `var(--primary)`       |
| `--udc-stepper-upcoming-bg` / `-fg` / `-border` | `var(--surface)` / `var(--muted-foreground)` / `var(--border-strong)` |
| `--udc-stepper-error-bg` / `-fg` / `-border`    | `var(--sem-danger)` / `var(--primary-foreground)` / `var(--sem-danger)` |
| `--udc-stepper-done-label`, `-current-label`, `-upcoming-label`, `-error-label` | `var(--foreground)`, `var(--foreground)`, `var(--muted-foreground)`, `var(--sem-danger)` |
| `--udc-stepper-line` / `--udc-stepper-line-done` | the connector, after a done step: `var(--border-strong)` / `var(--primary)` |
| `--udc-stepper-line-width`              | `1px`                                                       |
| `--udc-stepper-label-font-size`         | `13px` — the label's size (the description stays 12px)     |
| `--udc-stepper-done-label-weight`, `-current-label-weight`, `-upcoming-label-weight` | `500`, `600`, `500` |
| `--udc-stepper-step-gap`                | `1.25rem` — the room under a vertical step, before the next marker |
| `--udc-stepper-content-gap`             | `0.5rem` — a vertical step's `content` under its label (or description) |

```css
:root {
  --udc-progress-height: 6px;
  --udc-stepper-marker-size: 2rem;
  --udc-stepper-done-bg: var(--sem-success);
  --udc-stepper-done-border: var(--sem-success);
  --udc-stepper-line-done: var(--sem-success);
}
/* a vertical stepper of steps that hold their content: the label 14px, 600 once reached */
.wizard [data-part="stepper"] {
  --udc-stepper-label-font-size: 14px;
  --udc-stepper-done-label-weight: 600;
  --udc-stepper-step-gap: 1.5rem;
}
```

### FileDropzone

A place to drop a file on, or to click for the system's file picker (0.21.0), for a host's
import (parts from Excel). Like `Sheet` it is a standalone export of `@jsudc/react/ui`, **not** a
`UiKit` member, one module; its prop types are exported from `@jsudc/react` too. It is
controlled and has **no upload of its own**: the host gets `File` objects through `onChange` and
reads, parses or uploads them as it wants. **Web only.**

```tsx
import { FileDropzone, type FileRejection } from "@jsudc/react/ui";

const [files, setFiles] = useState<readonly File[]>([]);

<FileDropzone
  value={files}
  onChange={setFiles}
  accept=".xlsx,.xls"
  maxSize={5 * 1024 * 1024}
  error={serverError}                       // the host's own, e.g. from the server
  onReject={(rejected: FileRejection[]) => log(rejected)}
/>
```

| Prop                  | Meaning                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `value`               | `readonly File[]`, held by the host. **Always an array**, also without `multiple` (then at most one file long): one shape to read |
| `onChange(files)`     | the new list, after a pick or a drop that took something, and after a remove                        |
| `accept`              | as `<input accept>`: extensions (`.xlsx,.xls`), MIME types (`text/csv`), `image/*`. The picker filters by it, and every file is checked against it again (a drop, the picker's "All files"); extensions and types compare without case |
| `multiple`            | default `false`: a new pick **replaces** the file, and of several dropped at once the first acceptable one is taken. `true`: files are added to the list (a file already in it, same name, size and date, is skipped) |
| `maxSize`             | the largest file in bytes                                                                            |
| `maxFiles`            | with `multiple`, how many the list may hold                                                          |
| `disabled`            | no pick, no drop, no remove                                                                          |
| `error`               | the host's error (a `ReactNode`). It **replaces** the zone's own message, sets `data-state="error"` and `aria-invalid`, and is tied to the button by `aria-describedby` |
| `onReject(rejected)`  | `{ file, reason: "type" \| "size" \| "count" }[]`: the files a pick or a drop brought that were not taken |
| `children`            | the idle content inside the button: a node, or `({ dragOver, disabled, multiple, hasFile, hint }) => node` (`hint` is the accepted types and size worded in the locale). Default: an icon, "Drag a file here or click to choose" ("Drop here" while files are over it) and the hint, "Accepted: .xlsx, .xls · Max. 5 MB" |
| `aria-label` / `aria-labelledby` / `aria-describedby` | go to the **button**, not to the outer `div` |
| `preventDocumentDrop` | default `true`, see below                                                                            |

**Behaviour.** A real `<input type="file">` (hidden, `tabindex="-1"`) sits behind one `<button>`,
the zone's single tab stop: a click, Enter or Space opens the picker. The button is also the
dashed frame files are dropped on. A refused file (not in `accept`, over `maxSize`, past the
count) is not added; `onReject` hears of it, and without a host `error` the zone says why under
it in a `role="alert"` paragraph ("“notes.pdf” is not an accepted type.", "“big.xlsx” is larger
than 5 MB.", "Only 1 file can be chosen."), until the next pick or remove. Each chosen file is a
row of a list named "Chosen files": its name, its size formatted in the locale (`1.6 KB`,
`1,6 KB` in German; the same formatter as the table's `bytes` format) and a remove button
("Remove parts.xlsx") that gives the focus back to the zone's button. The strings are in the
i18n catalogue (`APP.FILE_DROP_*`) in all four languages.

**A drop outside the zone.** A browser opens a file dropped anywhere on the page, replacing the
app. While a `FileDropzone` is mounted it prevents that: on the window, a `dragover` / `drop`
**that carries files** and that nothing on the page handled already (`defaultPrevented`) is
prevented, with the cursor showing "no drop" outside the zone. Drags of text, links or the
page's own elements (the kanban's cards) are left alone, and so is another drop target of the
host's that calls `preventDefault` itself. `preventDocumentDrop={false}` leaves the whole page to
the host.

**Hooks for CSS:** `data-part="file-dropzone"` with `data-state="idle" | "drag-over" |
"has-file" | "error"` (in that order of precedence: drag-over first, an error over a chosen
file), `data-drag-over` and `data-disabled`; inside it `file-dropzone-trigger` (the button,
`aria-invalid="true"` while an error shows), `-prompt`, `-hint`, `-list`, `-file`, `-name`,
`-size`, `-remove` and `-error`. `fileMatchesAccept(file, accept)` is exported for a host that
checks a file the same way. A zone placed directly on a page (no data view around it) needs an
ancestor with `UDC_SCOPE_CLASS` under `styles.scoped.css`, like `Command`.

#### FileDropzone tokens

Read with the defaults below as the fallback, not set by the library.

| Token                                   | Default                                                     |
| --------------------------------------- | ----------------------------------------------------------- |
| `--udc-file-dropzone-border`            | `var(--border-strong)`                                      |
| `--udc-file-dropzone-border-style`      | `dashed`                                                    |
| `--udc-file-dropzone-border-width`      | `1.5px` (`1px` makes the zone 1 px lower on each side)      |
| `--udc-file-dropzone-border-drag-over`  | `var(--primary)`                                            |
| `--udc-file-dropzone-border-error`      | `var(--sem-danger)`                                         |
| `--udc-file-dropzone-bg`                | `var(--surface)`                                            |
| `--udc-file-dropzone-bg-hover`          | `var(--hover)`                                              |
| `--udc-file-dropzone-bg-drag-over`      | `var(--primary)` at 6 %                                     |
| `--udc-file-dropzone-radius`            | `var(--radius)`                                             |
| `--udc-file-dropzone-file-radius`       | a listed file's corners: `calc(var(--radius) * 0.75)`       |
| `--udc-file-dropzone-padding`           | `1.25rem 1rem`                                              |
| `--udc-file-dropzone-gap`               | between the frame's icon, prompt and hint: `0.25rem`        |
| `--udc-file-dropzone-font-size`         | the frame's text (the hint keeps `12px`): `13px`            |

```css
:root {
  --udc-file-dropzone-border-style: solid;
  --udc-file-dropzone-bg: var(--muted);
  --udc-file-dropzone-bg-drag-over: color-mix(in oklch, var(--sem-success) 10%, transparent);
  --udc-file-dropzone-border-drag-over: var(--sem-success);
}
```

## Peer dependencies

Everything the components import that a host is likely to have too is a peer,
so there is one copy of it in the bundle:

- `@jsudc/core` ^0.8.1 — one copy of the protocol, shared with the host's
  own `UdcClient`;
- `react`, `react-dom` ^19 — one React, or hooks break (`react-dom` is marked
  optional: `@jsudc/react/headless` and `@jsudc/react/i18n` do not need it);
- `@tanstack/react-query` ^5 — one `QueryClient` context, shared with the
  host's own queries;
- `lucide-react` — the icons;
- `radix-ui` — the default UI kit (`@jsudc/react/ui`), the fallback when no
  other kit is given (see [Bring your own primitives](#bring-your-own-primitives));
  it and `lucide-react` are marked optional for the same reason, but the root
  entry, the renderers and `/ui` import them;
- **optional**, each needed only by its subpath (see [Renderers](#renderers)):
  `@tanstack/react-table` (table), `@dnd-kit/core` (kanban, tree, columns-menu-dnd),
  `@dnd-kit/sortable` and `@dnd-kit/utilities` (kanban, columns-menu-dnd), `leaflet` (map),
  `recharts` (chart), `react-router` (`@jsudc/react/react-router`, see
  [URL state](#url-state)). The package root imports none of them.

The regular dependencies are `clsx`, `tailwind-merge` and `marked` (the Doc
tab).

The map renderer imports `leaflet/dist/leaflet.css` itself; your bundler picks
it up from the `leaflet` you installed.

## Styling

Import the compiled stylesheet once, with or without Tailwind of your own:

```ts
import "@jsudc/react/styles.css";
```

It holds Tailwind's preflight, every utility the components use, the design
tokens of both themes and the library's few rules of its own. Every utility is
**`udc:`-prefixed** (Tailwind v4's `prefix(udc)`: `udc:flex`,
`udc:hover:bg-hover`), so it cannot collide with a host's own Tailwind: a
host's `.flex` and `.p-4` are its own, and the library's are `.udc\:flex`,
`.udc\:p-4`. A host that runs Tailwind v4 keeps its build as it is and
imports `styles.css` beside it; it does not `@source` the package (its
classes are already compiled, and a host's unprefixed Tailwind would not
generate them anyway). The build fails if the stylesheet ever carries an
unprefixed class (`scripts/check-css.mjs`).

The stylesheet also carries the library's base rules (`border-color` on `*`,
`body` font and colours, pointer cursor on buttons) in `@layer base`; any
unlayered CSS of the host wins over them.

### The scoped sheet: a stylesheet that leaves the host alone

`styles.css` is made for a page that is the library's: its preflight resets
every `h1`, `button` and list of the page, its `body` rule sets the page's
font and colours, and its tokens sit on `:root`, where they overwrite a
host's own `--background` or `--primary`. A host that embeds a view in pages
of its own imports the scoped sheet instead (one of the two, not both):

```ts
import "@jsudc/react/styles.scoped.css";
```

It has the same utilities, tokens and resets, applied only inside the
library's roots: `.udc-data-view`, and `.udc-scope` (`UDC_SCOPE_CLASS`), which
the default UI kit puts on everything it portals out of the view (dialogs,
popovers, menus, selects, tooltips, toasts). There is no rule on `*`, `html`,
`body` or `:root`, no global preflight and no `@property` registration, so
the host's elements compute exactly the styles they computed before; the
build fails if a selector of the sheet could match an element outside a root
(`scripts/check-scoped-css.mjs`), and a test compares the computed styles of a
host's page with and without it in headless Chrome.

| Situation                                                                | Sheet               |
| ------------------------------------------------------------------------ | ------------------- |
| the page is the library's (an admin, a back office), or a new app        | `styles.css`        |
| the view is a pane of the host's own pages, with the host's own base CSS | `styles.scoped.css` |
| the host's tokens share the generic names (`--background`, `--primary`)  | `styles.scoped.css` |

What changes with it:

- **Theming:** the tokens are declared on the roots, at zero specificity
  (`:where(.udc-data-view, .udc-scope)`), so the host restyles the library on
  the roots, not on `:root`: `.udc-data-view, .udc-scope { --primary: …; }`.
  `.dark` on any ancestor (or on the root itself) switches both themes as
  before.
- **Components outside a view:** a `LookupCombobox` or a schema dialog
  rendered by the host outside `<UdcDataView>` needs a root around it:
  `<div className={UDC_SCOPE_CLASS}>…</div>`. A host-supplied UI kit that
  portals its own content does the same if that content relies on the
  library's sheet.
- **The background:** a root paints none; the view sits on the host's pane.
- **The cascade:** the resets are in `@layer base` and the utilities in
  `@layer utilities`, as in `styles.css`, so an unlayered element rule of the
  host (`button { background: … }`) still reaches inside the view. Put the
  host's own base styles in a layer, or scope them, if they should not.

### Theming

Every colour, radius and font comes from a CSS variable on `:root` and
`.dark` (with the scoped sheet: on the library's roots, see above).
Restyling is redefining them after the stylesheet, no code:

```css
:root {
  --primary: oklch(0.55 0.2 150);
  --primary-foreground: white;
  --radius: 0;
  --font-sans: Georgia, serif;
}
.dark {
  --background: oklch(0.12 0.01 150);
}
```

The variables (`dist/tokens.css`, both themes):

| Variable                                                                                                        | What it paints                                                        |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `--background`, `--foreground`                                                                                  | the page behind the view, the text                                    |
| `--surface`, `--surface-raised`                                                                                 | panels, cards, cells; popovers and dialogs                            |
| `--muted`, `--muted-foreground`                                                                                 | quiet fills (skeletons, column backgrounds), secondary text           |
| `--border`, `--border-strong`, `--input`, `--ring`                                                              | hairlines, emphasised borders, inputs, focus rings                    |
| `--primary`, `--primary-foreground`                                                                             | the accent: primary buttons, active chips, links                      |
| `--hover`, `--selected`                                                                                         | row and item hover, selection                                         |
| `--shadow-pin`                                                                                                  | the shadow beside a pinned table column                               |
| `--sem-accent`, `--sem-success`, `--sem-warning`, `--sem-danger`, `--sem-info`, `--sem-muted`                   | the semantic tones (badges, row colours, kanban columns, map markers) |
| `--sem-accent-bg`, `--sem-success-bg`, `--sem-warning-bg`, `--sem-danger-bg`, `--sem-info-bg`, `--sem-muted-bg` | their background pairs                                                |
| `--chart-1` … `--chart-8`                                                                                       | the chart's series                                                    |
| `--radius`                                                                                                      | the base corner radius; every `rounded-*` step is a multiple of it    |
| `--font-sans`, `--font-mono`                                                                                    | the UI font, the font of code and ids                                 |

Dark mode is the `dark` class on any ancestor, usually `<html>`. The default
`--font-sans` is `Inter Variable` when the host loads it
(`@fontsource-variable/inter`), else the system UI font. `--radius` defaults
to `0.5rem`: the steps are `sm` ½, `md` ¾, `lg` 1×, `xl` 1½× of it, so
`--radius: 0` squares every corner and `--radius: 1rem` doubles them. The
compiled utilities read these variables themselves (`var(--radius)`,
`var(--font-sans)`), so the stylesheet's internal `--udc-*` names are not
part of the theme.

### Toolbar tokens

The data view's toolbar takes its sizes from CSS variables too, so a host
matches its own density beside the colour tokens instead of overriding the
toolbar's markup. None is set by the library: each is read with the toolbar's
default look as the fallback, so nothing changes until a host sets one. Set
them on `:root` / `.dark`, or on any wrapper around a view to restyle only
the views inside it.

| Variable                       | What it sizes or paints                                                                                        | Unset                                                                        |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `--udc-toolbar-control-height` | the search box, the Filter button, the filter chips, and the pages / infinite toggle when it is in the toolbar | 32 px search box and toggle (its segments 4 px less), 28 px chips and Filter |
| `--udc-toolbar-font-size`      | their text                                                                                                     | 13 px in the search box, 12 px the others                                    |
| `--udc-toolbar-line-height`    | their line height                                                                                              | inherited in the search box, 16 px the others                                |
| `--udc-toolbar-gap`            | the gap between the toolbar's groups (`toolbarStart`, search, chips, the end group, `toolbarEnd`)              | `0.5rem`                                                                     |
| `--udc-search-bg`              | the search box's ground                                                                                        | `var(--surface)`                                                             |
| `--udc-search-border`          | its border colour                                                                                              | `var(--input)`                                                               |
| `--udc-search-shadow`          | its shadow: any `box-shadow`, or `none`                                                                        | `0 1px 2px 0 #0000000d` (`shadow-xs`)                                        |
| `--udc-search-radius`          | its corners                                                                                                    | `calc(var(--radius) * 0.75)` (`rounded-md`)                                  |
| `--udc-search-inset`           | where its text starts, after the magnifier icon                                                                | `2rem`                                                                       |
| `--udc-search-inset-end`       | the room after its text, at the end (P11, 0.24.0); while the clear button shows, at least its `2rem`          | `2rem`                                                                       |
| `--udc-search-icon-size`       | the magnifier icon's width and height                                                                          | `1rem`                                                                       |
| `--udc-search-icon-inset`      | the icon's distance from the box's left edge                                                                   | `0.625rem`                                                                   |
| `--udc-search-width`           | its width                                                                                                      | `18rem`                                                                      |
| `--udc-count-color`            | the row count's colour                                                                                         | `var(--muted-foreground)`                                                    |
| `--udc-count-font-size`        | the row count's size                                                                                           | `0.75rem`                                                                    |

```css
/* 28 px controls, 12 px text, a quiet search box. */
:root {
  --udc-toolbar-control-height: 1.75rem;
  --udc-toolbar-font-size: 0.75rem;
  --udc-toolbar-line-height: 1rem;
  --udc-search-bg: transparent;
  --udc-search-border: var(--border);
  --udc-search-shadow: none;
  --udc-search-radius: 0.5rem;
  --udc-search-inset: 1.875rem;
}
```

The focus ring is unchanged (`--ring`): the search box's shadow is drawn by
its `udc-search` wrapper, not by the input, so `--udc-search-shadow: none`
does not take the ring with it. A smaller magnifier moves the text with it:
`--udc-search-icon-size: 0.75rem; --udc-search-icon-inset: 0.5rem;
--udc-search-inset: 1.625rem` is a 12 px icon 8 px from the edge and the text
at 26 px; the clear button at the right does not move. `--udc-toolbar-gap` is the space between the
toolbar's controls; the space under a toolbar that stands outside the frame is
`--udc-data-view-toolbar-gap` (`chrome.toolbarPlacement`). The radius token's
default is spelled out as `calc(var(--radius) * 0.75)` because the compiled
sheet has no `--radius-md` variable of its own.

The tokens are applied where the toolbar draws its controls: on its own
wrappers, and as `className` on the kit's `Input`, `Button` and `Segmented`.
With your own kit (`UdcProvider kit`) they reach your components when those
forward `className` — and then the classes carry their fallbacks as well, so
an unset token gives your search box, Filter button and toolbar toggle the
default look's height, text, ground, line and corners. Set the tokens to your
kit's values to keep your kit's look in the toolbar.

### Segmented tokens: the "Pages · Infinite" toggle

The ui kit's default `Segmented` is the pages / infinite toggle
(`data-testid="paging-toggle"`), the renderer tabs (`tab-switch`), the
calendar's and the planner's presets, the chart's window and the filter
builder's switches. It carries two stable hooks (M5, 0.21.0) — the group
`data-part="segmented"`, each option `data-part="segmented-item"` with Radix's
`data-state="on" | "off"` — and reads these tokens, each with the look of
0.20.0 as its fallback, so nothing changes until a host sets one:

| Variable                       | What it sizes or paints                         | Unset                                                         |
| ------------------------------ | ----------------------------------------------- | ------------------------------------------------------------- |
| `--udc-segmented-bg`           | the group's ground                              | `var(--muted)`                                                |
| `--udc-segmented-border-width` | the group's border width                        | `0px`                                                         |
| `--udc-segmented-border`       | the group's border colour                       | `var(--border)`                                               |
| `--udc-segmented-radius`       | the group's corners                             | `calc(var(--radius) * 0.75)` (`rounded-md`)                   |
| `--udc-segmented-item-height`  | an option's height; the group is it + 4 px      | `1.75rem` (in the toolbar: `--udc-toolbar-control-height` − 4 px) |
| `--udc-segmented-item-px`      | an option's left / right padding                | `0.625rem`                                                    |
| `--udc-segmented-item-gap`     | icon ↔ label inside an option                   | `0.375rem` (`gap-1.5`)                                        |
| `--udc-segmented-gap`          | between the options                             | `0.125rem` (`gap-0.5`)                                        |
| `--udc-segmented-item-radius`  | an option's corners                             | `calc(var(--radius) * 0.625)`                                 |
| `--udc-segmented-fg`           | an option's text                                | `var(--muted-foreground)`                                     |
| `--udc-segmented-weight`       | an option's weight                              | `500`                                                         |
| `--udc-segmented-on-bg`        | the picked option's ground                      | `var(--surface)`                                              |
| `--udc-segmented-on-fg`        | the picked option's text                        | `var(--foreground)`                                           |
| `--udc-segmented-on-weight`    | the picked option's weight                      | `500`                                                         |
| `--udc-segmented-on-shadow`    | the picked option's `box-shadow`, or `none`     | `0 1px 3px 0 #0000001a, 0 1px 2px -1px #0000001a` (`shadow-sm`) |

A bordered group with the picked option on `--selected`, weight 600, set on the
paging toggle only (scope to `.udc-toolbar` or `:root` to reach more of them):

```css
[data-testid="paging-toggle"] {
  --udc-segmented-bg: var(--surface);
  --udc-segmented-border-width: 1px;
  --udc-segmented-on-bg: var(--selected);
  --udc-segmented-on-weight: 600;
  --udc-segmented-on-shadow: none;
}
```

The border takes no room from the options: the group grows by twice its width,
except in the toolbar (`chrome.pagingTogglePlacement: "toolbar"`), where the
options give it back so the toggle stays as high as the search box
(`--udc-toolbar-control-height`, which there also sets the options' height and
text). The focus ring (`--ring`) is unchanged.

A host that wants its own component instead replaces `Segmented` in its ui kit
(`UdcProvider kit={{ ...defaultUiKit, Segmented: MySegmented }}`, the props are
`UiSegmentedProps`: `value`, `onChange`, `options`, `aria-label`, `className`,
`data-testid`). That changes every segmented control of every view; the tokens
can stay as narrow as one test id.

### Tooltip tokens

The default kit's `Tip` — the label of an icon button: the pager's, a row's
action icons, the live and stale marks, and any `Tip` of the host's — is an
inverted chip by default (`--foreground` on `--background`). It carries
`data-part="tooltip"` and reads these tokens (N7, 0.22.0), each with that look
as its fallback, so nothing changes until a host sets one:

| Variable                    | What it sizes or paints                                                    | Unset                                                         |
| --------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `--udc-tooltip-bg`          | its ground                                                                 | `var(--foreground)`                                           |
| `--udc-tooltip-fg`          | its text                                                                   | `var(--background)`                                           |
| `--udc-tooltip-border`      | a 1 px line's colour, drawn inside the box (the box does not grow)        | `transparent`                                                 |
| `--udc-tooltip-shadow`      | its `box-shadow`, or `none`                                                | `0 4px 6px -1px #0000001a, 0 2px 4px -2px #0000001a` (`shadow-md`) |
| `--udc-tooltip-padding`     | any `padding` value                                                        | `0.25rem 0.5rem`                                              |
| `--udc-tooltip-font-size`   | its text size                                                              | `0.75rem`                                                     |
| `--udc-tooltip-line-height` | its line height                                                            | `calc(1 / 0.75)` (16 px at 12 px)                             |
| `--udc-tooltip-font-weight` | its weight                                                                 | `500`                                                         |
| `--udc-tooltip-radius`      | its corners                                                                | `calc(var(--radius) * 0.75)` (`rounded-md`)                   |

A floating panel like the popover's, 6 px × 12 px, in both themes:

```css
:root {
  --udc-tooltip-bg: var(--surface-raised);
  --udc-tooltip-fg: var(--foreground);
  --udc-tooltip-border: var(--border);
  --udc-tooltip-padding: 0.375rem 0.75rem;
}
```

The tooltip is portalled to `<body>` with the `udc-scope` class; no sheet of
the library declares these variables, `styles.scoped.css` included, so the
values a host puts on `:root` / `.dark` reach it. The line is an outline 1 px
inside the box, over the padding's outer pixel: the box measures the same with
and without it.

Its distance from the trigger is a prop, not a token: `TooltipProvider`'s
`sideOffset` sets it for every `Tip` under it, the library's own included, and
a `Tip`'s own `sideOffset` wins over it. Unset, 6 px.

```tsx
<TooltipProvider delayDuration={400} sideOffset={4}>…</TooltipProvider>
<Tip label="Export" sideOffset={8}>…</Tip>
```

### Floating panel tokens

A floating panel — the dropdown menu and its sub menus (a card's, a row's, a
column header's menu), the popover (the columns menu, the filter builder, the
filter chips', the date picker's and the calendar's panels, a `Command` in a
`Popover`), the hover card, the select's list and the lookup combobox's list —
draws with the page's `--border` and `--hover` by default. These tokens (N8,
0.22.0) give a panel its own, each with today's look as its fallback, so
nothing changes until a host sets one:

| Variable                 | What it paints                                                                                        | Unset                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `--udc-float-border`     | the panel's edge, and every separator and inner line inside it                                        | `var(--border)`                                                                                 |
| `--udc-float-hover`      | an item under the pointer or the keyboard: a highlighted menu, select or `Command` item, an open sub trigger | `var(--hover)`                                                                           |
| `--udc-float-selected`   | a picked item's fill, wherever a panel draws one (a range in the date picker's calendar)              | `var(--selected)`                                                                               |
| `--udc-menu-shadow`      | the dropdown menu's `box-shadow` and its sub menus', or `none`                                        | `shadow-lg` in black at 5 %, 40 % in `.dark`                                                    |
| `--udc-popover-shadow`   | the popover's, the hover card's, the select's (a `Command` in a popover has the popover's), the lookup combobox's list | as the menu's; the lookup list `shadow-md`                                       |
| `--udc-menu-min-width`   | the dropdown menu's least width, its sub menus' too (P14)                                             | `12rem` (`min-w-48`); a sub menu `10rem` (`min-w-40`)                                           |
| `--udc-menu-radius`      | the dropdown menu's corners and its sub menus' (P14); an item's corners are three quarters of them   | `var(--radius)` (`rounded-lg`); an item `calc(var(--radius) * 0.75)` (`rounded-md`)             |

vivex-crm-app's design: the panel a step above the page (gray-800 in dark),
its lines and hover a step up with it (gray-700), and its own shadow:

```css
:root {
  --udc-float-border: #e5e7eb;
  --udc-float-hover: #f3f4f6;
  --udc-menu-shadow: 0 8px 20px -6px rgb(0 0 0 / 18%), 0 0 16px -4px rgb(0 0 0 / 12%);
  --udc-popover-shadow: 0 8px 20px -6px rgb(0 0 0 / 18%), 0 0 16px -4px rgb(0 0 0 / 12%);
}
.dark {
  --surface-raised: #1f2937;
  --udc-float-border: #374151;
  --udc-float-hover: #374151;
  --udc-menu-shadow: 0 8px 20px -6px rgb(0 0 0 / 48%), 0 0 16px -4px rgb(0 0 0 / 32%);
  --udc-popover-shadow: 0 8px 20px -6px rgb(0 0 0 / 48%), 0 0 16px -4px rgb(0 0 0 / 32%);
}
```

Every floating content element carries the class `udc-float` beside
`udc-scope`. Inside it, `--border`, `--hover` and `--selected` are re-pointed
to the three colour tokens, so whatever reads them there follows the panel: a
`Command` in a `Popover`, the kit's buttons and inputs in the filter builder,
and content of the host's own. A host's own floating element can carry
`udc-float` to get the same. Outside a panel nothing reads the tokens: a table
row's hover and selection, the toolbar, the cards and a `Command` on the page
keep the page's. No sheet of the library declares these variables,
`styles.scoped.css` included, so the values a host puts on `:root` / `.dark`
reach the portalled panel; there is no need for a rule on Radix's
`[data-radix-popper-content-wrapper]`.

The panel is portalled to `<body>`, so a token on the board, the table or any
other ancestor of the trigger does **not** reach it. For one menu rather than
all of them, set `--udc-menu-min-width` / `--udc-menu-radius` on the panel's
own class: a `className` on `DropdownMenuContent` in the host's own menus, the
kanban card menu's `udc-kanban-card-menu` (or `kanban.cardMenuClassName`):

```css
.udc-kanban-card-menu { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }
```

### Table tokens

The table's header and its cell padding are CSS variables as well, read with
today's look as the fallback (none is set by the library). They reach every
header cell — the view columns, pinned ones, the checkbox, row-actions,
add-column and filler cells, so no `--muted` patch shows through anywhere — the
column menu's fade, and the body and skeleton cells.

| Variable                         | What it sizes or paints                                                                       | Unset                     |
| -------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------- |
| `--udc-table-header-height`      | the header row's height                                                                       | `2.25rem`                 |
| `--udc-table-header-weight`      | the header labels' weight (their size stays 12 px)                                            | `500`                     |
| `--udc-table-header-bg`          | the ground of every header cell, pinned ones included, and the column menu's fade             | `var(--muted)`            |
| `--udc-table-header-color`       | the header labels' colour (a sorted or hovered label is `--foreground`)                       | `var(--muted-foreground)` |
| `--udc-table-header-line`        | the line under the header, a `border-bottom` value                                            | `1px solid var(--border)` |
| `--udc-table-header-shadow`      | a `box-shadow` on every header cell, e.g. the line as an inset shadow                         | `none`                    |
| `--udc-table-cell-px`            | the left / right padding of a header label and of a body cell                                 | `0.75rem`                 |
| `--udc-table-sort-color`         | the sorted column's ↑ / ↓                                                                     | `var(--primary)`          |
| `--udc-table-sort-rest-opacity`  | an unsorted column's ↕ at rest, with `sortIndicator="always"`                                 | `0.4`                     |
| `--udc-table-divider-color`      | the column dividers at rest, with `columnDividers`                                            | `var(--input)`            |
| `--udc-cell-empty-color`         | the "—" of a blank cell, in every table cell (and a card's field, metric, sparkline or heading with no value) | `var(--muted-foreground)` at 50% |

```css
/* A 40 px header, 600 labels, a lighter ground with an inset line, 16 px cells. */
:root {
  --udc-table-header-height: 2.5rem;
  --udc-table-header-weight: 600;
  --udc-table-header-bg: oklch(0.976 0.0025 256);
  --udc-table-header-line: 0 none;
  --udc-table-header-shadow: inset 0 -1px 0 var(--border);
  --udc-table-cell-px: 1rem;
  --udc-table-sort-color: var(--link);
  --udc-table-divider-color: var(--input);
}
```

The header tokens do not touch the body: a row is as high as before
(`row_height`; `--udc-table-row-height` on the table's root reads the height
the rows have, it does not set it). Column widths do not depend on `--udc-table-cell-px` either:
the table lays out with `table-layout: fixed`, the padding sits inside each
column's width, and pinned columns are offset by the columns' widths. The
example app's `/header/companies` and `/header/boards` set these tokens with
`sortIndicator="always"` and `columnDividers`.

### Pager and footer tokens

The footer bar under a table or the cards — the pager in `pages` mode and
Infinite's last line ("All N rows loaded", "Loading more…"), inline or pinned
(`chrome.footerPlacement`) — reads these, each with 0.22.0's look as the
fallback (none is set by the library). They are applied where jsudc draws the
pager: on its own boxes and as `className` on the kit's `Button`, so a host's
kit (`UdcUiProvider`) follows them when its `Button` forwards `className`.

| Variable                     | What it sizes or paints                                                                    | Unset                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `--udc-footer-height`        | the bar's min height: the pager and the pinned line; the inline line's height              | `2.75rem`; the inline line `3rem`                                     |
| `--udc-footer-padding`       | its padding, any `padding` value                                                           | the pager `0.25rem 0.75rem` (compact `0.5rem 0.75rem`), the pinned line `0 0.75rem`, the inline line `0` |
| `--udc-footer-fg`            | Infinite's line's text                                                                     | `var(--muted-foreground)`                                             |
| `--udc-pager-fg`             | the pager's range ("Rows 1–10 of 23") and "Page N of M"                                    | `var(--muted-foreground)`                                             |
| `--udc-pager-nav-fg`         | Previous / Next and First / Last, word and chevron (on hover `--foreground`, as before)    | `var(--muted-foreground)` (the ghost button's)                        |
| `--udc-pager-icon-size`      | their chevrons                                                                             | `1rem`                                                                |
| `--udc-pager-nav-gap`        | chevron ↔ word (`chrome.pager.navLabels`)                                                  | `0.25rem`                                                             |
| `--udc-pager-nav-px`         | Previous / Next with their word: the padding on both sides (P8, 0.24.0)                    | unset: `0.375rem` on the chevron's side, `0.625rem` on the word's     |
| `--udc-pager-gap`            | between the page buttons                                                                   | `0.125rem`                                                            |
| `--udc-pager-radius`         | the corners of every button of the pager                                                   | `calc(var(--radius) * 0.75)` (`rounded-md`)                           |
| `--udc-pager-current-border` | the current page's line, with `chrome.pager.current: "outline"`                            | `color-mix(in oklab, var(--border-strong) 80%, transparent)` (the outline button's) |
| `--udc-pager-current-shadow` | its shadow, any `box-shadow`                                                               | `0 1px 2px 0 #0000000d` (the outline button's `shadow-xs`)            |

```css
/* vivex-crm-app's footer: foreground text, 12 px chevrons 6 px from the word, pages 4 px
   apart, the current page with a light line, a small shadow and 8 px corners, a 45 px bar. */
.udc-data-view {
  --udc-footer-height: 45px;
  --udc-footer-padding: 8px 12px;
  --udc-footer-fg: var(--foreground);
  --udc-pager-fg: var(--foreground);
  --udc-pager-nav-fg: var(--foreground);
  --udc-pager-icon-size: 0.75rem;
  --udc-pager-nav-gap: 0.375rem;
  --udc-pager-gap: 0.25rem;
  --udc-pager-radius: 0.5rem;
  --udc-pager-current-border: oklch(0.928 0.006 264.531);
  --udc-pager-current-shadow: 0 1px 2px 0 #0000000d;
}
/* Infinite's line its own height and padding: 41 px, 12 px all round. */
.udc-data-view [data-part="infinite-footer"] {
  --udc-footer-height: 41px;
  --udc-footer-padding: 12px;
}
```

One `--udc-footer-height` serves the pager and Infinite's line; set it on the
line itself (`[data-part="infinite-footer"]`) to give them two, as above. The
compact pager (narrow, `data-compact`) keeps its own 0.5rem gap between the
range and the pages: `--udc-footer-padding` sets only the box around its two
lines, in both layouts. For no shadow on the current page set
`--udc-pager-current-shadow: 0 0 #0000` rather than `none`: the shadow shares
`box-shadow` with the focus ring, and `none` would leave the ring out of the
list. The current page's line keeps the outline button's 1 px width; a filled
current page (`current: "filled"`) reads only `--udc-pager-radius`.

### Stable classes

Next to its utilities every structural element carries a class that does not
change with them, for plain-CSS overrides:

| Class                | Element                                           |
| -------------------- | ------------------------------------------------- |
| `udc-data-view`      | the whole view (header, toolbar, the renderer)    |
| `udc-scope`          | a portalled dialog, popover, menu, tooltip, toast |
| `udc-toolbar`        | the toolbar: search, chips, filter builder, count (its groups: `data-part`, see [The toolbar for a host](#the-toolbar-for-a-host-oncount-a-slot-after-the-search-stable-parts)) |
| `udc-search`         | the search box (`data-part="toolbar-search"`)     |
| `udc-filter-chip`    | one filter chip                                   |
| `udc-table`          | the table's `<table>`                             |
| `udc-row`            | a table row (`<tr>`)                              |
| `udc-cell`           | a table cell (`<td>`)                             |
| `udc-pager`          | the pager under the table or the cards            |
| `udc-card`           | one card of the card grid                         |
| `udc-kanban`         | the kanban board                                  |
| `udc-kanban-column`  | a kanban column                                   |
| `udc-kanban-cell`    | a cell of the lanes board (bucket × lane)         |
| `udc-kanban-card`    | a kanban card                                     |
| `udc-calendar`       | the calendar                                      |
| `udc-calendar-event` | an event (time grid block, month chip)            |
| `udc-tree`           | the tree                                          |
| `udc-tree-node`      | one node of the tree (with its children)          |
| `udc-map`            | the map's Leaflet container                       |
| `udc-chart`          | the chart tab                                     |
| `udc-schema-editor`  | the field form and the delete-field dialog        |

```css
/* Denser table rows, a bolder first column, square cards. */
.udc-table .udc-row {
  height: 28px !important; /* the row height is an inline style */
}
.udc-table .udc-row .udc-cell:first-child {
  font-weight: 600;
}
.udc-card {
  border-radius: 0;
}
```

With row activation on, the active row and card also carry
`data-active="true"` (`.udc-row[data-active] .udc-cell { … }`).

A rule of the host's own (unlayered) CSS wins over the library's utilities,
which sit in Tailwind's `@layer utilities`, without `!important`; only inline
styles (row height, column widths, pinned offsets) need it.

## i18n

`UdcI18nProvider` ships the library's strings (section `APP`) in `en`, `sr`,
`de` and `it` (`LOCALES`).
`t(section, term)` looks in the field labels of the collection's schema first,
then in your `messages`, then in the library's dictionary, in the current
locale and then in English; a term found nowhere is humanised (`revenue_eur` →
`Revenue eur`).

```tsx
import { type Messages, UdcI18nProvider } from "@jsudc/react";

const messages: Messages = {
  // the collection's title, and its own field labels and strings
  COLLECTIONS: { COMPANIES: { en: "Companies", sr: "Preduzeća" } },
  TBL_COMPANIES: {
    __DESCRIPTION: { en: "Our customers", sr: "Naši klijenti" },
    REVENUE_EUR: { en: "Revenue (EUR)", sr: "Prihod (EUR)" },
  },
  // override one library string, in one locale
  APP: { RETRY: { en: "Reload" } },
};

<UdcI18nProvider messages={messages}>…</UdcI18nProvider>;
```

- Sections are `COLLECTIONS` (titles), `TBL_<COLLECTION>` (a collection's
  field labels — term = field name upper-cased — plus `__DESCRIPTION` under
  the title, `SEARCH_PLACEHOLDER`, `SEARCH_LABEL` (the search input's accessible
  name, else `APP.SEARCH`; 0.19.0) and the empty state) and `APP`.
- **One collection's empty state**: `EMPTY_TITLE`, `EMPTY_PLAIN` (no rows) and
  `EMPTY_BODY` (no rows match the user's filters) are looked up in
  `TBL_<COLLECTION>` first, then in `APP`. Reword one collection there and
  every other view keeps the app's wording; a term the section leaves out
  comes from `APP`. A chart's `empty_label` still wins over both.

  ```tsx
  const messages: Messages = {
    TBL_MAIL_MESSAGES: { EMPTY_PLAIN: { en: "No messages here.", sr: "Ovde nema poruka." } },
  };
  ```
- **Another locale** is just strings in it: add `fr` to the terms you translate
  and it is offered (`useI18n().locales` is `en`, `sr`, `de`, `it` and every
  locale your messages use); missing terms fall back to English. Pass
  `locales` to offer fewer.
- **The `Intl` tag per locale.** Numbers and dates are formatted with
  `intlLocale`: the built-in locales are mapped (`INTL_LOCALE`: `en` →
  `en-US`, `sr` → `sr-Latn-RS`, `de` → `de-DE`, `it` → `it-IT`), any other is
  used as it is. `intlLocales` overrides that mapping for one provider; every
  date, number and byte cell, the pager and the charts follow it:

  ```tsx
  // English with dates day first and a 24-hour clock: "24 Nov 2026, 00:01"
  <UdcI18nProvider intlLocales={{ en: "en-GB" }}>…</UdcI18nProvider>
  ```
- **One date and one datetime pattern for the whole app** (J6). `dateFormat` and
  `dateTimeFormat` take the `date_format` transform's tokens (`YYYY`, `MMM`, `MM`, `DD`, `HH`,
  `mm`, `ss`; anything else is printed as it is —
  [the list](https://github.com/digital-cube/jsudc/blob/main/website/src/content/docs/concepts/i18n.mdx#date-and-datetime-patterns)):

  ```tsx
  // 13/04/2022 for a date, 07/12/2026, 01:23 for a datetime, everywhere
  <UdcI18nProvider dateFormat="DD/MM/YYYY" dateTimeFormat="DD/MM/YYYY, HH:mm">…</UdcI18nProvider>
  ```

  A column's own `date_format` transform wins; then the provider's pattern; then today's `Intl`
  format (`Apr 13, 2022`, `Dec 7, 2026, 1:23 AM`), so leaving the props out changes nothing. A
  `date` is a civil day and never moves; a `datetime` is read on the display zone's clock
  (`TimezoneProvider`), and a column's `datetime_offset` suffix still follows it. They apply to
  table cells, the cards renderer, kanban cards (the due date, a date field of the footer), the
  card detail dialog and record views, the calendar's event detail, a map's popups, the chart's
  tooltips, the filter pills' date operands, a source's modified time and the date picker's
  default `format`. Not to the calendar's and the chart's own headings and axes (layouts, not
  values) nor to the freshness text. Read them with `useI18n().dateFormat` /
  `.dateTimeFormat`, or as the object the headless formatters take, `useDatePatterns()`:
  `displayText(v, column, kind, locale, intlLocale, timeZone, useDatePatterns())`,
  `formatDate(v, intlLocale, pattern?)`, `formatDateTime(v, intlLocale, zone?, offset?,
  pattern?)`. `useDateFormat()` (root entry) gives `{ date(v), dateTime(v, zone?, offset?) }`
  already bound to the provider's locale, patterns and display zone.
- **`<html lang>`.** The provider writes the current locale's `Intl` tag to
  `document.documentElement.lang` (`sr-Latn-RS`, not the bare `sr`, which
  reads as Cyrillic), after render. A host that keeps `<html lang>` itself
  passes `htmlLang={false}` and the provider never touches it.
- **Who owns the locale**: by default the provider does, remembered in
  `localStorage` (`udc-locale`). Pass `locale` and `onLocaleChange` to keep it in
  your own state, a URL or a user profile.
- **Plural messages.** A term's text in a locale may be an object with a form
  per plural category instead of a string — `{ one, few, many, other }`, any
  of `zero`, `one`, `two`, `few`, `many`, and `other`, which is required.
  `t(section, term, { n })` picks the form `Intl.PluralRules(intlLocale)`
  gives for the number `n` (a category the message lacks falls back to
  `other`) and fills `{n}` formatted in the locale ("1.234"). Serbian has
  `one` (1, 21, 31…), `few` (2–4, 22–24…) and `other` (0, 5–20, 25…).
  `n` must be a number; with none, `other` is used. Plain strings work as
  before (a number in their variables is not reformatted).

  ```tsx
  const messages: Messages = {
    APP: {
      // every board's lane count: "1 item" / "2 items"
      KANBAN_LANE_COUNT_LABEL: {
        en: { one: "{n} item", other: "{n} items" },
        sr: { one: "{n} stavka", few: "{n} stavke", other: "{n} stavki" },
      },
    },
  };
  t("APP", "KANBAN_LANE_COUNT_LABEL", { n: 22 }); // sr: "22 stavke"
  ```

  `formatMessage(message, vars, intlLocale)` and
  `pluralCategory(n, intlLocale)` are exported for a host's own components
  (React Native shares this i18n layer through `@jsudc/react/i18n`).
- `useI18n()` gives `t`, `tMaybe` (`null` when missing), `locale`,
  `intlLocale`, `locales` and `setLocale` to your own components too.

## Sessions

A host with a cookie session and a CSRF token uses the client as it is: the
`UdcClient` of `@jsudc/core` reads its `headers` per call when they are a
function, sends cookies to another origin with `credentials: "include"`, and
turns "not signed in" — an HTTP 401 in front of `/udc`, or the server's
in-protocol refusal (`forbidden`, `details.reason: "unauthenticated"`) — into
one error, `isUnauthenticated(err)`. That error is never retried. The library
does two things with it:

- **`createUdcQueryClient({ onUnauthenticated })`** calls your callback when a
  query or a mutation fails that way: the one place to send the user to your
  login. It is called once per burst — the failures that arrive together (every
  query of a page) make one call — and again only after
  `unauthenticatedQuietMs` (default 2000) without such a failure.
  `createUdcQueryClient()` without arguments works as before.
- **The error state** of every view says the user is signed out
  (`APP.SIGNED_OUT_TITLE`, `APP.SIGNED_OUT_BODY`, overridable like every other
  term) instead of the generic failure with Retry.

```tsx
import { UdcClient } from "@jsudc/core/client";
import { createUdcQueryClient, UdcDataView, UdcProvider } from "@jsudc/react";
import { RENDERERS } from "@jsudc/react/all";
import { QueryClientProvider } from "@tanstack/react-query";

// Django-style: the session cookie travels by itself, the CSRF token is a cookie
// the page reads and echoes in a header — read on every call, so a new session
// (and a new token) needs no new client.
const csrfToken = () => document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? "";

const client = new UdcClient({
  httpUrl: "https://api.example.com",
  credentials: "include", // cookies to another origin; leave it out on the same origin
  headers: () => ({ "x-csrftoken": csrfToken() }),
});

const queryClient = createUdcQueryClient({
  // once, however many queries of the page were refused together
  onUnauthenticated: () => {
    const next = encodeURIComponent(location.pathname + location.search);
    location.assign(`/login?next=${next}`);
  },
});

<UdcProvider client={client} renderers={RENDERERS}>
  <QueryClientProvider client={queryClient}>
    {/* …the other providers of the quick start… */}
    <UdcDataView collection="messages" />
  </QueryClientProvider>
</UdcProvider>;
```

An HTTP 403 is `forbidden` with `details.http_status: 403`: also not retried,
shown as the generic failure, and not passed to `onUnauthenticated`. Login
screens, token refresh and storing the session are the host's.

## Lookups and drill-down

A `lookup` / `lookup_array` field (see `@jsudc/core`) holds the key of a row of
another collection. The library resolves the labels on the client; the server
only stores and filters keys.

- **The cell** shows the target's `label_field` as a link to the target
  collection filtered by that key (`?f=` with `{field: <key field>, op: eq}`),
  and the bare key until the label arrives or when no target row has it. A
  `lookup_array` is a row of such chips; `extra_fields` are the link's tooltip.
  Cards, the kanban card's detail and the calendar's event detail draw the same
  cell; the kanban card's avatars read the labels of an `assignees_field` that
  is a `lookup_array`. In an `editable` cell a plain click on a label stays in
  the cell (double-click edits) and Cmd / Ctrl-click opens the target. A filter
  pill on a lookup field shows the labels too.
- **Coloured chips.** With `lookup.color_field` (`@jsudc/core` 0.8.0) each
  chip of a `lookup_array` takes the colour of its target row: the value of that
  field, a named palette value, is the chip's `data-color`. A tone of the
  palette (`accent`, `success`, `warning`, `danger`, `info`, `muted`,
  `default`) draws as that tone's badge, in both themes. Any other name is the
  host's to map, through two variables on the chip (class `udc-lookup-chip`):

  ```css
  .udc-lookup-chip[data-color="red"] { --udc-chip-bg: oklch(0.95 0.04 25); --udc-chip-fg: oklch(0.5 0.19 25); }
  .dark .udc-lookup-chip[data-color="red"] { --udc-chip-bg: oklch(0.32 0.08 25); --udc-chip-fg: oklch(0.85 0.09 25); }
  ```

  A name the host does not map, and a row with no value there, draw the
  default chip. A single `lookup` stays a plain link.
- **Chip size.** A long chip ends in "…" inside its rounded box. The chip is
  at most `--udc-chip-max-width` wide (default `12em`); when the chips do not
  fit in the cell, the first keep their width and the last visible one
  shrinks, down to `--udc-chip-min-width` (default `2.5rem`). The chip is
  `--udc-chip-height` high (default `1.25rem`); its text is
  `--udc-chip-font-weight` (default `500`) at `--udc-chip-font-size` (default
  `11px`). A kanban card's tags read the same height and size:

  ```css
  .udc-lookup-chip { --udc-chip-max-width: 10em; --udc-chip-font-weight: 600; --udc-chip-font-size: 11.5px; }
  ```
- **Chips that are not links.** A host with no view of the target collection
  (one embedded table, no `/c/<target>`) returns `null` from `UdcLinks.href`
  (or `collectionPath`) for it: the chips and labels of that lookup are then
  plain text, and a click on one is the row's (`onRowActivate`, `row_link`).
  A `row_link` to such a collection does nothing.

  ```tsx
  <UdcProvider client={client} links={{ href: () => null, navigate: () => {} }}>…</UdcProvider>
  ```
- **One call per lookup field**, not per cell: the table (and the kanban
  board) resolve the keys of the rows on screen with `useLookupBatch` and hand
  them down through `<UdcLookupBatch>`. A `LookupValue` outside a batch
  resolves its own keys.
- **The `select` chip** over a lookup field lists the target's rows by label
  and filters by key (`in`). Up to 50 rows are listed as they are; a larger
  target gets a search box that asks the server (`contains` on `label_field`).
- **Inline edit**: an `editable` lookup column edits with a combobox that
  searches the target. On a `lookup` a pick writes the key ("none" clears it);
  on a `lookup_array` picks add and remove keys (Backspace removes the last),
  and Enter on an empty search writes the list. Escape cancels.
- **Drill-down**: a view with `row_link` opens the linked collection, filtered
  by a value of the clicked row, on a row click; Cmd / Ctrl-click and the
  middle button open a new tab. Rows show a pointer. A click in an editable
  cell, on a link or a control, or on a cell's own `data-row-activate="false"`
  trigger stays where it is (double-click still edits).
  A drill-down onto a kanban collection lands on the linked board: without a
  `?board=`, the board select (kanban and calendar) follows an `eq` on
  `kanban_options.ticket_board_field` in the filter.

```ts
const { row, rows, isLoading } = useUdcLookup("boards", ["b1", "b2"]); // keys are ids
const people = useUdcLookup(def.lookup, row.assignees as string[]); // a lookup block
```

`useUdcLookup(target, keys)` makes one `list` with an `in` filter over the
key field, cached under `["udc", "lookup", collection, sortedKeys]`; a write
to the target collection (`useUdcMutate`) invalidates it.

**Where links go.** The library has no routes of its own, so the host says
where a collection's view is mounted. Under react-router:

```tsx
<UdcReactRouterUrlState collectionPath={(c) => `/udc/${c}`}>…</UdcReactRouterUrlState>;
```

Otherwise pass `links={{ href, navigate }}` to `UdcProvider` (`UdcLinks`).
Without either, links go to `/c/<collection>` and are followed with
`history.pushState` and a `popstate` event (`defaultUdcLinks`). An `href` (or
`collectionPath`) that returns `null` says the app has no view of that
collection: its lookups are plain text and a `row_link` to it does nothing.

## API

The package root (`dist/index.d.ts`) has the data view, the providers, the
registry and everything not tied to one renderer. Beyond the above:
`createRendererRegistry`, `rendererEntry`, `rendererTabs`, `resolveTab`,
`UdcRenderersProvider`, `useRendererRegistry` and the `RendererProps` /
`RendererEntry` / `RendererDefinition` / `RendererRegistry` types;
`EmptyState` / `ErrorState` / `NoRendererState`; the `UdcQueryClientOptions` type;
the row activation `useRowActivation`, `rowActivationEnabled`, `ownsKeys`
and the `RowActivationProps` / `RowActivation` / `RowActivationRowProps` /
`UseRowActivationOptions` types; the selection `useRowSelection` with its
pure operations and the `RowSelection` / `RowSelectionState` types; the bulk
actions `UdcActionsProvider`, `useBulkActionHandlers`, `planBulkAction`,
`bulkActionEligible`, `selectionTarget`, `MATCH_ALL` and the
`BulkActionContext` / `BulkActionHandler` / `BulkActionHandlers` /
`BulkActionPlan` types; the row actions `rowActionDefs`, `rowActionsDisplay`,
`eligibleRowActions`, `isRowMenuKey`, `RowActionsControls`, `useRowMenu`,
`rowMenuHandlers`, `rowActionsColumnWidth` and the `RowActions` /
`RowActionsDisplay` / `RowMenuState` / `RowMenuVia` /
`RowActionsControlsProps` / `RowMenuKeyEvent` types; the host's icons
`UdcIconsProvider`, `useIconRegistry`, `registeredIcon`, `mergeIconRegistries`,
`bareIconName` and the `IconRegistry` / `UdcIconsProviderProps` types (see
[Row actions](#row-actions)); the hooks `useUdcMutateMany`, `useUdcAction` and the
cache helpers `applyToListRows`, `mutateManyTouches`, `callAction`; the cells `createCellRegistry`,
`cellComponent`, `mergeCellRegistries`, `UdcCellsProvider`, `useCellRegistry`
and the `CellProps` / `CellComponent` / `CellDefinition` / `CellRegistry`
types; `mergeMessages`, `makeT`,
`lookup`, `schemaLabelTerms`, `tableSection`, `TRANSLATIONS`, `LOCALES`;
`cn` (tailwind-merge set up for the `udc:` prefix), `storage`, `humanize`;
`UdcUrlStateProvider`, `useUrlSearchParams`, `windowLocationAdapter`,
`prefixUrlStateAdapter`, `createMemoryUrlStateAdapter` and the
`UrlStateAdapter` / `MemoryUrlStateAdapter` types; the embedding types
`UdcDataViewChrome` / `UdcDataViewChromePreset` with `resolveChrome`, and
`UDC_SCOPE_CLASS` (also on `@jsudc/react/ui`); `UdcUiProvider`, `useUiKit`, `resolveUiKit` and the
`UiKit` / `ResolvedUiKit` types with its props types; `DatePicker`, `DateRangePicker`, `Calendar` (also on
`@jsudc/react/ui`) with the `DateRange` and `Weekday` types; `resolveIcon` (a registered icon first, given the registry)
with the `lucide:<name>` icons the package bundles (`LUCIDE_ICONS`); and the zone helpers `allZones`, `offsetLabel`,
`zoneCity`; the lookups: `useUdcLookup`, `useUdcLookups`, `useLookupBatch`,
`UdcLookupBatch`, `LookupValue`, `useLookupLabels`, `useLookupOptions`,
`LookupSelectChip`, `LookupCombobox`, `UdcLinksProvider`, `useUdcLinks`,
`defaultUdcLinks`, `filterHref`, `followLink` (the hooks without markup are in
`@jsudc/react/headless` too); the change feed: `useUdcChanges`,
`useUdcChangeFeed`, `UdcChangeFeed`, `LiveIndicator` and the
`UdcChangeFeedOptions` / `UdcChangeFeedStatus` / `UseUdcChangesOptions` /
`UdcChangesResult` types (see [Live updates](#live-updates)).

The subpaths: one per renderer and `@jsudc/react/all` (see
[Renderers](#renderers)), `@jsudc/react/headless` (see [Headless](#headless)),
`@jsudc/react/i18n` (the i18n exports alone: see
[Platform seams](#platform-seams)),
`@jsudc/react/ui` (`defaultUiKit` and its primitives: `Button`, `Dialog`,
`Toaster`, `TooltipProvider`, …, and the standalone `HoverCard`, `Command` and `Sheet` families, `Stepper`, `Progress` and `FileDropzone`), `@jsudc/react/react-router`
(`UdcReactRouterUrlState`), `@jsudc/react/styles.css`,
`@jsudc/react/styles.scoped.css` (see [Styling](#styling)) and
`@jsudc/react/tokens.css`.

The build is ESM only, one file per source module (tree-shakeable), one
`dist/<subpath>.js` with its `dist/<subpath>.d.ts` per entry; every dependency
and peer stays an import.

## Develop

```sh
nvm use          # Node 24
npm ci           # also builds dist (prepare)
npm run typecheck
npm run lint     # Biome
npm test         # Vitest + Testing Library in jsdom, no server needed
npm run build    # vite build (lib mode) + tsc (.d.ts) + Tailwind CLI (dist/styles.css)
```

## License

MIT, see [LICENSE](LICENSE).
