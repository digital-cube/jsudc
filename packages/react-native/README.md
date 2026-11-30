# @jsudc/react-native

React Native components for [UDC](https://github.com/digital-cube/jsudc) collections: the same
`view.yaml`, drawn with native components, over the same headless layer as
[`@jsudc/react`](../react/README.md) (queries, filters, URL-state codecs, models, drop planners and
action plans all come from `@jsudc/react/headless`).

> **Status: in development, not published.** The package is `private: true` until the release
> that ships it, and everything in it is **experimental**: it may change until then. What exists
> today is the foundation the renderers stand on: the provider, storage, theme, i18n, the native
> kit, icons and the renderer registry. The data view and the renderers arrive one by one; the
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
```

| Peer | Why |
|---|---|
| `react`, `react-native`, `@jsudc/core`, `@jsudc/react`, `@tanstack/react-query` | the runtime and the shared layer |
| `react-native-svg`, `lucide-react-native` | icons (views name `lucide:<name>`) |
| `react-native-gesture-handler`, `react-native-reanimated` | row swipes, sheets and drags (the renderers) |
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

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });
const queryClient = new QueryClient();
const renderers = createRendererRegistry(/* cardsRenderer, tableRenderer, … as they ship */);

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
icon names) and **Jest with `jest-expo` and React Native Testing Library** for components (every kit
primitive in light and dark, the provider and the platform wiring).

## Parity with `@jsudc/react`

Every feature of the web package, and where the native one stands: `done`, `differs` (and how),
or `not yet`. A feature's ticket updates its rows.

| Area | Feature | Native |
|---|---|---|
| Data view | Tabs | not yet |
| Data view | Doc and Source tabs | not yet |
| Data view | Search (client and source-answered) | not yet |
| Data view | Filter chips (`select`, `range`, `bool`, lookup options) | not yet |
| Data view | Filter builder: groups, negation, text mode, pills, match count | not yet |
| Data view | Sort, multi-sort, default sort | not yet |
| Data view | Paging modes, page size, cursor-only | not yet |
| Data view | Count | not yet |
| Data view | Empty, loading and error states | not yet |
| Data view | Freshness, stale, polling | not yet |
| Data view | Live updates | not yet |
| Data view | Embedding (`chrome`, `filter`, `urlPrefix`, toolbar slots) | not yet |
| Data view | Sessions (signed-out state) | not yet |
| Data view | i18n (en, sr, de, it) | not yet |
| Data view | Time zones | not yet |
| Data view | Custom cells | not yet |
| Data view | Theming, light and dark | not yet |
| Cells | `text`, `number`, `number_format` | not yet |
| Cells | `bool` (`badge`, `check_x`) | not yet |
| Cells | `date`, `datetime` | not yet |
| Cells | `bytes` | not yet |
| Cells | `badge` (`map`, `default`) | not yet |
| Cells | `icon` | not yet |
| Cells | `sparkline` | not yet |
| Cells | `heading_glyph` | not yet |
| Cells | Lookups: link or chips | not yet |
| Cells | `string_array`, blank values | not yet |
| Cells | Transforms (`titlecase`, `truncate`, `date_format`) | not yet |
| Cells | Column `color`, `bg`, `align`; `row_color` | not yet |
| Editing | Field editors (the record sheet) | not yet |
| Editing | Lookup editor | not yet |
| Selection | Selection, range, "all that match" | not yet |
| Actions | Bulk actions | not yet |
| Actions | Row actions | not yet |
| Actions | Host actions | not yet |
| Actions | Row activation | not yet |
| Actions | `row_link` | not yet |
| Lookups | Drill-down between collections | not yet |
| Renderers | Table | not yet |
| Renderers | Cards | not yet |
| Renderers | Kanban | not yet |
| Renderers | Calendar | not yet |
| Renderers | Tree | not yet |
| Renderers | Map | not yet |
| Renderers | Chart | not yet |
| Around | Folders and file preview | not yet |
| Around | Schema editor | not yet |
| Navigation | expo-router links and URL state | not yet |

## License

MIT
