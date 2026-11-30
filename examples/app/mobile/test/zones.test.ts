import { BROWSER_TZ, COMMON_ZONES } from "@jsudc/react/headless";
import { afterEach, describe, expect, it, vi } from "vitest";
import { zoneChoices } from "../src/zones";

const AT = Date.parse("2026-10-27T11:00:00Z");

describe("zoneChoices", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lists the device's zone, the common zones, then the rest once each, with offsets", () => {
    const list = zoneChoices(AT, "Europe/Belgrade");
    expect(list[0]).toEqual({
      value: BROWSER_TZ,
      zone: "Europe/Belgrade",
      offset: "UTC+1",
      group: "device",
    });
    expect(list.slice(1, 1 + COMMON_ZONES.length).map((z) => z.zone)).toEqual([...COMMON_ZONES]);
    const tokyo = list.find((z) => z.zone === "Asia/Tokyo" && z.group === "common");
    expect(tokyo?.offset).toBe("UTC+9");
    const rest = list.filter((z) => z.group === "all").map((z) => z.zone);
    expect(rest.length).toBeGreaterThan(300);
    expect(rest).not.toContain("Asia/Tokyo");
    expect(new Set(rest).size).toBe(rest.length);
  });

  it("falls back to the shipped list where Intl.supportedValuesOf is missing (Hermes)", () => {
    const intl = Intl as unknown as { supportedValuesOf?: unknown };
    const original = intl.supportedValuesOf;
    intl.supportedValuesOf = undefined;
    try {
      const rest = zoneChoices(AT, "UTC").filter((z) => z.group === "all");
      expect(rest.length).toBeGreaterThan(300);
      expect(rest.some((z) => z.zone === "America/Chicago")).toBe(true);
    } finally {
      intl.supportedValuesOf = original;
    }
  });
});
