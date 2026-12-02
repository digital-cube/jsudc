// `ageText` and `ttlText` on a runtime without `Intl.RelativeTimeFormat` or the `unit` style of
// `Intl.NumberFormat` (Hermes, found on the Android emulator, React Native 7/19): the fallback says
// what the runtime says where it has them, in the four built-in locales.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ageText, ttlText } from "../src/data-view/freshnessText";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const LOCALES = ["en-US", "sr-Latn-RS", "de-DE", "it-IT"];
const AGES = [0, 1, 12, 59, 60, 61, 125, 3599, 3600, 5 * 3600 + 10];
const TTLS = [1000, 15_000, 59_000, 60_000, 90_000, 240_000, 3_600_000, 7_200_000];

const intl = Intl as unknown as { RelativeTimeFormat?: unknown; NumberFormat: unknown };

describe("freshness words without Intl.RelativeTimeFormat", () => {
  afterEach(() => vi.restoreAllMocks());

  it("ageText says what RelativeTimeFormat says", () => {
    const want = LOCALES.map((l) => AGES.map((s) => ageText(ago(s), NOW, l)));
    const original = intl.RelativeTimeFormat;
    intl.RelativeTimeFormat = undefined;
    try {
      const got = LOCALES.map((l) => AGES.map((s) => ageText(ago(s), NOW, l)));
      expect(got).toEqual(want);
      expect(ageText(ago(125), NOW, "fr-FR")).toBe("2 min. ago");
    } finally {
      intl.RelativeTimeFormat = original;
    }
  });

  it("ttlText says what the unit style says, where it is refused or ignored", () => {
    const want = LOCALES.map((l) => TTLS.map((ms) => ttlText(ms, l)));
    const Real = Intl.NumberFormat;
    // A runtime that refuses `style: "unit"`.
    // biome-ignore lint/complexity/useArrowFunction: the mock is called with `new`
    const refusing = vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
      locale?: string,
      opts?: Intl.NumberFormatOptions,
    ) {
      if (opts?.style === "unit") throw new RangeError("unit");
      return new Real(locale, opts);
    } as never);
    const got = LOCALES.map((l) => TTLS.map((ms) => ttlText(ms, l)));
    refusing.mockRestore();
    // en, de and it say it word for word; sr's plural hours ("2 sata") read as "2 č".
    expect(got[0]).toEqual(want[0]);
    expect(got[2]).toEqual(want[2]);
    expect(got[3]).toEqual(want[3]);
    expect(got[1]?.slice(0, 6)).toEqual(want[1]?.slice(0, 6));
    // A runtime that ignores it: the bare number.
    // biome-ignore lint/complexity/useArrowFunction: the mock is called with `new`
    vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
      locale?: string,
      opts?: Intl.NumberFormatOptions,
    ) {
      return new Real(locale, opts?.style === "unit" ? {} : opts);
    } as never);
    expect(ttlText(1000, "en-US")).toBe("1 sec");
    expect(ttlText(90_000, "de-DE")).toBe("1,5 Min.");
  });

  it("ttlText says the words where the unit style answers something else", () => {
    const want = LOCALES.map((l) => TTLS.map((ms) => ttlText(ms, l)));
    const Real = Intl.NumberFormat;
    // Hermes on iOS (found on the simulator, iOS 26.4): Foundation's measurement formatter
    // answers `style: "unit"` in seconds, narrow — 1 second "1s", 4 minutes "240 s".
    const seconds = { minute: 60, hour: 3600 } as Record<string, number>;
    // biome-ignore lint/complexity/useArrowFunction: the mock is called with `new`
    vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
      locale?: string,
      opts?: Intl.NumberFormatOptions,
    ) {
      if (opts?.style !== "unit") return new Real(locale, opts);
      const plain = new Real(locale);
      const k = seconds[opts.unit ?? ""] ?? 1;
      return {
        format: (n: number) => (k === 1 ? `${plain.format(n)}s` : `${plain.format(n * k)} s`),
      };
    } as never);
    const got = LOCALES.map((l) => TTLS.map((ms) => ttlText(ms, l)));
    expect(ttlText(1000, "en-US")).toBe("1 sec");
    expect(ttlText(240_000, "it-IT")).toBe("4 min");
    expect(got[0]).toEqual(want[0]);
    expect(got[2]).toEqual(want[2]);
    expect(got[3]).toEqual(want[3]);
  });
});
