import { describe, expect, it } from "vitest";
import { deviceSmokePassed, runDeviceSmokeTest } from "../../src/testing/deviceSmoke.ts";

describe("runDeviceSmokeTest", () => {
  it("passes every check on Node (the reference platform)", () => {
    const checks = runDeviceSmokeTest();
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(deviceSmokePassed(checks)).toBe(true);
    expect(checks.map((c) => c.name)).toEqual([
      "URLSearchParams mutation",
      "TextEncoder / TextDecoder (fatal)",
      "btoa / atob",
      "filter codec round trip",
      "Intl.DateTimeFormat timeZone",
      "Intl.DateTimeFormat formatToParts",
      "date range (formatRange or headless' fallback)",
      "Intl.DateTimeFormat dateStyle",
      "time zones (supportedValuesOf or headless' list)",
      "relative time (RelativeTimeFormat or headless' words)",
      "unit numbers (NumberFormat unit or headless' words)",
      "RegExp /\\p{L}/u",
    ]);
  });

  it("reports a missing global as a failed line, without throwing", () => {
    const saved = globalThis.btoa;
    // @ts-expect-error: removed for the test.
    delete globalThis.btoa;
    try {
      const line = runDeviceSmokeTest().find((c) => c.name === "btoa / atob");
      expect(line?.ok).toBe(false);
      expect(line?.detail).toMatch(/btoa/);
    } finally {
      globalThis.btoa = saved;
    }
  });

  it("passes on a runtime like Hermes, without formatRange or supportedValuesOf, noting the fallback", () => {
    const proto = Intl.DateTimeFormat.prototype as { formatRange?: unknown };
    const intl = Intl as { supportedValuesOf?: unknown };
    const range = proto.formatRange;
    const zones = intl.supportedValuesOf;
    delete proto.formatRange;
    delete intl.supportedValuesOf;
    try {
      const checks = runDeviceSmokeTest();
      expect(checks.filter((c) => !c.ok)).toEqual([]);
      const note = (prefix: string) => checks.find((c) => c.name.startsWith(prefix))?.detail;
      expect(note("date range")).toMatch(/fallback/);
      expect(note("time zones")).toMatch(/headless' list, \d+ zones/);
    } finally {
      proto.formatRange = range;
      intl.supportedValuesOf = zones;
    }
  });
});
