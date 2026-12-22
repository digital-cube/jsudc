# @jsudc/react-native

[![npm](https://img.shields.io/npm/v/@jsudc/react-native)](https://www.npmjs.com/package/@jsudc/react-native)

React Native components for UDC (Universal Data Collection) collections: the same `view.yaml`
that [`@jsudc/react`](https://github.com/digital-cube/jsudc/tree/main/packages/react) draws in a
browser, drawn with native components on a phone. Give it a collection name and `<UdcDataView>`
asks a UDC server what the collection is (`describe`) and draws it: search, quick filters and a
filter builder, sorting, paging, and one tab per renderer the view declares — **table**,
**cards**, **kanban**, **calendar**, **tree**, **map** (MapLibre) and **chart** — with a record
sheet that edits a row, selection and bulk actions, row actions on a swipe, drag and drop with a
no-drag path beside every drag, and a Fields screen that edits the schema at runtime.

It stands on the same headless layer as the web package: queries, filters, URL-state codecs,
every renderer's model, the drop planners and the action plans all come from
`@jsudc/react/headless`, so a view behaves on a phone as it does on the web, feature for feature
([the parity table](#parity-with-jsudcreact) says where and how a phone differs). It reaches
`@jsudc/react` only through `@jsudc/react/headless` and `@jsudc/react/i18n`, and never imports
`react-dom`, `window`, `document` or `localStorage` (a test walks its imports).

What is in the package:

- **`UdcProvider`** (the client, the query client, the storage, the theme, i18n, the kit, the
  change feed and the links in one provider) and **`createNativeUdcClient`** (a `UdcClient` whose
  `fetch` streams, so live updates work);
- **`UdcDataView`** and **`createRendererRegistry`**; each renderer is a subpath of its own
  (`@jsudc/react-native/table`, `/cards`, `/kanban`, `/calendar`, `/tree`, `/map`, `/chart`), so
  an app bundles, and installs the peers of, only the renderers it registers; `/all` has them all;
  there is no planner (the web's `@jsudc/react/planner`): a view that lists `planner` draws its
  tab disabled, as for any renderer not registered, and opens on its `default_renderer` or the
  first tab it lists that is registered;
- the **record sheet** (`RecordSheet`, `RecordFields`, `FieldEditor`, `LookupPicker`), the
  **filter builder** (`FilterBuilderScreen`, `FilterPills`), `CellValue`, and the
  **schema editor** (`@jsudc/react-native/schema-editor`);
- **`@jsudc/react-native/expo-router`**: links between collections as router pushes, and a
  screen's view state in its route parameters (deep links);
- a **theme** generated from the web's design tokens (light and dark), `themesFromCss` for a
  brand written as CSS, and a **native kit** (`Button`, `Sheet`, `Menu`, `Picker`, `DatePicker`,
  `Toaster`, …) that every component draws with and a host may replace.

## Install

In an Expo app (SDK 58, React Native 0.88, React 19.3). The map is a native module, so an app
that registers it needs a development build, not Expo Go.

```sh
npx expo install @jsudc/react-native @jsudc/react @jsudc/core @tanstack/react-query \
  react-native-svg lucide-react-native react-native-gesture-handler react-native-reanimated \
  @react-native-async-storage/async-storage
# optional: the network state, the date picker, the slider, the safe areas
npx expo install @react-native-community/netinfo @react-native-community/datetimepicker \
  @react-native-community/slider react-native-safe-area-context
# the table (@jsudc/react-native/table)
npx expo install @shopify/flash-list
# the map (@jsudc/react-native/map): a native module, so a development build
npx expo install @maplibre/maplibre-react-native
# links and deep links (@jsudc/react-native/expo-router)
npx expo install expo-router
```

| Peer | Why |
|---|---|
| `react`, `react-native`, `@jsudc/core`, `@jsudc/react`, `@tanstack/react-query` | the runtime and the shared layer (`@jsudc/react` is reached only through `/headless` and `/i18n`: no DOM, no Radix) |
| `react-native-svg`, `lucide-react-native` | icons (views name `lucide:<name>`), the sparkline, the chart |
| `react-native-gesture-handler`, `react-native-reanimated` | row swipes, sheets and drags (wrap the app in `GestureHandlerRootView`) |
| `@react-native-async-storage/async-storage` | the preferences, hydrated before the first render |
| `@shopify/flash-list` (optional) | the table's rows (`@jsudc/react-native/table` imports it) |
| `@maplibre/maplibre-react-native` (optional) | the map (`@jsudc/react-native/map` imports it; add `"@maplibre/maplibre-react-native"` to the app's Expo `plugins` and rebuild the development build) |
| `expo` (optional) | `expo/fetch`, a `fetch` whose body streams: the live change feed |
| `expo-router` (optional) | `@jsudc/react-native/expo-router` only |
| `@react-native-community/netinfo` (optional) | TanStack Query's online state |
| `@react-native-community/datetimepicker`, `@react-native-community/slider` (optional) | the kit's `DatePicker` and `Slider`; without them a typed date and a − / + stepper |
| `react-native-safe-area-context` (optional) | the filter builder and the Fields screen keep clear of the status and gesture bars when the app has a `SafeAreaProvider` |

A subpath whose peer is missing fails at its import and nowhere else.

## Quick start

```tsx
// app/_layout.tsx
import { createNativeUdcClient, createRendererRegistry, UdcProvider } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { createExpoRouterLinks } from "@jsudc/react-native/expo-router";
import { tableRenderer } from "@jsudc/react-native/table";
import { createUdcQueryClient } from "@jsudc/react/headless";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });
const queryClient = createUdcQueryClient();
const renderers = createRendererRegistry(tableRenderer, cardsRenderer);

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <UdcProvider
        client={client}
        queryClient={queryClient}
        renderers={renderers}
        links={createExpoRouterLinks()}
        changes
      >
        <Stack />
      </UdcProvider>
    </GestureHandlerRootView>
  );
}
```

```tsx
// app/udc/[collection].tsx
import { UdcDataView } from "@jsudc/react-native";
import { UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";
import { useLocalSearchParams } from "expo-router";
import { useWindowDimensions } from "react-native";

export default function CollectionScreen() {
  const { collection } = useLocalSearchParams<{ collection: string }>();
  const { width } = useWindowDimensions();
  return (
    <UdcExpoRouterUrlState exclude={["collection"]}>
      <UdcDataView
        key={collection}
        collection={collection}
        defaultRenderer={width < 600 ? "cards" : undefined}
      />
    </UdcExpoRouterUrlState>
  );
}
```

The host code reads like the web's: the same provider props, the same `UdcDataView` props, the
same `view.yaml` on the server. The [mobile example](https://github.com/digital-cube/jsudc/tree/main/examples/app/mobile)
is a whole Expo app over the backend of the live example, every renderer in it.

## The provider

`UdcProvider` takes the web provider's props (`client`, `renderers`, `kit`, `links`, `cells`,
`icons`, `actions`, `changes`) with native types, and:

| Prop | |
|---|---|
| `storage` | Default `createAsyncStorageUdcStorage()`: every `udc*` key read into memory once, writes going through. The provider renders `fallback` until that read resolves, then calls `setUdcStorage`. Any synchronous `{ get, set }` (MMKV) is used as it is. See [Storage](#storage). |
| `theme` | One theme, or `{ light, dark }`. Default: the package's pair, generated from `@jsudc/react/tokens.css`. See [Theming](#theming). |
| `scheme` | `light`, `dark` or `system` (default) until the user picks one with `useUdcScheme().setScheme`, which is stored under the web's key `udc-theme`. |
| `i18n` | `UdcI18nProvider`'s props (`locale`, `onLocaleChange`, `messages`, `locales`, `intlLocales`, `dateFormat`, `dateTimeFormat`); `false` when the host mounts its own. See [i18n](#i18n). |
| `queryClient` | Mounts a `QueryClientProvider`; leave it out when the host has one. `createUdcQueryClient({ onUnauthenticated })` of headless is the web's, the signed-out hook included. |
| `now` | The host's clock, epoch milliseconds (`() => clock.now().epochMilliseconds`). Mounts headless's `UdcClockProvider`: the calendar's today and now line, the freshness pill, overdue cards, the date an empty picker opens on and a new reply's timestamp follow it. Default `Date.now()`. See the web README's "Host clock". |
| `zone` | The display zone, owned by the host (a preference of the user's account): headless's `TimezoneProvider zone`. Nothing is read from or written to `udc-tz`, a new value re-renders without a remount, an invalid zone is the device's. Default: the user's pick under `udc-tz`, the device's zone until there is one. See the web README's "Host time zone". |
| `onPick` | The host's zone picker, called when the calendar's zone label is pressed instead of opening the package's sheet. Without it a host-owned `zone` makes the label plain text. |
| `fallback` | What shows while the storage hydrates. Default nothing. |

What the provider wires on its own:

- **Focus and network.** TanStack Query's `focusManager` follows `AppState`, its `onlineManager`
  NetInfo when it is installed (`bindQueryManagers`).
- **The change feed** (`changes`): see [Live updates](#live-updates-and-the-streaming-fetch).
- **Touch.** `setUdcCanHover(false)`: a view's `hover` row actions show as the "⋮" button.
- **Time zones.** `TimezoneProvider`, the choice stored under `udc-tz`: every date and time is
  drawn in the zone of `useTimezone()`; `setTimeZone(zone)`, or `setTimeZone(BROWSER_TZ)` for the
  device's. A host that keeps the zone itself passes `zone` (and `onPick`, its picker): then
  `udc-tz` is neither read nor written and `setTimeZone` does nothing. `allZones()`, `COMMON_ZONES`, `offsetMinutes` and `offsetLabel` of headless list them
  for a picker.
- **Links.** `links` is the web's `UdcLinks` contract. Without it a lookup draws as plain text and
  a `row_link` does nothing: there is no `window.history` to fall back on. See
  [Navigation](#navigation-and-expo-router).

## Renderers and subpaths

| Import | What | Peer beyond the root's |
|---|---|---|
| `@jsudc/react-native` | `UdcProvider`, `UdcDataView`, `createRendererRegistry`, `CellValue`, the record sheet, the filter builder, lookups, the theme, the kit, i18n | — |
| `@jsudc/react-native/table` | `tableRenderer` | `@shopify/flash-list` |
| `@jsudc/react-native/cards` | `cardsRenderer` | — |
| `@jsudc/react-native/kanban` | `kanbanRenderer` | — |
| `@jsudc/react-native/calendar` | `calendarRenderer` | — |
| `@jsudc/react-native/tree` | `treeRenderer` | — |
| `@jsudc/react-native/map` | `mapRenderer`, `createMapRenderer({ tiles })` | `@maplibre/maplibre-react-native` |
| `@jsudc/react-native/chart` | `chartRenderer` and its geometry | — (`react-native-svg` is a root peer) |
| `@jsudc/react-native/schema-editor` | `FieldsScreen`, `FieldForm`, `useFieldsEditor` | — |
| `@jsudc/react-native/expo-router` | `createExpoRouterLinks`, `UdcExpoRouterUrlState` | `expo-router` |
| `@jsudc/react-native/all` | `RENDERERS` and every definition | `@shopify/flash-list`, `@maplibre/maplibre-react-native` |

```tsx
import { createRendererRegistry } from "@jsudc/react-native";
import { calendarRenderer } from "@jsudc/react-native/calendar";
import { kanbanRenderer } from "@jsudc/react-native/kanban";
import { tableRenderer } from "@jsudc/react-native/table";

const renderers = createRendererRegistry(tableRenderer, kanbanRenderer, calendarRenderer);
```

A view lists its renderers in `available_renderers`; a name the app did not register is drawn as
a disabled tab that says why on a tap. `resolveIcon(name)` / `<UdcIcon name="lucide:table" />`
map a view's icon value to a lucide-react-native component: a host's
(`UdcProvider icons={{ "user-x": UserXIcon }}`, nested providers adding up), else the bundled set
(the same names as `@jsudc/react`'s), else a circle.

### Writing a renderer: the native `RendererProps` contract

A native `RendererDefinition` is `name`, `component` (taking `RendererProps`), `icon` (a component
taking `size` and `color`), `labelKey`, `paging`, `editMode` and an optional `toolbar` (drawn
under the tabs while the tab is open). `RendererProps` is headless' `RendererPropsBase`: **the
web's `RendererProps` without `virtualize`**, the same names, types and meanings as the table in
[`@jsudc/react`'s README](https://github.com/digital-cube/jsudc/tree/main/packages/react#writing-a-renderer-the-rendererprops-contract)
(`collection`, `describe`, `data`, `filter`, `baseFilter`, `unwindowedFilter`, `chartWindow`,
`search`, `listSearch`, `sort` / `onSort`, `mode` / `page` / `limit` / `onPage`, `filtered` /
`onClearFilters`, `resetKey`, `onCount`, `onSchemaAction`, `folder`, `onRowActivate`,
`activeRowId`, `onActiveRowChange`, `selection`, `rowActions`), under the same promise: none is
renamed, removed or retyped outside a major release. A renderer with `paging: false` loads its own
rows (`useUdcAllRows({ filter, search: listSearch })`) and reports `onCount`, as on the web; a
later definition of a name replaces an earlier one.

```tsx
import { createRendererRegistry, type RendererDefinition, type RendererProps } from "@jsudc/react-native";
import { tableRenderer } from "@jsudc/react-native/table";
import { InboxIcon } from "lucide-react-native";
import { FlatList, Pressable, Text } from "react-native";

function MessageList({ data, filtered, onClearFilters, mode }: RendererProps) {
  if (data.isLoading) return <Text>Loading…</Text>;
  if (data.rows.length === 0) {
    return filtered ? <Pressable onPress={onClearFilters}><Text>Clear filters</Text></Pressable> : <Text>No messages</Text>;
  }
  return (
    <FlatList
      data={data.rows}
      keyExtractor={(row) => row.__meta.id}
      renderItem={({ item }) => <Text>{String(item.subject)} · {String(item.from)}</Text>}
      onEndReached={() => mode === "infinite" && data.hasNextPage && data.fetchNextPage()}
    />
  );
}

export const messageList: RendererDefinition = {
  name: "messages",
  component: MessageList,
  icon: InboxIcon,
  labelKey: "TAB_MESSAGES",
  paging: true,
  editMode: false,
};

const renderers = createRendererRegistry(tableRenderer, messageList);
```

A host renderer gets the package's row behaviour with `useRowGestures` (the [gesture
rules](#gestures-taps-long-presses-swipes) for its rows), `useRowSurface` (open a row's record
sheet or its menu), `CellValue` (one value, as every renderer draws it), `SwipeRow` and
`RowEndActions` (the swipe tray and the "⋮").

## The data view

```tsx
import { createRendererRegistry, UdcDataView, UdcProvider } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";

const renderers = createRendererRegistry(cardsRenderer);

<UdcProvider client={client} renderers={renderers}>
  <UdcDataView
    collection="companies"
    defaultRenderer={width < 600 ? "cards" : undefined}
    initialParams={{ q: "Beograd" }}
  />
</UdcProvider>;
```

`UdcDataView` takes the web's props (`collection`, `renderers`, `filter`, `chrome`, `pagingMode`,
`pageSize`, `pagesPageSize`, `defaultSort`, `toolbarStart`, `toolbarEnd`, `urlState`, `urlPrefix`, `cells`,
`onRowActivate`, `activeRowId`, `onActiveRowChange`, `selectable`, `actions`, `liveIndicator`,
`filterMatchCount`, `onCount`, `searchDebounceMs`) over the same model (`useDataViewModel` of
`@jsudc/react/headless`), plus:

| Prop | |
|---|---|
| `defaultRenderer` | The tab to open on when the state has none, instead of the view's `default_renderer` (cards on a phone). Ignored when the view does not offer it or it is not registered. |
| `initialParams` | The view's own URL state starts with these parameters: the web's keys (`tab q cf f sort mode p board …`), e.g. a menu link's `?tab=kanban&board=…`. |

**The toolbar for a host (0.19.0).** `onCount={({ total, loaded }) => …}` hears the count of rows
matching the search, the quick filters and the host's `filter`, also with `chrome.toolbar: false`
(the model calls it, as on the web: `total: null` for a source that does not count, never while a
new count is on its way). The search field waits `searchDebounceMs`, else the view's
`search.debounce_ms`, else 300 ms (`0`: every keystroke at once), and its `accessibilityLabel` is
`TBL_<COLLECTION>.SEARCH_LABEL` when the host's messages have it, else `APP.SEARCH`. The web's
`toolbarAfterSearch` and its toolbar `data-part`s are web only: the prop is accepted, so one props
object serves both platforms, and ignored. `countUnfiltered` (L7, 0.20.0) works as on the web: `onCount`
also hears `filtered` and `unfiltered_total`, and while filtered the count reads
`APP.SHOWING_MATCH` ("12 of 120 rows match"); the web's `toolbarBeforePaging` and `renderCount`
(L6, L7) are accepted and ignored. `onCount` also hears `mode` (`"pages"` or `"infinite"`, N6,
0.22.0), again when the user switches in the ⋯ menu.

**A page size for pages mode (N6, 0.22.0).** `pagesPageSize={10}` (or the view's
`page_size_pages: 10`) is the rows on a page in pages mode only; infinite mode keeps `pageSize`,
else the view's `page_size_default`. Pages: `pagesPageSize` → `page_size_pages` → `pageSize` →
`page_size_default` → 50. A switch of mode lands on page 1 at the new mode's size, as on the web.

**Height (N11, 0.22.0).** The web's `height="content"` and `maxRows` (a list as tall as its rows
inside a page that scrolls as a whole) are accepted and ignored: a native list scrolls itself.

**The empty state for a host (0.19.0).** `emptyState={({ filtered, clear }) => …}` returns native
nodes drawn in place of the built-in empty state by every renderer (in a `testID="empty-host"`
view); `filtered` says the host's own `filter` narrows the list, so `ctx.filtered` and the
built-in's filtered variant are true without a search. `clear()` clears the view's search, quick
filters and filter tree, never the host's `filter`; with a host-only filter the built-in shows no
"Clear filters" button (`empty-clear-filters`), and the ⋯ menu's Clear filters stays disabled.
The web's in-table placement does not apply: the native list draws the empty state in its place.

Every view keeps its state in a memory store of its own (`createMemoryUrlStateAdapter`) unless the
host passes `urlState` (an adapter) or mounts a `UdcUrlStateProvider` above it. Top to bottom it
draws the header (title, description, the live dot, and the "⋯" menu: the paging mode, Clear
filters, Doc and Source when the view has them, Fields when the schema may be edited), the
renderer tabs, the search field (300 ms debounce), the chips row ("Filters" with the count of
quick filters and filter-tree members, the applied quick filters with ×, the filter tree's pills,
the sort chip), the renderer and the footer (the count, the pager in `pages` mode). "Filters" opens
the filter sheet (one control per `filters[]` entry; the apply button says how many rows the draft
leaves when the source counts), the sort chip the sort sheet. The states: skeletons,
empty (plain, or filtered with "Clear filters"), an error with Retry, signed out, no renderer.

**The filter builder** (`FilterBuilderScreen`, spec §5.6) is the web builder of 0.12.0 on a phone,
on the same model: headless' draft (`treeToDraft`, `draftToTree`, `opChoices`, `wrapInGroup`,
`ungroup`, …) and words (`filterWordTokens`), core's `parseFilterText`, `formatFilterText`,
`filterTextSuggestions` and `normalizeFilter`. "Advanced" in the filter sheet pushes it (the
"Filters" chip itself does when the view has no quick filters). "Builder | Text" at the top
(`textMode={false}` hides it); the root and every group a bordered block with *match | do not
match* and *all | any*, its members led by "Where" / "and" / "or" in the connective's colour (a
negated group in the danger tone, dashed); a nested group steps in while a condition keeps
216 dp, then only its border nests; `maxDepth`. A condition is field, operator, value stacked:
pickers of labelled options, *Yes | No* for a yes/no field, a multi-select picker for an enum or
lookup field with `in` / `not_in`, two inputs for `between`, the platform's date picker and number
keyboard; the negated operators (*does not contain*, …) go out as `{ not: <condition> }`; an
unfinished input is dashed and left out. "⋯" on a condition: make a group, remove; on a group:
ungroup, remove. The footer stays: "Reads as" (a tap on a group lights its part), the unfinished
count, "4 of 12 rows match" with `filterMatchCount`, Clear and Apply (`normalizeFilter` of the
draft into `f`). The text mode: a monospaced field, suggestion chips above the keyboard (a tap
inserts), the error with its position and the offending part marked; while it does not read,
Apply and Builder are off and the applied filter stays. The pills (`FilterPills`): one per member
of the root group, a group in its parentheses (the whole text on a long-press), a negated group or
root starts with "not" and is drawn apart, an *any* root joins them with "or", × removes one.
The screen keeps clear of the status and gesture bars through `react-native-safe-area-context`'s
`SafeAreaProvider` when the host has one (an optional peer).

`CellValue` draws one value wherever the package shows one (the table, the cards, the record
sheet, the kanban card's detail, the map's card, the calendar's detail): every render kind, the
transforms, a column's
`color` / `bg` / `align` and the row's `row_color` (`rowTone`). The table draws a column's
`cell_color` (N10) too: the matching row's cell is filled with its `bg`, its text in its `color`. A column whose `render` names a
cell of `createCellRegistry` (with native components; `UdcProvider cells`, `UdcDataView cells`) is
drawn by it.

The cards (`@jsudc/react-native/cards`): every key of `card_options` through headless'
`cardSlots`; one column under 600 dp, then as many as the web's minimum card width for
`card_options.size` allows; an image (`cover`) or initials avatar, the title, the subtitle, the
meta fields, the metric, the sparkline and the `row_color` edge.

The table (`@jsudc/react-native/table`): one recycling `FlashList` of fixed-height rows
(`row_height`, read as dp; 44 by default; a shown column's `row_height` raises every row while
that column is drawn, as on the web) inside one horizontal scroll view, so the header and the
body move sideways together. The pinned columns stay while the rest scrolls under them, with an
edge shadow once something is under them. The widths are the web's (`width`, `fill`, `grow`,
`min_width`, `hide_below`, `default_column_width`, `hidden`) against the measured pane, with
`tableLayout` (headless' `layoutColumnWidths` and `hiddenAtWidth`). On a narrow pane the pinned
columns together take at most 60 % of it (`PIN_SHARE`): the widest gives way first, down to 88 dp
(`PIN_FLOOR`), and a pinned column that still does not fit scrolls with the rest. A column with
`pin_above: N` (Q5, 0.25.0; px read as dp) is pinned only on a pane at least N dp wide: under it
the column scrolls with the rest at its own width, first among them for a `pin: left` and last for
a `pin: right` (after any column still pinned on that side, which is held at the edge); from N on
the 60 % rule applies to it as to any pinned column. A tap on a
sortable header cycles asc → desc → none (the arrow and, with several keys, the key's position),
or asc → desc → asc with the view's `sort_cycle: toggle` (0.19.0; the sort sheet's taps follow it
too); the second key comes from the sort sheet. A phone usually opens a table-first view on its cards
(`defaultRenderer`), with the table one tab away.

Hiding columns at run time (J4, 0.19.0): the native table has no "Table columns" menu. While the
view's `column_visibility` is on it leaves a column with `hidden_by_default: true` out (nobody can
show it here, so it stays out); `hideable: false` keeps a column in, as on the web, which here
only matters against `hidden_by_default`. With `column_visibility` off both keys are accepted and
ignored. `UdcDataView` takes no `hiddenColumns` / `onHiddenColumnsChange` / `columnVisibility`
on native, and the web's stored choice (`udc:table:hidden:<collection>`) is not read.

A person's own column order (Q1, 0.25.0) is web only: with no columns menu there is nothing here
to arrange, so the native table does not read the view's `column_order` and draws its columns in
the view's order. `UdcDataView` takes no `columnOrdering` / `columnOrder` / `onColumnOrderChange`
on native, and the web's stored order (`udc:table:order:<collection>`) is not read.

Content-sized columns (J5, 0.19.0) are web only: the view's `column_resize.layout` and a column's
`max_width` are accepted and ignored here, and the native table keeps the widths the view gives
it (`tableLayout` drops `max_width` before laying out).

The view's `sort_indicator` and `column_dividers` (the web table's sort icon at rest and its
header dividers, 0.16.0) and the web's `--udc-table-*` CSS tokens are ignored here: the native
header keeps its own look, the ↕ of an unsorted sortable column dimmed at rest (a phone has no
hover) and no dividers, in the theme's colours. `sort_indicator: user` (0.24.0) is accepted and
ignored the same way: the sorted column keeps its ↑ / ↓ whether or not the sort is the view's
`default_sort`, since a phone has no hover to reveal it on. The view's `required_markers` (M6, 0.21.0) is
honoured as on the web: `false` leaves the `*` (`testID="required-marker"`) out of every header
cell, the record screen keeps its required markers. There is no `requiredMarkers` prop on native:
the view decides.

A `lookup` reads as its target's `label_field` (one batched `list` per field for the rows loaded),
a `lookup_array` as chips toned by `lookup.color_field`; with `links` a value opens its target
filtered by the key (see [Navigation](#navigation-and-expo-router)). A lookup `select` chip lists
the target's rows by label, searched on the server past 50.

## Gestures: taps, long-presses, swipes

One rule set for table rows and cards (and, as far as they apply, kanban cards, calendar events
and tree nodes) replaces the web's click, double-click, hover, keys and context menu.

- **Tap**, first match wins: (1) selection mode is on: toggle the row; (2) a folder row: open the
  folder (a file with `preview`: its preview); (3) the host passed `onRowActivate`: activate the
  row (`onActiveRowChange` first; the active row is drawn in the `selected` tone); (4) the view has
  `row_link`: drill down; (5) otherwise open the [record sheet](#the-record-sheet), focused on the
  tapped field when the tap landed on an editable table cell. An editable cell never outranks
  rules 1 to 4.
- **Long-press**: starts selection mode when the view selects (`multiselect`, declared
  `bulk_actions`, or the host's `selectable`: the web's rule); otherwise it opens the row menu.
- **"⋮"** at the row's end (a narrow pinned-right column of the table, the card's corner) opens the
  row menu. It is drawn when the view's row actions are `menu` or `hover` (a touch device cannot
  hover, as the web's `(hover: none)`), and also when rule 3 or 4 takes the tap, so "Details" stays
  reachable. `row_actions_display: inline` draws the eligible actions as icon buttons in the same
  place (up to three; past three, two and the "⋮").
- **Swipe left** is the phone's hover bar: the eligible actions that are not `placement: menu`, at
  most `row_actions_max` and never more than three, as icon and label buttons. In the table only
  while it does not scroll sideways (else the swipe is the table's scroll; the "⋮" has the same
  actions).
- **The row menu** (a bottom sheet): every eligible row action (danger-toned when destructive),
  "Select" or, while selecting, "Select to here" (the web's shift-click range), and "Details" (the
  record sheet).

While selecting, a selection header stands in for the view's header (Done, the count, "All N":
every row that matches by filter, as the web's `MATCH_ALL`), the checkboxes show, and the bulk bar
sits above the footer with the view's `bulk_actions` (`variant: destructive`, `confirm` as the
kit's dialog, an action whose `when` does not hold for every selected row dimmed). Android's back
button and Done clear it. Host actions are the web's: `UdcProvider actions`, `UdcDataView actions`,
`useUdcAction`.

## The record sheet

The web edits in table cells; a phone edits in one place, the record sheet, a bottom sheet over
one row. `UdcDataView` opens it for its renderer's rows: a tap that no earlier
[gesture rule](#gestures-taps-long-presses-swipes) takes (on the tapped field when the tap landed
on an editable table cell), and "Details" in the row menu.

The sheet lists the view's visible columns, each drawn as the table draws it (`CellValue`, a
lookup with its `extra_fields` as the second line). A column with `editable: true` of a source
with `capabilities.mutate` gets the editor of its type (`editorKind`): integer, decimal, year and
rating a numeric field; bool a switch; date and datetime the platform's pickers (a datetime's wall
time in the chosen zone); enum a picker of its values; lookup and lookup_array the lookup picker
(`LookupPicker`: a searchable sheet over the target's rows, multi-select for arrays); anything else
text. Save sends only the changed fields with `expected_version` through `useUdcMutate`
(optimistic); a validation error shows under its field and keeps the sheet open, a version
conflict shows the web's toast and the row as it is now, `busy` and other failures are toasts.

The parts are exported for a surface that draws a row's fields itself (the calendar's event
detail, the map's card): `RecordFields` (the list), `FieldEditor` (one editor), `useRecordEditor`
(the drafts, the problems and the save paths), `recordFields`, `recordPatch`, `saveProblems`;
`RecordHost` and `useRowSurface` (open the sheet or the menu of a row), `useRowGestures` (the
rules above, for a host renderer).

## The renderers

Each renderer reads its view's `*_options` as the web's does; px values (`hour_height_px`, `min_width_px`, `row_height`) are read as dp. A drag always has a no-drag path beside it ("Move to…", "Move…"), which is also the accessibility action.

### Kanban

`@jsudc/react-native/kanban` draws a view's `kanban_options` as the web does, on a phone:

```tsx
import { kanbanRenderer } from "@jsudc/react-native/kanban";

const renderers = createRendererRegistry(kanbanRenderer, tableRenderer, cardsRenderer);
```

The columns snap sideways at about 85 % of the width, the next one peeking (on a tablet as many
of `min_width_px` dp as fit); the board switcher sits under the tabs and keeps the board in `board`.
A card tap opens its read-only detail. To move a card, long-press it and drag: the drop slot shows
where it lands, and resting at the screen's edge turns the board one column. "Move to…" in the
card's "⋮" menu (and the card's accessibility action) does the same without a drag. Quick-add is at
the foot of each column; "+ Add bucket" after the last; the column menu renames, moves left or
right and deletes an empty column. `permissions.read_only` turns all of it off;
`board.buckets_editable: false` only rename and delete (the column menu is left out when nothing is
in it). Move left / right read the web's strings (`KANBAN_MOVE_LEFT`, `KANBAN_MOVE_RIGHT`).

The host's `kanban` prop is the web's (`KanbanHostOptions`, from `@jsudc/react/headless`):
`beforeMove` is asked once before a dragged or "Move to…" card is written (a patch to send instead,
`false` to put the card back, `"handled"` when the host wrote it; the card stays where it was
dropped while the answer is pending); `pendingMove: "origin"` (J11, 0.19.0) leaves the card in its
old column until `beforeMove` answers instead, for "Move to…" and a drag alike (no effect without
`beforeMove`); `canDrop` is asked when a card is lifted or "Move to…" opens,
and a refused column is dimmed and takes no drop, and is not offered by "Move to…"; a `"warn"`
answer (J12) is treated as allowed, with no drawing of its own (the web's `data-drop-warning` has
no native counterpart), and the drag overlay's `data-part="drag-overlay"` (J13) is web only; `onCardOpen`
replaces the read-only detail on a tap and on "Details". `bucketActions(bucket)` (K2) answers
`{ rename?, move?, delete? }` per column: an action answered `false` is drawn disabled in the column
menu (a disabled Delete says why in its label, `KANBAN_DELETE_NOT_ALLOWED`), and `move: false` keeps
a long-press on the header from lifting the column; a missing key keeps the board's rules. The
web's Collapse column item is not drawn (K1 is web only). `renderCardBody` is web only: the native
card always draws its own body.

The card reads the web's look options (J4): a scalar `card.tags_field` (a string, an enum, a lookup
key) is one tag, a lookup's tags read as their labels; `card.tags_color: field` fills a tag as the
native badge of the view column's `render_options.map` draws it, or as the lookup chip of its
`color_field` (a tone, else `theme.chips[name]`, else the default chip), without the grey tag's
border; `card.body_icon` draws a 14 px icon in `mutedForeground` left of the body's first line,
hidden from a screen reader, and nothing for an empty body or an unknown name (`UdcProvider icons`
names count). Tags are `kanban-card-tag:<value>`, the icon `kanban-card-body-icon`.

Lanes (`kanban_options.lanes`, the data view's `kanbanLanes`) are web only: React Native ignores
them and draws the plain board. A view with `lanes` parses and opens as it did before, with no
"Lanes:" select; `beforeMove`'s `fromLane` / `toLane` are always `null`, and `canDrop` is asked with
`lane: null`. The same `view.yaml` serves both: the web draws the lanes, the phone the columns.

`buckets.add_ticket_visibility` (the web's "+ Add ticket" shown on hover only) is ignored as well:
there is no hover on a phone, so a column's "+ Add ticket" is always visible.

### Calendar

`@jsudc/react-native/calendar` draws a view's `calendar_options` as the web does, on a phone:

```tsx
import { calendarRenderer } from "@jsudc/react-native/calendar";

const renderers = createRendererRegistry(calendarRenderer, tableRenderer);
```

The view's presets are a segmented control; Today, the arrows and a sideways swipe (on the toolbar,
the day headers, a one-day grid and the month) step the window; the title is the web's range and
the zone label opens a zone picker. Day is one column; the work week, the week and two weeks show
as many day columns of at least 96 dp as fit and scroll sideways through the rest. The month has a
dot per event (up to three, then the count) and the selected day's agenda under it; a second tap
on a day opens it. The `agenda` preset lists the `agenda_days` from the anchor (14 by default), a
header per day with its events in the month agenda's rows, all-day ones first, days without events
left out ("Nothing in this period" when the window is empty); a row opens the detail sheet, and
the arrows step by `agenda_days`. Long-press an event to lift it and move it, across days too; the lifted event
stays selected with a handle at each end that resizes it; both snap to `snap_minutes`. A tap on an
event opens its detail sheet (`detail.fields`, the editable ones editable; "Move…" with the
platform's pickers and steps of `snap_minutes`, the path without a drag; Delete when
`detail.delete`); a tap on empty time opens the new-event sheet. On a kanban collection the board
switcher stays in the toolbar.

### Tree

`@jsudc/react-native/tree` draws a view's `tree_options` on headless' model (`buildTree`,
`lazyRootsQuery`, `lazyChildrenQuery`, `useTreeExpand`, `searchExpansion`, `canDrop`,
`planTreeDrop`, `reparentRequest`, `replyRow`):

```tsx
import { treeRenderer } from "@jsudc/react-native/tree";

const renderers = createRendererRegistry(treeRenderer, tableRenderer);
```

One virtualized list of the visible lines: the indent, the chevron, the icon or the initials
avatar, the label (an i18n key with `label_i18n`) with the search term marked, the path, the child
count, `row_color` as the line's edge. A tap opens or closes a line with children and opens the
record sheet on a leaf. Expand all and Collapse all; the open nodes kept through the storage seam
(`expand.persist`). A lazy tree loads a node's level when it opens. Search follows `on_search`.
The node menu ("⋮", or a long-press let go without moving) has Details, Rename, Reply and
"Move to…" as the view and the source allow; a long-press and a drag reparents a node (onto a line:
its last child; into a line's top strip: the gap above), "Move to…" being the no-drag path.

### Map

`@jsudc/react-native/map` draws a view's `map_options` on MapLibre (`@maplibre/maplibre-react-native`,
an optional peer: this subpath fails at its import without it, nothing else of the package does):

```tsx
import { mapRenderer } from "@jsudc/react-native/map";

const renderers = createRendererRegistry(mapRenderer, tableRenderer);
```

The markers are layers over GeoJSON sources, not one view per marker: a circle layer whose radius
(`radius_field`, `radius_min`, `radius_scale`, `radius_max`) and colour (`row_color`'s tone in the
theme) are data, a fill layer of aeroplanes (`icon: airplane`: headless' `AIRPLANE_PATH` as a
polygon `icon_size` dp across, turned by `rotate_field`, built again when the zoom settles), and a
line layer of trails (every marker's up to 300 markers, above that the
selected one's). A tap on a marker opens a card over the foot of the map with `popup_fields`, drawn
by `CellValue`; a tap elsewhere or its × closes it. The view's `regions` are chips that fly there
and show which region the map is on; "Fit all" frames every marker. A poll (`refresh_interval_ms`)
moves the markers in place and leaves the camera and the selection alone. The map's layers are
outside the accessibility tree, so the renderer root says what it draws as its accessible summary
(`map-summary`: the markers, the aeroplanes and how many are turned, the trails, the smallest and
the largest circle, the zoom and region, the selected row and its trail).

**The tiles.** `mapRenderer` draws over OpenStreetMap's standard tiles
(`tile.openstreetmap.org`), with "© OpenStreetMap contributors" visible over the map and linked to
the copyright page, as their licence asks. Those tiles are run by volunteers for OpenStreetMap's own
editing and are free to use only within the
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/): moderate use, no bulk
downloading or prefetching, a User-Agent that identifies the app (MapLibre sends its own), and no
guarantee of service. That fits a demo, a development build and an internal tool. An app in a
store, or anything with real traffic, should take the tiles from a provider or its own tile server:

```tsx
import { createMapRenderer } from "@jsudc/react-native/map";

const map = createMapRenderer({
  tiles: {
    tiles: ["https://tiles.example.com/{z}/{x}/{y}.png"],
    attribution: "© Example, © OpenStreetMap contributors",
    attributionUrl: "https://example.com/attribution",
  },
});
```

A view's `zoom` and a region's `zoom` are the web's (Leaflet's 256-px tiles); MapLibre's camera is
one zoom lower for the same scale, and the renderer converts, so a region looks on a phone as it
does on the web.

### Chart

`@jsudc/react-native/chart` draws a view's `chart_options` with `react-native-svg` (a peer of the
root already), by the package itself: the series model, the y frames, the time ticks, the palette
and the window are headless' (`cartesianData`, `maxPointsFor`, `axisFrames`, `timeTicks`,
`seriesColor`, `useChartWindow`), and `@jsudc/react-native/chart` exports the geometry it places
them with (`cartesianGeometry`, `monotonePath`, `stackSpans`, `pieArcs`, `arcAt`, …).

```tsx
import { chartRenderer } from "@jsudc/react-native/chart";

const renderers = createRendererRegistry(chartRenderer, tableRenderer);
```

Line, area and bar over a time or a category axis, and a pie (a donut) whose slices past
`max_slices` fold into "Other". Two y axes, each framed on what it draws (`baseline`, `format`);
stacks; at most a point per 2 dp of plot. The legend toggles a series. A press on the plot, and a
drag across it, shows the read-out of the point under the finger; on a pie a tap on a slice (or on
its legend row) reads that slice. The chart is `height_px` dp tall when the screen has that much
room under the toolbar, else what is left.

**The window** is not in `/chart`: a view with `chart_options.window` gets its control from the data
view (the package root, `ChartWindowControl`) under the tabs, on the chart tab with the default
preset and on every tab once one is picked, with a button there that drops it. The presets, and with
`allow_custom` "Custom" with from / to on the platform pickers, wall times in the header's zone. The
state is the web's `win` / `from` / `to`; a picked window is also remembered per collection, so a
screen opened again (after a restart too) applies it. The control states the condition the lists
carry as its accessible summary (`chart-window-summary`: `ts between <from> and <to>` in the zone's
offset).

## The schema editor

`@jsudc/react-native/schema-editor`. On the web the schema is edited from a kebab on each column
header and a trailing "+"; on a phone the same operations have a screen of their own. `UdcDataView`
opens it from "Fields" in its "⋯" menu when `capabilities.schema_edit` holds and the active
renderer has `editMode` (the table), so a host needs nothing more than the data view.

- `FieldsScreen`: the collection's fields in order with their type and flags (required, indexed,
  pinned, system); "Add" at the end, add before / after, edit and delete from a field's "⋯"; a
  soft-deleted field of this session stays listed struck through. The footer names the schema
  version.
- `FieldForm`: the add / edit form as a full-screen sheet, over the web's `fieldForm` helpers of
  `@jsudc/react/headless` (name suggested from the EN label and locked on edit, type locked on
  edit, EN and SR labels, length, min / max, enum values as a `TagInput`, required, index). The
  inline problems are the web's; the server's refusal stays in the form.
- `useFieldsEditor(collection, schema)`: headless' `useUdcSchema` plus the last schema an edit
  answered (which still carries the soft-deleted fields), for a host screen of its own.

Results are toasts with the web's words, and each edit refetches `describe` and the lists, so the
view follows the new schema revision at once.

## Theming

`lightTheme` and `darkTheme` are generated from `packages/react/src/tokens.css` by
`scripts/gen-theme.mjs` (`oklch()` converted to sRGB); a test regenerates them and fails on any
drift (`npm run theme -w @jsudc/react-native` after a change to the tokens). A theme holds
`colors` (the token names in camel case: `surfaceRaised`, `semSuccessBg`, `chart7`, …), `radius`
in dp, `fontSans`, `fontMono` (`null`: the system font) and `dark`.

A brand written as CSS overrides of the tokens (the shape of the web example's `brand.css`)
becomes a theme pair the same way:

```sh
node packages/react-native/scripts/gen-theme.mjs --overrides src/brand.css --out src/brandTheme.ts \
  --light acmeLight --dark acmeDark
```

or at runtime with `themesFromCss(tokensCss, overridesCss)`. `resolveToken("var(--chart-7)",
theme)` (or `useResolveToken()`) turns a token reference from a view or from headless into the
theme's colour; a plain colour passes through.

A theme's optional `chips` map colours a lookup chip by a name outside the palette's tones
(`lookup.color_field` naming `red`, say), as the web's `--udc-chip-bg` / `--udc-chip-fg` do:

```tsx
const theme = {
  light: { ...lightTheme, chips: { red: { bg: "#fde8e8", fg: "#9b1c1c" } } },
  dark: { ...darkTheme, chips: { red: { bg: "#4c1d1d", fg: "#fbd5d5" } } },
};
```

A tone of the palette (`accent`, `success`, `warning`, `danger`, `info`, `muted`, `default`)
draws as that tone's badge in both schemes; a name neither the palette nor `chips` knows draws
the default chip. Styling is `StyleSheet` built from the theme: no NativeWind, no UI library.

## The kit

Every component of the package draws with a `NativeUiKit` taken from context: `Button`,
`IconButton`, `TextField`, `Switch`, `Checkbox`, `Segmented`, `Chip`, `Sheet` (a bottom sheet on
`Modal` with a drag handle and keyboard avoidance), `Menu` (an action sheet), `Dialog` (confirm),
`Picker` (a searchable list sheet), `DatePicker`, `Slider`, `Spinner`, `Skeleton` and `Toaster`
(`useToast().show({ message, tone, action })`). `UdcProvider kit={{ Button: MyButton }}` replaces
any of them. Every control has an accessibility role and label, and a touch target of at least
44 dp. The kit's own words are the `NATIVE` section of the dictionary, in the four locales.

```tsx
import { type ButtonProps, UdcProvider } from "@jsudc/react-native";

function PillButton({ label, onPress, disabled }: ButtonProps) { /* … */ }

<UdcProvider client={client} kit={{ Button: PillButton }}>…</UdcProvider>;
```

## Storage

The preferences a user expects to survive a restart go through headless' storage seam
(`setUdcStorage`): the paging mode, a tree's open nodes, the time zone, the scheme, the locale, a
chart's picked window and a folder listing's open folder, each under a `udc` key (the web's keys,
so a value means the same on both). `UdcProvider storage` picks the store:

- **Default**: `createAsyncStorageUdcStorage()` over
  `@react-native-async-storage/async-storage`. AsyncStorage is asynchronous and the seam is not,
  so every `udc*` key is read into memory once (the provider shows `fallback` meanwhile) and every
  write goes through to the disk. `createHydratedUdcStorage(store)` does the same over any
  asynchronous key-value store.
- **Synchronous**: any `{ get(key): string | null; set(key, value): void }` (MMKV, a native
  module of your own) is used as it is, with nothing to wait for.

```tsx
const storage = { get: (k: string) => mmkv.getString(k) ?? null, set: (k: string, v: string) => mmkv.set(k, v) };

<UdcProvider client={client} storage={storage}>…</UdcProvider>;
```

## Navigation and expo-router

The package depends on no navigation library. `UdcProvider links` is the web's `UdcLinks`
contract: `href(collection, search)` gives the address of a collection opened with those view
parameters (`null`: the app has no screen of it) and `navigate(href)` goes there. With `links` a
lookup value opens its target filtered by the key and a tap on a row of a view with `row_link`
drills down; without it both are plain.

Every `UdcDataView` keeps its view state (`tab q cf f sort mode p board win from to preset date`,
the web's URL keys) in a memory store of its own (`createMemoryUrlStateAdapter`, seeded with
`initialParams`) unless the host passes `urlState` (an adapter) or mounts a
`UdcUrlStateProvider` above it.

`@jsudc/react-native/expo-router` (peer `expo-router`) supplies both for an Expo Router app:

- `createExpoRouterLinks({ path?, router? })`: `href` is `/udc/<collection>?<search>` (or what
  `path` answers), `navigate` a router push, so "back" returns;
- `UdcExpoRouterUrlState` (`exclude`: the route's own parameters): the state of the views below it
  lives in the screen's route parameters, written with `setParams`, so a link or a deep link
  (`myapp://udc/tickets?tab=kanban&board=…`) opens a view as the web URL does.

A React Navigation app writes its own `UdcLinks` (two functions) and, for deep links, its own
adapter over the route's params; `paramsToSearch` and `paramsPatch` of the subpath are the
conversions.

## Live updates and the streaming `fetch`

`UdcProvider changes` (`true`, or `{ identity, fallbackPollMs }`) subscribes the views to the
server's change feed, as on the web. On a phone:

- **The stream needs a `fetch` whose body streams.** React Native's global `fetch` does not;
  `expo/fetch` does. `createNativeUdcClient(opts)` builds the web's `UdcClient` with `expo/fetch`
  when Expo is installed (an explicit `opts.fetch` wins). Any other client works too; the feed just
  never becomes live.
- **Not live, still fresh.** While the feed is not live (no streaming `fetch`, the server refuses
  it, the network is down), the lists of every subscribed collection refetch every
  `fallbackPollMs` (15 s by default on native; `0` for never). The view's own
  `refresh_interval_ms` polls as on the web.
- **Background and foreground.** The stream closes when the app goes to the background and reopens
  on its return (`bindChangeFeedToAppState`); `identity` reopens it for another user, as on the
  web.
- **What the user sees.** The live dot in the header: live, reconnecting, offline (the server
  refused the stream); its meaning is a toast on a tap. `UdcDataView liveIndicator={false}` hides
  it. A source that serves a fetched copy (`http_api`) gets the freshness pill: "updated … ago",
  the stale pill, and on a tap when it was fetched, the upstream credential and the server's
  cache.

## i18n

The dictionary is the web's (`@jsudc/react/i18n`: `UdcI18nProvider`, `useI18n`, `makeT`,
`mergeMessages`, `TRANSLATIONS`, re-exported from the root), with the kit's own words in its
`NATIVE` section: en, sr, de and it built in. `UdcProvider i18n` takes the provider's props —
`messages` (your sections and overrides, e.g. `APP.TAB_MESSAGES` for a host renderer, or
`TBL_<COLLECTION>.EMPTY_TITLE` for one collection's empty state), `locale` / `onLocaleChange`,
`locales`, `intlLocales`, `dateFormat` / `dateTimeFormat` — or `false` when the host mounts its
own provider. The chosen locale is kept through the storage seam (`udc-locale`). There is no
`<html lang>` to write (`htmlLang` does not apply).

`dateFormat` and `dateTimeFormat` mean what they mean on the web: one pattern for every `date`
(`"DD/MM/YYYY"` → `13/04/2022`, never moved by the zone) and every `datetime` (`"DD/MM/YYYY,
HH:mm"`, on the display zone's clock), in the `date_format` transform's tokens. A column's own
`date_format` wins; without them `Intl`'s medium format as before. Cells, cards, the record
sheet, kanban cards (due date, footer), the calendar's event rows, chart and map values, the
filter pills' date operands and the kit's `DatePicker` text follow them; the freshness text and
the calendar's and the chart's headings do not.

## Platform

**Expo is what is tested**: Expo SDK 58, React Native 0.88 on Hermes, on the Android emulator
(Android 35) by the mobile example's Maestro suite, and the package's own component tests under
`jest-expo`. Nothing in the package is Android-only, but iOS has not been run yet.

The native peers take the versions Expo SDK 58 pins (its `bundledNativeModules.json`, what Expo
Go carries and `npx expo install --check` holds a development build to) and the newer ones of the
same major, so `npx expo install` of each leaves no unmet peer:

| Peer | Range | Expo SDK 58.1 |
|---|---|---|
| `react-native-gesture-handler` | `>=3.3.0 <4` | `~3.3.0` |
| `react-native-reanimated` | `>=4.7.1 <5` | `4.7.1` |
| `@react-native-async-storage/async-storage` | `^2.2.0 \|\| ^3.1.1` | `2.2.0` |
| `react-native-svg` | `>=15.16.0 <16` | `15.16.0` |
| `@react-native-community/datetimepicker` | `>=9.2.1 <10` | `9.2.1` |
| `@react-native-community/slider` | `>=5.2.1 <6` | `5.2.1` |

The package's tests and the mobile example run on the SDK's versions, the low end of each range;
`@react-native-community/netinfo`, `react-native-safe-area-context` and `@shopify/flash-list`
already agreed with the SDK. AsyncStorage reads several keys with `getMany` in 3.x and with
`multiGet` in 2.x; the preferences' storage uses whichever the installed one has, and so does a
store of your own passed as an `AsyncKeyValueStore`.

**Bare React Native** (without Expo modules) works with what Expo otherwise provides:

- polyfills for `TextEncoder` / `TextDecoder` (with `fatal`), `btoa` / `atob` and a
  `URLSearchParams` that can be changed (`set`, `append`, `delete`);
- a `fetch` whose body streams, passed as `createNativeUdcClient({ fetch })`, for live updates
  (without one the lists poll on `fallbackPollMs`);
- `react-native-gesture-handler`, `react-native-reanimated` and `react-native-svg` installed and
  linked as their own docs say.

Nothing tests that setup.

### Device smoke test

`runDeviceSmokeTest()` exercises the web-platform globals headless relies on (`URLSearchParams`
mutation, `TextEncoder` / `TextDecoder` with `fatal`, `btoa` / `atob`, the filter codec round trip,
`Intl.DateTimeFormat` with `timeZone`, `formatToParts`, `formatRange` and `dateStyle`,
`Intl.supportedValuesOf`, `/\p{L}/u`) and returns one `{ name, ok, detail? }` per check. The mobile
example runs it on the device (Settings → Device smoke test; the Maestro flow `smoke.yaml`).

On the Android emulator (Android 35, Hermes) all ten pass. Hermes has no
`Intl.DateTimeFormat#formatRange` and no `Intl.supportedValuesOf`: headless falls back where they
are missing (`formatDateRange` builds the range from `formatToParts`, `allZones` has the IANA list),
and those two checks run the library's path, noting the fallback in `detail`.

## Stability

The package has the version of `@jsudc/core`, `@jsudc/server` and `@jsudc/react`: the four are
released together, and a host updates them together. What is promised, as for the web package:
the `UdcProvider` and `UdcDataView` props, `RendererProps` and `RendererDefinition`, the subpaths
and their exports, the theme's shape (`UdcTheme`) and the kit's component props are not renamed,
removed or retyped outside a major release, and what is added later is optional, so code written
today keeps compiling. Every change is in the CHANGELOG. The look (spacing, sizes, the gestures'
thresholds) may be refined in any release. What the package uses of `@jsudc/react/headless` and
`@jsudc/react/i18n` is under the web package's own promises.

## Tests

`npm test -w @jsudc/react-native` runs both runners: **Vitest** for the modules without a component
(theme generation and the drift test, storage, the smoke test, the registry, the import walk, the
icon names, the chips' and the sort sheet's helpers) and **Jest with `jest-expo` and React Native
Testing Library** for components (every kit primitive in light and dark, the provider and the
platform wiring, `CellValue` for every render kind, the data view over a fake backend, the cards,
the table, lookups and links, live updates and freshness, the filter builder, the record sheet,
selection and row actions, the kanban: its gesture-to-plan wiring with the responder events of a
real drag; the calendar: its gesture-to-`dragResult` wiring, the lanes at a phone's width, the
sheets, the zone; the tree; the map with MapLibre mocked: the GeoJSON and the layers it is handed,
presses, the camera, a poll; the chart; folders and the file preview; the Doc tab's markdown; the
schema editor; expo-router). The map's GeoJSON, the aeroplanes' outlines and its fit are
Vitest's. End to end, the [mobile example](https://github.com/digital-cube/jsudc/tree/main/examples/app/mobile)'s
Maestro flows drive every renderer on the Android emulator.

## Parity with `@jsudc/react`

Every feature of the web package, and where the native one stands: `done`, or `differs` and how.
No feature is missing. Audited for the first release (2026-12-02) section by section against
`@jsudc/react`'s README and CHANGELOG; a change to either side updates its rows.

| Area | Feature | Native |
|---|---|---|
| Data view | Tabs | differs: a segmented control that scrolls sideways past four tabs; an unregistered renderer is drawn disabled and says why on a tap (the web's tooltip) |
| Data view | Doc tab | differs: `describe.docs[locale]` (English when the locale has none, as on the web) drawn from `marked`'s tokens as native text and views (`Markdown`): headings, paragraphs with strong, emphasis, strike-through, code spans and line breaks, lists (ordered, unordered, tasks, nested), code blocks that scroll sideways, block quotes, rules, tables as simple rows, images on their own line; a link opens through `Linking` (absolute URLs; a relative one stays text). No HTML and no WebView: raw HTML shows its text without the tags. A tab of the segmented control and an item of the "⋯" menu, under the `docTab` chrome flag |
| Data view | Source tab | done (`useUdcSource`: the path, the modified time in the header's zone, the line count, the parse error over the last good read, the numbered lines in a monospaced view that scrolls both ways; also in the "⋯" menu; the `sourceTab` chrome flag) |
| Data view | Renderer registry, a host's renderer (`createRendererRegistry`, `UdcProvider` / `UdcDataView renderers`, `RendererProps`) | differs: `RendererProps` without `virtualize`; `icon` is a component taking `size` and `color`; an optional `toolbar` is drawn under the tabs; a later definition replaces a name, as on the web |
| Data view | `default_renderer`; `defaultRenderer` | done (the view's `default_renderer` as on the web; `UdcDataView defaultRenderer`, the tab a screen opens on when the state has none, can choose by width, e.g. the cards on a phone; ignored when the view does not offer it or it is not registered) |
| Data view | Host icons (`UdcProvider icons`) | done (lucide-react-native components by name; nested providers add up, the inner one winning; row actions, the bulk bar, icon cells, tree node icons; an unknown name draws a circle) |
| Data view | UI kit (`UdcProvider kit`, bring your own primitives) | differs: a `NativeUiKit` (`Sheet`, `Menu`, `Picker`, `DatePicker`, `Slider`, `Toaster`, …), not the web's `UiKit`; a partial kit replaces only the primitives it names |
| Data view | Search (client and source-answered) | done (300 ms debounce, clear button) |
| Data view | Filter chips (`select`, `range`, `bool`, lookup options) | differs: one filter sheet for all chips (a checklist with a search field above eight options, two sliders and two number fields, Any / Yes / No), applied chips in a sideways row with ×, the apply button counts the draft. A lookup `select` lists the target's rows by label with their `extra_fields` as a second line; above 50 rows it searches by label on the server (300 ms debounce); the applied chip names the rows |
| Data view | Filter builder: groups, negation, text mode, pills, match count | differs: a pushed screen ("Advanced" in the filter sheet) instead of a popover; conditions stacked field / operator / value (the web's narrowest layout); row and group actions in a "⋯" menu; a tap on a group lights its part of "Reads as" (the web's hover); the text mode's next tokens are chips above the keyboard (the web's Tab), no Ctrl+Enter; a pill's whole text on a long-press (the web's tooltip). Same model, words, rules and `f` |
| Data view | Sort, multi-sort, default sort | differs: the table's header tap cycles asc → desc → none on that field alone (asc → desc → asc with `sort_cycle: toggle`, as on the web); the sort chip opens a sheet (a tap sorts by the field alone and cycles, + adds the next key: the web's shift-click) |
| Data view | Paging modes, page size, cursor-only | differs: the mode is chosen in the "⋯" menu; infinite loads near the end of the list and refreshes on a pull; the pager sits in the footer. `chrome.pager` (0.22.0): `window` (`all`, `radius`), `ends` and `status` are honoured over the shared `pageWindow`; `perPage` has nothing to hide (the native pager draws no "per page"); `current`, `navLabels` and `compactBelow` are web-only, accepted and ignored |
| Data view | Count | done (the footer, the web's units) |
| Data view | Empty, loading and error states | done (the empty state's words are read from `TBL_<COLLECTION>` before `APP`, in every renderer, as on the web) |
| Data view | Freshness, stale, polling | differs: "updated … ago" and the stale pill sit in the chips row; a tap opens a sheet with what the web's tooltip says (fetched when, in the chosen zone; the upstream credential; the server's cache; why a copy is stale). `refresh_interval_ms` polls as on the web |
| Data view | Live updates | differs: the dot sits in the header and also says "offline" when the server refuses the stream (the web shows nothing then); its meaning is a toast on a tap. The stream closes in the background and reopens on return; `identity` reopens it; with a `fetch` that cannot stream the lists poll every 15 s (`fallbackPollMs`) and the dot says "reconnecting"; `liveIndicator={false}` hides it; with `chrome.header` off the dot moves to the tabs row |
| Data view | Embedding (`chrome`, `filter`, `urlPrefix`, toolbar slots) | differs: `toolbarStart` sits before the search field and `toolbarEnd` ends the chips row; `chrome.frame` is ignored (a phone's view has no frame around it), and so are `chrome.footer`, `chrome.toolbarPlacement` and `chrome.pagingTogglePlacement` (accepted and resolved by the shared `resolveChrome`, not drawn: the native toolbar and toggle stay where they are); `chrome="bare"` (N12, 0.22.0) is `embedded` with no toolbar (the web's page flow, single load and selection default do not apply: a native list scrolls itself); the URL state is a memory store per view (`initialParams`), or the adapter of a `UdcUrlStateProvider` above it (`UdcExpoRouterUrlState`: the route's parameters) |
| Data view | Sessions (signed-out state) | done (the signed-out state; `onUnauthenticated` through headless' `createUdcQueryClient`, passed as `UdcProvider queryClient`) |
| Data view | i18n (en, sr, de, it) | done (`UdcProvider i18n` takes `UdcI18nProvider`'s props: `messages`, `locale` / `onLocaleChange`, `locales`, `intlLocales`, `dateFormat` / `dateTimeFormat`; the kit's words are the `NATIVE` section; `htmlLang` does not apply, there is no `<html>`) |
| Data view | Time zones | done (`UdcProvider` mounts `TimezoneProvider`, kept under `udc-tz` through the storage seam; every date and time in the chosen zone. The picker is the host's: the example's Settings lists the device's zone, the common zones, then all, with offsets; on Hermes without `Intl.supportedValuesOf` the shipped IANA list) |
| Data view | Custom cells | done (`createCellRegistry` with native components, `UdcProvider cells`, `UdcDataView cells`) |
| Data view | Theming, light and dark | differs: a theme object generated from `tokens.css` (`lightTheme`, `darkTheme`), not a stylesheet; a brand's CSS overrides become a theme pair (`themesFromCss`, `gen-theme.mjs`); `scheme` adds `system`, stored under the web's `udc-theme`; no scoped sheet and no stable classes (no CSS) |
| Cells | `text`, `number`, `number_format` | done |
| Cells | `bool` (`badge`, `check_x`) | done |
| Cells | `date`, `datetime` | done |
| Cells | `bytes` | done |
| Cells | `badge` (`map`, `default`) | done |
| Cells | `icon` | done |
| Cells | `sparkline` | differs: min – max · last is the accessibility label (no tooltip) |
| Cells | `heading_glyph` | differs: the degrees are the accessibility label (no tooltip) |
| Cells | Lookups: link or chips | differs: the label, then chips toned by `color_field` for a `lookup_array`, from one batch per field (`useLookupBatch`); a tap follows the link (no Cmd-click, no new tab); `extra_fields` (the web's tooltip) are a second line where there is room (the filter sheet, `CellValue lookupExtras`); without `links` plain text; a `color_field` name outside the palette is mapped by the theme's `chips` (the web's `--udc-chip-bg` / `--udc-chip-fg`) |
| Cells | `string_array`, blank values | done |
| Cells | Transforms (`titlecase`, `truncate`, `date_format`) | done |
| Cells | Column `color`, `bg`, `align`; `row_color` | done (`CellValue rowTone`; the cards' edge) |
| Editing | Field editors (the record sheet) | differs: the web edits in table cells (double-click, Enter / Tab / Escape); the phone edits in the record sheet, a bottom sheet of the view's visible columns with the editor of each editable field's type (`editorKind`): a numeric field with the number keyboard, a switch, the platform's date and date-and-time pickers (the wall time of the chosen zone), a picker of an enum's values, the lookup picker, text. Save sends only the changed fields with `expected_version` (`useUdcMutate`, optimistic); a validation error stays under its field, the sheet open; a conflict shows the web's toast and the fresh value in the sheet; `busy` and failures are toasts with the web's words. No Tab to the next cell |
| Editing | Lookup editor | differs: a searchable picker sheet over the target's rows (the first 50 by label, searched on the server past them), `extra_fields` as each option's second line, multi-select for `lookup_array` (appended in the order picked) |
| Selection | Selection, range, "all that match" | differs: a long-press starts selection mode where the view selects (`multiselect`, `bulk_actions`, `selectable`), then a tap toggles (rule 1); checkboxes show only in selection mode (a pinned-left column in the table, the card's corner); a selection header (Done, the count, "All N": every row that matches by filter, no number without a total; every loaded row while the source answers the search) stands in for the header; the range is "Select to here" in the row menu (the web's shift-click); Android's back button and Done clear it; no Space key |
| Actions | Bulk actions | differs: a bar above the footer (the web's bar above the list), same executor, icons, labels, `variant: destructive`, `confirm` as the kit's dialog; an action whose `when` does not hold for every selected row is dimmed and says so on a tap (no tooltip) |
| Actions | Row actions | differs: `menu` and `hover` are the "⋮" button (a touch device cannot hover, as the web's `(hover: none)`), `inline` icon buttons (up to three; past three, two and the "⋮"); a swipe left is the hover bar (not `placement: menu`, at most `row_actions_max`, never more than three) with icon and label buttons; in the table only while it does not scroll sideways (else the swipe is the table's scroll; the "⋮" has the same actions); the row menu lists every eligible action, danger-toned when destructive, with a spinner in place of the "⋮" while one runs; no right-click or Shift+F10 |
| Actions | Host actions | done: `UdcProvider actions`, `UdcDataView actions`, `useUdcAction` (exported from the root) |
| Actions | Row activation | differs: a tap activates (`onRowActivate`, tap rule 3; `onActiveRowChange` before it), the active row drawn in the `selected` tone (`accessibilityState.selected`); `activeRowId` controls it; no keys (no j / k / Enter) |
| Actions | `row_link` | differs: a tap on the row or the card drills down (tap rule 4, `rowLinkCondition`); the "⋮" button (a narrow pinned-right column, the card's corner) and a long-press open the row menu, whose "Details" opens the record sheet; without `links` the tap opens the record sheet (no `window.history` to fall back on); no middle-click |
| Lookups | Drill-down between collections | done (`UdcProvider links`, the web's `UdcLinks`; a lookup value opens its target filtered by the key, `?f=`) |
| Renderers | Table: pinned columns, edge shadow | differs: one sideways scroll for header and body, the pinned groups held in place; on a narrow pane the pinned columns take at most 60 % of it (the widest shrinks first, down to 88 dp; a pinned column that still does not fit scrolls) |
| Renderers | Table: `pin_above` (Q5) | done (against the measured pane; px read as dp; under it the column keeps its place and scrolls; above it the 60 % rule still applies) |
| Renderers | Table: `width`, `fill`, `grow`, `min_width`, `hide_below`, `default_column_width`, `hidden`, `row_height` (the view's and a column's) | done (against the measured pane; px read as dp; 44 dp rows by default) |
| Renderers | Table: `column_visibility`, `hideable`, `hidden_by_default` (J4) | differs: no columns menu; a `hidden_by_default` column is left out while `column_visibility` is on, `hideable: false` keeps it in |
| Renderers | Table: `column_order` (Q1) | web only: not read; the columns stay in the view's order |
| Renderers | Table: every cell kind, transform, `color` / `bg` / `align`, `row_color`, a column's `cell_color` (N10) | done (`CellValue`; a `bg` fills the cell as on the web; `cell_color` over the column's `color` / `bg` over `row_color`, through `resolveCellTone`) |
| Renderers | Table: sortable headers | differs: a tap cycles asc → desc → none on that field alone; the second key comes from the sort sheet (the web's shift-click); `describe.sortable` and a column's `sortable: false` are honoured in the headers and the sort sheet; the required marker as on the web |
| Renderers | Table: both paging modes, skeleton rows, empty and error states | done (infinite loads near the end and refreshes on a pull) |
| Renderers | Table: long lists | differs: always virtualized, by `@shopify/flash-list` (rows recycled; `FlatList` blanked the 5,000-row folder in fast flings); the web windows only past 200 rows, and there is no `virtualize` prop here |
| Renderers | Table: row and cell taps, "⋮" column, selection, inline editing, header menu and add-column | differs: a row tap follows rules 1 to 5 (§5.2), a tap on an editable cell opens the record sheet on that field; the "⋮" column when the view's row actions are `menu` or `hover` or rule 3 or 4 takes the tap, `inline` buttons in the same pinned-right column; a checkbox column while selecting; a long-press starts selecting or opens the row menu. The header menu and the trailing "+" (on the web schema edits only) are the Fields screen in the header's "⋯" menu (see Around: Schema editor) |
| Renderers | Cards: `title_field`, `subtitle_field`, `meta_fields`, `image_field`, `image_style` | done (`cardSlots`: the title falls back to the first left-pinned column, then the first column; meta values drawn by `CellValue`; `cover` and `avatar`, initials without an image) |
| Renderers | Cards: `size` | differs: the web's minimum widths decide how many columns fit; one column under 600 dp |
| Renderers | Cards: `metric`, `sparkline` | differs: the sparkline is at most the card's width less 32 dp (never under 40) |
| Renderers | Cards: taps, actions, selection | differs: one column under 600 dp; the meta fields two side by side on a card at least 300 dp wide, their labels above the values; a card tap follows rules 1 to 5 (toggle while selecting, activate, `row_link`, else the record sheet, which the web's cards do not have); the "⋮", the `inline` buttons or the selection checkbox in the corner; a swipe left shows the row's actions; a long-press starts selecting or opens the row menu; in a folder listing (rule 2) a folder card opens the folder and a file card its preview, the title carrying the folder or file icon |
| Renderers | Kanban: columns from the bucket rows, the board's colour dot, `bucket_*` and `ticket_*` fields | differs: the columns snap sideways at about 85 % of the pane (the next one peeking), with a page indicator; the web lays them side by side and scrolls freely |
| Renderers | Kanban: `buckets.min_width_px` | differs: read as dp on a tablet, where as many columns of at least that width as fit share the pane; a phone's column is 85 % of it |
| Renderers | Kanban: `buckets.width_px` and the `--udc-kanban-*` CSS variables | ignored: accepted in the view, no fixed column width (web only) |
| Renderers | Kanban: `buckets.show_count`, `buckets.max_visible_tickets` ("Show N more") | done |
| Renderers | Kanban: `buckets.show_add_ticket_button` (quick-add) | differs: at the foot of a column only (the web also has one at the top; "Move to… → Top" puts a card there); a title and the return key, a blank title adds nothing |
| Renderers | Kanban: `buckets.add_ticket_visibility` | ignored: no hover and no lanes on a phone, so "+ Add ticket" is always visible (the web, too, shows every row on a touch device) |
| Renderers | Kanban: `board.extendable_with_buckets` ("+ Add bucket"), rename, delete when empty | differs: the slot after the last column; rename from the column menu (no double-click on the name) |
| Renderers | Kanban: `board.buckets_foldable` (K1), the web's `kanbanColumns` | ignored: the columns snap one per screen, so a folded strip has no use; no fold button |
| Renderers | Kanban: `board.buckets_sortable` | differs: a long-press on a column's header lifts it, or "Move left / right" in the column menu (no keyboard) |
| Renderers | Kanban: `permissions.read_only` (and a source without `mutate`) | done (no add, no column menu, no drag, no "Move to…"; the card menu keeps "Details") |
| Renderers | Kanban: `card.title_field`, `card.body_field`, `cards.title_lines`, `cards.body_lines` | done (`numberOfLines`) |
| Renderers | Kanban: `card.priority_field`, `cards.show_priority_left_border` | differs: the tone is the left border and a pill with the value (the web draws a dot before the title) |
| Renderers | Kanban: `card.tags_field`, `cards.tags_max_visible` | done (then "+N"; a scalar field is one tag) |
| Renderers | Kanban: `card.tags_color`, `card.body_icon` | done (the badge's / lookup chip's fill; `theme.chips` for a lookup's other colours) |
| Renderers | Kanban: `UdcDataView kanban` `renderCardBody` | not done (web only): the native card draws its own body |
| Renderers | Kanban: `card.due_field` and overdue | differs: overdue is the danger tone and part of the accessibility label (no tooltip) |
| Renderers | Kanban: `card.assignees_field` | differs: up to three initials then "+N"; the names are the accessibility label (no tooltip) |
| Renderers | Kanban: `card.footer_fields`, `cards.density` | done |
| Renderers | Kanban: drag and drop of cards | differs: a long-press lifts the card (a mouse drag on the web); the drop slot is a bar between the cards; resting at the screen's edge turns the board one column; a column does not scroll by itself while a card is held over its top or bottom. The plan, the reindex on a collision, the conflict toast and the own-slot no-op are the web's. "Move to…" in the card menu is the no-drag path (the web's keyboard move: Space, arrows, Space) |
| Renderers | Kanban: card detail | differs: a read-only bottom sheet (the web's dialog), the same fields and names |
| Renderers | Kanban: `UdcDataView kanban` (`beforeMove`, `canDrop`, `onCardOpen`) | done: `beforeMove` around a drop and "Move to…"; `canDrop` dims a refused column while a card is lifted (an opacity, no `data-drop-refused`) and leaves it out of "Move to…"; `onCardOpen` on a tap and on "Details" |
| Renderers | Kanban: `kanban.pendingMove` (J11) | done: `"origin"` keeps the card in its column until `beforeMove` answers, for "Move to…" and a drag |
| Renderers | Kanban: `canDrop` answering `"warn"` (J12) | differs: allowed, with no warning drawn (no `data-drop-warning`) |
| Renderers | Kanban: `[data-part="drag-overlay"]` (J13) | not done (web only): a DOM attribute |
| Renderers | Kanban: `UdcDataView kanban` `bucketActions` (K2) | done: Rename, Move left / right and Delete drawn disabled where it answers `false` (Delete's reason in its label: no hover); `move: false` keeps the header from lifting the column |
| Renderers | Kanban: the column menu's Collapse column (K2) | not done (web only, with K1's folding) |
| Renderers | Kanban: `board.buckets_editable` | done (no Rename and no Delete in the column menu; no menu when Move left / right are off too) |
| Renderers | Kanban: board switcher, `board`, a drill-down onto one board | differs: a button and a picker sheet under the tabs (the web's select in the toolbar) |
| Renderers | Kanban: search, chips and the filter tree narrow the cards; the count | done (the footer counts the cards shown against the board's) |
| Renderers | Kanban: the loading bar and the all-rows cap notice (`AllRowsStatus`) | done (exported from the root for the renderers after it) |
| Renderers | Calendar: `start_field`, `end_field`, `title_field` | done (`toEvents`; an end missing or before the start makes it an hour long) |
| Renderers | Calendar: `available_presets`, `default_preset` | differs: a segmented control under the tabs (scrolls past four); `preset` and `date` in the view's URL state (`useCalendarUrl`) |
| Renderers | Calendar: Today, previous, next, the range title, the zone label | differs: a sideways swipe also steps the window (on the toolbar, the day headers, a one-day grid and the month); the zone label opens the package's zone picker sheet (the web's opens the header's), the choice stored under `udc-tz`; with `UdcProvider zone` it calls `onPick`, or is plain text without one |
| Renderers | Calendar: `workweek_days`, `week_starts_on` | done |
| Renderers | Calendar: `agenda` preset, `agenda_days` | done |
| Renderers | Calendar: time grid columns | differs: one day fills the pane; more days show as many columns of at least 96 dp as fit and scroll sideways through the rest, snapping to a column, the headers and the all-day row moving with them (the web fits every column) |
| Renderers | Calendar: `hour_height_px` | done (read as dp) |
| Renderers | Calendar: `business_hours` | done (shaded outside) |
| Renderers | Calendar: `UdcDataView calendar` (`workingWindows`) | done: the minute ranges of each day column, shaded outside, as on the web |
| Renderers | Calendar: `show_now_line` | done |
| Renderers | Calendar: `scroll_to_hour` | done (the grid opens there, else at the first business hour) |
| Renderers | Calendar: overlap lanes, the all-day row | done (`layoutLanes`; lanes 1 dp apart; the all-day row holds events 24 h or longer, a shorter one across midnight is a segment in each day it touches, `segmentOf`) |
| Renderers | Calendar: `color_field`, `color_map` | done (through `resolveToken`, so a token colours by the theme); the colours are also told as the calendar's accessible summary, "N events in K colours" |
| Renderers | Calendar: `color_value_field`, `style_field`, `editable_field` | done: the row's own colour (only a CSS colour; else `color_map`, then the accent); `tentative` a dashed outline (one width all round, as iOS needs), `cancelled` struck through, `busy` diagonal stripes (views turned 45°, no gradient) with "Busy" for a title, no detail sheet, no long-press; a month dot is a dashed ring, faint or a ring, an agenda row a dashed bar, struck or hatched; `editable_field` `false` lifts nothing and its detail has no editors, Move… or Delete |
| Renderers | Calendar: `group_field` (legend) | differs: the legend is a sheet from the toolbar's "Calendars" button, a switch per value (the web: a strip of toggles under the toolbar); the hidden values (`hide`) and the `list` condition are the web's |
| Renderers | Calendar: `series_field` | done: a repeat mark in the block's top corner, before an all-day bar's title and an agenda row's title (the month's selected day and the `agenda` preset), ", Repeats" in the label (the web also marks the month chip, which a phone does not draw) |
| Renderers | Calendar: clock changes | done: the day header's mark (an arrow and the new offset, the change in its accessibility label), the skipped hour hatched and labelled, the repeated one labelled with both offsets, lanes from the drawn span (`layoutDayLanes`) |
| Renderers | Calendar: `zone_field` | done: the event's own wall time and the zone's city in its block, its label and the detail sheet (`eventTimeLabel`, `eventWhenText`) |
| Renderers | Calendar: `UdcDataView calendar` (`beforeChange`) | done: asked before a drag, a handle, "Move…" (`resize` when the length changed), Save in the detail sheet (`edit`, through `useRecordEditor`'s `beforeSave`) and Delete; `"handled"` also closes the sheet, whose copy of the row is the old one |
| Renderers | Calendar: `month_max_chips_per_day` | differs: a phone's month draws a dot per event in its colour, up to three, then the count (no chips and no "+N more" popover); the selected day's agenda lists every event under the grid |
| Renderers | Calendar: month day | differs: a tap selects the day (its agenda); a second tap opens its day view (the web: the day number opens it) |
| Renderers | Calendar: move and resize by drag | differs: a long-press lifts an event and moves it, across the window's days; the lifted event stays selected, with a handle at each end that resizes it (a mouse drag of the body or an edge on the web; no Escape); no scroll while a finger holds an event at the grid's edge. `dragResult`, the optimistic draw, the conflict toast and the snap back to the server's value are the web's. A month cell is not a drop target: "Move…" changes the day |
| Renderers | Calendar: `snap_minutes`, `min_event_minutes` | done (a drag and the "Move…" steps) |
| Renderers | Calendar: the no-drag move | differs: "Move…" in the detail sheet: the date, the start (the length kept) and the end, each the platform's picker or a step of `snap_minutes`; the write expects the version the sheet opened on (the web's keyboard has no move) |
| Renderers | Calendar: new event on empty time | differs: a tap opens a sheet with the title at the tapped time, snapped down (the web's inline form); the active enum chip prefills it and is shown (`prefillFromFilter`); only when `canCreate` |
| Renderers | Calendar: `detail.fields`, `detail.delete` | differs: a bottom sheet (the web's popover) drawn with the record sheet's `RecordFields`; the editable ones save with Save (the web saves each on Enter); Delete asks in a dialog |
| Renderers | Calendar: a kanban collection's board (`board`, the switcher) | done (the board switcher is the calendar's toolbar) |
| Renderers | Calendar: search, chips, the filter tree, the count, `AllRowsStatus` | done |
| Renderers | Tree: the list of visible nodes | differs: one virtualized `FlatList` of the visible lines (the web nests a group per level); indent 20 dp a level, the chevron, the line at least 48 dp; a tap on a line with children opens or closes it, on a leaf it opens the record sheet (the web: Enter opens the detail) |
| Renderers | Tree: `parent_field`, `order_field` | done (`buildTree`, `withMoves`; `order_field` is what a move and a reply write) |
| Renderers | Tree: `label_field`, `label_i18n` | done (a `<SECTION>_<TERM>` key read through `t`, as the web's `i18nKey`) |
| Renderers | Tree: `icon_field`, `avatar_field` | done (the icon through the native icon registry; the initials in a round avatar) |
| Renderers | Tree: `path_field` | done (muted after the label) |
| Renderers | Tree: `depth_field` | done (a reply writes the parent's + 1, `replyRow`; sent with every move, `reparentRequest`) |
| Renderers | Tree: `children_count_field` | done (the count at the line's end; a lazy line has a chevron only where it is above zero; without it the built children are counted) |
| Renderers | Tree: `ancestor_ids_field` | done (`canDrop` checks it against the loaded links; sent with every move) |
| Renderers | Tree: `lazy`, `lazy_page_size` | done (`lazyRootsQuery`, then `lazyChildrenQuery` when a node opens, each the web's `useUdcCollection` with its cache key; a "Loading…" line under the node meanwhile; no "Expand all" on a lazy tree, as on the web) |
| Renderers | Tree: `root_filter`, `sibling_sort` | done |
| Renderers | Tree: `expand.persist`, `expand.key`, `expand.default_depth` | done (`useTreeExpand` through the storage seam: `udc:tree:<key>` in the provider's storage, AsyncStorage on a phone; `none` starts over on every mount) |
| Renderers | Tree: Expand all, Collapse all | done (buttons over the list) |
| Renderers | Tree: `interactive.rename` | differs: "Rename" in the node menu turns the label into a field; the return key or leaving the field saves, an empty one cancels (the web: double-click or F2, Enter, Escape) |
| Renderers | Tree: `interactive.reply` | differs: "Reply" in the node menu opens a composer under the node with Cancel and Send (the web: Enter sends, Shift+Enter a new line); `replyRow` |
| Renderers | Tree: `interactive.reparent` (with `capabilities.tree_reparent`) | differs: a long-press lifts a node, the list takes the touch and scrolls at its top and bottom edges; onto a line it becomes the last child, in a line's top strip it goes into the gap above it; a refused line (`canDrop`) is tinted and a drop there sends nothing. "Move to…" in the node menu is the no-drag path: a picker of the loaded nodes, what `canDrop` refuses greyed out and the current parent marked "Here now"; it moves under the chosen node as its last child. The plan, the reindex on a collision and the conflict toast are the web's |
| Renderers | Tree: `interactive.delete` | differs: not offered, as on the web (declared for dclabs views) |
| Renderers | Tree: `on_search.mode`, `on_search.collapse_others` | done (`highlight_and_expand` on a loaded tree marks the matches and opens their branches, `searchExpansion`, clearing restores the expansion; a lazy tree, `filter_only` or a source that answers search filter on the server, the matches listed flat with the orphan marker) |
| Renderers | Tree: the node menu | differs: a bottom sheet from the "⋮" at the line's end or a long-press let go without moving (the web: a hover button): Details (the record sheet), Rename, Reply, "Move to…", each when the view and the source allow it |
| Renderers | Tree: orphans, `row_color`, the count in nodes | done (the orphan marker with its label for a screen reader; the row colour as the line's left edge; "N nodes" / "N of M nodes" in the footer) |
| Renderers | Tree: keyboard (arrows, Enter, F2) | differs: none on a phone; every node also states "N nodes shown, K open, M matches" as the tree's accessible summary |
| Renderers | Map: MapLibre over raster tiles | differs: MapLibre (`@maplibre/maplibre-react-native`) in place of Leaflet, over the same OpenStreetMap tiles; the attribution is text over the map's bottom right, a tap opens OSM's copyright page; `createMapRenderer({ tiles })` takes another source |
| Renderers | Map: markers | differs: layers over GeoJSON sources (a circle layer, a fill layer, line layers), not one element per marker; biggest drawn first, the selected on top, as on the web |
| Renderers | Map: `lat_field`, `lng_field` | done (`coordsOf`: a row without a usable position is not placed) |
| Renderers | Map: `radius_field`, `radius_min`, `radius_scale`, `radius_max` | done (`markerRadius`, in dp, the circle layer's `circle-radius` read from the data) |
| Renderers | Map: `row_color` | done (`markerTone`, the tone's colour in the theme, light or dark) |
| Renderers | Map: `popup_fields` | differs: a card over the foot of the map (the web's popup at the marker), the first field its title, each drawn by `CellValue`; without `popup_fields`, the first four columns; a tap elsewhere or × closes it |
| Renderers | Map: `center`, `zoom` | done (the web's zooms: MapLibre's camera is one lower for the same scale, converted) |
| Renderers | Map: `fit_bounds` | done (once, on the first rows; later filters leave the view; at most zoom 12, 32 dp of padding, as on the web) |
| Renderers | Map: `max_rows` | done (`useUdcAllRows` with `max`; `AllRowsStatus` while it reads) |
| Renderers | Map: `regions`, `default_region` | differs: chips over the map (the web's segmented buttons); the chip of the region the map is on is selected, a pan or a zoom by hand leaves all of them off (`regionAt`) |
| Renderers | Map: "Fit all" | done |
| Renderers | Map: `icon: airplane`, `rotate_field`, `icon_size` | differs: a fill layer of polygons, headless' `AIRPLANE_PATH` around each position, `icon_size` dp across at the view's zoom and turned by `rotate_field` (built again when the zoom settles, so a pinch scales them until it ends), coloured by the tone with an outline in the surface colour, the selected one larger (the web turns an SVG by CSS); a row without a track is a circle. Not a symbol layer: on the Android emulator (MapLibre React Native 11.5, SwiftShader) no symbol layer drew, with an SDF or a plain image, from `data:` or `https:` |
| Renderers | Map: `trail` (`true` and the block) | differs: every marker's trail up to 300 markers, above that only the selected one's (a phone has no hover); the selected one's is wider |
| Renderers | Map: a poll (`refresh_interval_ms`) | done (the sources' data replaced; the markers move in place, the camera and the selection stay; a selection the filter took away goes) |
| Renderers | Map: search, chips, the filter tree, the empty state, the count | done (the shell's; the count in the map's unit, "N on map of M"; the empty state over the map) |
| Renderers | Map: clustering | differs: none, as on the web |
| Renderers | Map: hover | differs: none on a phone; the map's accessible summary says what it draws (markers, aeroplanes, trails, sizes, the view, the selection) |
| Renderers | Chart: drawing | differs: drawn by the package with `react-native-svg` (no chart library: the web's is recharts); the marks are outside the accessibility tree, so the renderer root says what it draws as its accessible summary (`chart-summary`: per series its name, axis, points and last value; the x labels; the y axes; per slice its label and value) |
| Renderers | Chart: `type` `line`, `area`, `bar` | done (monotone curves, d3's `curveMonotoneX` as recharts draws them; a missing value breaks a line; bars in bands on a category axis, 2–8 dp wide on a time axis, `barSize`) |
| Renderers | Chart: `type` `pie`, `category_field`, `value_field`, `max_slices` | differs: a donut from 12 o'clock clockwise (recharts starts at 3 o'clock, counter-clockwise); the slices' names and shares are in the legend, not beside the slices (no room on a phone); "Other" folds the rest (`foldSlices`) in the muted tone |
| Renderers | Chart: `x_field` (a time or a category axis) | done (`chartXKind`; a time axis spans the window, else the rows) |
| Renderers | Chart: `series[]` (`field`, `label`, `color`, `axis`, `stack`, `agg`) | done (`color` through `resolveToken`, `var(--chart-7)` included, else the theme's chart palette by position, `seriesColor`; stacks positive up and negative down; `agg` by `cartesianData`) |
| Renderers | Chart: `y_axis.left` / `right` (`baseline`, `format`) | done (two axes framed per side, `axisFrames`; `percent`, `bytes` and numbers by `formatAxisValue`) |
| Renderers | Chart: the time axis' ticks | differs: the zone's round wall times as on the web (`timeTicks`, `formatTimeTick`), about one per 46 dp, so a phone shows fewer than a desktop (6-hour steps over 24 hours on a 412 dp phone, the web's 3-hour steps from about 560 dp) |
| Renderers | Chart: down-sampling | done (`maxPointsFor` of the plot's width: at most a point per 2 dp) |
| Renderers | Chart: `legend` | differs: a tap toggles a series (the web's click); a series hidden is struck through; one series has no legend, as on the web |
| Renderers | Chart: the tooltip | differs: a press, and a drag across the plot, shows the read-out of the point under the finger (its x and every visible series' value, formatted as the table formats them, and the rows a bucket stands for), which stays when the finger lifts until its × or another press; on a pie a tap on a slice or its legend row reads it (the web: hover) |
| Renderers | Chart: `height_px` | differs: dp, and never more than the space the screen leaves under the toolbar (at least 180 dp; the tab scrolls then) |
| Renderers | Chart: `max_rows` | done (`useUdcAllRows` with `max`, in x order so a cut keeps the window's start; a pie keeps its largest; `AllRowsStatus` while it reads) |
| Renderers | Chart: `empty_label` | done (the empty state's text when the window holds no rows) |
| Renderers | Chart: `window` (`field`, `presets`, `default`, `allow_custom`) | differs: the control is the package root's and sits under the tabs (the web's toolbar): the presets as a segmented control, "Custom" with from / to on the platform's date and time pickers (a typed field without `@react-native-community/datetimepicker`), wall times in the header's zone; the state in `win` / `from` / `to` as on the web, computed by `useChartWindow` |
| Renderers | Chart: the window on the other tabs | differs: as on the web it applies on every tab once picked, with a button that drops it; a picked window is also remembered per collection (`udc-chart-window:<collection>`, `rememberWindow`), so a screen opened again, after a restart too, applies it (the web keeps it in the URL, which a reload keeps) |
| Renderers | Chart: the count | done ("N points in window of M" against `unwindowedFilter`) |
| Renderers | Chart: a poll (`refresh_interval_ms`) | done (the window's instant moves with the poll, `useChartWindow`; the read-out goes with the old points) |
| Around | Folders (`folder_options`: `path_field`, `kind_field`, `dir_value`, `label_field`) | differs: the breadcrumb row over the renderer scrolls sideways (kept at its end) and says the open folder to a screen reader (`folder-summary`); the label column (the table) and the title (cards) carry the folder, `..` or file icon. Tap rule 2: a tap on a folder row or card, `..` too, opens it (the web: a click on its name). The open folder is the `path eq` condition of `f`, as on the web, so search and chips apply inside it; it is also remembered per collection (`udc-folder:<collection>`, `rememberFolder`), so a screen opened again, after a restart too, opens it, and the root forgets it (the web keeps `f` in the URL, which a reload keeps) |
| Around | File preview (`preview: true`) | differs: a tap on a file row opens a sheet titled with its path. The file is read from `GET /udc/files/blob` through the client's `fetch` with its headers and credentials (`UdcClient.getRaw`; the web's text preview uses a bare `fetch`, its image an `<img src>`); an image is drawn in place from its bytes (a data URI; an SVG through react-native-svg) at its natural size up to the sheet's width; text in a monospaced scroll view, one line per text; "too large" (HTTP 413) and "unavailable" (any other refusal, or a failed read) are told apart (the web tells them apart for text; an image that fails shows its broken `<img>`) |
| Around | Schema editor: entry | differs: no column-header kebab and no trailing "+" (a phone has no room for them): "Fields" in the header's "⋯" menu, shown when `capabilities.schema_edit` and the active renderer has `editMode` (headless' `schemaEditable`, the web's rule) |
| Around | Schema editor: the fields | differs: a screen of its own (`FieldsScreen`) lists the fields in order with their type and flags (required, indexed, pinned, system); "Add" at the end in its header, add before / after, edit and delete in each field's "⋯" menu (the web's column menu), a tap edits. A field deleted in this session stays listed struck through, flagged deleted (from the schema the delete answered; `describe` leaves deleted fields out, so after a restart it is gone from the list) |
| Around | Schema editor: the form | differs: a full-screen sheet instead of a dialog, over the web's `fieldForm` helpers unchanged (`nameProblem` as the user types, `validateDraft` on submit, `draftToFieldDef`, `suggestName` from the EN label): the name and type locked on edit, the EN and SR labels, length, min / max, an enum's values as tags (a comma or return adds), required, index. Nothing is sent while the draft has a problem; the server's refusal is shown in the form, which stays open. The type is a picker sheet; the first problem scrolls the form to the top instead of focusing the field |
| Around | Schema editor: delete | differs: the kit's confirmation dialog with the web's title and words ("The data is kept"); a refusal is a toast (the web keeps the dialog open with the message) |
| Around | Schema editor: results | done (the web's toasts, "Column … added / saved / deleted"; each edit refetches `describe` and the lists, so the open view follows the new schema revision: a new field is in the table and the record sheet at once and can be filled there; labels typed in the form are read through i18n as on the web, `schemaLabelTerms`) |
| Navigation | expo-router links and URL state | done (`@jsudc/react-native/expo-router`: `createExpoRouterLinks`, `href` `/udc/<collection>?<search>`, `navigate` a router push; `UdcExpoRouterUrlState` keeps a screen's state in its route parameters, written with `setParams`) |

## License

MIT
