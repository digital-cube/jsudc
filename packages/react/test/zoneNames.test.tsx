import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimezoneProvider, TZ_STORAGE_KEY, useTimezone } from "../src/time/timezone";
import { allZones, browserZone, currentZone, isValidZone } from "../src/time/zoned";
import { IANA_ZONES, ZONE_RENAMES } from "../src/time/zoneList";

/*
 * ICU answers with old zone names (Node 24, Chromium, Hermes): `Asia/Katmandu`, `Asia/Calcutta`,
 * `Europe/Kiev`. A person searches for `Kathmandu`, and a browser in Kyiv should store
 * `Europe/Kyiv`: jsudc lists and reports today's names, and keeps accepting the old ones.
 */

type IntlWithValues = { supportedValuesOf?: unknown };

function withoutSupportedValuesOf<T>(run: () => T): T {
  const intl = Intl as IntlWithValues;
  const native = intl.supportedValuesOf;
  try {
    delete intl.supportedValuesOf;
    return run();
  } finally {
    intl.supportedValuesOf = native;
  }
}

const OLD = Object.keys(ZONE_RENAMES);
const TODAY = Object.values(ZONE_RENAMES);

describe("allZones answers today's names", () => {
  it("on the runtime's list (Intl.supportedValuesOf)", () => {
    const zones = allZones();
    expect(zones.includes("Asia/Kathmandu")).toBe(true);
    expect(zones.includes("Asia/Katmandu")).toBe(false);
    expect(zones).toEqual(expect.arrayContaining(TODAY));
    expect(zones.filter((z) => OLD.includes(z))).toEqual([]);
    expect(new Set(zones).size).toBe(zones.length);
    expect(zones).toContain("UTC");
    const rest = zones.filter((z) => z !== "UTC");
    expect(rest).toEqual([...rest].sort());
  });

  it("drops a duplicate when the runtime lists both names", () => {
    const spy = vi
      .spyOn(Intl as Required<IntlWithValues> & typeof Intl, "supportedValuesOf")
      .mockReturnValue(["Asia/Calcutta", "Asia/Kolkata", "Europe/Belgrade", "Europe/Kiev", "UTC"]);
    try {
      expect(allZones()).toEqual(["Asia/Kolkata", "Europe/Belgrade", "Europe/Kyiv", "UTC"]);
    } finally {
      spy.mockRestore();
    }
  });

  it("on the bundled list, without Intl.supportedValuesOf (Hermes)", () => {
    const zones = withoutSupportedValuesOf(allZones);
    expect(zones.includes("Asia/Kathmandu")).toBe(true);
    expect(zones.includes("Asia/Katmandu")).toBe(false);
    expect(zones).toEqual(expect.arrayContaining(["Asia/Kolkata", "Europe/Kyiv", ...TODAY]));
    expect(zones.filter((z) => OLD.includes(z))).toEqual([]);
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("the bundled list itself holds no old name", () => {
    const listed = IANA_ZONES.split(" ");
    expect(listed.filter((z) => OLD.includes(z))).toEqual([]);
    expect(listed).toEqual(expect.arrayContaining(TODAY));
    expect(listed.length).toBe(418);
    expect(listed.filter((z) => !isValidZone(z))).toEqual([]);
    expect(listed).toEqual([...listed].sort());
  });

  it("keeps the old name where the runtime cannot format the new one", async () => {
    vi.resetModules();
    const Native = Intl.DateTimeFormat;
    // A runtime whose tz data predates Kyiv (2022b). A class: it is called with `new`.
    class BeforeKyiv extends Native {
      constructor(locale?: string | string[], opts?: Intl.DateTimeFormatOptions) {
        if (opts?.timeZone === "Europe/Kyiv") throw new RangeError("Invalid time zone");
        super(locale, opts);
      }
    }
    const spy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(BeforeKyiv as unknown as typeof Intl.DateTimeFormat);
    try {
      const fresh = await import("../src/time/zoned");
      const zones = withoutSupportedValuesOf(fresh.allZones);
      expect(zones).toContain("Europe/Kiev");
      expect(zones).not.toContain("Europe/Kyiv");
      expect(zones).toContain("Asia/Kolkata");
      expect(fresh.currentZone("Europe/Kiev")).toBe("Europe/Kiev");
    } finally {
      spy.mockRestore();
      vi.resetModules();
    }
  });
});

describe("browserZone", () => {
  afterEach(() => vi.restoreAllMocks());

  const native = Intl.DateTimeFormat.prototype.resolvedOptions;
  function stubResolvedZone(timeZone: string) {
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
      this: Intl.DateTimeFormat,
    ) {
      return { ...native.call(this), timeZone };
    });
  }

  it("translates an old name the runtime reports", () => {
    stubResolvedZone("Asia/Calcutta");
    expect(browserZone()).toBe("Asia/Kolkata");
  });

  it("translates Europe/Kiev", () => {
    stubResolvedZone("Europe/Kiev");
    expect(browserZone()).toBe("Europe/Kyiv");
  });

  it("keeps a name that is not old", () => {
    stubResolvedZone("Europe/Belgrade");
    expect(browserZone()).toBe("Europe/Belgrade");
  });
});

const seen = { tz: {} as ReturnType<typeof useTimezone> };
function Probe() {
  seen.tz = useTimezone();
  return null;
}

describe("old names stay valid", () => {
  afterEach(() => localStorage.clear());

  it("isValidZone accepts both names", () => {
    expect(isValidZone("Europe/Kiev")).toBe(true);
    expect(isValidZone("Europe/Kyiv")).toBe(true);
    for (const zone of [...OLD, ...TODAY]) expect(isValidZone(zone)).toBe(true);
  });

  it("currentZone names each old zone by today's name", () => {
    expect(currentZone("Asia/Katmandu")).toBe("Asia/Kathmandu");
    expect(currentZone("Europe/Kyiv")).toBe("Europe/Kyiv");
    expect(currentZone("Europe/Belgrade")).toBe("Europe/Belgrade");
    expect(currentZone("constructor")).toBe("constructor");
  });

  it("a stored udc-tz with an old name keeps working, under today's name", () => {
    localStorage.setItem(TZ_STORAGE_KEY, "Europe/Kiev");
    render(
      <TimezoneProvider>
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen.tz.timeZone).toBe("Europe/Kyiv");
    expect(seen.tz.followsBrowser).toBe(false);

    act(() => seen.tz.setTimeZone("Asia/Calcutta"));
    expect(seen.tz.timeZone).toBe("Asia/Kolkata");
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBe("Asia/Kolkata");
  });
});
