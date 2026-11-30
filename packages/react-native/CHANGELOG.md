# Changelog

All notable changes to `@jsudc/react-native` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). It shares one version line with
`@jsudc/core`, `@jsudc/server` and `@jsudc/react`; it is `private: true` (not published) until the
release that ships it.

## [Unreleased]

### Changed

- The device smoke test, run on the Android emulator (React Native 4/19, TCK9C7M75T): Hermes has
  no `Intl.DateTimeFormat#formatRange` and no `Intl.supportedValuesOf`. Those two checks now
  exercise what the library draws, headless' `formatDateRange` and `allZones`, and a passing
  check notes when a fallback answered (`SmokeCheck.detail` on a pass). All ten pass on the
  emulator (Android 35, Hermes).

### Added

The package (React Native 3/19, TCKCTRTYHR): the foundation the native renderers stand on.
Everything is **experimental: it may change until `@jsudc/react-native` ships.**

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

[Unreleased]: https://github.com/digital-cube/jsudc/commits/HEAD/packages/react-native
