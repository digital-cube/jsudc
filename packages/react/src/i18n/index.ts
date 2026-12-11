// @jsudc/react/i18n: the provider, the dictionary and the helpers, without the rest of the root
// entry, for a host that draws its own components (React Native). Needs only `react`; no DOM, no
// stylesheet, no UI library
// (test/entries.test.ts walks the imports). The same modules as the root's: a provider mounted
// from either entry serves `useI18n` from both.
export {
  formatMessage,
  type I18nDatePatterns,
  INTL_LOCALE,
  type IntlLocales,
  intlLocaleOf,
  isLocale,
  LOCALE_STORAGE_KEY,
  lookup,
  lookupMessage,
  type Messages,
  makeT,
  mergeMessages,
  messageLocales,
  type Overlay,
  pluralCategory,
  schemaLabelTerms,
  tableSection,
  UdcI18nProvider,
  type UdcI18nProviderProps,
  useDatePatterns,
  useI18n,
  type Vars,
} from "./i18n.js";
export {
  type BuiltinLocale,
  LOCALES,
  type Locale,
  type Message,
  type PluralCategory,
  type PluralMessage,
  type Term,
  TRANSLATIONS,
  type Translations,
} from "./translations.js";
