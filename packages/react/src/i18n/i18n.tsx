import type { SchemaDoc } from "@jsudc/core";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { humanize, storage } from "../lib/storage.js";
import {
  type BuiltinLocale,
  LOCALES,
  type Locale,
  type Message,
  type PluralCategory,
  type Term,
  TRANSLATIONS,
} from "./translations.js";

export const LOCALE_STORAGE_KEY = "udc-locale";

/**
 * The BCP 47 tag `Intl` formats numbers and dates with, per built-in locale.
 * A host changes it for one provider with `<UdcI18nProvider intlLocales>`.
 */
export const INTL_LOCALE: Record<BuiltinLocale, string> = {
  en: "en-US",
  sr: "sr-Latn-RS",
  de: "de-DE",
  it: "it-IT",
};

/** Per locale, the `Intl` tag a host wants instead of the built-in one: `{ en: "en-GB" }`. */
export type IntlLocales = Partial<Record<Locale, string>>;

/**
 * `Intl`'s tag for a locale: the host's `overrides` first, then the built-in
 * mapping; any other locale is used as it is.
 */
export function intlLocaleOf(locale: Locale, overrides?: IntlLocales): string {
  return overrides?.[locale] || (INTL_LOCALE as Record<string, string>)[locale] || locale;
}

export type Vars = Record<string, string | number>;

function fill(s: string, vars: Vars | undefined): string {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m)) : s;
}

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function cached<T>(map: Map<string, T>, tag: string, make: (tag: string) => T): T {
  let v = map.get(tag);
  if (!v) {
    try {
      v = make(tag);
    } catch {
      // A tag `Intl` does not know (a host's made-up locale): its language part, else English.
      v = make(tag.split(/[-_]/)[0] || "en");
    }
    map.set(tag, v);
  }
  return v;
}

/**
 * The plural category of `n` in a locale (`Intl.PluralRules`): Serbian 1, 21 → `one`;
 * 2–4, 22 → `few`; 5–20, 25 → `other`.
 */
export function pluralCategory(n: number, intlLocale: string): PluralCategory {
  return cached(pluralRules, intlLocale, (tag) => new Intl.PluralRules(tag)).select(
    n,
  ) as PluralCategory;
}

/**
 * The text of one message with its variables filled. A string is filled as it is. A plural
 * message takes the form of `vars.n`'s category (`other` when the message lacks it, or when
 * `n` is not a number) and shows `{n}` formatted in `intlLocale` ("1.234" in German).
 */
export function formatMessage(
  message: Message,
  vars: Vars | undefined,
  intlLocale: string,
): string {
  if (typeof message === "string") return fill(message, vars);
  const n = vars?.n;
  if (typeof n !== "number") return fill(message.other, vars);
  const form = message[pluralCategory(n, intlLocale)] ?? message.other;
  const shown = cached(numberFormats, intlLocale, (tag) => new Intl.NumberFormat(tag)).format(n);
  return fill(form, { ...vars, n: shown });
}

/** Sections of terms where a locale may be missing: runtime terms (field labels from the schema), a host's messages. */
export type Overlay = Record<string, Record<string, Partial<Term>>>;

/**
 * What a host passes to `<UdcI18nProvider messages>`: its own sections
 * (`COLLECTIONS`, `TBL_<COLLECTION>`, its chrome), overrides of library terms
 * (`APP.RETRY.en`), and strings in locales the library does not ship (`de`).
 */
export type Messages = Overlay;

/** `base` with `layers` over it, term by term and locale by locale: the later layer wins. */
export function mergeMessages(base: Overlay, ...layers: (Overlay | undefined)[]): Overlay {
  const out: Overlay = { ...base };
  for (const layer of layers) {
    if (!layer) continue;
    for (const [section, terms] of Object.entries(layer)) {
      const s = section.toUpperCase();
      const merged = { ...out[s] };
      for (const [term, entry] of Object.entries(terms)) {
        const k = term.toUpperCase();
        merged[k] = { ...merged[k], ...entry };
      }
      out[s] = merged;
    }
  }
  return out;
}

/** Every locale a dictionary has at least one string in. */
export function messageLocales(messages: Overlay): Locale[] {
  const found = new Set<string>();
  for (const terms of Object.values(messages))
    for (const entry of Object.values(terms)) for (const l of Object.keys(entry)) found.add(l);
  return [...found];
}

/**
 * The message of `SECTION.TERM` as it is stored (a string or a plural message), or `null`
 * when neither the locale nor `en` has one. An `overlay` entry wins over the static map,
 * locale by locale.
 */
export function lookupMessage(
  translations: Overlay,
  locale: Locale,
  section: string,
  term: string,
  overlay?: Overlay,
): Message | null {
  const s = section.toUpperCase();
  const k = term.toUpperCase();
  const extra = overlay?.[s]?.[k];
  const entry = translations[s]?.[k];
  return extra?.[locale] || entry?.[locale] || extra?.en || entry?.en || null;
}

/**
 * The translation of `SECTION.TERM`, unfilled, or `null` when neither the locale nor `en` has
 * one. A plural message gives the form for `n` (its `other` without one).
 */
export function lookup(
  translations: Overlay,
  locale: Locale,
  section: string,
  term: string,
  overlay?: Overlay,
  n?: number,
): string | null {
  const m = lookupMessage(translations, locale, section, term, overlay);
  if (m === null || typeof m === "string") return m;
  return n === undefined ? m.other : (m[pluralCategory(n, intlLocaleOf(locale))] ?? m.other);
}

/**
 * `t` for a fixed locale; a missing term falls back to the humanised term (`revenue_eur` →
 * `Revenue eur`). A plural message picks its form from `vars.n` (a number), with
 * `Intl.PluralRules` and `Intl.NumberFormat` of `intlLocale` (default: the locale's built-in tag).
 */
export function makeT(
  locale: Locale,
  translations: Overlay = TRANSLATIONS,
  overlay?: Overlay,
  intlLocale: string = intlLocaleOf(locale),
) {
  return (section: string, term: string, vars?: Vars): string =>
    formatMessage(
      lookupMessage(translations, locale, section, term, overlay) ?? humanize(term),
      vars,
      intlLocale,
    );
}

/**
 * The labels a schema's fields carry, as overlay terms. `fielddef.label` is
 * `{en, sr}` (what the field form writes) or a plain string for every locale.
 */
export function schemaLabelTerms(
  schema: SchemaDoc,
  locales: readonly Locale[] = LOCALES,
): Record<string, Partial<Term>> {
  const out: Record<string, Partial<Term>> = {};
  for (const [name, def] of Object.entries(schema.fields)) {
    const label = (def as { label?: unknown }).label;
    const term: Partial<Term> = {};
    if (typeof label === "string" && label.trim()) {
      for (const l of locales) term[l] = label.trim();
    } else if (label && typeof label === "object") {
      for (const l of locales) {
        const v = (label as Record<string, unknown>)[l];
        if (typeof v === "string" && v.trim()) term[l] = v.trim();
      }
    }
    if (Object.keys(term).length) out[name.toUpperCase()] = term;
  }
  return out;
}

export function isLocale(v: unknown, locales: readonly Locale[] = LOCALES): v is Locale {
  return (locales as readonly unknown[]).includes(v);
}

function initialLocale(locales: readonly Locale[]): Locale {
  const stored = storage.get(LOCALE_STORAGE_KEY);
  return isLocale(stored, locales) ? stored : "en";
}

/**
 * The app's default date patterns, as `<UdcI18nProvider dateFormat dateTimeFormat>` set them:
 * `date` for a `date` value, `dateTime` for a `datetime`; each `undefined` when not set.
 * The formatters of `@jsudc/react/headless` (`displayText`, `formatDate`, `formatDateTime`)
 * take this object as their last argument.
 */
export interface I18nDatePatterns {
  date: string | undefined;
  dateTime: string | undefined;
}

const NO_DATE_PATTERNS: I18nDatePatterns = Object.freeze({
  date: undefined,
  dateTime: undefined,
});

interface I18n {
  locale: Locale;
  intlLocale: string;
  /** The app's pattern for a `date` value (`DD/MM/YYYY`), or `undefined` for `Intl`'s medium date. */
  dateFormat: string | undefined;
  /** The app's pattern for a `datetime` value (`DD/MM/YYYY, HH:mm`), or `undefined` for `Intl`'s. */
  dateTimeFormat: string | undefined;
  /** `dateFormat` and `dateTimeFormat` as one object, the same while neither changes. */
  datePatterns: I18nDatePatterns;
  /** The locales on offer: the built-in ones and those the host's messages add. */
  locales: readonly Locale[];
  setLocale: (l: Locale) => void;
  /**
   * The translation of `SECTION.TERM` in the locale, `{name}` filled from `vars`. A plural
   * message picks its form from `vars.n`, which must then be a number (formatted for you).
   */
  t: (section: string, term: string, vars?: Vars) => string;
  /** The translation, or `null` when there is none (so a caller can use its own fallback). */
  tMaybe: (section: string, term: string, vars?: Vars) => string | null;
  /** Replace the runtime terms of one section (the field labels of a collection's schema). */
  setSectionTerms: (section: string, terms: Record<string, Partial<Term>>) => void;
}

const I18nContext = createContext<I18n | null>(null);

/**
 * `<html lang>` ← `tag`, where there is a document; `false` (nothing written) without one
 * (React Native, a worker). Internal: the provider's `htmlLang`.
 */
export function writeHtmlLang(tag: string): boolean {
  if (typeof document === "undefined" || !document.documentElement) return false;
  document.documentElement.lang = tag;
  return true;
}

export interface UdcI18nProviderProps {
  children: ReactNode;
  /**
   * The locale to show. Leave it out and the provider keeps the locale
   * itself, remembered in localStorage (`udc-locale`).
   */
  locale?: Locale;
  /** Called with every locale `setLocale` is asked for; a host that passes `locale` stores it here. */
  onLocaleChange?: (locale: Locale) => void;
  /** Layered over the library's dictionary: the host's own sections, overrides, other locales. */
  messages?: Messages;
  /**
   * The locales on offer. Default: the built-in ones (`en`, `sr`, `de`, `it`)
   * and every locale `messages` has a string in.
   */
  locales?: readonly Locale[];
  /**
   * The `Intl` tag numbers and dates are formatted with, per locale, over the
   * built-in mapping (`INTL_LOCALE`): `{ en: "en-GB" }` shows English dates
   * day first, 24-hour. `intlLocale` in the context follows it.
   */
  intlLocales?: IntlLocales;
  /**
   * Whether the provider writes `<html lang>`, with the locale's `Intl` tag
   * (`sr-Latn-RS`, not the bare `sr`). Default `true`; pass `false` when the
   * host keeps `<html lang>` itself. Without a `document` (React Native) nothing
   * is written.
   */
  htmlLang?: boolean;
  /**
   * The app's pattern for every `date` value (a civil day, never moved by the time zone):
   * `"DD/MM/YYYY"` shows `13/04/2022`. The `date_format` transform's tokens (`YYYY`, `MMM`,
   * `MM`, `DD`, `HH`, `mm`, `ss`; anything else is printed as it is). A column's own
   * `date_format` transform wins over it; without it a date is `Intl`'s medium date
   * (`Apr 13, 2022`). The date picker shows its day in it too, unless given a `format`.
   */
  dateFormat?: string;
  /**
   * The app's pattern for every `datetime` value, read on the display zone's clock
   * (`TimezoneProvider`): `"DD/MM/YYYY, HH:mm"` shows `07/12/2026, 01:23`. The same tokens as
   * `dateFormat`; a column's `datetime_offset` suffix still follows it, and a column's own
   * `date_format` transform wins over it. Without it, `Intl`'s medium date and short time.
   */
  dateTimeFormat?: string;
}

/**
 * Strings for everything under it. `t(section, term)` looks in the runtime
 * terms (a schema's field labels), then `messages`, then the library's
 * dictionary, in the current locale and then in `en`; a term found nowhere
 * is humanised (`revenue_eur` → `Revenue eur`).
 */
export function UdcI18nProvider({
  children,
  locale: controlled,
  onLocaleChange,
  messages,
  locales: localesProp,
  intlLocales,
  htmlLang = true,
  dateFormat,
  dateTimeFormat,
}: UdcI18nProviderProps) {
  const dictionary = useMemo(() => mergeMessages(TRANSLATIONS, messages), [messages]);
  const locales = useMemo<readonly Locale[]>(
    () => localesProp ?? [...new Set<Locale>([...LOCALES, ...messageLocales(messages ?? {})])],
    [localesProp, messages],
  );
  const [own, setOwn] = useState<Locale>(() => initialLocale(locales));
  const [overlay, setOverlay] = useState<Overlay>({});
  const locale = controlled ?? own;
  // A string, so a host's inline `intlLocales={{ en: "en-GB" }}` does not
  // rebuild the context on every render.
  const intlLocale = intlLocaleOf(locale, intlLocales);

  useEffect(() => {
    if (htmlLang) writeHtmlLang(intlLocale);
  }, [htmlLang, intlLocale]);

  const setLocale = useCallback(
    (l: Locale) => {
      if (controlled === undefined) {
        storage.set(LOCALE_STORAGE_KEY, l);
        setOwn(l);
      }
      onLocaleChange?.(l);
    },
    [controlled, onLocaleChange],
  );

  const setSectionTerms = useCallback(
    (section: string, terms: Record<string, Partial<Term>>) =>
      setOverlay((prev) => {
        const key = section.toUpperCase();
        if (JSON.stringify(prev[key] ?? {}) === JSON.stringify(terms)) return prev;
        return { ...prev, [key]: terms };
      }),
    [],
  );

  const datePatterns = useMemo<I18nDatePatterns>(
    () =>
      dateFormat || dateTimeFormat
        ? { date: dateFormat || undefined, dateTime: dateTimeFormat || undefined }
        : NO_DATE_PATTERNS,
    [dateFormat, dateTimeFormat],
  );

  const value = useMemo<I18n>(
    () => ({
      locale,
      intlLocale,
      dateFormat: datePatterns.date,
      dateTimeFormat: datePatterns.dateTime,
      datePatterns,
      locales,
      setLocale,
      t: makeT(locale, dictionary, overlay, intlLocale),
      tMaybe: (section, term, vars) => {
        const m = lookupMessage(dictionary, locale, section, term, overlay);
        return m === null ? null : formatMessage(m, vars, intlLocale);
      },
      setSectionTerms,
    }),
    [locale, intlLocale, datePatterns, locales, setLocale, dictionary, overlay, setSectionTerms],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n needs a <UdcI18nProvider> above it");
  return ctx;
}

/**
 * The provider's strings and `Intl` tag, or `null` without a provider: for a kit primitive (the
 * date picker) a host may mount on a page of its own.
 */
export function useI18nOptional(): I18n | null {
  return useContext(I18nContext);
}

/**
 * The app's default date patterns (`<UdcI18nProvider dateFormat dateTimeFormat>`), for the
 * formatters of `@jsudc/react/headless`: `displayText(…, timeZone, useDatePatterns())`. Both
 * `undefined` without a provider or without the props, which leaves dates to `Intl`.
 */
export function useDatePatterns(): I18nDatePatterns {
  return useContext(I18nContext)?.datePatterns ?? NO_DATE_PATTERNS;
}

/** The translation section of a collection's own strings: `companies` → `TBL_COMPANIES`. */
export function tableSection(collection: string): string {
  return `TBL_${collection.toUpperCase()}`;
}
