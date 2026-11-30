import { CalendarOptionsSchema } from "@jsudc/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeWindow, windowLabel } from "../src/calendar/model";
import { formatDateRange, formatRangeFallback, RANGE_SEPARATOR } from "../src/lib/intlRange";
import { allZones } from "../src/time/zoned";

/*
 * React Native 4/19 ran the device smoke test on the Android emulator: Hermes has neither
 * `Intl.DateTimeFormat#formatRange` nor `Intl.supportedValuesOf`. Headless falls back where they
 * are missing and keeps the runtime's answer where they are not (the web's output).
 */

const noon = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12));
const fmt = (locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** The formatter as Hermes has it: no `formatRange`. */
const withoutRange = (f: Intl.DateTimeFormat) => ({
  format: (d: Date) => f.format(d),
  formatToParts: (d: Date) => f.formatToParts(d),
});

describe("formatDateRange", () => {
  it("is the runtime's formatRange where there is one", () => {
    const f = fmt("en-US");
    expect(formatDateRange(f, noon(2026, 10, 26), noon(2026, 10, 30))).toBe(
      f.formatRange(noon(2026, 10, 26), noon(2026, 10, 30)),
    );
  });

  it("falls back to the parts when the runtime has none", () => {
    const f = withoutRange(fmt("en-US")) as unknown as Intl.DateTimeFormat;
    expect(formatDateRange(f, noon(2026, 10, 26), noon(2026, 10, 30))).toBe(
      `Oct 26${RANGE_SEPARATOR}30, 2026`,
    );
  });

  it("the fallback reads as ICU does in English: the shared fields once", () => {
    const f = fmt("en-US");
    const cases: [Date, Date][] = [
      [noon(2026, 10, 26), noon(2026, 10, 30)],
      [noon(2026, 10, 30), noon(2026, 11, 3)],
      [noon(2026, 12, 28), noon(2027, 1, 3)],
      [noon(2026, 10, 26), noon(2026, 10, 26)],
    ];
    for (const [a, b] of cases) {
      expect(formatRangeFallback(withoutRange(f), a, b)).toBe(f.formatRange(a, b));
    }
  });

  it("other locales: a month or a year apart as ICU; one month apart close to it", () => {
    const de = withoutRange(fmt("de-DE"));
    expect(formatRangeFallback(de, noon(2026, 10, 30), noon(2026, 11, 3))).toBe(
      `30. Okt.${RANGE_SEPARATOR}3. Nov. 2026`,
    );
    expect(formatRangeFallback(de, noon(2026, 10, 26), noon(2026, 10, 30))).toBe(
      `26${RANGE_SEPARATOR}30. Okt. 2026`,
    );
  });

  it("windowLabel draws a week on a runtime without formatRange", () => {
    const proto = Intl.DateTimeFormat.prototype as { formatRange?: unknown };
    const native = proto.formatRange;
    try {
      delete proto.formatRange;
      const day = { y: 2026, m: 10, d: 27 };
      const opts = CalendarOptionsSchema.parse({ start_field: "start" });
      const win = computeWindow("workweek", day, opts, "Europe/Belgrade");
      expect(windowLabel(win, "en-US")).toBe(`Oct 26${RANGE_SEPARATOR}30, 2026`);
    } finally {
      proto.formatRange = native;
    }
  });
});

describe("allZones", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is the runtime's list where it has one", () => {
    const zones = allZones();
    expect(zones).toContain("Europe/Belgrade");
    expect(zones).toContain("UTC");
  });

  it("is the built-in IANA list on a runtime without Intl.supportedValuesOf", () => {
    const intl = Intl as { supportedValuesOf?: unknown };
    const native = intl.supportedValuesOf;
    try {
      delete intl.supportedValuesOf;
      const zones = allZones();
      expect(zones[0]).toBe("UTC");
      expect(zones).toContain("Europe/Belgrade");
      expect(zones).toContain("America/New_York");
      expect(zones.length).toBeGreaterThan(400);
    } finally {
      intl.supportedValuesOf = native;
    }
  });
});
