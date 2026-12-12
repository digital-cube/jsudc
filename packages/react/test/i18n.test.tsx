import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  formatMessage,
  INTL_LOCALE,
  intlLocaleOf,
  LOCALE_STORAGE_KEY,
  lookup,
  makeT,
  mergeMessages,
  messageLocales,
  pluralCategory,
  tableSection,
  UdcI18nProvider,
  useI18n,
} from "../src/i18n/i18n";
import { LOCALES, TRANSLATIONS } from "../src/i18n/translations";
import { CellValue } from "../src/table/cells";

let api: ReturnType<typeof useI18n> | undefined;

function Probe({ section = "APP", term = "RETRY" }: { section?: string; term?: string }) {
  api = useI18n();
  return (
    <span data-testid="out">
      {api.locale}|{api.t(section, term)}
    </span>
  );
}

const out = () => screen.getByTestId("out").textContent;

/** The tickets' lane count noun for `n`, from their collection's section. */
function Noun({ n }: { n: number }) {
  api = useI18n();
  return (
    <span data-testid="out">
      {api.tMaybe(tableSection("tickets"), "KANBAN_LANE_COUNT_LABEL", { n })}
    </span>
  );
}

/** A date and a datetime cell, formatted with the context's `intlLocale`. */
function DateCell() {
  const { locale, intlLocale } = useI18n();
  return (
    <span data-testid="cell">
      <CellValue
        value="2026-11-24"
        column={{ field: "due" }}
        def={{ type: "date" } as never}
        locale={locale}
        intlLocale={intlLocale}
      />
      |
      <CellValue
        value="2026-11-24T12:01:00Z"
        column={{ field: "at" }}
        def={{ type: "datetime" } as never}
        locale={locale}
        intlLocale={intlLocale}
      />
    </span>
  );
}

describe("the library's dictionary", () => {
  it("has every term in every built-in locale, with the placeholders of its en", () => {
    expect(LOCALES).toEqual(["en", "sr", "de", "it"]);
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const missing: string[] = [];
    const placeholders: string[] = [];
    // A plural message's every form has the placeholders of en's `other`.
    const forms = (m: unknown): string[] =>
      typeof m === "string" ? [m] : m && typeof m === "object" ? Object.values(m) : [];
    for (const [section, terms] of Object.entries(TRANSLATIONS)) {
      for (const [term, entry] of Object.entries(terms)) {
        const en = forms(entry.en)[0] ?? "";
        const enOther = typeof entry.en === "string" ? entry.en : entry.en.other;
        for (const l of LOCALES) {
          const all = forms(entry[l]);
          const plural = typeof entry[l] === "object";
          if (!all.length || all.some((s) => typeof s !== "string" || !s.trim()))
            missing.push(`${section}.${term}.${l}`);
          else if (plural && typeof (entry[l] as { other?: unknown }).other !== "string")
            missing.push(`${section}.${term}.${l}.other`);
          else if (all.some((s) => vars(s).join() !== vars(enOther ?? en).join()))
            placeholders.push(`${section}.${term}.${l}`);
        }
      }
    }
    expect(missing).toEqual([]);
    expect(placeholders).toEqual([]);
  });

  it("maps every built-in locale to an Intl tag", () => {
    for (const l of LOCALES) expect(INTL_LOCALE[l]).toMatch(new RegExp(`^${l}-`));
  });
});

describe("plural messages", () => {
  const cards = TRANSLATIONS.APP?.KANBAN_LANE_COUNT_LABEL;
  const tickets = {
    en: { one: "{n} ticket", other: "{n} tickets" },
    sr: { one: "{n} tiket", few: "{n} tiketa", other: "{n} tiketa" },
  };

  it("chooses the category with Intl.PluralRules: Serbian one / few / other", () => {
    const sr = (n: number) => pluralCategory(n, "sr-Latn-RS");
    expect([1, 2, 4, 5, 11, 21, 22, 25].map(sr)).toEqual([
      "one",
      "few",
      "few",
      "other",
      "other",
      "one",
      "few",
      "other",
    ]);
    expect([1, 2, 5].map((n) => pluralCategory(n, "en-US"))).toEqual(["one", "other", "other"]);
    // A tag Intl does not know falls back to its language.
    expect(pluralCategory(2, "sr-made-up-tag-xx")).toBe("few");
  });

  it("fills the form of the number, formatted in the locale", () => {
    const sr = [1, 2, 4, 5, 11, 21, 22, 25].map((n) =>
      formatMessage(tickets.sr, { n }, "sr-Latn-RS"),
    );
    expect(sr).toEqual([
      "1 tiket",
      "2 tiketa",
      "4 tiketa",
      "5 tiketa",
      "11 tiketa",
      "21 tiket",
      "22 tiketa",
      "25 tiketa",
    ]);
    expect([1, 2, 1234].map((n) => formatMessage(tickets.en, { n }, "en-US"))).toEqual([
      "1 ticket",
      "2 tickets",
      "1,234 tickets",
    ]);
    expect(formatMessage(tickets.sr, { n: 1234 }, "sr-Latn-RS")).toBe("1.234 tiketa");
    // Without a number in `n`, the `other` form, filled as it is.
    expect(formatMessage(tickets.en, { n: "7" }, "en-US")).toBe("7 tickets");
    // A category the message lacks falls back to `other`.
    expect(formatMessage({ other: "{n} x" }, { n: 1 }, "en-US")).toBe("1 x");
  });

  it("ships KANBAN_LANE_COUNT_LABEL with a neutral noun in en, sr, de and it", () => {
    const say = (l: string, n: number) => makeT(l)("APP", "KANBAN_LANE_COUNT_LABEL", { n });
    expect([1, 2].map((n) => say("en", n))).toEqual(["1 card", "2 cards"]);
    expect([1, 2, 4, 5, 11, 21, 22, 25].map((n) => say("sr", n))).toEqual([
      "1 kartica",
      "2 kartice",
      "4 kartice",
      "5 kartica",
      "11 kartica",
      "21 kartica",
      "22 kartice",
      "25 kartica",
    ]);
    expect([1, 2, 1000].map((n) => say("de", n))).toEqual(["1 Karte", "2 Karten", "1.000 Karten"]);
    expect([1, 2].map((n) => say("it", n))).toEqual(["1 scheda", "2 schede"]);
    expect(cards).toBeDefined();
  });

  it("keeps plain strings as they were, number variables unformatted", () => {
    const t = makeT("en");
    expect(t("APP", "RETRY")).toBe("Try again");
    expect(t("APP", "KANBAN_LANE_COUNT", { n: 1234 })).toBe("1234 in this lane");
    expect(makeT("sr")("APP", "KANBAN_LANE_COUNT", { n: "5" })).toBe("5 u ovoj traci");
    // `lookup` gives a plural message's form for `n`, its `other` without one.
    expect(lookup(TRANSLATIONS, "sr", "APP", "KANBAN_LANE_COUNT_LABEL", undefined, 2)).toBe(
      "{n} kartice",
    );
    expect(lookup(TRANSLATIONS, "sr", "APP", "KANBAN_LANE_COUNT_LABEL")).toBe("{n} kartica");
  });

  it("takes a host's plural noun in a collection's section through messages", () => {
    const messages = { [tableSection("tickets")]: { KANBAN_LANE_COUNT_LABEL: tickets } };
    const { rerender } = render(
      <UdcI18nProvider messages={messages} locale="sr">
        <Noun n={1} />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("1 tiket");
    for (const [n, want] of [
      [2, "2 tiketa"],
      [5, "5 tiketa"],
      [21, "21 tiket"],
    ] as const) {
      rerender(
        <UdcI18nProvider messages={messages} locale="sr">
          <Noun n={n} />
        </UdcI18nProvider>,
      );
      expect(out()).toBe(want);
    }
    rerender(
      <UdcI18nProvider messages={messages} locale="en">
        <Noun n={2} />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("2 tickets");
  });
});

describe("mergeMessages", () => {
  it("layers term by term and locale by locale, sections and terms case-insensitive", () => {
    const merged = mergeMessages(
      TRANSLATIONS,
      { app: { retry: { en: "Again" } }, TBL_X: { NAME: { en: "Name", sr: "Naziv" } } },
      { APP: { RETRY: { fr: "Encore" } } },
    );
    expect(merged.APP?.RETRY).toEqual({
      en: "Again",
      sr: "Pokušaj ponovo",
      de: "Erneut versuchen",
      it: "Riprova",
      fr: "Encore",
    });
    expect(merged.TBL_X?.NAME).toEqual({ en: "Name", sr: "Naziv" });
    // The base is not touched.
    expect(TRANSLATIONS.APP?.RETRY?.en).toBe("Try again");
    expect(messageLocales({ A: { B: { en: "x", de: "y" } } })).toEqual(["en", "de"]);
  });
});

describe("<UdcI18nProvider>", () => {
  it("keeps the locale itself by default, remembered in localStorage", () => {
    render(
      <UdcI18nProvider>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("en|Try again");
    act(() => api?.setLocale("sr"));
    expect(out()).toBe("sr|Pokušaj ponovo");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("sr");
    // The Intl tag, not the bare `sr` (which reads as Cyrillic).
    expect(document.documentElement.lang).toBe("sr-Latn-RS");
  });

  it("shows the library's chrome in German and Italian", () => {
    render(
      <UdcI18nProvider locale="de">
        <Probe term="page_next" />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("de|Nächste Seite");
    expect(api?.intlLocale).toBe("de-DE");
    expect(document.documentElement.lang).toBe("de-DE");
  });

  it("leaves <html lang> to the host with htmlLang={false}", () => {
    document.documentElement.lang = "sr-Latn";
    const { rerender } = render(
      <UdcI18nProvider locale="sr" htmlLang={false}>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("sr|Pokušaj ponovo");
    expect(document.documentElement.lang).toBe("sr-Latn");
    rerender(
      <UdcI18nProvider locale="it" htmlLang={false}>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("it|Riprova");
    expect(document.documentElement.lang).toBe("sr-Latn");
  });

  it("formats with the host's Intl tag per locale through intlLocales", () => {
    const cell = () => screen.getByTestId("cell").textContent ?? "";
    const { rerender } = render(
      <UdcI18nProvider locale="en">
        <DateCell />
      </UdcI18nProvider>,
    );
    // The built-in en-US: month first.
    expect(cell()).toMatch(/^Nov 24, 2026\|Nov 24, 2026/);
    rerender(
      <UdcI18nProvider locale="en" intlLocales={{ en: "en-GB" }}>
        <DateCell />
      </UdcI18nProvider>,
    );
    // en-GB: day first, a 24-hour clock.
    expect(cell()).toMatch(/^24 Nov 2026\|24 Nov 2026, \d{2}:\d{2}$/);
    expect(document.documentElement.lang).toBe("en-GB");
    // The override is per locale: sr keeps its built-in tag.
    rerender(
      <UdcI18nProvider locale="sr" intlLocales={{ en: "en-GB" }}>
        <DateCell />
      </UdcI18nProvider>,
    );
    expect(document.documentElement.lang).toBe("sr-Latn-RS");
  });

  it("follows a controlled locale and reports changes through onLocaleChange", () => {
    const onLocaleChange = vi.fn();
    const { rerender } = render(
      <UdcI18nProvider locale="sr" onLocaleChange={onLocaleChange}>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("sr|Pokušaj ponovo");
    act(() => api?.setLocale("en"));
    expect(onLocaleChange).toHaveBeenCalledWith("en");
    // Controlled: nothing changes until the host passes the new locale.
    expect(out()).toBe("sr|Pokušaj ponovo");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    rerender(
      <UdcI18nProvider locale="en" onLocaleChange={onLocaleChange}>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("en|Try again");
  });

  it("takes a host's sections, overrides and extra locales through messages", () => {
    const messages = {
      APP: { RETRY: { en: "Reload", fr: "Recharger" } },
      TBL_BOOKS: { TITLE: { en: "Title", sr: "Naslov" } },
    };
    const { rerender } = render(
      <UdcI18nProvider messages={messages}>
        <Probe />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("en|Reload");
    expect(api?.locales).toEqual(["en", "sr", "de", "it", "fr"]);
    act(() => api?.setLocale("fr"));
    expect(out()).toBe("fr|Recharger");
    expect(api?.intlLocale).toBe("fr");
    // A term the extra locale lacks falls back to en.
    rerender(
      <UdcI18nProvider messages={messages}>
        <Probe term="SEARCH" />
      </UdcI18nProvider>,
    );
    expect(out()).toBe("fr|Search");
    rerender(
      <UdcI18nProvider messages={messages}>
        <Probe section="TBL_BOOKS" term="title" />
      </UdcI18nProvider>,
    );
    act(() => api?.setLocale("sr"));
    expect(out()).toBe("sr|Naslov");
  });

  it("maps the built-in locales to Intl tags and passes others through", () => {
    expect(intlLocaleOf("en")).toBe("en-US");
    expect(intlLocaleOf("sr")).toBe("sr-Latn-RS");
    expect(intlLocaleOf("de")).toBe("de-DE");
    expect(intlLocaleOf("it")).toBe("it-IT");
    expect(intlLocaleOf("de-AT")).toBe("de-AT");
    expect(intlLocaleOf("en", { en: "en-GB" })).toBe("en-GB");
    expect(intlLocaleOf("sr", { en: "en-GB" })).toBe("sr-Latn-RS");
  });
});
