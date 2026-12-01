# @jsudc/react-native

React Native components for [UDC](https://github.com/digital-cube/jsudc) collections: the same
`view.yaml`, drawn with native components, over the same headless layer as
[`@jsudc/react`](../react/README.md) (queries, filters, URL-state codecs, models, drop planners and
action plans all come from `@jsudc/react/headless`).

> **Status: in development, not published.** The package is `private: true` until the release
> that ships it, and everything in it is **experimental**: it may change until then. What exists
> today: the provider, storage, theme, i18n, the native kit, icons, the renderer registry,
> `CellValue`, the data view and the cards renderer. The other renderers arrive one by one; the
> [parity table](#parity-with-jsudcreact) says where each feature stands.

It reaches `@jsudc/react` only through `@jsudc/react/headless` and `@jsudc/react/i18n`, and never
imports `react-dom`, `window`, `document` or `localStorage` (a test walks its imports).

## Install

In an Expo app (SDK 58, React Native 0.88, React 19.3; a development build, not Expo Go, once a
renderer needs native code):

```sh
npm install @jsudc/react-native @jsudc/react @jsudc/core @tanstack/react-query \
  react-native-svg lucide-react-native react-native-gesture-handler react-native-reanimated \
  @react-native-async-storage/async-storage
# optional: the network state, the date picker, the slider
npx expo install @react-native-community/netinfo @react-native-community/datetimepicker \
  @react-native-community/slider
# the table (@jsudc/react-native/table)
npx expo install @shopify/flash-list
# the chart (@jsudc/react-native/chart) needs nothing more: react-native-svg is a peer of the root
# the map (@jsudc/react-native/map): a native module, so a development build
npx expo install @maplibre/maplibre-react-native
```

| Peer | Why |
|---|---|
| `react`, `react-native`, `@jsudc/core`, `@jsudc/react`, `@tanstack/react-query` | the runtime and the shared layer |
| `react-native-svg`, `lucide-react-native` | icons (views name `lucide:<name>`) |
| `react-native-gesture-handler`, `react-native-reanimated` | row swipes, sheets and drags (the renderers) |
| `@shopify/flash-list` (optional) | the table's rows (`@jsudc/react-native/table` imports it) |
| `@maplibre/maplibre-react-native` (optional) | the map (`@jsudc/react-native/map` imports it; add `"@maplibre/maplibre-react-native"` to the app's Expo `plugins` and rebuild the development build) |
| `@react-native-async-storage/async-storage` | the preferences, hydrated before the first render |
| `expo` (optional) | `expo/fetch`, a `fetch` whose body streams: the live change feed |
| `@react-native-community/netinfo` (optional) | TanStack Query's online state |
| `@react-native-community/datetimepicker`, `@react-native-community/slider` (optional) | the kit's `DatePicker` and `Slider`; without them a typed date and a − / + stepper |

Bare React Native without Expo modules needs polyfills for `TextEncoder` / `TextDecoder`
(with `fatal`), `btoa` / `atob` and a mutable `URLSearchParams`; nothing tests that setup.

## Use

```tsx
import { QueryClient } from "@tanstack/react-query";
import { createNativeUdcClient, createRendererRegistry, UdcProvider } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { tableRenderer } from "@jsudc/react-native/table";

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });
const queryClient = new QueryClient();
const renderers = createRendererRegistry(tableRenderer, cardsRenderer /* , … as they ship */);

export default function App() {
  return (
    <UdcProvider client={client} queryClient={queryClient} renderers={renderers} changes>
      {/* screens */}
    </UdcProvider>
  );
}
```

`UdcProvider` takes the web provider's props (`client`, `renderers`, `kit`, `links`, `cells`,
`icons`, `actions`, `changes`) with native types, and:

| Prop | |
|---|---|
| `storage` | Default `createAsyncStorageUdcStorage()`: every `udc*` key read into memory once, writes going through. The provider renders `fallback` until that read resolves, then calls `setUdcStorage`. Any synchronous `{ get, set }` (MMKV) is used as it is. |
| `theme` | One theme, or `{ light, dark }`. Default: the package's pair, generated from `@jsudc/react/tokens.css`. |
| `scheme` | `light`, `dark` or `system` (default) until the user picks one with `useUdcScheme().setScheme`, which is stored under the web's key `udc-theme`. |
| `i18n` | `UdcI18nProvider`'s props (`locale`, `messages`, `locales`, `intlLocales`, …); `false` when the host mounts its own. The locale is kept through the storage seam (`udc-locale`). en, sr, de and it are built in. |
| `queryClient` | Mounts a `QueryClientProvider`; leave it out when the host has one. |
| `fallback` | What shows while the storage hydrates. Default nothing. |

What the provider wires on its own:

- **Focus and network.** TanStack Query's `focusManager` follows `AppState`, its `onlineManager`
  NetInfo when it is installed (`bindQueryManagers`).
- **The change feed** (`changes`). The stream closes when the app goes to the background and
  reopens on its return (`bindChangeFeedToAppState`). `fallbackPollMs` defaults to 15 s: while the
  feed is not live, the lists of subscribed collections refetch on that timer.
  `createNativeUdcClient` passes `expo/fetch` so the feed can be live at all; an explicit `fetch`
  wins.
- **Touch.** `setUdcCanHover(false)`: a view's `hover` row actions show as `menu`.
- **Links.** `links` is the web's `UdcLinks` contract. Without it a lookup draws as plain text and a
  `row_link` does nothing: there is no `window.history` to fall back on.

### Theme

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

### The kit

Every component of the package draws with a `NativeUiKit` taken from context: `Button`,
`IconButton`, `TextField`, `Switch`, `Checkbox`, `Segmented`, `Chip`, `Sheet` (a bottom sheet on
`Modal` with a drag handle and keyboard avoidance), `Menu` (an action sheet), `Dialog` (confirm),
`Picker` (a searchable list sheet), `DatePicker`, `Slider`, `Spinner`, `Skeleton` and `Toaster`
(`useToast().show({ message, tone, action })`). `UdcProvider kit={{ Button: MyButton }}` replaces
any of them. Every control has an accessibility role and label, and a touch target of at least
44 dp. The kit's own words are the `NATIVE` section of the dictionary, in the four locales.

### Icons and renderers

`resolveIcon(name)` / `<UdcIcon name="lucide:table" />` map a view's icon value to a
lucide-react-native component: a host's (`UdcProvider icons={{ "user-x": UserXIcon }}`), else the
bundled set (the same names as `@jsudc/react`'s), else a circle. `createRendererRegistry(…)`
takes native `RendererDefinition`s: `name`, `component` (taking `RendererProps`, the web's without
`virtualize`), `icon` (taking `size` and `color`), `labelKey`, `paging`, `editMode`, `toolbar?`.

### The data view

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
`pageSize`, `defaultSort`, `toolbarStart`, `toolbarEnd`, `urlState`, `urlPrefix`, `cells`,
`onRowActivate`, `activeRowId`, `onActiveRowChange`, `selectable`, `actions`, `liveIndicator`,
`filterMatchCount`) over the same model (`useDataViewModel` of `@jsudc/react/headless`), plus:

| Prop | |
|---|---|
| `defaultRenderer` | The tab to open on when the state has none, instead of the view's `default_renderer` (cards on a phone). Ignored when the view does not offer it or it is not registered. |
| `initialParams` | The view's own URL state starts with these parameters: the web's keys (`tab q cf f sort mode p board …`), e.g. a menu link's `?tab=kanban&board=…`. |

Every view keeps its state in a memory store of its own (`createMemoryUrlStateAdapter`) unless the
host passes `urlState` (an adapter) or mounts a `UdcUrlStateProvider` above it. Top to bottom it
draws the header (title, description, and the "⋯" menu: the paging mode and Clear filters), the
renderer tabs, the search field (300 ms debounce), the chips row ("Filters" with the count of
quick filters and filter-tree members, the applied quick filters with ×, the filter tree's pills,
the sort chip), the renderer and the footer (the count, the pager in `pages` mode). "Filters" opens
the filter sheet (one control per `filters[]` entry; the apply button says how many rows the draft
leaves when the source counts), the sort chip the sort sheet. The states: skeletons,
empty (plain, or filtered with "Clear filters"), an error with Retry, signed out, no renderer.

**The filter builder** (`FilterBuilderScreen`, spec §5.6) is the web builder of 0.11.0 on a phone,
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

`CellValue` draws one value wherever the package shows one (the cards and the table now; the
record sheet, the map card, the calendar detail later): every render kind, the transforms, a column's
`color` / `bg` / `align` and the row's `row_color` (`rowTone`). A column whose `render` names a
cell of `createCellRegistry` (with native components; `UdcProvider cells`, `UdcDataView cells`) is
drawn by it.

The cards (`@jsudc/react-native/cards`): one column under 600 dp, then as many as the web's minimum
card width for `card_options.size` allows; an image or initials avatar, the title, the subtitle,
the meta fields, the metric, the sparkline and the `row_color` edge.

The table (`@jsudc/react-native/table`): one recycling `FlashList` of fixed-height rows
(`row_height`, read as dp; 44 by default) inside one horizontal scroll view, so the header and the
body move sideways together. The pinned columns stay while the rest scrolls under them, with an
edge shadow once something is under them. The widths are the web's (`width`, `fill`, `grow`,
`min_width`, `hide_below`, `default_column_width`, `hidden`) against the measured pane, with
`tableLayout` (headless' `layoutColumnWidths` and `hiddenAtWidth`). On a narrow pane the pinned
columns together take at most 60 % of it (`PIN_SHARE`): the widest gives way first, down to 88 dp
(`PIN_FLOOR`), and a pinned column that still does not fit scrolls with the rest. A tap on a
sortable header cycles asc → desc → none (the arrow and, with several keys, the key's position);
the second key comes from the sort sheet. A phone usually opens a table-first view on its cards
(`defaultRenderer`), with the table one tab away.

### Lookups, links, live updates and time zones

```tsx
import { createExpoRouterLinks, UdcExpoRouterUrlState } from "@jsudc/react-native/expo-router";

<UdcProvider client={createNativeUdcClient(opts)} links={createExpoRouterLinks()} changes={{ identity: user }}>
  …
</UdcProvider>;

// app/udc/[collection].tsx
<UdcExpoRouterUrlState>
  <UdcDataView collection={collection} />
</UdcExpoRouterUrlState>;
```

- A `lookup` reads as its target's `label_field` (one batched `list` per field for the rows
  loaded), a `lookup_array` as chips toned by `lookup.color_field`. With `links` a value opens its
  target filtered by the key and a tap on a row of a view with `row_link` drills down; without
  `links` both are plain. `UdcLinks` is the web's contract: `href(collection, search)` (`null`:
  the app has no screen of it) and `navigate(href)`.
- `@jsudc/react-native/expo-router` (peer: `expo-router`): `createExpoRouterLinks({ path?, router? })`
  pushes `/udc/<collection>?<search>`; `UdcExpoRouterUrlState` keeps the state of the views below
  in the screen's route parameters, so a link or a deep link opens a view as the web URL does.
- `changes`: the live dot in the header (live, reconnecting, offline). The stream closes in the
  background and reopens on return; `identity` reopens it for another user. `createNativeUdcClient`
  passes `expo/fetch`, whose body streams; with a `fetch` that cannot stream the lists poll every
  15 s (`fallbackPollMs`) and the dot says "reconnecting".
- A source that serves a fetched copy (`http_api`) gets the freshness pill: "updated … ago", the
  stale pill, and on a tap when it was fetched, the upstream credential and the server's cache.
- Every date and time is drawn in the zone of `useTimezone()` (the provider mounts
  `TimezoneProvider`, stored under `udc-tz`); `setTimeZone(zone)` or `setTimeZone(BROWSER_TZ)` for
  the device's. `allZones()`, `COMMON_ZONES`, `offsetMinutes` and `offsetLabel` of headless list
  them for a picker.

### The record sheet, editing and the row menu

The web edits in table cells; a phone edits in one place, the record sheet. `UdcDataView` draws it
for its renderer's rows, by the row gesture rules (spec §5.2), first match wins:

- **Tap**: the host's `onRowActivate` activates the row; a view with `row_link` drills down;
  otherwise the record sheet opens, on the tapped field when the tap landed on an editable table
  cell. An editable cell never outranks activation or the drill-down.
- **Long-press**: the row menu (a bottom sheet). Its only entry for now is "Details" (the sheet);
  the row actions join it later.
- **"⋮"**: a narrow pinned-right column of the table, the corner of a card; drawn when activation
  or a drill-down takes the tap, so "Details" stays reachable (`boards`: `row_link` and editable
  columns).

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

### The kanban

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
right and deletes an empty column. `permissions.read_only` turns all of it off.

### The calendar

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
on a day opens it. Long-press an event to lift it and move it, across days too; the lifted event
stays selected with a handle at each end that resizes it; both snap to `snap_minutes`. A tap on an
event opens its detail sheet (`detail.fields`, the editable ones editable; "Move…" with the
platform's pickers and steps of `snap_minutes`, the path without a drag; Delete when
`detail.delete`); a tap on empty time opens the new-event sheet. On a kanban collection the board
switcher stays in the toolbar.

### The map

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

### The chart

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

### The schema editor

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

## Tests

`npm test -w @jsudc/react-native` runs both runners: **Vitest** for the modules without a component
(theme generation and the drift test, storage, the smoke test, the registry, the import walk, the
icon names, the chips' and the sort sheet's helpers) and **Jest with `jest-expo` and React Native
Testing Library** for components (every kit primitive in light and dark, the provider and the
platform wiring, `CellValue` for every render kind, the data view over a fake backend, the cards,
the kanban: its gesture-to-plan wiring with the responder events of a real drag; the calendar: its
gesture-to-`dragResult` wiring, the lanes at a phone's width, the sheets, the zone; the map with
MapLibre mocked: the GeoJSON and the layers it is handed, presses, the camera, a poll). The map's
GeoJSON, the aeroplanes' outlines and its fit are Vitest's.

## Parity with `@jsudc/react`

Every feature of the web package, and where the native one stands: `done`, `differs` (and how),
or `not yet`. A feature's ticket updates its rows.

| Area | Feature | Native |
|---|---|---|
| Data view | Tabs | differs: a segmented control that scrolls sideways past four tabs; an unregistered renderer is drawn disabled and says why on a tap (the web's tooltip) |
| Data view | Doc tab | differs: `describe.docs[locale]` (English when the locale has none, as on the web) drawn from `marked`'s tokens as native text and views (`Markdown`): headings, paragraphs with strong, emphasis, strike-through, code spans and line breaks, lists (ordered, unordered, tasks, nested), code blocks that scroll sideways, block quotes, rules, tables as simple rows, images on their own line; a link opens through `Linking` (absolute URLs; a relative one stays text). No HTML and no WebView: raw HTML shows its text without the tags. A tab of the segmented control and an item of the "⋯" menu, under the `docTab` chrome flag |
| Data view | Source tab | done (`useUdcSource`: the path, the modified time in the header's zone, the line count, the parse error over the last good read, the numbered lines in a monospaced view that scrolls both ways; also in the "⋯" menu; the `sourceTab` chrome flag) |
| Data view | Search (client and source-answered) | done (300 ms debounce, clear button) |
| Data view | Filter chips (`select`, `range`, `bool`, lookup options) | differs: one filter sheet for all chips (a checklist with a search field above eight options, two sliders and two number fields, Any / Yes / No), applied chips in a sideways row with ×, the apply button counts the draft. A lookup `select` lists the target's rows by label with their `extra_fields` as a second line; above 50 rows it searches by label on the server (300 ms debounce); the applied chip names the rows |
| Data view | Filter builder: groups, negation, text mode, pills, match count | differs: a pushed screen ("Advanced" in the filter sheet) instead of a popover; conditions stacked field / operator / value (the web's narrowest layout); row and group actions in a "⋯" menu; a tap on a group lights its part of "Reads as" (the web's hover); the text mode's next tokens are chips above the keyboard (the web's Tab), no Ctrl+Enter; a pill's whole text on a long-press (the web's tooltip). Same model, words, rules and `f` |
| Data view | Sort, multi-sort, default sort | differs: the table's header tap cycles asc → desc → none on that field alone; the sort chip opens a sheet (a tap sorts by the field alone and cycles, + adds the next key: the web's shift-click) |
| Data view | Paging modes, page size, cursor-only | differs: the mode is chosen in the "⋯" menu; infinite loads near the end of the list and refreshes on a pull; the pager sits in the footer |
| Data view | Count | done (the footer, the web's units) |
| Data view | Empty, loading and error states | done |
| Data view | Freshness, stale, polling | differs: "updated … ago" and the stale pill sit in the chips row; a tap opens a sheet with what the web's tooltip says (fetched when, in the chosen zone; the upstream credential; the server's cache; why a copy is stale). `refresh_interval_ms` polls as on the web |
| Data view | Live updates | differs: the dot sits in the header and also says "offline" when the server refuses the stream (the web shows nothing then); its meaning is a toast on a tap. The stream closes in the background and reopens on return; `identity` reopens it; with a `fetch` that cannot stream the lists poll every 15 s (`fallbackPollMs`) and the dot says "reconnecting" |
| Data view | Embedding (`chrome`, `filter`, `urlPrefix`, toolbar slots) | differs: `toolbarEnd` ends the chips row; the URL state is a memory store per view (`initialParams`), or the adapter of a `UdcUrlStateProvider` above it (`UdcExpoRouterUrlState`: the route's parameters) |
| Data view | Sessions (signed-out state) | done |
| Data view | i18n (en, sr, de, it) | done |
| Data view | Time zones | done (`UdcProvider` mounts `TimezoneProvider`, kept under `udc-tz` through the storage seam; every date and time in the chosen zone. The picker is the host's: the example's Settings lists the device's zone, the common zones, then all, with offsets; on Hermes without `Intl.supportedValuesOf` the shipped IANA list) |
| Data view | Custom cells | done (`createCellRegistry` with native components, `UdcProvider cells`, `UdcDataView cells`) |
| Data view | Theming, light and dark | done |
| Cells | `text`, `number`, `number_format` | done |
| Cells | `bool` (`badge`, `check_x`) | done |
| Cells | `date`, `datetime` | done |
| Cells | `bytes` | done |
| Cells | `badge` (`map`, `default`) | done |
| Cells | `icon` | done |
| Cells | `sparkline` | differs: min – max · last is the accessibility label (no tooltip) |
| Cells | `heading_glyph` | differs: the degrees are the accessibility label (no tooltip) |
| Cells | Lookups: link or chips | differs: the label, then chips toned by `color_field` for a `lookup_array`, from one batch per field (`useLookupBatch`); a tap follows the link (no Cmd-click, no new tab); `extra_fields` (the web's tooltip) are a second line where there is room (the filter sheet, `CellValue lookupExtras`); without `links` plain text |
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
| Renderers | Table: `width`, `fill`, `grow`, `min_width`, `hide_below`, `default_column_width`, `hidden`, `row_height` | done (against the measured pane; px read as dp; 44 dp rows by default) |
| Renderers | Table: every cell kind, transform, `color` / `bg` / `align`, `row_color` | done (`CellValue`; a `bg` fills the cell as on the web) |
| Renderers | Table: sortable headers | differs: a tap cycles asc → desc → none on that field alone; the second key comes from the sort sheet (the web's shift-click); the required marker as on the web |
| Renderers | Table: both paging modes, skeleton rows, empty and error states | done (infinite loads near the end and refreshes on a pull) |
| Renderers | Table: long lists | differs: always virtualized, by `@shopify/flash-list` (rows recycled; `FlatList` blanked the 5,000-row folder in fast flings); the web windows only past 200 rows, and there is no `virtualize` prop here |
| Renderers | Table: row and cell taps, "⋮" column, selection, inline editing, header menu and add-column | differs: a row tap follows rules 1 to 5 (§5.2), a tap on an editable cell opens the record sheet on that field; the "⋮" column when the view's row actions are `menu` or `hover` or rule 3 or 4 takes the tap, `inline` buttons in the same pinned-right column; a checkbox column while selecting; a long-press starts selecting or opens the row menu. Not yet: the header menu and add-column (17/19) |
| Renderers | Cards | differs: one column under 600 dp; the meta fields two side by side on a card at least 300 dp wide, their labels above the values; a card tap follows rules 1 to 5 (toggle while selecting, activate, `row_link`, else the record sheet, which the web's cards do not have); the "⋮", the `inline` buttons or the selection checkbox in the corner; a swipe left shows the row's actions; a long-press starts selecting or opens the row menu; in a folder listing (rule 2) a folder card opens the folder and a file card its preview, the title carrying the folder or file icon |
| Renderers | Kanban: columns from the bucket rows, the board's colour dot, `bucket_*` and `ticket_*` fields | differs: the columns snap sideways at about 85 % of the pane (the next one peeking), with a page indicator; the web lays them side by side and scrolls freely |
| Renderers | Kanban: `buckets.min_width_px` | differs: read as dp on a tablet, where as many columns of at least that width as fit share the pane; a phone's column is 85 % of it |
| Renderers | Kanban: `buckets.show_count`, `buckets.max_visible_tickets` ("Show N more") | done |
| Renderers | Kanban: `buckets.show_add_ticket_button` (quick-add) | differs: at the foot of a column only (the web also has one at the top; "Move to… → Top" puts a card there); a title and the return key, a blank title adds nothing |
| Renderers | Kanban: `board.extendable_with_buckets` ("+ Add bucket"), rename, delete when empty | differs: the slot after the last column; rename from the column menu (no double-click on the name) |
| Renderers | Kanban: `board.buckets_sortable` | differs: a long-press on a column's header lifts it, or "Move left / right" in the column menu (no keyboard) |
| Renderers | Kanban: `permissions.read_only` (and a source without `mutate`) | done (no add, no column menu, no drag, no "Move to…"; the card menu keeps "Details") |
| Renderers | Kanban: `card.title_field`, `card.body_field`, `cards.title_lines`, `cards.body_lines` | done (`numberOfLines`) |
| Renderers | Kanban: `card.priority_field`, `cards.show_priority_left_border` | differs: the tone is the left border and a pill with the value (the web draws a dot before the title) |
| Renderers | Kanban: `card.tags_field`, `cards.tags_max_visible` | done (then "+N") |
| Renderers | Kanban: `card.due_field` and overdue | differs: overdue is the danger tone and part of the accessibility label (no tooltip) |
| Renderers | Kanban: `card.assignees_field` | differs: up to three initials then "+N"; the names are the accessibility label (no tooltip) |
| Renderers | Kanban: `card.footer_fields`, `cards.density` | done |
| Renderers | Kanban: drag and drop of cards | differs: a long-press lifts the card (a mouse drag on the web); the drop slot is a bar between the cards; resting at the screen's edge turns the board one column; a column does not scroll by itself while a card is held over its top or bottom. The plan, the reindex on a collision, the conflict toast and the own-slot no-op are the web's. "Move to…" in the card menu is the no-drag path (the web's keyboard move: Space, arrows, Space) |
| Renderers | Kanban: card detail | differs: a read-only bottom sheet (the web's dialog), the same fields and names |
| Renderers | Kanban: board switcher, `board`, a drill-down onto one board | differs: a button and a picker sheet under the tabs (the web's select in the toolbar) |
| Renderers | Kanban: search, chips and the filter tree narrow the cards; the count | done (the footer counts the cards shown against the board's) |
| Renderers | Kanban: the loading bar and the all-rows cap notice (`AllRowsStatus`) | done (exported from the root for the renderers after it) |
| Renderers | Calendar: `start_field`, `end_field`, `title_field` | done (`toEvents`; an end missing or before the start makes it an hour long) |
| Renderers | Calendar: `available_presets`, `default_preset` | differs: a segmented control under the tabs (scrolls past four); `preset` and `date` in the view's URL state (`useCalendarUrl`) |
| Renderers | Calendar: Today, previous, next, the range title, the zone label | differs: a sideways swipe also steps the window (on the toolbar, the day headers, a one-day grid and the month); the zone label opens the package's zone picker sheet (the web's opens the header's), the choice stored under `udc-tz` |
| Renderers | Calendar: `workweek_days`, `week_starts_on` | done |
| Renderers | Calendar: time grid columns | differs: one day fills the pane; more days show as many columns of at least 96 dp as fit and scroll sideways through the rest, snapping to a column, the headers and the all-day row moving with them (the web fits every column) |
| Renderers | Calendar: `hour_height_px` | done (read as dp) |
| Renderers | Calendar: `business_hours` | done (shaded outside) |
| Renderers | Calendar: `show_now_line` | done |
| Renderers | Calendar: `scroll_to_hour` | done (the grid opens there, else at the first business hour) |
| Renderers | Calendar: overlap lanes, the all-day row | done (`layoutLanes`; lanes 1 dp apart) |
| Renderers | Calendar: `color_field`, `color_map` | done (through `resolveToken`, so a token colours by the theme); the colours are also told as the calendar's accessible summary, "N events in K colours" |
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
