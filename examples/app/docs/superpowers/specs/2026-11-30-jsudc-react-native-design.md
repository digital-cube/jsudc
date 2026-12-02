# jsudc on React Native: `@jsudc/react-native` and the mobile example

Status: **design, approved by Igor in his Studio on 2026-11-30** (the proposal of the same
day, with the five open choices settled as proposed: see §4). Written at `ce52817`
(`@jsudc/core` / `@jsudc/react` 0.10.0) **plus pull request #10** (`97e27ff` on
`thr_implementation`: the filter builder with groups and a text mode, TCK2EEND37), which
is on its way to `main` and into 0.11.0. Where this document names filter code it names
the code of that pull request. The tickets in §13 are filed on the board.

It replaces `2026-10-31-jsudc-mobile-example-design.md`. That design covered one read-only
screen, in two separate repositories, against `@jsudc/react` 0.2.0; the libraries have
since moved into this monorepo and the web package grew seven renderers, editing,
selection, row actions, lookups, live updates and the schema editor.

Section numbers are stable: the tickets cite them.

## 1. Intent

Igor: "we have no React Native support; we should design all these features and have them
natively there", and a demo app in this repository "with the features we have on our
example website, https://examples.jsudc.dev/".

Two deliverables:

1. **`@jsudc/react-native`** (`packages/react-native`): a UDC collection drawn with native
   components, feature for feature with `@jsudc/react`, from the same `view.yaml`.
2. **The mobile example** (`examples/app/mobile`): an Expo app over the backend of the
   web example, showing every collection and page the web example shows.

## 2. Goals, non-goals, anti-goals

**Goals**

- Every renderer has a native one: table, cards, kanban, calendar, tree, map, chart.
- Everything around them: search, filter chips, the filter builder (groups, negation,
  the text mode, as of pull request #10), sort, both paging
  modes, editing, selection and bulk actions, row actions, host actions, row
  activation, lookups and drill-down, folders and file preview, the Doc and Source
  tabs, live updates and freshness, the schema editor, i18n (en, sr, de, it), theming
  with light and dark, time zones, sessions, embedding.
- One behaviour, two skins: queries, filters, URL-state codecs, models, drop planners
  and action plans are the ones in `@jsudc/react/headless`. Logic that today sits inside
  a web component is moved to headless, not copied (§6).
- No mobile-only server configuration. A `view.yaml` written for the web works.
- The example runs on the Android emulator of the dev VM (where ticket sessions verify
  it) and on Igor's Mac for iOS.

**Non-goals (this round)**

- Offline editing and sync, push notifications, a store release.
- Bare React Native without Expo modules: the README names the polyfills, nothing tests it.
- UI-kit adapters for native design systems (Paper, Tamagui). The seam exists (§7.4).
- Hardware-keyboard navigation (the web's row, tree and kanban key models).
- Expo web. The web already has `@jsudc/react`.
- Maestro in GitHub CI. The flows run on the dev VM; CI runs lint, typecheck, unit and
  component tests.
- Web features that do not exist: resizable columns, export, print, tree delete.

**Anti-goals**

- A WebView or Expo DOM components around the web renderers.
- A second implementation of filters, URL state, kanban ordering, tree reparenting,
  calendar windows or chart series.
- The desktop table shrunk onto a phone. Where the web uses hover, a popover, a tooltip,
  a double-click or a modifier key, the phone gets the native idiom (§5).
- A mobile library that imports `react-dom`, `window.location`, `document` or
  `localStorage`, or any `@jsudc/react` entry other than `headless` and `i18n`.

## 3. What exists today (read from the code)

- `@jsudc/react/headless` (`packages/react/src/headless.ts`) exports the hooks
  (`useUdcDescribe`, `useUdcCollection`, `useUdcAllRows`, `useUdcMutate`,
  `useUdcMutateMany`, `useUdcAction`, `useUdcSchema`, `useUdcChanges`), the data view
  state (`useDataViewState`, `composeFilter`, the URL codecs), each renderer's model and
  state hook, selection and action planning, formatters and transforms, the zone
  helpers, and `createMemoryUrlStateAdapter`. A test walks its imports: no JSX, no CSS.
- Expo SDK 58 / React Native 0.88 peer on `react ^19.3.0`; the web packages use 19.3.1.
  One hoisted React serves both, which is what makes one workspace workable.
- `UdcClient` takes an injected `fetch`; the change feed (`UdcClient.changes`) reads SSE
  through `res.body.getReader()`.
- The example backend identifies the demo user by the header `x-demo-user`, has no
  cookies and no CORS plugin, binds `127.0.0.1:5100`, and serves `POST /udc/<action>`,
  `GET /udc/changes`, `GET /udc/files/blob`.

- The filter builder of pull request #10 edits any `FilterNode`. Its draft model is
  already a DOM-free module (`data-view/filterDraft.ts`: `treeToDraft`, `draftToTree`,
  `opChoices`, `wrapInGroup`, `ungroup`, `unfinishedCount`, …), and the text form is in
  `@jsudc/core` (`parseFilterText`, `formatFilterText`, `filterTextSuggestions`,
  `normalizeFilter`, `NEGATABLE_OPS`). Neither is exported from headless yet, and the
  words of a condition ("Reads as", the pills) are JSX in `filterParts.tsx`.

What stands in the way, all in `@jsudc/react` (§6 fixes each):

| # | Fact | Where |
|---|---|---|
| a | Storage is a module-level `localStorage` wrapper read synchronously in render | `lib/storage.ts`, used by paging mode, tree expand, time zone, theme, i18n |
| b | The URL-state context defaults to `windowLocationAdapter`, which touches `window.location` unguarded beyond a `typeof window` check | `url-state/UrlState.ts`, `adapter.ts` |
| c | `useCanHover` answers `true` without `matchMedia` | `actions/useCanHover.ts` |
| d | The registry and renderer types carry a DOM component and a `LucideIcon` | `renderers/types.ts` |
| e | i18n is reachable only from the root entry | `i18n/i18n.tsx`, `translations.ts` |
| f | `react-dom`, `radix-ui`, `lucide-react` are required peers | `package.json` |
| g | Headless returns CSS: `var(--chart-N)`, `var(--primary)`, Tailwind class maps, an HTML string | `chart/model.ts`, `calendar/model.ts`, `table/format.ts`, `table/style.ts`, `map/model.ts` |
| h | DOM-free logic lives inside components or outside the headless entry | the list in §6.2 |
| i | `useRowActivation` and `useRowWindow` have DOM types in their signatures | `rows/`, `table/` |

## 4. Approach and the decisions taken

Approaches considered: **A** native renderers over the shared headless layer, the mobile
package depending on `@jsudc/react/headless`; **B** extract `@jsudc/headless` as a fourth
package first; **C** one component set for both platforms through `react-native-web`;
**D** a WebView. C replaces a working published library; D is an anti-goal; B is the
cleaner graph at the cost of moving about sixty modules now, and stays possible later
because A's import path can become a re-export.

Decided (Igor, 2026-11-30):

1. **Approach A.**
2. **Map: MapLibre** (`@maplibre/maplibre-react-native`) with OpenStreetMap raster tiles,
   not `react-native-maps`: the web's look, no API key, works on the emulator. The
   website's roadmap line changes with the release (§13, ticket 19).
3. **A development build**, not Expo Go (MapLibre and Reanimated need native code).
4. **The demo lives in `examples/app/mobile`**, a workspace beside `frontend`.
5. **Order: read, then write, then kanban and calendar, then tree, map, chart, then the
   rest** (§13). The filter builder counts as part of reading and comes right after
   the lookups it needs.

## 5. What a user sees

Mockups: fifteen phone screens, attached to the Studio ticket TCKD2U5NMW
(`mock-1-data-view.png`, `mock-2-renderers.png`, `mock-3-filter-builder.png`; `"$THILO_FETCH" TCKD2U5NMW` in a ticket
session). They show the intent; where a mockup and this text differ, the text holds.

### 5.1 The data view

Top to bottom, each part governed by the same `chrome` flags as the web:

1. **Header**: the title (`t("COLLECTIONS", collection)`) and the description
   (`TBL_<COLLECTION>.__DESCRIPTION`) as on the web, the live dot, a "⋯" menu (paging
   mode, Doc, Source, Fields when the schema may be edited, Clear filters).
2. **Tabs**: a segmented control of the view's `available_renderers` that are
   registered; unregistered ones are drawn disabled; it scrolls sideways past four.
   A renderer's own `toolbar` (the kanban board switcher) sits under the tabs, and so
   does the chart window control, which the data view itself draws on every tab once
   a window applies, as on the web (it is part of the package root, not of `/chart`).
3. **Search**: 300 ms debounce, clear button; `search.placeholder`.
4. **Chips row**, scrolling sideways: one chip per applied quick filter and one pill
   per member of the filter tree's root group (tap removes it; pills as in §5.6), a
   "Filters" chip with the count that opens the filter sheet, a sort chip, the
   freshness/stale pill.
5. **The renderer.**
6. **Footer**: "Showing N of M" with the web's units and open ranges; in `pages` mode
   the pager (first, prev, a page window, next, last).

**Filter sheet** (bottom sheet): one control per `filters[]` entry. `select` → a
checklist with a search field above eight options (the target rows when the field is a
lookup); `range` → a two-thumb slider with `min`/`max`/`step` and two number fields;
`bool` → Any / Yes / No. "Clear", and an apply button that says how many rows match
when the source gives totals. "Advanced" pushes the **filter builder** (§5.6) as a
full screen.

**Sort**: in the table, a header tap cycles asc → desc → none. Elsewhere the sort chip
opens a sheet listing the sortable fields; a second key is added from the sheet (the
web's shift-click).

**Paging**: `infinite` loads the next page near the end of the list and has
pull-to-refresh; `pages` keeps the pager. The mode is remembered per collection, and a
cursor-only source stays infinite, as on the web.

**States**: skeletons while loading; empty (plain, or filtered with "Clear filters");
error with Retry; signed out; no renderer registered.

### 5.2 Taps, long-presses and swipes (the row gesture rules)

One rule set for table rows and cards, replacing click, double-click, hover and the
context menu:

- **Tap**, first match wins: (1) selection mode is on → toggle the row; (2) a folder row
  → open the folder; (3) the host passed `onRowActivate` → activate; (4) the view has
  `row_link` → drill down; (5) otherwise → open the **record sheet**, focused on the
  tapped field when the tap landed on an editable table cell. An editable cell never
  outranks rules 1 to 4.
- **Long-press**: starts selection mode when the view selects (`multiselect`, declared
  `bulk_actions`, or the host's `selectable`, exactly the web's rule); otherwise it
  opens the row menu.
- **The "⋮" button** at the row's end (a narrow pinned-right column in the table, the
  card's corner) opens the row menu. It is drawn when the view has row actions with
  `row_actions_display` `menu` or `hover` (a touch device cannot hover: the web draws
  the same button there), and also when rules 3 or 4 claim the tap, so "Details" stays
  reachable. `row_actions_display: inline` draws the eligible actions as icon buttons
  instead, as on the web.
- **Swipe left** is the phone's hover bar: the eligible actions that are not
  `placement: menu`, at most `row_actions_max` and never more than three, as buttons.
- **Row menu** (a bottom sheet): every eligible row action, "Details" (the record
  sheet), and while selecting "Select to here" (the web's shift-click range).

### 5.3 The record sheet

A native addition; the web edits in table cells. It lists the view's visible columns as
label and value, drawn as the table draws them. Fields with `editable: true` (and
`capabilities.mutate`) have the editor of their type: integer / decimal / year / rating →
numeric field; bool → switch; date and datetime → the platform pickers; enum → a
picker; lookup and lookup_array → a searchable picker sheet; anything else → text.
Saving sends only the changed fields with `expected_version`, optimistically; a
validation error shows under its field and keeps the sheet open; a conflict shows a
toast and the fresh value, as on the web. A tap on an editable table cell opens the
sheet focused on that field. Cards and the kanban card detail stay read-only where the
web's are.

### 5.4 The renderers

| Renderer | On a phone |
|---|---|
| **Table** | One vertical list; pinned-left columns stay while the rest scrolls sideways, with the edge shadow once scrolled; `width`, `fill`, `grow`, `min_width`, `hide_below` laid out against the measured pane; `row_height`; every render kind and transform of the web (§8.2). Rows are virtualized by the list. |
| **Cards** | One column under 600 dp, then as many as fit the web's minimum card widths; image or initials avatar, title, subtitle, meta fields, metric, sparkline, the `row_color` edge. |
| **Kanban** | Columns snap sideways at about 85 % of the width, the next one peeking. Long-press lifts a card; dragging to the screen edge scrolls to the neighbouring column. "Move to…" in the card menu picks a column and a position without dragging. Quick-add at the foot of a column, "+ Add bucket", rename and delete (empty) from the column menu, column reorder by drag on the header or "Move left / right". Card tap opens the read-only detail. Board switcher in the toolbar. |
| **Calendar** | The view's `available_presets`. Day is one time-grid column. Workweek, week and biweekly are a time grid that shows as many day columns as fit at 96 dp each and scrolls sideways through the rest. Month is the grid with a dot per event (up to three, then a count) and the selected day's agenda under it. Swipe or the arrows for the next period, Today, the zone label. Long-press an event to move it; its handles resize it; both snap to `snap_minutes`. Tap empty time → the new-event sheet (title, prefilled from the active enum chip as on the web). Tap an event → the detail sheet: `detail.fields`, the editable ones editable, "Move…" with date and time pickers (the no-drag path), Delete with confirmation when `detail.delete`. |
| **Tree** | One virtualized list of the visible nodes: indent, chevron, icon or avatar, label (an i18n key when `label_i18n`), child count, orphan marker. Lazy children load when a node opens. Search highlights and opens the branches, or filters on the server, per `on_search`. Expand all / collapse all, persisted. Node menu: Details, Rename, Reply, "Move to…" (a node picker that refuses what `canDrop` refuses). Long-press drag reparents onto a node or into the gap above one. |
| **Map** | MapLibre with OSM raster tiles and attribution. Circles sized by `radius_field` and toned by `row_color`, or rotated aeroplanes (`icon: airplane`, `rotate_field`). Trails for all markers up to 300, above that only the selected one. A tap opens a card over the map with `popup_fields`. The view's regions as chips, "Fit all". A poll moves markers in place. Clustering is not on the web and is not added. |
| **Chart** | Line, area, bar over a time or category axis, pie with "Other"; two y axes, stacks, baselines and formats from `y_axis`; a legend that toggles series; press and drag shows the values at that x; down-sampling to the plot width. The window control (presets, and custom from/to with the platform pickers when `allow_custom`) follows the view to its other tabs once set, as on the web. |

### 5.5 Around the renderers

- **Lookups**: a value is its label; it is tappable and drills into the target
  collection filtered by the key; arrays are chips coloured by `lookup.color_field`;
  `extra_fields` (the web's tooltip) are the second line in pickers and the record
  sheet. Labels come from one batched fetch per field.
- **Folders and files**: a breadcrumb row, a ".." row, folder rows that open. A file
  opens the preview sheet: images drawn in place, text in a monospaced scroll view,
  "too large" and "unavailable" told apart. The blob is fetched with the client's
  headers.
- **Doc tab**: `describe.docs[locale]` markdown drawn with native text. **Source tab**:
  path, modified time, line count, parse error, numbered lines.
- **Live**: the dot says live / reconnecting; the pill says "Updated … ago" and stale.
  The stream closes when the app goes to the background and reopens on return.
- **Schema editor**: the "Fields" screen lists the fields with type and flags; add
  (before / after a field), edit (name and type locked), soft-delete with confirmation.
  The form and its rules are the web's `fieldForm`, with EN and SR labels as there.
- **Tooltips**: none. Text a tooltip carried becomes visible text where it matters
  (the freshness pill's detail on tap, a disabled tab's reason on tap).

### 5.6 The filter builder

The builder of pull request #10, with its model and its rules unchanged, laid out for
a narrow screen. It is a pushed screen with "Builder | Text" at the top (hidden when
the host passes `textMode={false}`), the draft in the middle, and a footer that stays:
the "Reads as" sentence, the unfinished count ("1 unfinished condition is left out"),
the match count when the host turned on `filterMatchCount` ("4 of 12 rows match"),
Clear and Apply.

- **Groups.** The root is a group. A group is a bordered block with a header of two
  controls: *match | do not match* and *all | any*; its members sit under it, each led
  by the connective word ("Where", then "and" / "or"), coloured by connective (and =
  primary, or = warning, a negated group = danger with a dashed border), the word
  always there. A nested group is indented by one step; past the depth where a step
  no longer fits, groups keep the full width and only the border nests. `maxDepth`
  caps the depth as on the web.
- **A condition** is stacked, since a phone is always the web's narrowest layout:
  field, then operator, then value. Field names are labels, never an icon alone. A
  yes/no field is one *Yes | No* control with no operator. An enum or lookup field with
  `in` / `not_in` is a multi-select picker of labelled options (searchable when there
  are many). `between` is two inputs; date and number fields use the platform's
  inputs; `is empty` / `is not empty` have no value. The negated operators (*does not
  contain*, *does not start with*, *does not end with*, *is not between*) are in the
  operator list and are sent as `{ not: <condition> }`. An unfinished condition is
  marked.
- **Row and group actions** are in a "⋯" menu on each: a condition has *make a group*
  and *remove*; a group has *ungroup* and *remove*; every group ends with "Add
  condition" and "Add group".
- **"Reads as"**: the whole draft as one sentence with its parentheses and AND / OR /
  NOT. Tapping a group highlights its part of the sentence (the web's pointing).
- **Text mode**: a multi-line monospaced field holding `formatFilterText` of the draft;
  what may come next at the caret is a row of suggestion chips above the keyboard (a
  tap inserts; the web's Tab); an error shows its message, its position and the
  offending part marked. While the text does not parse, Apply and the switch back to
  Builder are disabled and the applied filter does not change.
- **What Apply sends** is `normalizeFilter` of the draft, so a flat and-ed list is still
  `{ and: [...] }` and a link made by an older version opens unchanged.
- **Pills** (in the chips row): one per member of the root group; a group is one pill
  in its parentheses, truncated, its whole text shown on a long-press; a negated group
  or root is styled apart and starts with "not"; an *any* root joins its pills with
  "or"; a negated root is one pill. There is no "Custom filter" pill.

## 6. Changes to `@jsudc/react` first

Two tickets, both without a change of behaviour for web users: every existing test and
Cypress spec stays green without edits to its assertions.

### 6.1 Platform seams (ticket 1)

1. **Storage** (§3a): `setUdcStorage({ get(key): string | null; set(key, value): void })`
   in `lib/storage.ts`, exported from headless; the default stays `localStorage`.
2. **URL state** (§3b): the context default no longer throws without
   `window.location`: where it is absent the default is a memory adapter.
3. **Hover** (§3c): `setUdcCanHover(false)` or an equivalent injection, so `hover`
   becomes `menu` on a touch platform.
4. **Types** (§3d): `RendererPropsBase` holds every platform-neutral member of
   `RendererProps` (all but `virtualize`); `RendererDefinitionBase<P, I>` is generic in
   the props and the icon type; the web's types are these with the DOM types filled
   in, unchanged for web hosts. `useDataViewState`'s `renderers` option and
   `resolveTab` accept any registry of names.
5. **i18n** (§3e): a subpath `@jsudc/react/i18n` exporting `UdcI18nProvider`, `useI18n`,
   `makeT`, `mergeMessages`, `schemaLabelTerms`, `tableSection`, `intlLocaleOf`,
   `LOCALES`, `TRANSLATIONS`. The provider's `<html lang>` write is skipped without a
   `document`.
6. **Peers** (§3f): `react-dom`, `radix-ui`, `lucide-react` optional in
   `peerDependenciesMeta`; the type import of `LucideIcon` leaves the headless graph.
7. **Tones and tokens** (§3g): beside each CSS-valued export a platform-neutral one:
   the badge tone and the row colour as tone names (`"success"`, `"danger"`, …, not
   `udc:` classes); series and accent colours stay token references
   (`var(--chart-7)`), which the native theme resolves (§7.3); `airplaneHtml` gets a
   sibling that returns the path and rotation.
8. **Default renderer**: `useDataViewState` takes `defaultRenderer`, used when the
   parameters name no tab; without it the view's `default_renderer`, as today.
9. **Polling without a live feed**: `changes.fallbackPollMs` (off by default), §7.2.
10. The import-walk test of the headless entry extends to the new subpath and asserts
    that neither reaches `react-dom`, `radix-ui`, `lucide-react` or a stylesheet.

**Stability.** What tickets 1 and 2 add to headless is marked `@experimental` in its
doc comment and in the CHANGELOG ("may change until `@jsudc/react-native` ships"), and
is left out of the README's stability promises. The native tickets may reshape it;
ticket 19 removes the marker. Releases of the other packages may go out in between
(0.11.0 is queued).

### 6.2 Logic lifted into headless (ticket 2)

Moved to DOM-free modules, exported from `@jsudc/react/headless`, and imported back by
the web components that held them:

- cell editing: `editorKind`, `toEditorValue`, `fromEditorValue`, `sameValue`,
  `fieldProblem`;
- the pager's `pageWindow`; `sparkValues`, `sparkGeometry`, `headingDegrees`;
- `layoutColumnWidths`, `hiddenAtWidth`, `isFillWidth` (the arithmetic, not
  `usePaneWidth`);
- the filter builder: `data-view/filterDraft.ts` is exported from headless as it is;
  from `filterParts.tsx` the **words** of a draft become data (a list of tokens with
  their kind: field, operator, value, connective, parenthesis, NOT, and the group each
  belongs to), with `opLabel` and `saysSomething`, so the "Reads as" sentence and the
  pills are drawn from one model on both platforms; `filterTextMessage` from
  `FilterText.tsx`; the match count's request (the draft composed with the search, the
  chips and the host filter, debounced) as a hook; and `defaultChipLabel`;
- `ageText`, `ttlText`, `blobUrl`, `prefillFromFilter`, `presetLabel`, `busyToast`'s
  message selection, the tree's `withMoves`;
- every helper of `schema-editor/fieldForm.ts`;
- the lookup hooks and helpers (`useLookupBatch`, `batchCovers`, `useLookupRows`,
  `useLookupLabels`, `filterHref` and the `UdcLinks` type) without their JSX;
- the icon registry's name resolution (the mapping from `lucide:<name>` to a name; each
  platform maps the name to its own component);
- **the data view's composition**: a hook `useDataViewModel(props)` that returns what
  `DataViewBody` computes today (describe and the live view, the state, the composed
  `filter` / `baseFilter` / `unwindowedFilter`, `listSearch`, the paged `data`, the
  count text model, `resetKey`, `filtered` and `clearFilters`, the folder navigation,
  the selection, the row actions, the resolved `chrome` flags, the tab list with which
  are registered). The web's `UdcDataView` becomes its first consumer;
- **the action executor**: a hook that runs a bulk or row action (the `set` mutation or
  the host handler, eligibility, `mutate_many` by ids or by filter with `except_ids`)
  and reports through injected `confirm` and `notify` callbacks. `BulkBar` and
  `useRowActionRunner` call it with the kit's dialog and toast.

Three constraints on those two hooks, read from the code: (1) they may not import
i18n or the icon registry (the headless graph has no `.tsx`): `t`, the locale and an
`hasIcon(name)` test are arguments; (2) `confirm` is `(request) => Promise<boolean>`,
and the web bridges its declarative dialog state to it; (3) `useSchemaEditor` returns
dialogs and stays on the web side: the model hook reports only whether the schema may
be edited, and each platform has its own editor over the `fieldForm` helpers.

Not lifted, and not used by the native package: `useRowActivation`'s key and focus
model and `useRowWindow` (§3i). The native lists virtualize themselves, and activation
on native is the `activate` / `activeRowId` part only.

## 7. The package `@jsudc/react-native`

### 7.1 Shape

```
@jsudc/react-native               UdcProvider, UdcDataView, createRendererRegistry, theme, i18n,
                                  the kit, CellValue, the record sheet, lookups, links
@jsudc/react-native/table         tableRenderer
@jsudc/react-native/cards         cardsRenderer
@jsudc/react-native/kanban        kanbanRenderer
@jsudc/react-native/calendar      calendarRenderer
@jsudc/react-native/tree          treeRenderer
@jsudc/react-native/map           mapRenderer               peer:  @maplibre/maplibre-react-native
@jsudc/react-native/chart         chartRenderer
@jsudc/react-native/schema-editor the Fields screen and its hook
@jsudc/react-native/expo-router   URL state in route params; links as router pushes
@jsudc/react-native/all           RENDERERS and every definition
```

Peers of the root: `react`, `react-native`, `@jsudc/core`, `@jsudc/react`,
`@tanstack/react-query`, `react-native-svg`, `lucide-react-native`,
`react-native-gesture-handler` and `react-native-reanimated` (row swipes, sheets and
every drag; an Expo Router app has both), `@react-native-async-storage/async-storage`,
`expo` (for `expo/fetch`; optional, §7.2),
`@react-native-community/netinfo` (optional). MapLibre is an optional peer; the `/map`
subpath fails at its import when it is missing, and nothing else does.

The package is a workspace (`packages/*`), so React Native and `jest-expo` enter the
root install with it. The ticket that creates it proves on `npm ci && npm run build &&
npm run typecheck && npm test` at the root that the web workspaces are unaffected; if
they are not, it fixes the resolution (an `overrides` entry, a pinned version) rather
than leaving the workspace, because the package must stay in the version train.

Build: `tsc` to `dist/` (ESM and declarations), an `exports` map with `types` first,
`react-native` condition not needed. No native code in the package. Version: the same
as the other three packages, always (`docs/RELEASING.md` gains the fourth name in the
ticket that creates the package, so a release of the others cannot leave its ranges
behind). `private: true` until the release ticket. 0.11.0 (queued: the filter builder)
goes out without it; the package first ships in the release that ticket 19 prepares.

The host code reads like the web's:

```tsx
import { createRendererRegistry, UdcDataView, UdcProvider } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { tableRenderer } from "@jsudc/react-native/table";

const renderers = createRendererRegistry(cardsRenderer, tableRenderer);

<UdcProvider client={client} renderers={renderers} changes>
  <UdcDataView collection="companies" defaultRenderer={width < 600 ? "cards" : undefined} />
</UdcProvider>;
```

### 7.2 Provider and platform wiring

`UdcProvider` takes the web's props with native types: `client`, `renderers`, `kit`,
`links`, `cells`, `icons`, `actions`, `changes`; plus `theme` and `storage`.

- **Client**: the host builds `UdcClient` as on the web. `createNativeUdcClient(opts)` is
  the convenience that passes `expo/fetch` as `fetch`, so the change feed can read the
  body as a stream. With a `fetch` that cannot stream the feed never becomes live, and
  today only the collections with `refresh_interval_ms` would then poll. So the change
  feed gets an option `fallbackPollMs` (§6.1.9): while the feed is not live, the lists
  of collections with `capabilities.changes` refetch on that timer. The native
  provider sets 15 s; the web keeps it off. The live dot says "reconnecting". That
  fallback is tested.
- **Query client**: `createUdcQueryClient` from headless; the provider binds TanStack
  Query's `focusManager` to `AppState` and `onlineManager` to NetInfo when installed.
- **Change feed**: closed on background, reopened on foreground; `identity` reopens it
  on a user switch as on the web.
- **Storage**: `createAsyncStorageUdcStorage()` reads every `udc*` key into memory once
  and writes through; the provider renders nothing until that first read resolves,
  then calls `setUdcStorage`. A host may pass any synchronous `{get, set}` (MMKV).
- **URL state**: every `UdcDataView` gets a memory adapter of its own unless the host
  passes `urlState` (an adapter) or mounts the expo-router provider (§7.6). The
  initial state of a screen (`tab`, a drill-down filter, `board`) is the adapter's
  initial parameters: the same keys as the web's URL (`tab q cf f sort mode p board win
  from to preset date`).
- **Web-platform globals**: `URLSearchParams` (mutated), `TextEncoder`, `TextDecoder`
  with `fatal`, `btoa`/`atob`, `Intl.DateTimeFormat` with `timeZone`, `formatToParts`,
  `formatRange`, `dateStyle`, `Intl.supportedValuesOf`, `/\p{L}/u`. Expo provides the
  first group; Hermes' `Intl` and regex support is to be proven, not assumed. A
  **device smoke test** (a function exported from the package's test utilities and a
  hidden screen of the example) runs each on the device and reports; the example's
  first Maestro flow asserts it is all green. What fails gets a fix in headless (a
  fallback that keeps the web's output) in the ticket that finds it.

### 7.3 Theme

- A theme object: `colors` with the names of `tokens.css` (`background`, `foreground`,
  `surface`, `surfaceRaised`, `muted`, `mutedForeground`, `border`, `borderStrong`,
  `input`, `ring`, `primary`, `primaryForeground`, `hover`, `selected`, `shadowPin`, the
  six `sem*` tones and their `*Bg`, `chart1…chart8`), `radius`, `fontSans`, `fontMono`,
  and `dark`.
- `lightTheme` and `darkTheme` are **generated** from `packages/react/src/tokens.css` by
  a script that converts `oklch()` to sRGB; a test regenerates and compares, so the two
  cannot drift. The same script turns a host's CSS overrides into a theme: the
  example's Acme brand comes from `frontend/src/brand.css` that way.
- `UdcProvider theme` takes one theme or `{ light, dark }`; without it the package's
  pair follows the system scheme. `scheme="light" | "dark" | "system"`, with the choice
  stored under the web's key (`udc-theme`); `system` is a native addition (the web's
  `ThemeProvider` has light and dark and defaults to light).
- `resolveToken("var(--chart-7)")` maps a token reference from a view or from headless
  to the theme's colour; a plain colour passes through.
- Styling is `StyleSheet` built from the theme. No NativeWind, no UI library.

### 7.4 The native kit

`NativeUiKit`, the counterpart of the web's `UiKit`, taken from context by every
component of the package: `Button`, `IconButton`, `TextField`, `Switch`, `Checkbox`,
`Segmented`, `Chip`, `Sheet` (bottom sheet built on `Modal`, with a drag handle and
keyboard avoidance), `Menu` (an action sheet), `Dialog` (confirm), `Picker` (a
searchable list sheet), `DatePicker`, `Slider`, `Spinner`, `Skeleton`, `Toaster` and
`useToast`. The default kit is the package's own; `DatePicker` and `Slider` wrap
`@react-native-community/datetimepicker` and `@react-native-community/slider`, optional
peers reached only by the components that need them. A host replaces the kit through
`UdcProvider kit`. Accessibility: every control has a role and a label; touch targets
are at least 44 dp.

### 7.5 Renderer contract

`RendererDefinition` on native: `name`, `component` (takes `RendererProps`), `icon` (a
component taking `size` and `color`), `labelKey`, `paging`, `editMode`, `toolbar?`.
`RendererProps` is headless' `RendererPropsBase` (§6.1.4): the same names and meanings
as the web's table in `packages/react/README.md`, without `virtualize`. A renderer
with `paging: false` loads its own rows and reports `onCount`, as on the web. A host
renderer is one more definition, and a later definition of a name replaces an earlier
one.

`UdcDataView` takes the web's props (`collection`, `renderers`, `filter`, `chrome`,
`pagingMode`, `pageSize`, `defaultSort`, `toolbarStart`, `toolbarEnd`, `urlState`,
`urlPrefix`, `cells`, `onRowActivate`, `activeRowId`, `onActiveRowChange`, `selectable`,
`actions`, `liveIndicator`, `filterMatchCount`) and adds `defaultRenderer` (overrides the view's
`default_renderer` when the screen opens without a `tab`) and `initialParams`.

### 7.6 Navigation

The package does not depend on a navigation library. `UdcProvider links` is the web's
`UdcLinks` contract, unchanged: `href(collection, search)` gives the address of a
collection opened with those URL-state parameters (a lookup drill-down, a `row_link`),
and `navigate(href)` goes there. Without `links` the native package draws those values
as plain text and `row_link` does nothing (there is no `window.history` to fall back
on). `@jsudc/react-native/expo-router` supplies `links` (`href` is `/udc/<collection>?
<search>`, `navigate` is a router push) and an adapter that keeps a screen's URL state
in its route parameters, so a deep link `…/udc/tickets?tab=kanban&board=…` opens as
the web URL does.

### 7.7 Libraries, and why

| Need | Choice | Note |
|---|---|---|
| Lists | RN `FlatList` | FlashList only if the 5,000-row mail folder or the 8,600-row metrics table shows dropped frames on the emulator |
| Gestures, drag | `react-native-gesture-handler`, `react-native-reanimated` | kanban, calendar and tree drag; swipe actions |
| Map | `@maplibre/maplibre-react-native` | circles, symbols and lines as layers over GeoJSON sources, not one view per marker |
| Chart, sparkline | `react-native-svg`, drawn by the package | the series model, axes, ticks and palette are headless'; no chart library |
| Icons | `lucide-react-native` | the views name `lucide:<name>` |
| Markdown | `marked`'s lexer to native text | no HTML |
| Storage | `@react-native-async-storage/async-storage` | hydrated, §7.2 |

### 7.8 Tests

- **Vitest** for modules without a component (adapters, theme generation, layout).
- **Jest with `jest-expo` and React Native Testing Library** for components. They do
  not run under Vitest; the package has both runners and `npm test` runs both.
- An import-walk test: the package reaches `@jsudc/react` only through `headless` and
  `i18n`, and never `react-dom`.
- The **parity table** in the package README: every feature of §8 with `done`,
  `differs` (and how) or `not yet`. A feature ticket updates its rows.
- The example's Maestro flows (§9.5) are the end-to-end proof.
- **What a flow cannot see.** A map's layers, a chart's marks and a drag are outside
  the accessibility tree. So: every renderer root and every row, card, node and event
  has a `testID`; the map and the chart expose an accessible summary (the number of
  markers drawn and the selected one; per series its name and last value) that a flow
  asserts; a drag is proven by its outcome (the order after the drop, the request's
  effect on the table tab) when Maestro can perform it, and otherwise the flow takes
  the no-drag path ("Move to…") and the ticket attaches a screen recording of the
  drag (`adb shell screenrecord`). The model under each gesture is already covered by
  headless' unit tests.

## 8. Feature parity, in detail

For each feature: the keys that drive it are the web's, and the logic named is the
headless module to use. "Native" says only what differs from the web.

### 8.1 Data view

| Feature | Logic (headless) | Native |
|---|---|---|
| Tabs, Doc and Source tabs | `useDataViewState`, `resolveTab`, `DOC_TAB`, `SOURCE_TAB` | segmented control; Doc and Source also in the "⋯" menu |
| Search, client and source-answered | `searchFilter`, `composeFilter`, `sourceAnswersSearch`, `listSearch` | — |
| Filter chips (`select`, `range`, `bool`, lookup options) | `chipCondition`, `chipsFilter`, `encodeChipParam`, `defaultChipLabel` | the filter sheet |
| Filter builder: groups, negation, text mode, pills, match count | `treeToDraft`, `draftToTree`, `opChoices`, `wrapInGroup`, `ungroup`, `unfinishedCount`, the words model (§6.2), `pruneTree`; core's `normalizeFilter`, `parseFilterText`, `formatFilterText`, `filterTextSuggestions` | a pushed screen, §5.6 |
| Sort, multi-sort, default sort | `cycleSort`, `resolveSort`, `liveSort`, `viewDefaultSort` | header tap; sort sheet |
| Paging modes, page size, cursor-only | `useUdcCollection`, `pageOffset`, `resolvePagingMode`, `pageWindow` | pull-to-refresh in infinite |
| Count | the count model of `useDataViewModel` | footer |
| States | — | §5.1 |
| Freshness, stale, polling | `pollInterval`, `freshnessOf`, `ageText`, `ttlText` | pill |
| Live updates | `UdcChangeFeed`, `useUdcChanges`, `useUdcChangeFeed` | AppState, streaming fetch, §7.2 |
| Embedding | `chrome` flags, `filter`, `urlPrefix`, `toolbarStart/End` | same props |
| Sessions | `createUdcQueryClient({ onUnauthenticated })`, `shouldRetry` | signed-out state |
| i18n | `@jsudc/react/i18n` | the stored locale goes through the storage seam |
| Time zones | `TimezoneProvider`, `useTimezone`, `time/zoned.ts` | — |
| Custom cells | `createCellRegistry` with native components | — |

### 8.2 Cells

Render kinds: `text`, `number_format` (`precision`/`decimals`, `suffix`), `bool`
(`style: badge | check_x`), `date`, `datetime`, `number`, `bytes`, `badge` (`map`,
`default`), `icon`, `sparkline` (`width`, `height`), `heading_glyph`; lookup → link or
chips; blank → "—"; `string_array` → badges or a joined list as on the web. Transforms:
`titlecase`, `truncate:N`, `date_format:PATTERN`, or a list. Column `color`, `bg`,
`align`; `row_color` with `value`, `min`, `max`, `else`. Logic: `renderKind`,
`displayText`, the formatters of `table/format.ts`, `applyTransforms`, the tone names of
§6.1.7, `sparkGeometry`. One native `CellValue` serves the table, the cards, the
record sheet, the map card and the calendar detail.

### 8.3 Editing, selection, actions

| Feature | Logic | Native |
|---|---|---|
| Field editors | `editorKind`, `toEditorValue`, `fromEditorValue`, `sameValue`, `fieldProblem`, `useUdcMutate` | the record sheet (§5.3) |
| Lookup editor | `useUdcLookup`, `lookup/options.ts`, `label.ts` | picker sheet, search by label |
| Selection, range, "all that match" | `useRowSelection`, `selectionTarget`, `MATCH_ALL` | long-press; a range is two long-presses' worth: "Select to here" in the row menu while selecting |
| Bulk actions | `planBulkAction`, `bulkActionEligible`, the executor (§6.2), `useUdcMutateMany` | a bar above the footer; `variant: destructive`; `confirm` |
| Row actions | `actions/row.ts`, the executor | §5.2 |
| Host actions | `UdcProvider actions`, `UdcDataView actions`, `useUdcAction` | same |
| Row activation | `activate`, `activeRowId`, `onActiveRowChange` | tap rule 3; the active row is highlighted |
| `row_link` | `rowLinkCondition`, `links` | tap rule 4 |

### 8.4 Renderers

Each uses its headless model as listed in §3 and in `headless.ts`: `cardSlots` and the
card model; `useKanbanBoard`, `planDrop`, `replanDrop`, `persistOrder`, `quickAddRow`,
`newBucketRow`; `computeWindow`, `windowFilter`, `stepAnchor`, `toEvents`,
`layoutLanes`, `dragResult`, `moveToDay`, `movePatch`, `newEventRow`, `useCalendarUrl`;
`buildTree`, `planTreeDrop`, `canDrop`, `searchExpansion`, `lazyRootsQuery`,
`lazyChildrenQuery`, `reparentRequest`, `replyRow`, `useTreeExpand`; `toMarkers`,
`markerRadius`, `markerTone`, `rotationOf`, `trailOf`, `boundsOf`, `initialView`,
`regionById`; `cartesianData`, `maxPointsFor`, `axisFrames`, `timeTicks`,
`seriesColor`, `useChartWindow`. Every option key of the web's `kanban_options`,
`calendar_options`, `tree_options`, `map_options`, `chart_options` and `card_options`
is honoured or listed as `differs` in the parity table; `hour_height_px`,
`min_width_px` and the like are read as dp.

## 9. The mobile example

### 9.1 Stack and layout

Expo SDK 58, TypeScript, Expo Router, a development build (`expo-dev-client`). Workspace
`@jsudc/mobile` at `examples/app/mobile`, depending on `@jsudc/core`, `@jsudc/react`,
`@jsudc/react-native` and `@jsudc/shared` through the workspace. Metro resolves the
packages' `dist` (the root `prepare` builds them); a `dev:mobile` script rebuilds the
library on change.

If hoisting React Native's dependencies into the root breaks a web workspace's build
or tests, the fallback is to take `examples/app/mobile` out of the root `workspaces`
list and give it its own lockfile with `file:` links to the packages. That is decided
by the ticket that creates the app, on the evidence of `npm ci && npm run build &&
npm test` at the root, and written down in the app's README.

### 9.2 Screens

Bottom tabs: **Browse**, **Mail**, **Settings**.

- **Browse**: the `menu` collection drawn as a native tree (the web's `MenuTree`):
  HOME, COLLECTIONS (DATABASE / FILES / INTERNET, resolved by the server), VIEWS, DOCS,
  EXAMPLES, MENU, ABOUT, with their icons and translated labels, expand state
  remembered. A leaf's `url` is mapped to a route: `/udc/<c>?tab=…` → the collection
  screen with those initial parameters; `/mail` → the Mail tab; `/examples`, `/about` →
  their screens; `/` → the first collection. When the server has no `menu` collection,
  the grouped list of collections is shown, as on the web.
- **Collection** (`/udc/[collection]`): `UdcDataView` with all seven renderers
  registered, `defaultRenderer` cards under 600 dp when the view's default is the
  table, the example's cell (`unread_dot`) and icons (`power`, `power-off`) registered.
- **Mail**: the web's three panes as a stack. Folders (role icons, unread badges, from
  `mail_folders` sorted by `position`) → the message list (`UdcDataView` embedded:
  `collection="mail_messages"`, `filter` on the folder and "unread only",
  `chrome="embedded"`, `pagingMode="infinite"`, `urlPrefix="list."`, `selectable`,
  `actions={{ archive }}`, `onRowActivate`, `activeRowId`, toolbar buttons Unread only /
  Select / Simulate incoming mail) → the message (subject, sender, time in the chosen
  zone, folder, Mark read/unread with `expected_version`, "Move to…" through the typed
  host action `mail.move_to_folder`, the audit trail from `mail_audit`). Opening a
  message marks it seen. Incoming mail appears by itself through `useUdcChanges`.
- **Examples**: the three cards of the web page; the two brand cards switch the theme
  (Default / Acme) and open Companies, the third opens Mail.
- **About**: the README's first section, as on the web.
- **Settings**: demo user (Ana / Marko / Jelena / Nobody; a switch resets the queries
  and reopens the change feed), language (en, sr, de, it), theme (system / light /
  dark), brand (Default / Acme), time zone (device zone, the common zones, then all,
  with offsets), backend URL, and the device smoke test (§7.2).

The example's dictionary is `frontend/src/i18n/messages.ts`, moved to
`examples/app/shared` so both clients import one copy.

### 9.3 Backend

`EXPO_PUBLIC_UDC_URL` sets the origin; Settings can change it at run time. A release
build defaults to `https://examples.jsudc.dev`. For development and the e2e flows the
backend runs locally and the emulator reaches it with
`adb reverse tcp:<port> tcp:<port>`, so the app calls `http://localhost:<port>` and the
backend keeps its `127.0.0.1` bind. Every request carries `x-demo-user`.

### 9.4 Collections and what each must show

| Collection | Renderers | What the mobile example must show |
|---|---|---|
| `companies` | table, cards, map | pinned columns, `titlecase`, `number_format`, `bool check_x`, `date_format`; search over four fields; all three chip kinds; the filter builder; `row_color`; editing; row actions `activate` / `deactivate` with `when`; the map with radius by employees and three regions; the schema editor (add `website`) |
| `tickets` | kanban, table, cards, calendar | the board with five columns, drag, quick-add, bucket rename / add, board switch, `?board=`; lookups to `boards`, `buckets`, `org` (array, `extra_fields`); lookup chips; the calendar coloured by priority |
| `boards`, `buckets` | table (cards) | `row_link` drill-down onto the tickets of a board; lookup display |
| `comments` | tree, table | fully expanded tree, avatars, search highlight and expand, reply |
| `org` | tree, table | lazy children, rename, reparent with the refusal of a cycle |
| `appointments` | calendar, table | all four presets, move, resize, add, detail edit, delete, the doctor colour chip, the zone switch |
| `metrics` | chart, table | three series on two axes, window presets and custom, the window on the table tab, the zone |
| `mail_messages`, `mail_folders`, `mail_audit` | table, cards | through Mail; also directly: source-answered search, `total_count: false`, hidden columns, the custom cell, selection and bulk actions, the 5,000-row folder |
| `tasks`, `task_boards`, `task_columns` | kanban, table | per-user rows from SQLite, fixed columns (`extendable_with_buckets: false`), live from another client |
| `files` | table, cards | folders, breadcrumb, "..", the ext chip, preview of text and an image |
| `menu` | tree, table | `label_i18n`, the icon cell, the Source tab |
| `quakes` | map, table, cards, chart | polled markers by magnitude, regions, the range chip, the stale pill, the bar chart with its window, the Doc tab in the chosen language |
| `flights` | map, table, cards | rotated aeroplanes, trails, sparklines, `heading_glyph`, the card metric, the freshness pill |
| `repos` | cards, table, chart | avatar cards, `string_array` badges, the pie with "Other" |

### 9.5 End-to-end flows

Maestro, in `examples/app/mobile/e2e`, one file per web spec, covering the behaviours
of the Cypress titles that have a phone equivalent (keyboard-only titles are skipped
and listed as such in the file's header). A script `npm run e2e:mobile` does what
`examples/app/scripts/e2e.mjs` does for the web: reseed the test database with
`SEED_TODAY`, serve the HTTP collections from fixtures (`UDC_HTTP_FIXTURES`), start the
backend, `adb reverse`, start the app, run the flows, stop everything. Each flow saves
screenshots; a feature ticket attaches those of its flows.

## 10. Environment (checked 2026-11-30 on the dev VM)

| Item | State |
|---|---|
| Android SDK, JDK 17 | present: `source ~/Android/env.sh`; an x86_64 system image; one AVD, `belville`, another project's, not to be used |
| `/dev/kvm` | present; `digital` is not in group `kvm`. Sudo is passwordless: `sudo usermod -aG kvm digital`, and until the next login `sg kvm -c '<command>'` |
| Emulator | headless: `-no-window -gpu swiftshader_indirect`; an AVD `jsudc` (Pixel 7, API 35, 4 GB) to be created |
| Resources | 48 cores, 31 GB RAM (about 11 free), 50 GB disk free; a first Gradle build of the dev client is long and several GB |
| Node | the default on `PATH` is 22; the repository needs ≥ 24 (`nvm use 24`) |
| Maestro | not installed |
| iOS | Igor's Mac only; the simulator verified by TCKCWYHR79 (2026-12-02, Xcode 26.4.1, iOS 26.4): the mobile README, "Run on iOS" |

## 11. Verification of the whole

- `@jsudc/react`: untouched assertions, green Vitest and Cypress, `check:types`.
- `@jsudc/react-native`: typecheck, lint, both test runners, the import walk, the theme
  drift test, the parity table with no `not yet` at release.
- The example: typecheck, lint; `npm run e2e:mobile` green on the Android emulator;
  screenshots of every renderer on the tickets.
- Igor runs it on iOS and says how it feels (ticket 21).

## 12. Left to the builder

- The exact visual design within the theme tokens and the mockups' intent.
- File and component names inside `packages/react-native/src`.
- How the pinned columns are built (two synchronized lists or one wide row).
- The drag implementation details, as long as each drag has its no-drag path.
- Whether the time grid pages by day or scrolls freely sideways.
- The MapLibre style JSON for OSM raster tiles and the attribution's placement.
- Splitting a ticket that turns out too large, by filing the remainder as a follow-up.

## 13. Tickets

On the worktree `thr_implementation`, in this order; each waits for the one before it.
Every feature ticket ends with the feature in the example, its Maestro flow, emulator
screenshots on the ticket, its rows of the parity table and a CHANGELOG entry.

| # | Board | Ticket | Sections |
|---|---|---|---|
| 1 | TCKTRWUCJH | `@jsudc/react`: platform seams for a host without a DOM | §6.1 |
| 2 | TCKHXQX3K3 | `@jsudc/react`: the logic inside components moves to headless | §6.2 |
| 3 | TCKCTRTYHR | `@jsudc/react-native`: the package, provider, storage, theme, i18n, kit | §7.1–7.4, §7.8 |
| 4 | TCK9C7M75T | Mobile example: the Expo app on the Android emulator, Browse and Settings | §9.1–9.3, §10, §7.2 smoke test |
| 5 | TCKYPTR7UQ | Data view shell and the cards renderer | §5.1, §7.5, §8.1, §8.2 |
| 6 | TCK2FD6NWP | Table renderer | §5.4, §8.2 |
| 7 | TCKKUFYFW6 | Lookups, drill-down, live updates, freshness, time zones, the expo-router links | §5.5, §7.2, §7.6, §8.1 |
| 8 | TCK5DT2H7H | Filter builder: groups, negation, text mode, pills | §5.6, §8.1 |
| 9 | TCKCC2UNMW | The record sheet and editing | §5.3, §8.3 |
| 10 | TCKDRFUCTY | Selection, bulk actions, row actions, host actions, activation | §5.2, §8.3 |
| 11 | TCKF59QTKC | Kanban | §5.4, §8.4 |
| 12 | TCKCPC7ETN | Calendar | §5.4, §8.4 |
| 13 | TCK3EPUMRN | Tree | §5.4, §8.4 |
| 14 | TCK6DF3UF9 | Map | §5.4, §8.4 |
| 15 | TCKEUFNJWU | Chart | §5.4, §8.4 |
| 16 | TCKMUPDWPC | Folders, file preview, Doc and Source tabs | §5.5 |
| 17 | TCKUDNKYH2 | Schema editor | §5.5 |
| 18 | TCKEM72XPD | Mobile example: Mail, Examples, About, the Acme brand, deep links | §9.2, §7.6 |
| 19 | TCKJD9X6MM | Parity audit, README, website, release preparation | §7.8, §11 |
| 20 | TCKPJJXJKK | (person) First `npm publish` of `@jsudc/react-native` and its trusted publisher | — |
| 21 | TCK9URME7P | (person) Run the example on iOS and review it | §11 |

Where sections overlap, one ticket owns each part:

- Ticket 3 proves the root install (§7.1). Ticket 4 owns the emulator, Maestro and the
  device smoke test; its Settings has the demo user (resetting the queries), language,
  theme, backend URL. The time zone picker and the feed's reopening on a user switch
  are ticket 7's; the brand is ticket 18's.
- Ticket 5 owns the header, tabs, search, the quick-filter sheet for `select` with
  listed options, `range` and `bool`, the sort sheet, both paging modes, the count,
  the states and `CellValue`. Rows are not tappable yet. Not ticket 5: the live dot
  and freshness pill and lookup options in chips (7), the builder and its pills (8),
  the record sheet, tap rule 5, the "⋮" button and the row menu with "Details" (9),
  selection, swipes, actions and tap rule 3 (10), the chart window control (15),
  folders and tap rule 2, Doc and Source (16), Fields (17).
- Ticket 7 owns tap rule 4 (`row_link`), lookup links and the `/expo-router` subpath;
  ticket 18 owns the example's deep-link scheme.
- The chart window control lives in the package root and is built in ticket 15.
