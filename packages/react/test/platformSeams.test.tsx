// @vitest-environment node
// The platform seams of the headless layer (React Native ticket 1, spec §6.1), each run where
// the browser global it replaces does not exist: no `window`, no `document`, no
// `localStorage`, no `matchMedia`. Rendering goes through react-dom/server, which needs none.

import type { ViewConfig } from "@jsudc/core";
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { setUdcCanHover, useCanHover } from "../src/actions/useCanHover";
import { pagingStorageKey, useDataViewState } from "../src/data-view/useDataViewState";
import { useI18n, writeHtmlLang } from "../src/i18n/i18n";
import * as i18nEntry from "../src/i18n/index";
import { getUdcStorage, setUdcStorage, storage, type UdcStorage } from "../src/lib/storage";
import { AIRPLANE_PATH, airplaneGlyph, airplaneHtml, markerTone } from "../src/map/model";
import type {
  RendererDefinitionBase,
  RendererEntryBase,
  RendererProps,
  RendererPropsBase,
} from "../src/renderers/base";
import { createRendererRegistry, rendererTabs, resolveTab } from "../src/renderers/registry";
import type { RendererDefinition, RendererEntry } from "../src/renderers/types";
import { BADGE_TONE, badgeTone } from "../src/table/format";
import { BG_COLOR, resolveRowColor, TEXT_COLOR, UDC_TONES } from "../src/table/style";
import { TZ_STORAGE_KEY } from "../src/time/timezone";
import { loadExpand, saveExpand } from "../src/tree/expand";
import { windowLocationAdapter } from "../src/url-state/adapter";
import { defaultUrlStateAdapter, useUrlSearchParams } from "../src/url-state/UrlState";

/** A synchronous storage over a Map, as a React Native host builds over AsyncStorage or MMKV. */
function mapStorage(seed: Record<string, string> = {}): UdcStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed));
  return { map, get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) };
}

/** The text a component renders, server-side (no DOM). */
function textOf(node: ReactNode): string {
  return renderToString(createElement("span", null, node)).replace(/<\/?span>/g, "");
}

// The probes: each renders what one hook answers, as text.
const Mode = () => useDataViewState("tasks", undefined).mode;
const Search = () => useUrlSearchParams()[0].get("q") ?? "";
const Hover = () => String(useCanHover());
const VIEW = {
  available_renderers: ["table", "cards"],
  default_renderer: "table",
} as unknown as ViewConfig;
const NAMES = { table: {}, cards: {} };
const Tab = ({ defaultRenderer }: { defaultRenderer?: string }) =>
  useDataViewState("tasks", VIEW, { renderers: NAMES, defaultRenderer }).tab;
const Label = () => {
  const { t, locale, intlLocale } = useI18n();
  return `${locale} ${intlLocale} ${t("APP", "RETRY")}`;
};

afterEach(() => {
  setUdcStorage(null);
  setUdcCanHover(null);
});

it("runs without the browser globals", () => {
  expect(typeof window).toBe("undefined");
  expect(typeof document).toBe("undefined");
  expect(typeof globalThis.localStorage).toBe("undefined");
});

describe("setUdcStorage (§6.1.1)", () => {
  it("without localStorage and without a host storage, reads nothing and writes nowhere", () => {
    expect(storage.get("udc-tz")).toBeNull();
    expect(() => storage.set("udc-tz", "UTC")).not.toThrow();
    expect(storage.get("udc-tz")).toBeNull();
  });

  it("routes every preference through the host's storage", () => {
    const host = mapStorage({ [TZ_STORAGE_KEY]: "Europe/Belgrade" });
    setUdcStorage(host);
    expect(getUdcStorage()).toBe(host);
    expect(storage.get(TZ_STORAGE_KEY)).toBe("Europe/Belgrade");

    // The tree's expand state, written and read back through the host.
    saveExpand("files", { defaults: false, open: ["a"], closed: ["b"] });
    expect(JSON.parse(host.map.get("udc:tree:files") ?? "null")).toEqual({
      defaults: false,
      open: ["a"],
      closed: ["b"],
    });
    expect(loadExpand("files")).toEqual({ defaults: false, open: ["a"], closed: ["b"] });
  });

  it("the paging mode a user chose is read from it during render", () => {
    setUdcStorage(mapStorage({ [pagingStorageKey("tasks")]: "pages" }));
    expect(textOf(createElement(Mode))).toBe("pages");
  });

  it("a host storage that throws counts as empty, and null restores the default", () => {
    setUdcStorage({
      get: () => {
        throw new Error("boom");
      },
      set: () => {
        throw new Error("boom");
      },
    });
    expect(storage.get("k")).toBeNull();
    expect(() => storage.set("k", "v")).not.toThrow();
    setUdcStorage(null);
    expect(getUdcStorage()).not.toBe(null);
    expect(storage.get("k")).toBeNull();
  });
});

describe("the URL-state default without window.location (§6.1.2)", () => {
  it("is an in-memory query string, not the window adapter", () => {
    expect(defaultUrlStateAdapter).not.toBe(windowLocationAdapter);
    defaultUrlStateAdapter.set(new URLSearchParams({ tab: "cards" }));
    expect(defaultUrlStateAdapter.get().get("tab")).toBe("cards");
    defaultUrlStateAdapter.set(new URLSearchParams());
  });

  it("a view without a provider reads and writes it", () => {
    let heard = 0;
    const off = defaultUrlStateAdapter.subscribe(() => heard++);
    defaultUrlStateAdapter.set(new URLSearchParams({ q: "bolt" }), { replace: true });
    off();
    expect(heard).toBe(1);
    expect(textOf(createElement(Search))).toBe("bolt");
    defaultUrlStateAdapter.set(new URLSearchParams());
  });

  it("the window adapter itself reads an empty query string there", () => {
    expect(windowLocationAdapter.get().toString()).toBe("");
  });
});

describe("setUdcCanHover (§6.1.3)", () => {
  it("without matchMedia the device is taken to hover", () => {
    expect(textOf(createElement(Hover))).toBe("true");
  });

  it("a touch host answers false, and null asks the media query again", () => {
    setUdcCanHover(false);
    expect(textOf(createElement(Hover))).toBe("false");
    setUdcCanHover(null);
    expect(textOf(createElement(Hover))).toBe("true");
  });
});

describe("the platform-neutral renderer contract (§6.1.4)", () => {
  /** A native renderer: its icon is a name the app's icon component draws, not an SVG. */
  type NativeIcon = { glyph: string };
  const nativeCards: RendererDefinitionBase<RendererPropsBase, NativeIcon> = {
    name: "cards",
    component: () => null,
    icon: { glyph: "grid" },
    labelKey: "TAB_CARDS",
    paging: true,
    editMode: false,
  };

  it("RendererProps is RendererPropsBase plus the web-only props (the table's, the planner's)", () => {
    expectTypeOf<Exclude<keyof RendererProps, keyof RendererPropsBase>>().toEqualTypeOf<
      | "virtualize"
      | "columnResize"
      | "hiddenColumns"
      | "columnOrder"
      | "sortIndicator"
      | "defaultSort"
      | "columnDividers"
      | "requiredMarkers"
      | "planner"
      | "selectVisibility"
      | "selectControl"
      | "selectionLabels"
      | "chartView"
      | "onChartViewChange"
      | "height"
      | "maxRows"
      | "footer"
      | "footerPlacement"
    >();
    expectTypeOf<RendererProps>().toMatchTypeOf<RendererPropsBase>();
  });

  it("the web's types are the base types with the web's props and icon filled in", () => {
    // Q4: `columnsMenuList` (the table's) is the web's own; everything else is the base's.
    expectTypeOf<Omit<RendererEntry, "columnsMenuList">>().toEqualTypeOf<
      Omit<RendererEntryBase<RendererProps, RendererEntry["icon"]>, never>
    >();
    expectTypeOf<RendererEntry>().toMatchTypeOf<
      RendererEntryBase<RendererProps, RendererEntry["icon"]>
    >();
    expectTypeOf<RendererDefinition>().toMatchTypeOf<RendererDefinitionBase<RendererProps>>();
  });

  it("a registry of native definitions builds, lists its tabs and resolves a tab", () => {
    const registry = createRendererRegistry(nativeCards);
    expectTypeOf(registry.cards).toEqualTypeOf<
      RendererEntryBase<RendererPropsBase, NativeIcon> | undefined
    >();
    expect(registry.cards?.icon).toEqual({ glyph: "grid" });
    expect(rendererTabs(registry, ["table", "cards"]).map((t) => [t.name, !!t.entry])).toEqual([
      ["table", false],
      ["cards", true],
    ]);
    expect(resolveTab(registry, "", ["table", "cards"], "table")).toBe("cards");
  });

  it("resolveTab takes any registry of names", () => {
    expect(resolveTab({ table: 1, cards: "x" }, "cards", ["table", "cards"], "table")).toBe(
      "cards",
    );
  });
});

describe("useDataViewState defaultRenderer (§6.1.8)", () => {
  afterEach(() => defaultUrlStateAdapter.set(new URLSearchParams()));

  it("without it, the view's default_renderer opens", () => {
    expect(textOf(createElement(Tab))).toBe("table");
  });

  it("with it, the screen opens on that tab while the parameters name none", () => {
    expect(textOf(createElement(Tab, { defaultRenderer: "cards" }))).toBe("cards");
  });

  it("a tab in the parameters still wins", () => {
    defaultUrlStateAdapter.set(new URLSearchParams({ tab: "table" }));
    expect(textOf(createElement(Tab, { defaultRenderer: "cards" }))).toBe("table");
  });

  it("an unavailable one falls back to the view's", () => {
    expect(textOf(createElement(Tab, { defaultRenderer: "map" }))).toBe("table");
  });
});

describe("@jsudc/react/i18n (§6.1.5)", () => {
  it("exports the provider, the hook and the helpers", () => {
    for (const name of [
      "UdcI18nProvider",
      "useI18n",
      "makeT",
      "mergeMessages",
      "schemaLabelTerms",
      "tableSection",
      "intlLocaleOf",
      "LOCALES",
      "TRANSLATIONS",
    ]) {
      expect(i18nEntry).toHaveProperty([name]);
    }
  });

  it("the provider translates without a document, and the <html lang> write is skipped", () => {
    expect(writeHtmlLang("sr-Latn-RS")).toBe(false);
    setUdcStorage(mapStorage({ "udc-locale": "sr" }));
    const html = textOf(createElement(i18nEntry.UdcI18nProvider, null, createElement(Label)));
    expect(html).toBe(
      `sr sr-Latn-RS ${i18nEntry.makeT("sr")("APP", "RETRY")}`.replace(/&/g, "&amp;"),
    );
  });

  it("makeT and the dictionary work on their own", () => {
    const t = i18nEntry.makeT(
      "de",
      i18nEntry.mergeMessages(i18nEntry.TRANSLATIONS, {
        APP: { RETRY: { de: "Nochmal" } },
      }),
    );
    expect(t("APP", "RETRY")).toBe("Nochmal");
    expect(i18nEntry.tableSection("companies")).toBe("TBL_COMPANIES");
    expect(i18nEntry.intlLocaleOf("sr")).toBe("sr-Latn-RS");
  });
});

describe("tone names beside the class maps (§6.1.7)", () => {
  const rowColor = {
    field: "status",
    rules: [
      { value: "late", color: "danger" as const, bg: "warning" as const },
      { else: true, color: "muted" as const },
    ],
  };

  it("every class map draws exactly the tone names", () => {
    for (const map of [BADGE_TONE, TEXT_COLOR, BG_COLOR]) {
      expect(Object.keys(map).sort()).toEqual([...UDC_TONES].sort());
    }
  });

  it("the badge tone, the row colour and the marker tone are names, not classes", () => {
    const opts = { map: { open: "success", odd: "udc:bg-red-500" }, default: "info" };
    expect(badgeTone("open", opts)).toBe("success");
    expect(badgeTone("odd", opts)).toBe("info");
    expect(resolveRowColor({ status: "late" }, rowColor)).toEqual({
      color: "danger",
      bg: "warning",
    });
    expect(resolveRowColor({ status: "ok" }, rowColor)).toEqual({ color: "muted" });
    expect(markerTone({ status: "late" }, rowColor)).toBe("danger");
    for (const tone of [badgeTone("x", opts), markerTone({}, rowColor)]) {
      expect(UDC_TONES).toContain(tone);
    }
  });

  it("airplaneGlyph is airplaneHtml's glyph as data", () => {
    const g = airplaneGlyph(90, 18);
    expect(g).toEqual({ path: AIRPLANE_PATH, viewBox: "0 0 24 24", rotation: 90, size: 18 });
    const html = airplaneHtml(90, 18);
    expect(html).toContain(`d="${g.path}"`);
    expect(html).toContain("rotate(90deg)");
    expect(html).toContain(`viewBox="${g.viewBox}"`);
  });
});
