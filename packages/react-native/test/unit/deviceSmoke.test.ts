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
      "Intl.DateTimeFormat formatRange",
      "Intl.DateTimeFormat dateStyle",
      "Intl.supportedValuesOf",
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
});
