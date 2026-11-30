// @jsudc/react-native: the provider, storage, theme, i18n, the native kit, icons and the renderer
// registry (React Native 3/19, spec 2026-11-30 §7). Reaches `@jsudc/react` only through
// `@jsudc/react/headless` and `@jsudc/react/i18n`, never `react-dom` (test/imports.test.ts walks
// it). Everything here is @experimental until the package ships.

// i18n: the web's provider and dictionary (`@jsudc/react/i18n`) and the kit's own words.
export {
  intlLocaleOf,
  LOCALES,
  type Locale,
  type Messages,
  makeT,
  mergeMessages,
  TRANSLATIONS,
  UdcI18nProvider,
  useI18n,
} from "@jsudc/react/i18n";
export { NATIVE_MESSAGES, NATIVE_SECTION, NATIVE_TERMS, type NativeTerm } from "./i18n/messages.js";
// Icons and renderers.
export { FALLBACK_ICON, LUCIDE_ICONS } from "./icons/lucide.js";
export {
  type NativeIconRegistry,
  resolveIcon,
  UdcIcon,
  UdcIconsProvider,
  useIconRegistry,
  useResolveIcon,
} from "./icons/registry.js";
// The kit.
export { NativeUiKitProvider, useNativeUiKit } from "./kit/context.js";
export { defaultNativeUiKit } from "./kit/default.js";
export { type ToastApi, UdcToastProvider, useToast } from "./kit/feedback.js";
export type * from "./kit/types.js";
export { MIN_TOUCH } from "./kit/types.js";
export {
  type AppStateLike,
  bindChangeFeedToAppState,
  bindQueryManagers,
} from "./platform/appState.js";
export { createNativeUdcClient } from "./platform/client.js";
export type { NetInfoLike } from "./platform/optional.js";
export { UdcLinksProvider, useUdcLinks } from "./provider/links.js";
// The provider and its wiring.
export {
  NATIVE_FALLBACK_POLL_MS,
  UdcProvider,
  type UdcProviderChangesOptions,
  type UdcProviderI18n,
  type UdcProviderProps,
} from "./provider/UdcProvider.js";
export {
  createRendererRegistry,
  type RendererDefinition,
  type RendererEntry,
  type RendererProps,
  type RendererRegistry,
} from "./renderers/types.js";
// Storage.
export { createAsyncStorageUdcStorage } from "./storage/asyncStorage.js";
export {
  type AsyncKeyValueStore,
  createHydratedUdcStorage,
  type HydratedStorageOptions,
  type HydratingUdcStorage,
} from "./storage/hydrated.js";
// The device smoke test (ticket 4 runs it on the emulator).
export { deviceSmokePassed, runDeviceSmokeTest, type SmokeCheck } from "./testing/deviceSmoke.js";
// Theme.
export {
  COLOR_TOKENS,
  cssColor,
  oklchToRgb,
  parseCssTokens,
  themesFromCss,
  type UdcColorToken,
  type UdcTheme,
  type UdcThemeColors,
} from "./theme/css.js";
export {
  fontFamilyOf,
  resolveToken,
  THEME_STORAGE_KEY,
  type UdcScheme,
  type UdcThemeContextValue,
  type UdcThemeProp,
  UdcThemeProvider,
  type UdcThemeProviderProps,
  useResolveToken,
  useUdcScheme,
  useUdcTheme,
} from "./theme/theme.js";
export { darkTheme, lightTheme } from "./theme/themes.generated.js";
